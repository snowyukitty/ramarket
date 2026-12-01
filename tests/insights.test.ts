// Insights are deterministic rules over the shared selectors.

import { describe, expect, it } from 'vitest';
import { observationId } from '../src/lib/canonical.ts';
import { cheaperPerGb, coverage, deriveInsights, restockList } from '../src/lib/insights.ts';
import { buildView, tierSummary } from '../src/lib/selectors.ts';
import type { Observation, Snapshot } from '../src/lib/types.ts';
import { contracts, golden } from './helpers.ts';

let seq = 0;
function add(s: Snapshot, base: number, patch: Partial<Observation>): Snapshot {
  seq += 1;
  s.observations.push({ ...(s.observations[base] as Observation), observation_id: observationId(`t-${seq}`), offer_key: `f_${seq.toString(16).padStart(16, '0')}`, ...patch });
  return s;
}
const withSold = (s: Snapshot, prices: number[]) => (prices.forEach((p) => add(s, 1, { item_subtotal_minor: p })), s);
const insights = (s: Snapshot, tiers = [128, 96, 64]) => deriveInsights(buildView(s, null, contracts), contracts, tiers);
const kinds = (s: Snapshot) => insights(s).map((i) => i.kind);

describe('insights', () => {
  it('best in-stock value is the same row as the shared tier summary', () => {
    const s = golden();
    const v = buildView(s, null, contracts);
    const best = deriveInsights(v, contracts, [128]).find((i) => i.kind === 'best_value_in_stock');
    expect(best?.rows[0]).toBe(tierSummary(v, 128).lowestInStock);
  });

  it('selector parity at a one-yen difference that rounds to the same per-GB value', () => {
    const s = golden();
    (s.observations[0] as Observation).item_subtotal_minor = 128003;
    add(s, 0, { item_subtotal_minor: 128002 });
    const best = insights(s, [128]).find((i) => i.kind === 'best_value_in_stock');
    expect(best?.values.price).toBe(128002);
  });

  it('flags retail above every sale only with three sales, and not when equal to the max', () => {
    expect(kinds(golden())).not.toContain('retail_above_sold');
    expect(kinds(withSold(golden(), [250000, 210000]))).toContain('retail_above_sold');
    expect(kinds(withSold(golden(), [517800, 210000]))).not.toContain('retail_above_sold');
  });

  it('no sales comparison when an in-stock offer with unknown costs could undercut the highest sale', () => {
    const s = withSold(golden(), [250000, 210000]);
    add(s, 0, { item_subtotal_minor: 200000, shipping_state: 'unknown' });
    expect(kinds(s)).not.toContain('retail_above_sold');
    const best = insights(s, [128]).find((i) => i.kind === 'best_value_in_stock');
    expect(best?.values.excluded).toBe(1);
  });

  it('matrix picks the latest listing by parsed time across offsets', () => {
    const s = golden();
    (s.observations[0] as Observation).observed_at = '2026-11-29T17:00:00+09:00';
    (s.observations[0] as Observation).availability = 'out_of_stock';
    add(s, 0, { availability: 'in_stock', observed_at: '2026-11-29T08:45:00Z', item_subtotal_minor: 509800 });
    s.generated_at = '2026-11-29T18:00:00+09:00';
    const cell = coverage(buildView(s, null, contracts)).cells['CP2K64G56C46U5']?.['ark'];
    expect(cell?.state).toBe('in_stock');
    expect(cell?.row?.knownMinor).toBe(509800);
  });

  it('sales comparison cites both sides and the sales section', () => {
    const i = insights(withSold(golden(), [250000, 210000])).find((x) => x.kind === 'retail_above_sold');
    expect(i?.rows.map((r) => r.sku.sku_id)).toEqual(['CP2K64G56C46U5', 'CT2K64G56C46U5']);
    expect(i?.evidencePath).toBe('/sold/#sold-128');
  });

  it('restock watch counts exact totals only and reports unconfirmed totals separately', () => {
    const s = withSold(golden(), [250000, 260000]);
    add(s, 0, { availability: 'out_of_stock', item_subtotal_minor: 238800 });
    add(s, 0, { availability: 'out_of_stock', item_subtotal_minor: 200000, shipping_state: 'unknown' });
    const w = insights(s, [128]).find((i) => i.kind === 'restock_watch');
    expect(w?.values.count).toBe(1);
    expect(w?.values.pending).toBe(1);
    expect(w?.values.lowest).toBe(238800);
  });

  it('cross-capacity ranking compares exact in-stock prices only and states the population', () => {
    const s = golden();
    add(s, 0, { sku_id: 'CP2K32G56C46U5', item_subtotal_minor: 120000 });
    add(s, 0, { sku_id: 'CP2K48G56C46U5', item_subtotal_minor: 100000, availability: 'out_of_stock' });
    add(s, 0, { sku_id: 'CP2K48G56C46U5', item_subtotal_minor: 90000, shipping_state: 'unknown' });
    const c = insights(s).find((i) => i.kind === 'cheapest_per_gb_overall');
    expect(c?.values.gb).toBe(64);
    expect(c?.values.n).toBe(2);
    expect(c?.values.excluded).toBe(1);
  });

  it('exact per-GB comparison does not round', () => {
    const v = buildView(add(golden(), 0, { item_subtotal_minor: 517801 }), null, contracts);
    const [a, b] = v.rows.filter((r) => r.segment === 'retail_in_stock');
    expect(cheaperPerGb(a!, b!)).toBe((a!.landedMinor as number) < (b!.landedMinor as number));
  });

  it('two-DIMM card names its CPU and disappears without a verified reference', () => {
    const i = insights(golden()).find((x) => x.kind === 'two_dimm_ceiling');
    expect(i?.values.cpu).toBe('Ryzen 9 9950X');
    const c = structuredClone(contracts);
    c.references.references.find((r) => r.ref_id === 'ref_amd_ryzen_9_9950x')!.status = 'pending_verification';
    expect(deriveInsights(buildView(golden(), null, c), c, [128]).some((x) => x.kind === 'two_dimm_ceiling')).toBe(false);
  });

  it('reports unknown costs instead of hiding them', () => {
    expect(kinds(golden())).toContain('unknown_costs');
  });

  it('orders cautions and watches before positives and info', () => {
    const tones = insights(withSold(golden(), [250000, 210000]), [128]).map((i) => i.tone);
    expect(tones.indexOf('caution')).toBeLessThan(tones.indexOf('positive'));
  });
});

