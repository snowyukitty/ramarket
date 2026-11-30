// Gate 2 ingest: validate -> canonicalize -> continuity check against the
// previous published state -> split by retention -> no-overwrite install ->
// atomic pointer swap -> reconcile stale files. All under an OS-backed lock.
//
// Contract for the staged input (Gate 1 output):
// - historical-retention rows are the full cumulative event history;
// - point-in-time rows are a REPLACEMENT SET: exactly the current capture, at
//   most one observation per offer. An offer absent from the set is gone.
//
// Guarantees (tests/ingest.test.ts):
// - history files are never overwritten; partial writes never appear under a
//   final name (temp + hard-link install, which fails if the name exists);
// - latest.json never moves backwards; different content at the same
//   generated_at is refused (no A -> B -> A);
// - a newer export cannot drop, change or un-retract published history;
// - only one writer at a time, and a dead writer never blocks the next one;
// - every failure surfaces as ValidationError(path, rule): no local paths,
//   no input fragments.

import { createHash } from 'node:crypto';
import { existsSync, linkSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { canonicalSnapshot, serialize, sha256 } from './canonical.ts';
import { parseLatest, pitNameFor, snapshotIdFor, type LatestFile, type PointInTimeFile } from './envelopes.ts';
import { LockBusyError, acquireLock } from './lock.ts';
import type { Contracts, Observation, Snapshot } from './types.ts';
import { ValidationError, storeIndex, validateSnapshot } from './validate.ts';

export type { LatestFile, PointInTimeFile } from './envelopes.ts';

export interface IngestOptions {
  stagedText: string;
  dataDir: string;
  schema: object;
  contracts: Contracts;
  /** Fixture snapshots are refused unless the caller opts in (tests, preview data dirs). */
  allowFixture?: boolean;
  /** Test hook: throw after content is installed, before the pointer swap. */
  crashBeforePointer?: boolean;
}

export interface IngestResult {
  status: 'written' | 'noop';
  snapshot_id: string;
  sha256: string;
  historical_rows: number;
  point_in_time_rows: number;
}

/** Staged input size bound (resource limit; the schema has no lifetime item cap). */
export const MAX_STAGED_BYTES = 64 * 1024 * 1024;

const fail = (path: string, rule: string): never => {
  throw new ValidationError([{ path, rule }]);
};

/** Run fs work, translating any native error into a fixed rule code. */
function io<T>(rule: string, fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ValidationError) throw e;
    return fail('$', rule);
  }
}

/**
 * Split by store retention. Historical rows keep every event. Point-in-time
 * rows are the current replacement set: retracted rows are dropped and an
 * offer may appear at most once.
 */
export function splitByRetention(s: Snapshot, contracts: Contracts): { historical: Snapshot; pointInTime: Snapshot } {
  const stores = storeIndex(contracts);
  const isHist = (storeKey: string) => stores.get(storeKey)?.retention === 'historical';
  const retracted = new Set(s.retractions.map((r) => r.observation_id));
  const histObs = s.observations.filter((o) => isHist(o.store_key));
  const pitObs = s.observations.filter((o) => !isHist(o.store_key) && !retracted.has(o.observation_id));
  const offers = new Set<string>();
  for (const o of pitObs) {
    if (offers.has(o.offer_key)) fail('$.observations', 'pit.offer_not_unique');
    offers.add(o.offer_key);
  }
  const histIds = new Set(histObs.map((o) => o.observation_id));
  const pick = (obs: Observation[], hist: boolean): Snapshot => {
    const fxUsed = new Set(obs.map((o) => o.fx_ref).filter((x): x is string => x !== null));
    return {
      ...s,
      observations: [...obs].sort((a, b) => a.observation_id.localeCompare(b.observation_id)),
      retractions: hist ? s.retractions.filter((r) => histIds.has(r.observation_id)) : [],
      fx: s.fx.filter((f) => fxUsed.has(f.fx_id)),
    };
  };
  return { historical: pick(histObs, true), pointInTime: pick(pitObs, false) };
}

// --- filesystem primitives ---------------------------------------------------

const TEMP = /\.tmp-\d+-\d+$/;

