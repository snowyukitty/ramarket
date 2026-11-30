// Closed validators for the two public envelopes around snapshots: the
// latest.json pointer and the point-in-time wrapper. Both ingest and the build
// loader use these, and every name is re-derived from verified bytes.

import { utcStamp } from './canonical.ts';
import type { LatestPointer, Snapshot } from './types.ts';
import { ValidationError } from './validate.ts';

export interface LatestFile extends LatestPointer {
  dataset: Snapshot['dataset'];
  point_in_time: { path: string; sha256: string };
}

export interface PointInTimeFile {
  generated_at: string;
  source_snapshot_id: string;
  snapshot: Snapshot;
}

const bad = (path: string, rule: string): never => {
  throw new ValidationError([{ path, rule }]);
};

const SHA = /^[0-9a-f]{64}$/;
const SNAP_ID = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{6}Z-[0-9a-f]{8}$/;
const TS = /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{3})?Z$/;

function exactKeys(v: unknown, keys: string[], path: string): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return bad(path, 'envelope.shape');
  const rec = v as Record<string, unknown>;
  const have = Object.keys(rec).sort();
  const want = [...keys].sort();
  if (have.length !== want.length || have.some((k, i) => k !== want[i])) bad(path, 'envelope.keys');
  return rec;
}

export function snapshotIdFor(generatedAt: string, sha: string): string {
  return `${utcStamp(generatedAt)}-${sha.slice(0, 8)}`;
}

export function pitNameFor(sha: string): string {
  return `point-in-time-${sha.slice(0, 12)}.json`;
}

/** Parse and validate latest.json text. Never echoes input on failure. */
export function parseLatest(text: string): LatestFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return bad('latest', 'envelope.json');
  }
  const r = exactKeys(raw, ['snapshot_id', 'generated_at', 'path', 'sha256', 'dataset', 'point_in_time'], 'latest');
  const pit = exactKeys(r.point_in_time, ['path', 'sha256'], 'latest.point_in_time');
  if (typeof r.snapshot_id !== 'string' || !SNAP_ID.test(r.snapshot_id)) bad('latest.snapshot_id', 'envelope.shape');
  if (typeof r.generated_at !== 'string' || !TS.test(r.generated_at)) bad('latest.generated_at', 'envelope.shape');
  if (typeof r.sha256 !== 'string' || !SHA.test(r.sha256)) bad('latest.sha256', 'envelope.shape');
  if (r.dataset !== 'production' && r.dataset !== 'fixture') bad('latest.dataset', 'envelope.shape');
  if (typeof pit.sha256 !== 'string' || !SHA.test(pit.sha256)) bad('latest.point_in_time.sha256', 'envelope.shape');
  const latest = r as unknown as LatestFile;
  if (latest.snapshot_id !== snapshotIdFor(latest.generated_at, latest.sha256)) bad('latest.snapshot_id', 'envelope.derived_name');
  if (latest.path !== `snapshots/${latest.snapshot_id}.json`) bad('latest.path', 'envelope.derived_name');
  if (latest.point_in_time.path !== pitNameFor(latest.point_in_time.sha256)) bad('latest.point_in_time.path', 'envelope.derived_name');
  return latest;
}

/** Parse and validate a point-in-time wrapper; the inner snapshot is validated by the caller. */
export function parsePointInTime(text: string): PointInTimeFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return bad('point_in_time', 'envelope.json');
  }
  const r = exactKeys(raw, ['generated_at', 'source_snapshot_id', 'snapshot'], 'point_in_time');
  if (typeof r.generated_at !== 'string' || !TS.test(r.generated_at)) bad('point_in_time.generated_at', 'envelope.shape');
  if (typeof r.source_snapshot_id !== 'string' || !SNAP_ID.test(r.source_snapshot_id)) bad('point_in_time.source_snapshot_id', 'envelope.shape');
  return r as unknown as PointInTimeFile;
}
