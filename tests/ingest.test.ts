// I4 / I5: immutable history, atomic pointer, rollback refusal, continuity,
// OS lock, crash recovery, point-in-time replacement, closed envelopes, load
// boundary, diagnostics, retractions.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { observationId, sha256 } from '../src/lib/canonical.ts';
import { ingest, readLatest } from '../src/lib/ingest-core.ts';
import { loadPublished, ROOT } from '../src/lib/load.ts';
import { acquireLock } from '../src/lib/lock.ts';
import { buildView, kpis, soldTimeline } from '../src/lib/selectors.ts';
import { ValidationError } from '../src/lib/validate.ts';
import type { Snapshot } from '../src/lib/types.ts';
import { CANARY, contracts, golden, schema, tempDataDir } from './helpers.ts';

const run = (dataDir: string, s: Snapshot, extra: Partial<Parameters<typeof ingest>[0]> = {}) =>
  ingest({ stagedText: JSON.stringify(s), dataDir, schema, contracts, allowFixture: true, ...extra });

function snapshotBytes(dataDir: string): Record<string, string> {
  const dir = join(dataDir, 'snapshots');
  const out: Record<string, string> = {};
  if (existsSync(dir)) for (const f of readdirSync(dir)) out[f] = readFileSync(join(dir, f), 'utf8');
  return out;
}

function later(s: Snapshot, at: string): Snapshot {
  s.generated_at = at;
  return s;
}

/** Correction pattern: retract the retail row and record a corrected event. */
function corrected(s: Snapshot): Snapshot {
  const retail = s.observations[0];
  s.observations.push({ ...retail, observation_id: observationId('golden-retail-corrected'), observed_at: '2026-11-29T16:30:00+09:00', item_subtotal_minor: 509800 });
  s.retractions = [{ observation_id: retail.observation_id, reason: 'wrong_price', retracted_at: '2026-11-29T16:40:00+09:00' }];
  s.generated_at = '2026-11-29T17:00:00+09:00';
  return s;
}

/** Adds one Amazon JP (point-in-time) row: the current capture for that offer. */
function withAmazon(s: Snapshot, price = 599426, key = 'golden-amazon', at = '2026-11-29T15:35:00+09:00'): Snapshot {
  s.observations.push({
    ...s.observations[0],
    observation_id: observationId(key),
    offer_key: 'f_aaaaaaaaaaaaaaaa',
    store_key: 'amazon_jp',
    sku_id: 'KF556C40BBK2-128',
    observed_at: at,
    item_subtotal_minor: price,
    shipping_state: 'known_extra',
    shipping_minor: 5720,
    shipping_scope: 'per_order',
    outbound: { item_id: 'B0F8P4P7B6' },
  });
  return s;
}

async function rule(p: Promise<unknown>): Promise<string[]> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ValidationError);
    return (e as ValidationError).issues.map((i) => i.rule);
  }
  throw new Error('expected rejection');
}

