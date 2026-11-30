// Build-time access to the published data set. Fails the build closed when the
// pointer, hashes, schema or policy do not check out.

import { readdirSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { loadContracts, loadPublished, ROOT } from '../lib/load.ts';
import { buildView, type MarketView } from '../lib/selectors.ts';
import type { Contracts } from '../lib/types.ts';

export interface SiteData {
  view: MarketView;
  contracts: Contracts;
  snapshotId: string;
  snapshotPath: string;
  historicalText: string;
  observationCount: number;
  allSnapshots: string[];
}

let cached: SiteData | null = null;

export function dataDir(): string {
  const dir = process.env.RAMARKET_DATA_DIR ?? 'data';
  return isAbsolute(dir) ? dir : join(ROOT, dir);
}

export function siteData(): SiteData {
  if (cached) return cached;
  const contracts = loadContracts();
  const published = loadPublished(dataDir());
  if (!published) {
    throw new Error('No published snapshot: run `npm run ingest` first (or set RAMARKET_DATA_DIR for a preview build).');
  }
  const view = buildView(published.historical, published.pointInTime, contracts);
  cached = {
    view,
    contracts,
    snapshotId: published.latest.snapshot_id,
    snapshotPath: published.latest.path,
    historicalText: published.historicalText,
    observationCount: view.rows.length,
    allSnapshots: readdirSync(join(dataDir(), 'snapshots'))
      .filter((f) => /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{6}Z-[0-9a-f]{8}\.json$/.test(f))
      .sort()
      .reverse()
      .map((f) => `snapshots/${f}`),
  };
  return cached;
}

export const TIERS = [128, 96, 64] as const;
