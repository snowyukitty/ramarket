// Movement compares an offer's two latest observations, never across offers.

import { describe, expect, it } from 'vitest';
import { observationId } from '../src/lib/canonical.ts';
import { changes, movements, movementSummary } from '../src/lib/movement.ts';
import { buildView } from '../src/lib/selectors.ts';
import type { Observation, Snapshot } from '../src/lib/types.ts';
import { contracts, golden } from './helpers.ts';

let seq = 0;
/** A later observation of the ark offer (golden row 0). */
function again(s: Snapshot, patch: Partial<Observation>): Snapshot {
  seq += 1;
  s.observations.push({ ...(s.observations[0] as Observation), observation_id: observationId(`m-${seq}`), ...patch });
  return s;
}
const view = (s: Snapshot) => buildView(s, null, contracts);
const LATER = '2026-12-01T15:30:00+09:00';

describe('movement', () => {
  it('a single observation per offer has no movement', () => {
    expect(movements(view(golden()))).toEqual([]);
    expect(movementSummary(view(golden())).reobserved).toBe(0);
  });

  it('reports an exact landed price drop between the two latest observations', () => {
    const s = again(golden(), { observed_at: LATER, item_subtotal_minor: 497800 });
    const [m] = changes(view(s));
    expect(m?.deltaMinor).toBe(-20000);
    expect(m?.exact).toBe(true);
    expect(m?.stock).toBeNull();
    expect(m?.previous.obs.observed_at).toBe('2026-11-29T15:30:00+09:00');
  });

  it('names a sell-out and a restock, and ranks the restock first', () => {
    const s = again(golden(), { observed_at: LATER, availability: 'out_of_stock' });
    expect(changes(view(s))[0]?.stock).toBe('sold_out');
    again(s, { observed_at: '2026-12-02T10:00:00+09:00', availability: 'in_stock', item_subtotal_minor: 600000 });
    const [m] = changes(view(s));
    expect(m?.stock).toBe('restocked');
    expect(m?.previous.obs.availability).toBe('out_of_stock');
  });

  it('an ended listing is reported as ended, without a price comparison', () => {
    const s = again(golden(), { observed_at: LATER, availability: 'ended' });
    const [m] = changes(view(s));
    expect(m?.stock).toBe('ended');
    expect(m?.deltaMinor).toBeNull();
    expect(movementSummary(view(s)).ended).toBe(1);
  });

  it('a duplicate at the latest instant does not hide the change from the day before', () => {
    const s = again(golden(), { observed_at: LATER, item_subtotal_minor: 497800 });
    again(s, { observed_at: LATER, item_subtotal_minor: 497800 });
    const [m] = changes(view(s));
    expect(m?.deltaMinor).toBe(-20000);
    expect(m?.previous.obs.observed_at).toBe('2026-11-29T15:30:00+09:00');
  });

  it('does not compare prices across different purchase quantities', () => {
    const s = again(golden(), { observed_at: LATER, purchase_qty: 2 });
    expect(movements(view(s))[0]?.deltaMinor).toBeNull();
  });

  it('does not compare a known subtotal against an exact total', () => {
    const s = again(golden(), { observed_at: LATER, shipping_state: 'unknown', item_subtotal_minor: 400000 });
    const [m] = movements(view(s));
    expect(m?.deltaMinor).toBeNull();
    expect(changes(view(s))).toEqual([]);
  });

  it('an unchanged re-observation counts as re-observed, not changed', () => {
    const s = again(golden(), { observed_at: LATER });
    expect(movementSummary(view(s))).toMatchObject({ reobserved: 1, changed: 0 });
  });

  it('retracting the newer observation removes the movement', () => {
    const s = again(golden(), { observed_at: LATER, item_subtotal_minor: 497800 });
    const id = (s.observations.at(-1) as Observation).observation_id;
    s.retractions.push({ observation_id: id, reason: 'wrong_price', retracted_at: '2026-12-01T16:00:00+09:00' } as Snapshot['retractions'][number]);
    expect(changes(view(s))).toEqual([]);
  });

  it('point-in-time and sold rows never move', () => {
    const s = golden();
    const sold = s.observations[1] as Observation;
    s.observations.push({ ...sold, observation_id: observationId('m-sold'), observed_at: LATER, item_subtotal_minor: 1 });
    expect(movements(view(s))).toEqual([]);
    const pit = again(golden(), { observed_at: LATER, item_subtotal_minor: 1 });
    expect(movements(buildView(golden(), pit, contracts)).filter((m) => m.current.pointInTime)).toEqual([]);
  });
});