describe('I4 ingest semantics', () => {
  it('refuses fixture data unless explicitly allowed', async () => {
    const dir = tempDataDir();
    expect(await rule(ingest({ stagedText: JSON.stringify(golden()), dataDir: dir, schema, contracts }))).toContain('ingest.fixture_refused');
    expect(existsSync(join(dir, 'latest.json'))).toBe(false);
  });

  it('writes, then treats an identical replay as a no-op', async () => {
    const dir = tempDataDir();
    expect((await run(dir, golden())).status).toBe('written');
    expect((await run(dir, golden())).status).toBe('noop');
    expect(Object.keys(snapshotBytes(dir))).toHaveLength(1);
  });

  it('pointer sha256 always matches the named file bytes', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    const latest = readLatest(dir)!;
    expect(sha256(readFileSync(join(dir, latest.path)))).toBe(latest.sha256);
    expect(sha256(readFileSync(join(dir, latest.point_in_time.path)))).toBe(latest.point_in_time.sha256);
    expect(loadPublished(dir)).not.toBeNull();
  });

  it('a later correction (retraction + new event) adds a file without touching history', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    const before = snapshotBytes(dir);
    expect((await run(dir, corrected(golden()))).status).toBe('written');
    const after = snapshotBytes(dir);
    expect(Object.keys(after)).toHaveLength(2);
    for (const [f, bytes] of Object.entries(before)) expect(after[f]).toBe(bytes);
  });

  it('refuses different content at the same generated_at (no A -> B -> A rollback)', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    const b = golden();
    b.observations.push({ ...b.observations[0], observation_id: observationId('same-instant-b'), observed_at: '2026-11-29T15:50:00+09:00' });
    expect(await rule(run(dir, b))).toContain('ingest.same_instant_conflict');
    expect(await rule(run(dir, withAmazon(golden())))).toContain('ingest.same_instant_conflict');
    expect((await run(dir, golden())).status).toBe('noop');
  });

  it('refuses to roll latest.json back to an older snapshot', async () => {
    const dir = tempDataDir();
    await run(dir, later(golden(), '2026-11-30T16:00:00+09:00'));
    const pointer = readFileSync(join(dir, 'latest.json'), 'utf8');
    expect(await rule(run(dir, golden()))).toContain('ingest.rollback');
    expect(readFileSync(join(dir, 'latest.json'), 'utf8')).toBe(pointer);
  });

  it('refuses a newer export that drops, mutates or un-retracts published history', async () => {
    const dir = tempDataDir();
    await run(dir, corrected(golden()));
    const next = () => later(corrected(golden()), '2026-11-29T18:00:00+09:00');
    const dropped = next();
    dropped.observations = dropped.observations.filter((o) => o.store_key !== 'mercari');
    expect(await rule(run(dir, dropped))).toContain('ingest.history_dropped');
    const mutated = next();
    mutated.observations[1].item_subtotal_minor += 1;
    expect(await rule(run(dir, mutated))).toContain('ingest.event_mutated');
    const unretracted = next();
    unretracted.retractions = [];
    expect(await rule(run(dir, unretracted))).toContain('ingest.retraction_dropped');
    const empty = next();
    empty.observations = [];
    empty.retractions = [];
    expect(await rule(run(dir, empty))).toContain('ingest.history_dropped');
    const added = next();
    added.observations.push({ ...added.observations[2], observation_id: observationId('new-c2c'), offer_key: 'f_bbbbbbbbbbbbbbbb', observed_at: '2026-11-29T17:30:00+09:00' });
    expect((await run(dir, added)).status).toBe('written');
  });

  it('survives a crash between content install and pointer swap, then retries cleanly', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    const pointer = readFileSync(join(dir, 'latest.json'), 'utf8');
    await expect(run(dir, corrected(golden()), { crashBeforePointer: true })).rejects.toThrow(/simulated_crash/);
    expect(readFileSync(join(dir, 'latest.json'), 'utf8')).toBe(pointer);
    expect(loadPublished(dir)).not.toBeNull();
    expect((await run(dir, corrected(golden()))).status).toBe('written');
    const latest = readLatest(dir)!;
    expect(sha256(readFileSync(join(dir, latest.path)))).toBe(latest.sha256);
  });

  it('repairs a truncated point-in-time file on replay instead of reusing partial bytes', async () => {
    const dir = tempDataDir();
    await run(dir, withAmazon(golden()));
    const latest = readLatest(dir)!;
    writeFileSync(join(dir, latest.point_in_time.path), '{"trunc');
    expect((await run(dir, withAmazon(golden()))).status).toBe('noop');
    expect(sha256(readFileSync(join(dir, latest.point_in_time.path)))).toBe(latest.point_in_time.sha256);
  });

  it('fails closed when a published history file was truncated', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    const latest = readLatest(dir)!;
    writeFileSync(join(dir, latest.path), '{"trunc');
    expect(await rule(run(dir, corrected(golden())))).toContain('ingest.history_mismatch');
  });

  it('cleans interrupted temp files in both directories, even on a no-op replay', async () => {
    const dir = tempDataDir();
    await run(dir, withAmazon(golden()));
    writeFileSync(join(dir, 'point-in-time-000000000000.json'), '{}');
    writeFileSync(join(dir, 'snapshots', '2026-11-29T070000Z-deadbeef.json.tmp-123-456'), '{"partial');
    writeFileSync(join(dir, 'latest.json.tmp-123-456'), '{"partial');
    expect((await run(dir, withAmazon(golden()))).status).toBe('noop');
    expect(readdirSync(dir).filter((f) => f.startsWith('point-in-time-'))).toHaveLength(1);
    expect(readdirSync(join(dir, 'snapshots')).some((f) => f.includes('.tmp-'))).toBe(false);
    expect(readdirSync(dir).some((f) => f.includes('.tmp-'))).toBe(false);
  });

  it('a rejected snapshot leaves every existing byte unchanged', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    const before = { ...snapshotBytes(dir), latest: readFileSync(join(dir, 'latest.json'), 'utf8') };
    const bad = golden() as unknown as Record<string, unknown>;
    bad.notes = 'x';
    await expect(run(dir, bad as unknown as Snapshot)).rejects.toBeInstanceOf(ValidationError);
    expect({ ...snapshotBytes(dir), latest: readFileSync(join(dir, 'latest.json'), 'utf8') }).toEqual(before);
  });
});

