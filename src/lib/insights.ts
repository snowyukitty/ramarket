// Evidence-derived observations ("insights") and the public watch board.
// Every insight is a deterministic rule over the shared selectors that fill the
// tables, names its comparison population, carries the rows it rests on, and is
// phrased as an observation about the snapshot — never as purchase advice.

import { exactJpy, outboundUrl, tierSummary, type MarketView, type Row } from './selectors.ts';
import type { Contracts } from './types.ts';

export type InsightKind =
  | 'best_value_in_stock'
  | 'cheapest_per_gb_overall'
  | 'retail_above_sold'
  | 'restock_watch'
  | 'two_dimm_ceiling'
  | 'unknown_costs';

export type Tone = 'positive' | 'caution' | 'watch' | 'info';

export interface Insight {
  id: string;
  kind: InsightKind;
  tone: Tone;
  /** Capacity tier in GB, or null for cross-tier insights. */
  gb: number | null;
  /** Numbers the sentence template uses (minor units, counts, basis points). */
  values: Record<string, number | string>;
  /** The observations this insight rests on (both sides of a comparison). */
  rows: Row[];
  /** Reference ids backing a technical (non-price) insight. */
  refs: string[];
  /** Site path holding the aggregate evidence (e.g. the sold section of a tier). */
  evidencePath?: string;
}

const TONE_ORDER: Record<Tone, number> = { caution: 0, watch: 1, positive: 2, info: 3 };

/** Exact price-per-GB comparison without rounding: a/A < b/B  <=>  a*B < b*A. */
export function cheaperPerGb(a: Row, b: Row): boolean {
  const pa = a.landedMinor as number;
  const pb = b.landedMinor as number;
  const l = pa * b.sku.kit_gb;
  const r = pb * a.sku.kit_gb;
  return l < r || (l === r && a.obs.observation_id < b.obs.observation_id);
}

const uniqueSkuRows = (rows: Row[]) => {
  const seen = new Set<string>();
  return rows.filter((r) => (seen.has(r.sku.sku_id) ? false : (seen.add(r.sku.sku_id), true)));
};

export function deriveInsights(view: MarketView, contracts: Contracts, tiers: readonly number[]): Insight[] {
  const out: Insight[] = [];
  for (const gb of tiers) {
    if (!view.rows.some((r) => r.sku.kit_gb === gb)) continue;
    const s = tierSummary(view, gb);
    // Same row the capacity card and KPIs use (shared selector).
    const best = s.lowestInStock;
    const unknownInStock = view.current.filter((r) => r.sku.kit_gb === gb && r.segment === 'retail_in_stock' && r.landedMinor === null && r.obs.currency === 'JPY');
    if (best) {
      out.push({
        id: `best-${gb}`,
        kind: 'best_value_in_stock',
        tone: 'positive',
        gb,
        values: { price: best.landedMinor as number, perGb: Math.round(best.perGbHundredths / 100), sku: best.sku.sku_id, store: best.store.store_key, n: s.retailInStock, excluded: unknownInStock.length },
        rows: [best],
        refs: [],
      });
    }
    const soldRows = exactJpy(view.rows.filter((r) => r.sku.kit_gb === gb && r.segment === 'sold_comp'));
    // Retail in stock vs confirmed sales of the same capacity: needs >= 3 sales.
    if (best && s.sold.n >= 3 && s.sold.median !== null && s.sold.max !== null) {
      const retail = best.landedMinor as number;
      // An in-stock offer with unknown costs whose known subtotal is not above the
      // highest sale could undercut it, so the comparison would not be supported.
      const undercut = unknownInStock.some((r) => r.knownMinor <= (s.sold.max as number));
      if (retail > s.sold.max && !undercut) {
        out.push({
          id: `above-sold-${gb}`,
          kind: 'retail_above_sold',
          tone: 'caution',
          gb,
          values: {
            retail,
            soldMax: s.sold.max,
            soldMedian: s.sold.median,
            n: s.sold.n,
            premiumBp: Math.round(((retail - s.sold.median) * 10000) / s.sold.median),
          },
          rows: [best, ...uniqueSkuRows(soldRows)],
          refs: [],
          evidencePath: `/sold/#sold-${gb}`,
        });
      }
    }
    // Out-of-stock retail below a reference: exact totals counted; subtotals reported separately.
    const ref = s.sold.n >= 3 && s.sold.median !== null ? s.sold.median : best ? (best.landedMinor as number) : null;
    if (ref !== null) {
      const oos = view.current.filter((r) => r.sku.kit_gb === gb && r.segment === 'retail_out_of_stock' && r.obs.currency === 'JPY');
      const exact = exactJpy(oos).filter((r) => (r.landedMinor as number) < ref).sort((a, b) => (a.landedMinor as number) - (b.landedMinor as number));
      const pending = oos.filter((r) => r.landedMinor === null && r.knownMinor < ref);
      if (exact.length || pending.length) {
        out.push({
          id: `restock-${gb}`,
          kind: 'restock_watch',
          tone: 'watch',
          gb,
          values: {
            count: exact.length,
            pending: pending.length,
            lowest: exact[0] ? (exact[0].landedMinor as number) : '—',
            reference: ref,
            basis: s.sold.n >= 3 ? 'sold_median' : 'in_stock',
          },
          rows: [...exact, ...pending].slice(0, 3),
          refs: [],
          evidencePath: '/watch/#restock',
        });
      }
    }
    const unknown = view.current.filter((r) => r.sku.kit_gb === gb && r.landedMinor === null && r.obs.currency === 'JPY' && r.obs.kind === 'listing');
    if (unknown.length) {
      out.push({ id: `unknown-${gb}`, kind: 'unknown_costs', tone: 'info', gb, values: { count: unknown.length }, rows: uniqueSkuRows(unknown), refs: [] });
    }
  }
  // Cross-tier ranking, population stated: in-stock retail with exact landed price.
  const pool = exactJpy(view.current.filter((r) => r.segment === 'retail_in_stock' && tiers.includes(r.sku.kit_gb)));
  const excluded = view.current.filter((r) => r.segment === 'retail_in_stock' && r.landedMinor === null).length;
  const tiersInPool = new Set(pool.map((r) => r.sku.kit_gb));
  if (pool.length && tiersInPool.size >= 2) {
    const winner = pool.reduce((a, b) => (cheaperPerGb(a, b) ? a : b));
    out.push({
      id: 'cheapest-per-gb',
      kind: 'cheapest_per_gb_overall',
      tone: 'positive',
      gb: null,
      values: { perGb: Math.round(winner.perGbHundredths / 100), gb: winner.sku.kit_gb, sku: winner.sku.sku_id, n: pool.length, tiers: tiersInPool.size, excluded },
      rows: [winner],
      refs: [],
    });
  }
  // Platform fact for one named CPU, only when its first-party reference is verified.
  const amd = contracts.references.references.find((r) => r.ref_id === 'ref_amd_ryzen_9_9950x' && r.status === 'verified');
  if (amd && view.rows.some((r) => r.sku.kit_gb === 128)) {
    out.push({ id: 'two-dimm-ceiling', kind: 'two_dimm_ceiling', tone: 'info', gb: 128, values: { cpu: 'Ryzen 9 9950X', twoDimm: 5600, fourDimm: 3600 }, rows: [], refs: [amd.ref_id], evidencePath: '/guide/am5-2dimm-vs-4dimm/' });
  }
  return out.sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone] || (a.gb ?? 0) - (b.gb ?? 0) || a.id.localeCompare(b.id));
}

