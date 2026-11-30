// Build-time / script-time loaders (Node only). The build fails closed when the
// latest pointer does not match the bytes it names.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { canonicalSnapshot, serialize, sha256 } from './canonical.ts';
import { parseLatest, parsePointInTime, type LatestFile } from './envelopes.ts';
import type { Catalog, Contracts, PublicSources, References, Snapshot } from './types.ts';
import { ValidationError, contractIssues, validateSnapshot } from './validate.ts';

/** Repository root: the nearest ancestor holding the public contract (works from src/, scripts/ and bundled prerender chunks). */
function findRoot(): string {
  for (const start of [import.meta.dirname, process.cwd()]) {
    let dir = resolve(start);
    for (;;) {
      if (existsSync(join(dir, 'contracts', 'ramarket.snapshot.v1.schema.json'))) return dir;
      const up = dirname(dir);
      if (up === dir) break;
      dir = up;
    }
  }
  throw new Error('ramarket root not found');
}

export const ROOT = findRoot();

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

export function loadSchema(root = ROOT): object {
  return readJson<object>(join(root, 'contracts', 'ramarket.snapshot.v1.schema.json'));
}

export function loadContracts(root = ROOT): Contracts {
  const contracts: Contracts = {
    sources: readJson<PublicSources>(join(root, 'contracts', 'public-sources.v1.json')),
    references: readJson<References>(join(root, 'contracts', 'references.v1.json')),
    catalog: readJson<Catalog>(join(root, 'contracts', 'catalog.v1.json')),
  };
  const issues = contractIssues(contracts);
  if (issues.length) throw new ValidationError(issues);
  return contracts;
}

export interface Published {
  latest: LatestFile;
  historical: Snapshot;
  pointInTime: Snapshot;
  historicalText: string;
}

function readText(path: string, rule: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    throw new ValidationError([{ path: '$', rule }]);
  }
}

function readOnce(dataDir: string, root: string): { published: Published; pointerText: string } | null {
  const latestPath = join(dataDir, 'latest.json');
  if (!existsSync(latestPath)) return null;
  const pointerText = readText(latestPath, 'load.pointer_unreadable');
  const latest = parseLatest(pointerText);
  // Public bytes must be exactly the writer's canonical serialization, so no
  // duplicate JSON member or stray whitespace can hide text the parser drops.
  if (serialize(latest) !== pointerText) throw new ValidationError([{ path: 'latest', rule: 'envelope.not_canonical' }]);
  const historicalText = readText(join(dataDir, latest.path), 'load.history_missing');
  if (sha256(historicalText) !== latest.sha256) throw new ValidationError([{ path: 'latest.sha256', rule: 'pointer.sha_mismatch' }]);
  const pitText = readText(join(dataDir, latest.point_in_time.path), 'load.pit_missing');
  if (sha256(pitText) !== latest.point_in_time.sha256) {
    throw new ValidationError([{ path: 'latest.point_in_time.sha256', rule: 'pointer.sha_mismatch' }]);
  }
  const schema = loadSchema(root);
  const contracts = loadContracts(root);
  let histRaw: unknown;
  try {
    histRaw = JSON.parse(historicalText);
  } catch {
    throw new ValidationError([{ path: 'historical', rule: 'envelope.json' }]);
  }
  const historical = validateSnapshot(histRaw, schema, contracts);
  const pit = parsePointInTime(pitText);
  const pointInTime = validateSnapshot(pit.snapshot, schema, contracts);
  if (serialize(canonicalSnapshot(historical)) !== historicalText) throw new ValidationError([{ path: 'historical', rule: 'envelope.not_canonical' }]);
  const pitCanonical = { generated_at: pit.generated_at, source_snapshot_id: pit.source_snapshot_id, snapshot: canonicalSnapshot(pointInTime) };
  if (serialize(pitCanonical) !== pitText) throw new ValidationError([{ path: 'point_in_time', rule: 'envelope.not_canonical' }]);

  // Partition and generation identity: both halves must come from the one
  // generation the pointer names, and each row must sit in its retention class.
  const stores = new Map(contracts.sources.stores.map((st) => [st.store_key, st]));
  const issues: Array<{ path: string; rule: string }> = [];
  if (historical.observations.some((o) => stores.get(o.store_key)?.retention !== 'historical')) issues.push({ path: 'historical', rule: 'load.retention_partition' });
  if (pointInTime.observations.some((o) => stores.get(o.store_key)?.retention !== 'point_in_time')) issues.push({ path: 'point_in_time', rule: 'load.retention_partition' });
  if (new Set(pointInTime.observations.map((o) => o.offer_key)).size !== pointInTime.observations.length) issues.push({ path: 'point_in_time', rule: 'load.pit_offer_duplicate' });
  if (pointInTime.retractions.length) issues.push({ path: 'point_in_time', rule: 'load.pit_retractions' });
  // Identity rules that apply to the complete snapshot hold across both halves.
  const histIds = new Set(historical.observations.map((o) => o.observation_id));
  const histOffers = new Set(historical.observations.map((o) => o.offer_key));
  if (pointInTime.observations.some((o) => histIds.has(o.observation_id))) issues.push({ path: 'point_in_time', rule: 'load.cross_partition_id' });
  if (pointInTime.observations.some((o) => histOffers.has(o.offer_key))) issues.push({ path: 'point_in_time', rule: 'load.cross_partition_offer' });
  if (pit.source_snapshot_id !== latest.snapshot_id) issues.push({ path: 'point_in_time', rule: 'load.generation_mismatch' });
  if (pit.generated_at !== historical.generated_at || pointInTime.generated_at !== historical.generated_at || latest.generated_at !== historical.generated_at) {
    issues.push({ path: 'generated_at', rule: 'load.generation_mismatch' });
  }
  if (pointInTime.dataset !== historical.dataset || latest.dataset !== historical.dataset) issues.push({ path: 'dataset', rule: 'load.generation_mismatch' });
  if (issues.length) throw new ValidationError(issues);
  return { published: { latest, historical, pointInTime, historicalText }, pointerText };
}

/**
 * Load and re-verify the published data set; null when nothing is published
 * yet. Retries when an ingest swaps the pointer mid-read. Every failure is a
 * ValidationError carrying only a logical path and rule code.
 */
export function loadPublished(dataDir: string, root = ROOT): Published | null {
  let last: ValidationError | null = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const got = readOnce(dataDir, root);
      if (!got) return null;
      if (readText(join(dataDir, 'latest.json'), 'load.pointer_unreadable') === got.pointerText) return got.published;
    } catch (e) {
      if (!(e instanceof ValidationError)) throw new ValidationError([{ path: '$', rule: 'load.failed' }]);
      last = e;
    }
  }
  throw last ?? new ValidationError([{ path: 'latest', rule: 'load.unstable_pointer' }]);
}