describe('OS-backed writer lock', () => {
  it('refuses a second writer while the lock is held, then proceeds after release', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    const held = await acquireLock(dir);
    expect(await rule(run(dir, corrected(golden())))).toContain('ingest.locked');
    await held.release();
    expect((await run(dir, corrected(golden()))).status).toBe('written');
  });

  it('a writer that died while holding the lock never blocks the next one', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    const lockModule = join(ROOT, 'src', 'lib', 'lock.ts').replace(/\\/g, '/');
    const child = spawnSync(process.execPath, ['--input-type=module', '-e', `const m = await import('file:///${lockModule.replace(/^\//, '')}'); await m.acquireLock(${JSON.stringify(dir)}); process.exit(0);`], { encoding: 'utf8' });
    expect(child.status).toBe(0);
    expect((await run(dir, corrected(golden()))).status).toBe('written');
  });

  it('two contenders racing: exactly one publishes and its named files survive', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    const a = later(corrected(golden()), '2026-11-29T18:00:00+09:00');
    const b = later(corrected(golden()), '2026-11-29T19:00:00+09:00');
    const results = await Promise.allSettled([run(dir, a), run(dir, b)]);
    const ok = results.filter((r) => r.status === 'fulfilled');
    const locked = results.filter((r) => r.status === 'rejected' && (r.reason as ValidationError).issues[0]?.rule === 'ingest.locked');
    expect(ok.length + locked.length).toBe(2);
    expect(ok.length).toBeGreaterThanOrEqual(1);
    const latest = readLatest(dir)!;
    expect(existsSync(join(dir, latest.path))).toBe(true);
    expect(existsSync(join(dir, latest.point_in_time.path))).toBe(true);
    expect(loadPublished(dir)).not.toBeNull();
  });
});

describe('point-in-time rows are a replacement set', () => {
  it('the next capture replaces the previous one; no older price survives', async () => {
    const dir = tempDataDir();
    await run(dir, withAmazon(golden()));
    await run(dir, later(withAmazon(golden(), 590000, 'amazon-tuesday', '2026-11-30T15:00:00+09:00'), '2026-11-30T16:00:00+09:00'));
    const latest = readLatest(dir)!;
    const text = readFileSync(join(dir, latest.point_in_time.path), 'utf8');
    expect((JSON.parse(text) as { snapshot: Snapshot }).snapshot.observations.map((o) => o.item_subtotal_minor)).toEqual([590000]);
    expect(text).not.toContain('599426');
    expect(readdirSync(dir).filter((f) => f.startsWith('point-in-time-'))).toHaveLength(1);
  });

  it('an offer absent from the next capture disappears', async () => {
    const dir = tempDataDir();
    await run(dir, withAmazon(golden()));
    await run(dir, later(golden(), '2026-11-30T16:00:00+09:00'));
    const latest = readLatest(dir)!;
    const pit = JSON.parse(readFileSync(join(dir, latest.point_in_time.path), 'utf8')) as { snapshot: Snapshot };
    expect(pit.snapshot.observations).toHaveLength(0);
  });

  it('two observations of one point-in-time offer in one capture are refused', async () => {
    const dir = tempDataDir();
    const s = withAmazon(withAmazon(golden()), 590000, 'amazon-dup', '2026-11-29T15:40:00+09:00');
    expect(await rule(run(dir, s))).toContain('pit.offer_not_unique');
  });
});