function fileSha(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

/**
 * Install `text` at `path` without exposing partial bytes under the final name
 * and without overwriting an existing file. Reuse requires a full digest match;
 * a corrupt content-addressed file is replaced only when `repairable`.
 */
function installNoOverwrite(path: string, text: string, digest: string, repairable: boolean): void {
  if (existsSync(path)) {
    if (io('ingest.read_failed', () => fileSha(path)) === digest) return;
    if (!repairable) fail('$', 'ingest.history_mismatch');
    io('ingest.write_failed', () => unlinkSync(path));
  }
  const tmp = `${path}.tmp-${process.pid}-${Date.now()}`;
  try {
    io('ingest.write_failed', () => writeFileSync(tmp, text, { flag: 'wx' }));
    if (io('ingest.read_failed', () => fileSha(tmp)) !== digest) fail('$', 'ingest.write_verify');
    io('ingest.write_failed', () => linkSync(tmp, path));
  } finally {
    quietRemove(tmp); // a leftover temp is reconciled later; never mask the primary failure
  }
  if (io('ingest.read_failed', () => fileSha(path)) !== digest) fail('$', 'ingest.write_verify');
}

function quietRemove(path: string): void {
  try {
    rmSync(path, { force: true });
  } catch {
    /* reconciled on the next run under the lock */
  }
}

function writeAtomic(path: string, text: string): void {
  const tmp = `${path}.tmp-${process.pid}-${Date.now()}`;
  io('ingest.write_failed', () => {
    writeFileSync(tmp, text, { flag: 'wx' });
    renameSync(tmp, path);
  });
}

/** Read and validate latest.json; null when absent. Bytes must be canonical. */
export function readLatest(dataDir: string): LatestFile | null {
  const p = join(dataDir, 'latest.json');
  if (!existsSync(p)) return null;
  const text = io('pointer.read_failed', () => readFileSync(p, 'utf8'));
  const latest = parseLatest(text);
  if (serialize(latest) !== text) fail('latest', 'envelope.not_canonical');
  return latest;
}

function pointerFor(snapshotId: string, s: Snapshot, histSha: string, pitName: string, pitSha: string): LatestFile {
  return {
    snapshot_id: snapshotId,
    generated_at: s.generated_at,
    path: `snapshots/${snapshotId}.json`,
    sha256: histSha,
    dataset: s.dataset,
    point_in_time: { path: pitName, sha256: pitSha },
  };
}

/** Published content without a pointer is ambiguous (lost pointer vs. interrupted first run). */
function checkNoOrphanedHistory(dataDir: string, ownSnapshot: string, ownPit: string): void {
  const snaps = join(dataDir, 'snapshots');
  const files = existsSync(snaps) ? io('ingest.read_failed', () => readdirSync(snaps)).filter((f) => f.endsWith('.json')) : [];
  // The only acceptable leftovers are this very ingest's own files from an
  // interrupted first run; anything else means a published pointer was lost.
  if (files.some((f) => f !== ownSnapshot)) fail('latest', 'ingest.pointer_missing');
  const pits = io('ingest.read_failed', () => readdirSync(dataDir)).filter((f) => /^point-in-time-[0-9a-f]{12}\.json$/.test(f));
  if (pits.some((f) => f !== ownPit)) fail('latest', 'ingest.pointer_missing');
}

/** Under the lock: drop stale point-in-time files and every interrupted temp file. */
function reconcile(dataDir: string, keepPit: string): void {
  io('ingest.cleanup_failed', () => {
    for (const f of readdirSync(dataDir)) {
      if ((/^point-in-time-[0-9a-f]{12}\.json$/.test(f) && f !== keepPit) || TEMP.test(f)) rmSync(join(dataDir, f), { force: true });
    }
    const snaps = join(dataDir, 'snapshots');
    if (existsSync(snaps)) for (const f of readdirSync(snaps)) if (TEMP.test(f)) rmSync(join(snaps, f), { force: true });
  });
}

/** A newer historical state must contain every published event, unchanged, and every retraction. */
function checkContinuity(prev: Snapshot, next: Snapshot): void {
  const nextObs = new Map(next.observations.map((o) => [o.observation_id, serialize(o)]));
  for (const o of prev.observations) {
    const now = nextObs.get(o.observation_id);
    if (now === undefined) fail('$.observations', 'ingest.history_dropped');
    if (now !== serialize(o)) fail('$.observations', 'ingest.event_mutated');
  }
  const nextRet = new Map(next.retractions.map((r) => [r.observation_id, serialize(r)]));
  for (const r of prev.retractions) {
    const now = nextRet.get(r.observation_id);
    if (now === undefined) fail('$.retractions', 'ingest.retraction_dropped');
    if (now !== serialize(r)) fail('$.retractions', 'ingest.retraction_mutated');
  }
  if (prev.dataset !== next.dataset) fail('$.dataset', 'ingest.dataset_changed');
}

// --- ingest -------------------------------------------------------------------

export async function ingest(opts: IngestOptions): Promise<IngestResult> {
  try {
    return await ingestInner(opts);
  } catch (e) {
    if (e instanceof ValidationError) throw e;
    // Never surface native messages (paths, input fragments) past this boundary.
    return fail('$', 'ingest.internal_error');
  }
}

async function ingestInner(opts: IngestOptions): Promise<IngestResult> {
  if (Buffer.byteLength(opts.stagedText, 'utf8') > MAX_STAGED_BYTES) fail('$', 'ingest.too_large');
  let raw: unknown;
  try {
    raw = JSON.parse(opts.stagedText);
  } catch {
    fail('$', 'json.parse');
  }
  const validated = validateSnapshot(raw, opts.schema, opts.contracts);
  if (validated.dataset === 'fixture' && !opts.allowFixture) fail('$.dataset', 'ingest.fixture_refused');
  const canonical = canonicalSnapshot(validated);
  const { historical, pointInTime } = splitByRetention(canonical, opts.contracts);
  const histText = serialize(historical);
  const histSha = sha256(histText);
  const snapshotId = snapshotIdFor(historical.generated_at, histSha);
  const relPath = `snapshots/${snapshotId}.json`;
  const pitFile: PointInTimeFile = { generated_at: pointInTime.generated_at, source_snapshot_id: snapshotId, snapshot: pointInTime };
  const pitText = serialize(pitFile);
  const pitSha = sha256(pitText);
  const pitName = pitNameFor(pitSha);
  const result = (status: IngestResult['status']): IngestResult => ({
    status,
    snapshot_id: snapshotId,
    sha256: histSha,
    historical_rows: historical.observations.length,
    point_in_time_rows: pointInTime.observations.length,
  });

  io('ingest.write_failed', () => mkdirSync(join(opts.dataDir, 'snapshots'), { recursive: true }));
  const expectedPointer = pointerFor(snapshotId, historical, histSha, pitName, pitSha);
  let lock;
  try {
    lock = await acquireLock(opts.dataDir);
  } catch (e) {
    if (e instanceof LockBusyError) fail('$', 'ingest.locked');
    fail('$', 'ingest.lock_failed');
  }
  try {
    const latest = readLatest(opts.dataDir);
    if (!latest) checkNoOrphanedHistory(opts.dataDir, `${snapshotId}.json`, pitName);
    if (latest) {
      const prevGen = Date.parse(latest.generated_at);
      const nextGen = Date.parse(historical.generated_at);
      if (nextGen < prevGen) fail('$.generated_at', 'ingest.rollback');
      if (nextGen === prevGen) {
        if (latest.sha256 !== histSha || latest.point_in_time.sha256 !== pitSha) fail('$.generated_at', 'ingest.same_instant_conflict');
        if (serialize(latest) !== serialize(expectedPointer)) fail('latest', 'ingest.pointer_inconsistent');
        // Identical replay: verify the history the pointer names, repair PIT, reconcile.
        const p = join(opts.dataDir, latest.path);
        if (!existsSync(p) || io('ingest.read_failed', () => fileSha(p)) !== latest.sha256) fail('$', 'ingest.history_mismatch');
        installNoOverwrite(join(opts.dataDir, pitName), pitText, pitSha, true);
        reconcile(opts.dataDir, pitName);
        return result('noop');
      }
      const prevPath = join(opts.dataDir, latest.path);
      if (!existsSync(prevPath)) fail('$', 'ingest.history_mismatch');
      const prevText = io('ingest.read_failed', () => readFileSync(prevPath, 'utf8'));
      if (sha256(prevText) !== latest.sha256) fail('$', 'ingest.history_mismatch');
      let prev: Snapshot;
      try {
        prev = JSON.parse(prevText) as Snapshot;
      } catch {
        return fail('$', 'ingest.history_unparseable');
      }
      if (serialize(canonicalSnapshot(prev)) !== prevText) fail('$', 'ingest.history_not_canonical');
      checkContinuity(prev, historical);
    }

    installNoOverwrite(join(opts.dataDir, relPath), histText, histSha, false);
    installNoOverwrite(join(opts.dataDir, pitName), pitText, pitSha, true);
    if (opts.crashBeforePointer) fail('$', 'ingest.simulated_crash');

    writeAtomic(join(opts.dataDir, 'latest.json'), serialize(expectedPointer));
    reconcile(opts.dataDir, pitName);
    return result('written');
  } finally {
    try {
      await lock?.release();
    } catch {
      /* the OS releases the listener on exit */
    }
  }
}
