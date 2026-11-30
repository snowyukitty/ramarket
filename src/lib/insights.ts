// Evidence-derived observations ("insights") and the public watch board.
// Every insight is a deterministic rule over the same selectors that fill the
// tables, carries the rows it rests on and its sample size, and is phrased as
// an observation about the snapshot — never as personal purchase advice.

import { outboundUrl, tierSummary, type MarketView, type Row } from './selectors.ts';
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
  /** The observations this insight rests on. */
  rows: Row[];
  /** Reference ids backing a technical (non-price) insight. */
  refs: string[];
}

const TONE_ORDER: Record<Tone, number> = { caution: 0, watch: 1, positive: 2, info: 3 };

const perGb = (r: Row) => Math.round(r.perGbHundredths / 100);

/** Lowest exact landed price per GB among in-stock retail offers (current state). */
function bestValue(view: MarketView, gb: number | null): Row | null {
  const rows = view.current.filter(
    (r) => r.segment === 'retail_in_stock' && r.landedMinor !== null && r.obs.currency === 'JPY' && (gb === null || r.sku.kit_gb === gb),
  );
  return rows.length ? rows.reduce((a, b) => (a.perGbHundredths <= b.perGbHundredths ? a : b)) : null;
}

export function deriveInsights(view: MarketView, contracts: Contracts, tiers: readonly number[]): Insight[] {
  const out: Insight[] = [];
  for (const gb of tiers) {
    if (!view.rows.some((r) => r.sku.kit_gb === gb)) continue;
    const s = tierSummary(view, gb);
    const best = bestValue(view, gb);
    if (best) {
      out.push({
        id: `best-${gb}`,
        kind: 'best_value_in_stock',
        tone: 'positive',
        gb,
        values: { price: best.landedMinor as number, perGb: perGb(best), sku: best.sku.sku_id, store: best.store.store_key, n: s.retailInStock },
        rows: [best],
        refs: [],
      });
    }
    // Retail in stock vs confirmed sales: needs at least three sales to say anything.
    if (best && s.sold.n >= 3 && s.sold.median !== null && s.sold.max !== null) {
      const retail = best.landedMinor as number;
      const premiumBp = Math.round(((retail - s.sold.median) * 10000) / s.sold.median);
      if (retail > s.sold.max) {
        out.push({
          id: `above-sold-${gb}`,
          kind: 'retail_above_sold',
          tone: 'caution',
          gb,
          values: { retail, soldMax: s.sold.max, soldMedian: s.sold.median, n: s.sold.n, premiumBp },
          rows: [best],
          refs: [],
        });
      }
    }
    // Out-of-stock retail listed below the sold median: worth watching for restock.
    const ref = s.sold.n >= 3 && s.sold.median !== null ? s.sold.median : best ? (best.landedMinor as number) : null;
    if (ref !== null) {
      const watch = view.current
        .filter((r) => r.sku.kit_gb === gb && r.segment === 'retail_out_of_stock' && r.obs.currency === 'JPY')
        .filter((r) => (r.landedMinor ?? r.knownMinor) < ref)
        .sort((a, b) => (a.landedMinor ?? a.knownMinor) - (b.landedMinor ?? b.knownMinor));
      if (watch.length) {
        const first = watch[0] as Row;
        out.push({
          id: `restock-${gb}`,
          kind: 'restock_watch',
          tone: 'watch',
          gb,
          values: { count: watch.length, lowest: first.landedMinor ?? first.knownMinor, reference: ref, basis: s.sold.n >= 3 ? 'sold_median' : 'in_stock' },
          rows: watch.slice(0, 3),
          refs: [],
        });
      }
    }
    const unknown = view.current.filter((r) => r.sku.kit_gb === gb && r.landedMinor === null && r.obs.currency === 'JPY' && r.obs.kind === 'listing');
    if (unknown.length) {
      out.push({ id: `unknown-${gb}`, kind: 'unknown_costs', tone: 'info', gb, values: { count: unknown.length }, rows: unknown, refs: [] });
    }
  }
  // Cross-tier: the cheapest capacity per GB among in-stock offers.
  const overall = bestValue(view, null);
  const tiersWithStock = new Set(view.current.filter((r) => r.segment === 'retail_in_stock' && r.landedMinor !== null).map((r) => r.sku.kit_gb));
  if (overall && tiersWithStock.size >= 2) {
    out.push({
      id: 'cheapest-per-gb',
      kind: 'cheapest_per_gb_overall',
      tone: 'positive',
      gb: null,
      values: { perGb: perGb(overall), gb: overall.sku.kit_gb, sku: overall.sku.sku_id },
      rows: [overall],
      refs: [],
    });
  }
  // Platform fact, only when its first-party reference is verified.
  const amd = contracts.references.references.find((r) => r.ref_id === 'ref_amd_ryzen_9_9950x' && r.status === 'verified');
  if (amd && view.rows.some((r) => r.sku.kit_gb === 128)) {
    out.push({ id: 'two-dimm-ceiling', kind: 'two_dimm_ceiling', tone: 'info', gb: 128, values: { twoDimm: 5600, fourDimm: 3600 }, rows: [], refs: [amd.ref_id] });
  }
  return out.sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone] || (a.gb ?? 0) - (b.gb ?? 0) || a.id.localeCompare(b.id));
}