describe('watch board', () => {
  it('each cell takes state, price and date from one latest listing row; sales counted separately', () => {
    const s = golden();
    add(s, 0, { availability: 'unknown', item_subtotal_minor: 400000, observed_at: '2026-11-29T15:20:00+09:00', offer_key: 'f_9999999999999999' });
    const cell = coverage(buildView(s, null, contracts)).cells['CP2K64G56C46U5']?.['ark'];
    expect(cell?.state).toBe('in_stock');
    expect(cell?.row?.knownMinor).toBe(517800);
    const sold = coverage(buildView(golden(), null, contracts)).cells['CT2K64G56C46U5']?.['mercari'];
    expect(sold?.state).toBe('sold');
    expect(sold?.soldCount).toBe(1);
  });

  it('a later ended listing does not hide a live one in the same cell', () => {
    const s = golden();
    add(s, 2, { offer_key: 'f_00000000000000e1', observed_at: '2026-11-29T16:00:00+09:00', availability: 'ended' });
    const cell = coverage(buildView(s, null, contracts)).cells['KF556C40BBK2-128']?.['yahoo_flea_market'];
    expect(cell?.state).toBe('in_stock');
    expect(cell?.row?.knownMinor).toBe(265000);
  });

  it('a cell whose listings all ended shows its sales, or "ended" when it has none', () => {
    const s = golden();
    (s.observations[2] as Observation).availability = 'ended';
    const flea = coverage(buildView(s, null, contracts)).cells['KF556C40BBK2-128']?.['yahoo_flea_market'];
    expect(flea?.state).toBe('ended');
    add(s, 1, { store_key: 'yahoo_flea_market', sku_id: 'KF556C40BBK2-128', item_subtotal_minor: 240000 });
    expect(coverage(buildView(s, null, contracts)).cells['KF556C40BBK2-128']?.['yahoo_flea_market']?.state).toBe('sold');
  });

  it('restock list groups by capacity, ranks exact totals and separates unconfirmed ones', () => {
    const s = golden();
    (s.observations[0] as Observation).availability = 'out_of_stock';
    add(s, 0, { availability: 'out_of_stock', shipping_state: 'unknown', item_subtotal_minor: 300000 });
    const list = restockList(buildView(s, null, contracts));
    expect(list).toHaveLength(1);
    expect(list[0]?.exact.map((x) => x.url)).toEqual(['https://www.ark-pc.co.jp/i/11650071/']);
    expect(list[0]?.pending).toHaveLength(1);
  });
});

describe('headline tense and comparison basis (copy)', async () => {
  const { insightLabels } = await import('../src/i18n/insights.ts');
  for (const loc of ['zh-Hant', 'ja', 'en'] as const) {
    const L = insightLabels(loc);
    it(`${loc}: availability-bearing headlines are dated to the observation`, () => {
      const when = loc === 'en' ? /when observed/ : loc === 'ja' ? /観測時/ : /觀測時/;
      for (const h of [L.head.best_value_in_stock, L.head.cheapest_per_gb_overall, L.head.retail_above_sold, L.head.restock_watch, L.restockPendingHead]) {
        expect(h).toMatch(when);
      }
      expect(L.basis.in_stock).toMatch(when);
    });
  }
});