describe('closed public envelopes and safe diagnostics', () => {
  it('rejects an extra field in latest.json or in the point-in-time wrapper', async () => {
    const dir = tempDataDir();
    await run(dir, withAmazon(golden()));
    const latest = readLatest(dir)!;
    writeFileSync(join(dir, 'latest.json'), JSON.stringify({ ...latest, note: CANARY.notes }));
    expect(() => loadPublished(dir)).toThrow(ValidationError);

    const dir2 = tempDataDir();
    await run(dir2, withAmazon(golden()));
    const l2 = readLatest(dir2)!;
    const pit = JSON.parse(readFileSync(join(dir2, l2.point_in_time.path), 'utf8')) as Record<string, unknown>;
    pit.operator_note = CANARY.notes;
    const text = JSON.stringify(pit, null, 2) + '\n';
    const sha = sha256(text);
    const name = `point-in-time-${sha.slice(0, 12)}.json`;
    writeFileSync(join(dir2, name), text);
    writeFileSync(join(dir2, 'latest.json'), JSON.stringify({ ...l2, point_in_time: { path: name, sha256: sha } }, null, 2) + '\n');
    expect(() => loadPublished(dir2)).toThrow(/envelope\.keys/);
  });

  it('rejects names not derived from the verified bytes', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    const latest = readLatest(dir)!;
    writeFileSync(join(dir, 'latest.json'), JSON.stringify({ ...latest, snapshot_id: '2026-11-29T070000Z-00000000' }));
    expect(() => loadPublished(dir)).toThrow(/envelope\.derived_name/);
  });

  it('a malformed pointer or missing history never leaks paths or input text', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    const latest = readLatest(dir)!;
    rmSync(join(dir, latest.path));
    for (const attempt of [() => loadPublished(dir), () => run(dir, golden())]) {
      try {
        await attempt();
        throw new Error('expected failure');
      } catch (e) {
        expect(e).toBeInstanceOf(ValidationError);
        const text = (e as Error).message + JSON.stringify((e as ValidationError).issues);
        expect(text).not.toContain(dir);
        expect(text).not.toMatch(/[A-Za-z]:\\|\/tmp\//);
      }
    }
    writeFileSync(join(dir, 'latest.json'), `{"snapshot_id": "${CANARY.notes}`);
    try {
      loadPublished(dir);
      throw new Error('expected failure');
    } catch (e) {
      expect(e).toBeInstanceOf(ValidationError);
      expect((e as Error).message).not.toContain(CANARY.notes);
    }
  });
});

describe('load boundary', () => {
  it('rejects a correctly hashed historical file that contains a point-in-time store', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    const latest = readLatest(dir)!;
    const hist = JSON.parse(readFileSync(join(dir, latest.path), 'utf8')) as Snapshot;
    hist.observations[0].store_key = 'amazon_jp';
    hist.observations[0].outbound = { item_id: 'B0F8P4P7B6' };
    const text = JSON.stringify(hist, null, 2) + '\n';
    const sha = sha256(text);
    const id = `${latest.snapshot_id.slice(0, 18)}-${sha.slice(0, 8)}`;
    mkdirSync(join(dir, 'snapshots'), { recursive: true });
    writeFileSync(join(dir, 'snapshots', `${id}.json`), text);
    writeFileSync(join(dir, 'latest.json'), JSON.stringify({ ...latest, snapshot_id: id, path: `snapshots/${id}.json`, sha256: sha }, null, 2) + '\n');
    expect(() => loadPublished(dir)).toThrow(/load\.retention_partition|load\.generation_mismatch/);
  });

  it('rejects halves from different generations', async () => {
    const dir = tempDataDir();
    await run(dir, withAmazon(golden()));
    const first = readLatest(dir)!;
    const firstPit = readFileSync(join(dir, first.point_in_time.path), 'utf8');
    await run(dir, later(withAmazon(golden(), 590000, 'amazon-tuesday', '2026-11-30T15:00:00+09:00'), '2026-11-30T16:00:00+09:00'));
    const second = readLatest(dir)!;
    writeFileSync(join(dir, first.point_in_time.path), firstPit);
    writeFileSync(join(dir, 'latest.json'), JSON.stringify({ ...second, point_in_time: first.point_in_time }, null, 2) + '\n');
    expect(() => loadPublished(dir)).toThrow(/load\.generation_mismatch/);
  });
});

