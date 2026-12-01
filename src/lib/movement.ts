// Movement: what changed for one offer between its two latest observations.
// Only historical (append-only) offers have a past; point-in-time stores are
// replacement sets and sold comps are one-off events, so neither can "move".

import type { MarketView, Row } from './selectors.ts';

export type StockChange = 'restocked' | 'sold_out' | 'ended' | null;

export interface Move {
  current: Row;
  previous: Row;
  stock: StockChange;
  /**
   * Current minus previous cash, in minor units. Exact landed totals when both
   * observations have one; otherwise the known amounts, but only when both rows
   * carry the same unknown cost states (so the gap is not a shipping artefact).
   * Null when the two prices are not comparable.
   */
  deltaMinor: number | null;
  /** True when deltaMinor compares exact landed totals. */
  exact: boolean;
}

function stockOf(r: Row): 'in' | 'out' | 'ended' | 'unknown' {
  const a = r.obs.availability;
  return a === 'in_stock' ? 'in' : a === 'out_of_stock' ? 'out' : a === 'ended' ? 'ended' : 'unknown';
}

function sameCostBasis(a: Row, b: Row): boolean {
  const o = a.obs;
  const p = b.obs;
  return (
    o.currency === p.currency &&
    o.tax_included === p.tax_included &&
    o.shipping_state === p.shipping_state &&
    o.mandatory_fee_state === p.mandatory_fee_state &&
    o.purchase_qty === p.purchase_qty
  );
}

const time = (r: Row) => Date.parse(r.obs.observed_at);
const order = (a: Row, b: Row) => time(a) - time(b) || a.obs.observation_id.localeCompare(b.obs.observation_id);

export function compareRows(previous: Row, current: Row): Move {
  const before = stockOf(previous);
  const now = stockOf(current);
  const stock: StockChange =
    before === 'out' && now === 'in' ? 'restocked' : before === 'in' && now === 'out' ? 'sold_out' : now === 'ended' && before !== 'ended' ? 'ended' : null;
  let deltaMinor: number | null = null;
  let exact = false;
  if (now !== 'ended' && previous.obs.currency === current.obs.currency && previous.obs.purchase_qty === current.obs.purchase_qty) {
    if (previous.landedMinor !== null && current.landedMinor !== null) {
      deltaMinor = current.landedMinor - previous.landedMinor;
      exact = true;
    } else if (sameCostBasis(previous, current)) {
      deltaMinor = current.knownMinor - previous.knownMinor;
    }
  }
  return { current, previous, stock, deltaMinor, exact };
}

/** Every historical, non-sold offer observed at least twice, at its latest step. */
export function movements(view: MarketView): Move[] {
  const byOffer = new Map<string, Row[]>();
  for (const r of view.rows) {
    if (r.pointInTime || r.segment === 'sold_comp') continue;
    const list = byOffer.get(r.obs.offer_key) ?? [];
    list.push(r);
    byOffer.set(r.obs.offer_key, list);
  }
  const out: Move[] = [];
  for (const list of byOffer.values()) {
    if (list.length < 2) continue;
    list.sort(order);
    const current = list[list.length - 1] as Row;
    // The previous observation is the latest one strictly earlier in time, so a
    // duplicate at the same instant cannot hide a real change from the day before.
    const previous = list.findLast((r) => time(r) < time(current));
    if (!previous) continue;
    out.push(compareRows(previous, current));
  }
  return out;
}

/** Moves worth reporting: a stock change or a price change. Restocks first, then by size. */
export function changes(view: MarketView): Move[] {
  const rank = (m: Move) => (m.stock === 'restocked' ? 0 : m.stock === 'sold_out' ? 1 : m.stock === 'ended' ? 2 : 3);
  return movements(view)
    .filter((m) => m.stock !== null || (m.deltaMinor !== null && m.deltaMinor !== 0))
    .sort((a, b) => rank(a) - rank(b) || Math.abs(b.deltaMinor ?? 0) - Math.abs(a.deltaMinor ?? 0) || a.current.obs.offer_key.localeCompare(b.current.obs.offer_key));
}

/** How many tracked offers were re-observed, and how many of those stayed the same. */
export function movementSummary(view: MarketView) {
  const all = movements(view);
  const moved = changes(view);
  return {
    reobserved: all.length,
    changed: moved.length,
    restocked: moved.filter((m) => m.stock === 'restocked').length,
    soldOut: moved.filter((m) => m.stock === 'sold_out').length,
    ended: moved.filter((m) => m.stock === 'ended').length,
    cheaper: moved.filter((m) => (m.deltaMinor ?? 0) < 0).length,
    dearer: moved.filter((m) => (m.deltaMinor ?? 0) > 0).length,
  };
}
