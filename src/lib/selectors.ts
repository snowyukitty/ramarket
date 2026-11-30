// The one shared selector module. Every page, chart and KPI reads through
// here so retractions, segment rules and sample counts cannot diverge.

import { ACTIONABLE_GRADES, isBuyableFixed } from './eligibility.ts';
import { landedTotal, perGbHundredths } from './money.ts';
import type { Contracts, Observation, Sku, Snapshot, StorePolicy } from './types.ts';

export type Segment =
  | 'sold_comp'
  | 'retail_in_stock'
  | 'retail_out_of_stock'
  | 'c2c_fixed'
  | 'auction_bid'
  | 'preorder'
  | 'us_benchmark'
  | 'unverified_form_factor'
  | 'other';

export interface Row {
  obs: Observation;
  store: StorePolicy;
  sku: Sku;
  segment: Segment;
  /** Exact landed cash (minor units), null when tax/shipping/fees are unknown. */
  landedMinor: number | null;
  /** Known cash so far: subtotal x qty (+ known shipping/fees). Always set. */
  knownMinor: number;
  /** Landed (or known, flagged by landedMinor === null) per GB, hundredths of a minor unit. */
  perGbHundredths: number;
  pointInTime: boolean;
}

export interface MarketView {
  generatedAt: string;
  dataset: Snapshot['dataset'];
  /** Every effective (unretracted) observation: the historical record. */
  rows: Row[];
  /** Latest observation per offer: the only input to "current" KPIs and lanes. */
  current: Row[];
  retractedCount: number;
}

/** Latest observation per offer_key (ties broken by observation_id). */
export function latestPerOffer(rows: Row[]): Row[] {
  const best = new Map<string, Row>();
  for (const r of rows) {
    const prev = best.get(r.obs.offer_key);
    const t = Date.parse(r.obs.observed_at);
    if (!prev) best.set(r.obs.offer_key, r);
    else {
      const pt = Date.parse(prev.obs.observed_at);
      if (t > pt || (t === pt && r.obs.observation_id > prev.obs.observation_id)) best.set(r.obs.offer_key, r);
    }
  }
  return [...best.values()].sort((a, b) => a.obs.observation_id.localeCompare(b.obs.observation_id));
}

/** Retractions first: a retracted row never reaches any table, chart or KPI. */
export function effectiveObservations(s: Snapshot): Observation[] {
  const retracted = new Set(s.retractions.map((r) => r.observation_id));
  return s.observations.filter((o) => !retracted.has(o.observation_id));
}

/**
 * Lane for one observation. Buyable lanes go through isBuyableFixed, the same
 * predicate the client badge uses; everything else is a dated non-buyable lane.
 */
export function segmentOf(o: Observation, store: StorePolicy): Segment {
  if (!o.form_factor_verified) return 'unverified_form_factor';
  if (o.kind === 'sold_comp') return 'sold_comp';
  if (o.preorder) return 'preorder';
  if (store.country !== 'JP') return 'us_benchmark';
  if (o.price_basis === 'current_bid') return o.availability === 'in_stock' && ACTIONABLE_GRADES.has(o.evidence_grade) ? 'auction_bid' : 'other';
  if (store.channel === 'c2c' || store.channel === 'auction') return isBuyableFixed(o) ? 'c2c_fixed' : 'other';
  if (isBuyableFixed(o)) return 'retail_in_stock';
  if (o.availability === 'out_of_stock') return 'retail_out_of_stock';
  return 'other';
}

function knownCash(o: Observation): number {
  let total = o.item_subtotal_minor * o.purchase_qty;
  if (o.shipping_state === 'known_extra' && o.shipping_minor !== null) {
    total += o.shipping_scope === 'per_item' ? o.shipping_minor * o.purchase_qty : o.shipping_minor;
  }
  if (o.mandatory_fee_state === 'known_extra' && o.mandatory_fee_minor !== null) total += o.mandatory_fee_minor;
  return total;
}