describe('corrections keep their offer identity', () => {
  it('a wrong_sku listing is corrected under the same offer across ingests', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    const s = later(golden(), '2026-11-29T18:00:00+09:00');
    const orig = s.observations[0];
    s.observations.push({ ...orig, observation_id: observationId('sku-fix'), sku_id: 'CT2K64G56C46U5', observed_at: '2026-11-29T17:00:00+09:00' });
    s.retractions = [{ observation_id: orig.observation_id, reason: 'wrong_sku', retracted_at: '2026-11-29T17:30:00+09:00' }];
    expect((await run(dir, s)).status).toBe('written');
    const v = buildView(loadPublished(dir)!.historical, null, contracts);
    expect(v.current.filter((r) => r.obs.offer_key === orig.offer_key).map((r) => r.obs.sku_id)).toEqual(['CT2K64G56C46U5']);
  });

  it('a wrong_price sold comp is corrected under the same sale identity', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    const s = later(golden(), '2026-11-29T18:00:00+09:00');
    const sold = s.observations[1];
    s.observations.push({ ...sold, observation_id: observationId('sold-fix'), item_subtotal_minor: 225000, observed_at: '2026-11-29T17:00:00+09:00' });
    s.retractions = [{ observation_id: sold.observation_id, reason: 'wrong_price', retracted_at: '2026-11-29T17:30:00+09:00' }];
    expect((await run(dir, s)).status).toBe('written');
    const k = kpis(buildView(loadPublished(dir)!.historical, null, contracts), 128);
    expect(k.sold.n).toBe(1);
    expect(k.sold.median).toBe(225000);
  });
});