// --- watch board ---------------------------------------------------------------

export type CellState = 'in_stock' | 'out_of_stock' | 'unknown' | 'ended' | 'sold' | 'none';

export interface CoverageCell {
  /** State of the single latest listing observation (or 'sold' when only sales exist). */
  state: CellState;
  /** The one row that state, price and date all come from. */
  row: Row | null;
  /** Confirmed sales recorded for this SKU at this store (history). */
  soldCount: number;
}

export interface Coverage {
  skus: string[];
  stores: string[];
  cells: Record<string, Record<string, CoverageCell>>;
}

const latestFirst = (a: Row, b: Row) => {
  const ta = Date.parse(a.obs.observed_at);
  const tb = Date.parse(b.obs.observed_at);
  return ta === tb ? (a.obs.observation_id < b.obs.observation_id ? 1 : -1) : tb - ta;
};

/** SKU x store matrix: each cell is one latest listing observation plus a sales count. */
export function coverage(view: MarketView): Coverage {
  const skus = [...new Set(view.rows.map((r) => r.sku.sku_id))].sort((a, b) => {
    const ka = view.rows.find((r) => r.sku.sku_id === a)!.sku.kit_gb;
    const kb = view.rows.find((r) => r.sku.sku_id === b)!.sku.kit_gb;
    return kb - ka || a.localeCompare(b);
  });
  const stores = [...new Set(view.rows.map((r) => r.obs.store_key))].sort();
  const cells: Coverage['cells'] = {};
  for (const sku of skus) {
    const rowCells: Record<string, CoverageCell> = {};
    for (const store of stores) {
      const sold = view.rows.filter((r) => r.sku.sku_id === sku && r.obs.store_key === store && r.segment === 'sold_comp');
      const listings = view.current.filter((r) => r.sku.sku_id === sku && r.obs.store_key === store && r.obs.kind === 'listing').sort(latestFirst);
      // A listing that has ended is no longer something to watch: prefer any live
      // one, then the store's sales, and say "ended" only when nothing else is left.
      const live = listings.filter((r) => r.obs.availability !== 'ended');
      const latest = live[0] ?? null;
      let state: CellState = 'none';
      let row: Row | null = latest;
      if (latest) state = latest.obs.availability === 'in_stock' ? 'in_stock' : latest.obs.availability === 'out_of_stock' ? 'out_of_stock' : 'unknown';
      else if (sold.length) { state = 'sold'; row = [...sold].sort(latestFirst)[0] ?? null; }
      else if (listings.length) { state = 'ended'; row = listings[0] ?? null; }
      rowCells[store] = { state, row, soldCount: sold.length };
    }
    cells[sku] = rowCells;
  }
  return { skus, stores, cells };
}

export interface RestockItem {
  row: Row;
  url: string | null;
}

/**
 * Out-of-stock JPY retail offers grouped by capacity: exact landed totals
 * ranked by price per GB, then offers whose total is still unconfirmed.
 */
export function restockList(view: MarketView): Array<{ gb: number; exact: RestockItem[]; pending: RestockItem[] }> {
  const oos = view.current.filter((r) => r.segment === 'retail_out_of_stock' && r.obs.currency === 'JPY');
  const tiers = [...new Set(oos.map((r) => r.sku.kit_gb))].sort((a, b) => b - a);
  const item = (row: Row): RestockItem => ({ row, url: outboundUrl(row) });
  return tiers.map((gb) => {
    const rows = oos.filter((r) => r.sku.kit_gb === gb);
    return {
      gb,
      exact: exactJpy(rows).sort((a, b) => (cheaperPerGb(a, b) ? -1 : 1)).map(item),
      pending: rows.filter((r) => r.landedMinor === null).sort((a, b) => a.knownMinor - b.knownMinor).map(item),
    };
  });
}