// --- watch board ---------------------------------------------------------------

export type CellState = 'in_stock' | 'out_of_stock' | 'unknown' | 'sold' | 'none';

export interface CoverageCell {
  state: CellState;
  row: Row | null;
  count: number;
}

export interface Coverage {
  skus: string[];
  stores: string[];
  cells: Record<string, Record<string, CoverageCell>>;
}

/** SKU x store matrix of the latest observed state (sold comps counted separately). */
export function coverage(view: MarketView): Coverage {
  const skus = [...new Set(view.rows.map((r) => r.sku.sku_id))].sort((a, b) => {
    const ra = view.rows.find((r) => r.sku.sku_id === a)!;
    const rb = view.rows.find((r) => r.sku.sku_id === b)!;
    return rb.sku.kit_gb - ra.sku.kit_gb || a.localeCompare(b);
  });
  const stores = [...new Set(view.rows.map((r) => r.obs.store_key))].sort();
  const cells: Coverage['cells'] = {};
  for (const sku of skus) {
    cells[sku] = {};
    for (const store of stores) {
      const sold = view.rows.filter((r) => r.sku.sku_id === sku && r.obs.store_key === store && r.segment === 'sold_comp');
      const live = view.current.filter((r) => r.sku.sku_id === sku && r.obs.store_key === store && r.obs.kind === 'listing');
      let state: CellState = 'none';
      let row: Row | null = null;
      if (live.some((r) => r.obs.availability === 'in_stock')) {
        state = 'in_stock';
        row = live.filter((r) => r.obs.availability === 'in_stock').reduce((a, b) => (a.knownMinor <= b.knownMinor ? a : b));
      } else if (live.some((r) => r.obs.availability === 'out_of_stock')) {
        state = 'out_of_stock';
        row = live.reduce((a, b) => (a.knownMinor <= b.knownMinor ? a : b));
      } else if (live.length) {
        state = 'unknown';
        row = live[0] ?? null;
      } else if (sold.length) {
        state = 'sold';
        row = sold[0] ?? null;
      }
      (cells[sku] as Record<string, CoverageCell>)[store] = { state, row, count: live.length + sold.length };
    }
  }
  return { skus, stores, cells };
}

/** Retail offers observed out of stock, cheapest first, with their store link when allowed. */
export function restockList(view: MarketView): Array<{ row: Row; url: string | null }> {
  return view.current
    .filter((r) => r.segment === 'retail_out_of_stock' && r.obs.currency === 'JPY')
    .sort((a, b) => a.sku.kit_gb - b.sku.kit_gb || a.perGbHundredths - b.perGbHundredths)
    .map((row) => ({ row, url: outboundUrl(row) }));
}