describe('review round 3 regressions', () => {
  it('LOCK-DIRECTORY-ALIAS: a junction/symlink to the data dir shares the physical lock', async () => {
    const physical = tempDataDir();
    await run(physical, golden());
    const alias = join(mkdtempSync(join(tmpdir(), 'ramarket-alias-')), 'data');
    symlinkSync(physical, alias, process.platform === 'win32' ? 'junction' : 'dir');
    const pointer = readFileSync(join(physical, 'latest.json'), 'utf8');
    const held = await acquireLock(physical);
    try {
      expect(await rule(run(alias, corrected(golden())))).toContain('ingest.locked');
    } finally {
      await held.release();
    }
    expect(readFileSync(join(physical, 'latest.json'), 'utf8')).toBe(pointer);
  });

  it('MISSING-POINTER-ROLLBACK: published history without a pointer fails closed', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    await run(dir, later(golden(), '2026-11-30T16:00:00+09:00'));
    rmSync(join(dir, 'latest.json'));
    expect(await rule(run(dir, golden()))).toContain('ingest.pointer_missing');
  });

  it('MISSING-PIT-CONFLICT: a lost pointer plus a different current capture at the same instant fails closed', async () => {
    const dir = tempDataDir();
    await run(dir, withAmazon(golden()));
    rmSync(join(dir, 'latest.json'));
    expect(await rule(run(dir, withAmazon(golden(), 590000)))).toContain('ingest.pointer_missing');
    expect((await run(dir, withAmazon(golden()))).status).toBe('written'); // identical replay restores the pointer
  });

  it('MISSING-POINTER-ROLLBACK: an interrupted first ingest can be retried', async () => {
    const dir = tempDataDir();
    await expect(run(dir, golden(), { crashBeforePointer: true })).rejects.toThrow(/simulated_crash/);
    expect(existsSync(join(dir, 'latest.json'))).toBe(false);
    expect((await run(dir, golden())).status).toBe('written');
  });

  it('PUBLIC-BYTES-DUPLICATE-MEMBERS: duplicate JSON members in public files are rejected', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    const latest = readLatest(dir)!;
    const text = readFileSync(join(dir, latest.path), 'utf8').replace('"dataset": "fixture",', `"dataset": "${CANARY.notes}",
  "dataset": "fixture",`);
    const sha = sha256(text);
    const id = `${latest.snapshot_id.slice(0, 18)}-${sha.slice(0, 8)}`;
    writeFileSync(join(dir, 'snapshots', `${id}.json`), text);
    const pit = JSON.parse(readFileSync(join(dir, latest.point_in_time.path), 'utf8')) as Record<string, unknown>;
    pit.source_snapshot_id = id;
    const pitText = JSON.stringify(pit, null, 2) + '\n';
    const pitSha = sha256(pitText);
    const pitName = `point-in-time-${pitSha.slice(0, 12)}.json`;
    writeFileSync(join(dir, pitName), pitText);
    writeFileSync(join(dir, 'latest.json'), JSON.stringify({ ...latest, snapshot_id: id, path: `snapshots/${id}.json`, sha256: sha, point_in_time: { path: pitName, sha256: pitSha } }, null, 2) + '\n');
    expect(() => loadPublished(dir)).toThrow(/envelope\.not_canonical/);
  });

  it('PUBLIC-BYTES-DUPLICATE-MEMBERS: a duplicate member in an otherwise loadable pointer is rejected', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    expect(loadPublished(dir)).not.toBeNull(); // control: loads before tampering
    const ptr = readFileSync(join(dir, 'latest.json'), 'utf8').replace('"dataset": "fixture"', `"dataset": "${CANARY.notes}", "dataset": "fixture"`);
    writeFileSync(join(dir, 'latest.json'), ptr);
    let caught: unknown = null;
    try {
      loadPublished(dir);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(ValidationError);
    expect((caught as ValidationError).issues.map((i) => i.rule)).toContain('envelope.not_canonical');
    expect((caught as Error).message + JSON.stringify((caught as ValidationError).issues)).not.toContain(CANARY.notes);
  });

  it('LOAD-CROSS-PARTITION-IDENTITY: a PIT row cannot reuse a historical offer key', async () => {
    const dir = tempDataDir();
    await run(dir, withAmazon(golden()));
    const latest = readLatest(dir)!;
    const pit = JSON.parse(readFileSync(join(dir, latest.point_in_time.path), 'utf8')) as { generated_at: string; source_snapshot_id: string; snapshot: Snapshot };
    pit.snapshot.observations[0].offer_key = golden().observations[0].offer_key;
    const pitText = JSON.stringify(pit, null, 2) + '\n';
    const pitSha = sha256(pitText);
    const pitName = `point-in-time-${pitSha.slice(0, 12)}.json`;
    writeFileSync(join(dir, pitName), pitText);
    writeFileSync(join(dir, 'latest.json'), JSON.stringify({ ...latest, point_in_time: { path: pitName, sha256: pitSha } }, null, 2) + '\n');
    expect(() => loadPublished(dir)).toThrow(/load\.cross_partition_offer/);
  });

  it('INGEST-NOOP-POINTER-DATASET: a replay never reports success over an inconsistent pointer', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    const latest = readLatest(dir)!;
    writeFileSync(join(dir, 'latest.json'), JSON.stringify({ ...latest, dataset: 'production' }, null, 2) + '\n');
    expect(await rule(run(dir, golden()))).toContain('ingest.pointer_inconsistent');
  });

  it('DIAGNOSTIC-BOUNDARY: an unparseable previous history with a matching digest leaks nothing', async () => {
    const dir = tempDataDir();
    await run(dir, golden());
    const latest = readLatest(dir)!;
    const bad = `{"x": "${CANARY.notes}"`;
    const sha = sha256(bad);
    const id = `${latest.snapshot_id.slice(0, 18)}-${sha.slice(0, 8)}`;
    writeFileSync(join(dir, 'snapshots', `${id}.json`), bad);
    writeFileSync(join(dir, 'latest.json'), JSON.stringify({ ...latest, snapshot_id: id, path: `snapshots/${id}.json`, sha256: sha }, null, 2) + '\n');
    try {
      await run(dir, corrected(golden()));
      throw new Error('expected failure');
    } catch (e) {
      expect(e).toBeInstanceOf(ValidationError);
      const text = (e as Error).message + JSON.stringify((e as ValidationError).issues);
      expect(text).not.toContain(CANARY.notes);
      expect(text).not.toContain(dir);
    }
  });
});

describe('I5 retraction propagates to every view', () => {
  it('removes a retracted sold comp from tables, timeline, distribution and KPIs', () => {
    const s = golden();
    const sold = s.observations[1];
    const before = buildView(s, null, contracts);
    expect(kpis(before, 128).sold.n).toBe(1);
    expect(soldTimeline(before.rows).undated).toHaveLength(1);
    s.retractions = [{ observation_id: sold.observation_id, reason: 'not_actually_sold', retracted_at: '2026-11-29T15:59:00+09:00' }];
    const after = buildView(s, null, contracts);
    expect(after.rows.some((r) => r.obs.observation_id === sold.observation_id)).toBe(false);
    expect(after.current.some((r) => r.obs.observation_id === sold.observation_id)).toBe(false);
    expect(kpis(after, 128).sold.n).toBe(0);
    expect(soldTimeline(after.rows).undated).toHaveLength(0);
    expect(after.retractedCount).toBe(1);
  });
});