export function buildView(historical: Snapshot, pointInTime: Snapshot | null, contracts: Contracts): MarketView {
  const stores = new Map(contracts.sources.stores.map((s) => [s.store_key, s]));
  const skus = new Map(contracts.catalog.skus.map((s) => [s.sku_id, s]));
  const rows: Row[] = [];
  const add = (snap: Snapshot, pit: boolean) => {
    for (const o of effectiveObservations(snap)) {
      const store = stores.get(o.store_key);
      const sku = skus.get(o.sku_id);
      if (!store || !sku) continue; // validated upstream; defensive only
      const landed = landedTotal({
        subtotalMinor: o.item_subtotal_minor,
        qty: o.purchase_qty,
        shippingState: o.shipping_state,
        shippingMinor: o.shipping_minor,
        shippingScope: o.shipping_scope,
        feeState: o.mandatory_fee_state,
        feeMinor: o.mandatory_fee_minor,
        taxIncluded: o.currency === 'JPY' ? o.tax_included : false,
      });
      const known = knownCash(o);
      rows.push({
        obs: o,
        store,
        sku,
        segment: segmentOf(o, store),
        landedMinor: landed,
        knownMinor: known,
        perGbHundredths: perGbHundredths(landed ?? known, sku.kit_gb) as number,
        pointInTime: pit,
      });
    }
  };
  add(historical, false);
  if (pointInTime) add(pointInTime, true);
  rows.sort((a, b) => a.obs.observation_id.localeCompare(b.obs.observation_id));
  const retractedCount =
    historical.retractions.length + (pointInTime ? pointInTime.retractions.length : 0);
  return { generatedAt: historical.generated_at, dataset: historical.dataset, rows, current: latestPerOffer(rows), retractedCount };
}

export function byTierRows(rows: Row[], kitGb: number): Row[] {
  return rows.filter((r) => r.sku.kit_gb === kitGb);
}

export interface Stat {
  n: number;
  min: number | null;
  median: number | null;
  max: number | null;
}

/** Median of integers; even n averages the middle pair and floors to an integer minor unit. */
export function stat(values: number[]): Stat {
  if (values.length === 0) return { n: 0, min: null, median: null, max: null };
  const v = [...values].sort((a, b) => a - b);
  const at = (i: number): number => v[i] as number;
  const mid = Math.floor(v.length / 2);
  const median = v.length % 2 ? at(mid) : Math.floor((at(mid - 1) + at(mid)) / 2);
  return { n: v.length, min: at(0), median, max: at(v.length - 1) };
}

/** JPY rows whose exact landed price is known — the only input to price KPIs. */
export function exactJpy(rows: Row[]): Row[] {
  return rows.filter((r) => r.obs.currency === 'JPY' && r.landedMinor !== null);
}

export function kpis(view: MarketView, kitGb: number) {
  // Sold comps are historical events (each is its own offer); asking prices
  // come only from each offer's latest observation.
  const sold = exactJpy(byTierRows(view.rows, kitGb).filter((r) => r.segment === 'sold_comp'));
  const current = byTierRows(view.current, kitGb);
  const retailIn = exactJpy(current.filter((r) => r.segment === 'retail_in_stock'));
  const c2c = exactJpy(current.filter((r) => r.segment === 'c2c_fixed'));
  return {
    sold: stat(sold.map((r) => r.landedMinor as number)),
    retailInStock: stat(retailIn.map((r) => r.landedMinor as number)),
    c2cAsking: stat(c2c.map((r) => r.landedMinor as number)),
    lowestRetailInStock: retailIn.length
      ? retailIn.reduce((a, b) => ((a.landedMinor as number) < (b.landedMinor as number) || ((a.landedMinor as number) === (b.landedMinor as number) && a.obs.observation_id < b.obs.observation_id) ? a : b))
      : null,
  };
}

