// CURRENT-KPI and BUYABLE-ELIGIBILITY: one predicate, latest state per offer.

import { describe, expect, it } from 'vitest';
import { observationId } from '../src/lib/canonical.ts';
import { classify } from '../src/lib/freshness.ts';
import { buildView, kpis } from '../src/lib/selectors.ts';
import type { Observation } from '../src/lib/types.ts';
import { contracts, golden } from './helpers.ts';

describe('current KPIs use only the latest observation of each offer', () => {
  it('an offer that later went out of stock no longer wins the in-stock minimum', () => {
    const s = golden();
    const first = s.observations[0];
    s.observations.push({ ...first, observation_id: observationId('later-oos'), observed_at: '2026-11-29T15:55:00+09:00', availability: 'out_of_stock' });
    const v = buildView(s, null, contracts);
    expect(kpis(v, 128).lowestRetailInStock).toBeNull();
    expect(v.rows).toHaveLength(4); // history keeps both events
  });

  it('a repeated observation of one offer votes once, with its latest price', () => {
    const s = golden();
    const first = s.observations[0];
    s.observations.push({ ...first, observation_id: observationId('repeat'), observed_at: '2026-11-29T15:50:00+09:00', item_subtotal_minor: 499800 });
    const k = kpis(buildView(s, null, contracts), 128);
    expect(k.retailInStock.n).toBe(1);
    expect(k.lowestRetailInStock?.landedMinor).toBe(499800);
  });
});

describe('badge and KPI agree for every eligibility case', () => {
  const cases: Array<[string, Partial<Observation>, boolean]> = [
    ['in-stock page-verified retail', {}, true],
    ['snippet_only', { evidence_grade: 'snippet_only' }, false],
    ['form factor unverified', { form_factor_verified: false }, false],
    ['preorder', { preorder: true }, false],
    ['out of stock', { availability: 'out_of_stock' }, false],
    ['unknown availability', { availability: 'unknown' }, false],
  ];
  for (const [label, patch, buyable] of cases) {
    it(label, () => {
      const s = golden();
      Object.assign(s.observations[0], patch);
      const v = buildView(s, null, contracts);
      const row = v.rows.find((r) => r.obs.observation_id === s.observations[0].observation_id)!;
      const inKpi = kpis(v, 128).retailInStock.n === 1;
      const badge = classify({ ...row.obs, generated_at: s.generated_at }, Date.parse('2026-11-29T07:30:00Z'));
      expect(inKpi).toBe(buyable);
      expect(badge === 'fresh').toBe(buyable);
    });
  }

  it('C2C rows with unknown or out-of-stock availability never enter the asking median', () => {
    // Control: exact landed cost and in stock -> exactly one asking price.
    const control = golden();
    Object.assign(control.observations[2], { shipping_state: 'included' });
    const cv = buildView(control, null, contracts);
    expect(kpis(cv, 128).c2cAsking.n).toBe(1);
    expect(cv.rows.find((r) => r.obs.store_key === 'yahoo_flea_market')?.segment).toBe('c2c_fixed');
    for (const availability of ['unknown', 'out_of_stock'] as const) {
      const s = golden();
      Object.assign(s.observations[2], { shipping_state: 'included', availability });
      const v = buildView(s, null, contracts);
      expect(v.rows.find((r) => r.obs.store_key === 'yahoo_flea_market')?.segment).not.toBe('c2c_fixed');
      expect(kpis(v, 128).c2cAsking.n).toBe(0);
    }
  });
});

describe('tier summary chunk', () => {
  it('counts in-stock retail offers and keeps a listed-price reference when all are out of stock', async () => {
    const { tierSummary } = await import('../src/lib/selectors.ts');
    const s = golden();
    const v = buildView(s, null, contracts);
    const t = tierSummary(v, 128);
    expect(t.retailOffers).toBe(1);
    expect(t.retailInStock).toBe(1);
    expect(t.lowestInStock?.landedMinor).toBe(517800);
    s.observations[0].availability = 'out_of_stock';
    const oos = tierSummary(buildView(s, null, contracts), 128);
    expect(oos.retailInStock).toBe(0);
    expect(oos.lowestInStock).toBeNull();
    expect(oos.lowestListed?.landedMinor).toBe(517800);
    expect(oos.sold.n).toBe(1);
  });
});

describe('tier card branches (launch review)', () => {
  it('in stock with unknown landed price is not reported as out of stock', async () => {
    const { tierSummary } = await import('../src/lib/selectors.ts');
    const s = golden();
    Object.assign(s.observations[0], { shipping_state: 'unknown' });
    const t = tierSummary(buildView(s, null, contracts), 128);
    expect(t.retailInStock).toBe(1);
    expect(t.lowestInStock).toBeNull();
    expect(t.lowestInStockUnknownLanded?.knownMinor).toBe(517800);
  });
  it('a tier with only sold comps has zero retail offers', async () => {
    const { tierSummary } = await import('../src/lib/selectors.ts');
    const s = golden();
    s.observations = s.observations.filter((o) => o.kind === 'sold_comp');
    const t = tierSummary(buildView(s, null, contracts), 128);
    expect(t.retailOffers).toBe(0);
    expect(t.lowestListed).toBeNull();
    expect(t.sold.n).toBe(1);
  });
  it('prefers an exact out-of-stock price over an unknown-landed subtotal for the listed reference', async () => {
    const { tierSummary } = await import('../src/lib/selectors.ts');
    const s = golden();
    Object.assign(s.observations[0], { shipping_state: 'unknown', availability: 'in_stock', item_subtotal_minor: 100000 });
    s.observations.push({ ...s.observations[0], observation_id: observationId('oos-exact'), offer_key: 'f_cccccccccccccccc', availability: 'out_of_stock', shipping_state: 'included', item_subtotal_minor: 300000 });
    const t = tierSummary(buildView(s, null, contracts), 128);
    expect(t.lowestListed?.landedMinor).toBe(300000);
    expect(t.lowestInStockUnknownLanded?.knownMinor).toBe(100000);
  });
});

describe('unknown retail availability stays in the denominator', () => {
  it('only-unknown and mixed tiers are not reported as all out of stock or as no retail', async () => {
    const { tierSummary } = await import('../src/lib/selectors.ts');
    const only = golden();
    only.observations[0].availability = 'unknown';
    const a = tierSummary(buildView(only, null, contracts), 128);
    expect(a.retailOffers).toBe(1);
    expect(a.retailInStock).toBe(0);
    expect(a.retailOutOfStock).toBe(0);
    const mixed = golden();
    mixed.observations[0].availability = 'unknown';
    mixed.observations.push({ ...mixed.observations[0], observation_id: observationId('mixed-oos'), offer_key: 'f_dddddddddddddddd', availability: 'out_of_stock' });
    const b = tierSummary(buildView(mixed, null, contracts), 128);
    expect(b.retailOffers).toBe(2);
    expect(b.retailOutOfStock).toBe(1);
    expect(b.retailOutOfStock === b.retailOffers).toBe(false);
  });
});
