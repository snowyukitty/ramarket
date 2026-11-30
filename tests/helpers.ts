import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadContracts, loadSchema, ROOT } from '../src/lib/load.ts';
import type { Snapshot } from '../src/lib/types.ts';

export const schema = loadSchema();
export const contracts = loadContracts();

export function golden(): Snapshot {
  return JSON.parse(readFileSync(join(ROOT, 'fixtures', 'golden.staged.json'), 'utf8')) as Snapshot;
}

export function tempDataDir(): string {
  return mkdtempSync(join(tmpdir(), 'ramarket-ingest-'));
}

/** Synthetic canaries: unique strings that must never appear in output or errors. */
export const CANARY = {
  notes: 'CANARY-NOTES-7f3a9c',
  threshold: 'CANARY-THRESHOLD-250000',
  hold: 'CANARY-HARDWARE-HOLD-e1',
  receipt: 'CANARY-ORDER-503-1234567-89',
  seller: 'canary_seller_handle_42',
  title: 'CANARY 美品 CP2K64G56C46U5 早い者勝ち',
};