/** Spread of the cheapest in-stock retail price over the sold-comp median, in basis points. */
export function spreadBp(view: MarketView, kitGb: number): number | null {
  const k = kpis(view, kitGb);
  if (!k.lowestRetailInStock || k.sold.median === null) return null;
  const retail = k.lowestRetailInStock.landedMinor as number;
  return Math.round(((retail - k.sold.median) * 10000) / k.sold.median);
}

/** Dated sold comps for the timeline; undated ones go to the distribution strip only. */
export function soldTimeline(rows: Row[]): { dated: Row[]; undated: Row[] } {
  const sold = rows.filter((r) => r.segment === 'sold_comp' && !r.pointInTime);
  return {
    dated: sold.filter((r) => r.obs.ended_at !== null).sort((a, b) => Date.parse(a.obs.ended_at as string) - Date.parse(b.obs.ended_at as string)),
    undated: sold.filter((r) => r.obs.ended_at === null),
  };
}

export function outboundUrl(row: Row): string | null {
  const o = row.store.outbound;
  if (!row.obs.outbound || o.mode !== 'item_route' || o.route_status !== 'verified' || !o.template || !o.item_id_pattern) return null;
  if (!new RegExp(o.item_id_pattern).test(row.obs.outbound.item_id)) return null;
  return o.template.replace('{item_id}', row.obs.outbound.item_id);
}

export interface TierSummary {
  gb: number;
  /** Retail offers in their latest observed state (JP, form factor verified, asking price). */
  retailOffers: number;
  retailInStock: number;
  /** Retail offers explicitly observed out of stock. */
  retailOutOfStock: number;
  lowestInStock: Row | null;
  /** In stock when observed but landed price unknown: cheapest known subtotal. */
  lowestInStockUnknownLanded: Row | null;
  /** Cheapest retail asking price regardless of stock — a reference when everything is sold out. */
  lowestListed: Row | null;
  sold: Stat;
  c2cAsking: Stat;
  /** C2C asking rows left out of the median because shipping/tax is unknown. */
  c2cUnknownLanded: number;
  observedAt: string | null;
}

/** One summary chunk per capacity tier: the numbers a reader needs before any chart. */
export function tierSummary(view: MarketView, gb: number): TierSummary {
  const current = byTierRows(view.current, gb);
  // Every Japanese retail listing in its latest state, whatever its availability,
  // so unknown stock stays in the denominator instead of vanishing.
  const retail = current.filter(
    (r) =>
      r.obs.kind === 'listing' &&
      (r.store.channel === 'retail' || r.store.channel === 'marketplace') &&
      r.store.country === 'JP' &&
      r.obs.form_factor_verified &&
      !r.obs.preorder &&
      r.obs.price_basis === 'asking',
  );
  const cheapest = (rows: Row[]) => (rows.length ? rows.reduce((a, b) => ((a.landedMinor ?? a.knownMinor) <= (b.landedMinor ?? b.knownMinor) ? a : b)) : null);
  // Exact landed prices first; known subtotals only when no exact price exists.
  const jpyRetail = retail.filter((r) => r.obs.currency === 'JPY');
  const lowestListed = cheapest(exactJpy(retail)) ?? cheapest(jpyRetail);
  const lowestInStockUnknownLanded = cheapest(jpyRetail.filter((r) => r.segment === 'retail_in_stock' && r.landedMinor === null));
  const k = kpis(view, gb);
  const tierRows = byTierRows(view.rows, gb);
  const latest = tierRows.reduce<string | null>((m, r) => (m === null || r.obs.observed_at > m ? r.obs.observed_at : m), null);
  return {
    gb,
    retailOffers: retail.length,
    retailInStock: retail.filter((r) => r.segment === 'retail_in_stock').length,
    retailOutOfStock: retail.filter((r) => r.obs.availability === 'out_of_stock').length,
    lowestInStock: k.lowestRetailInStock,
    lowestInStockUnknownLanded,
    lowestListed,
    sold: k.sold,
    c2cAsking: k.c2cAsking,
    c2cUnknownLanded: current.filter((r) => r.segment === 'c2c_fixed' && r.landedMinor === null).length,
    observedAt: latest,
  };
}
