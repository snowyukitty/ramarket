// Insights are deterministic rules over the shared selectors.

import { describe, expect, it } from 'vitest';
import { observationId } from '../src/lib/canonical.ts';
import { coverage, deriveInsights, restockList } from '../src/lib/insights.ts';
import { buildView } from '../src/lib/selectors.ts';
import type { Observation, Snapshot } from '../src/lib/types.ts';
import { contracts, golden } from './helpers.ts';

function withSold(s: Snapshot, prices: number[]): Snapshot {
  const sold = s.observations[1] as Observation;
  prices.forEach((p, i) => s.observations.push({ ...sold, observation_id: observationId(`sold-${i}`), offer_key: `f_${String(i).padStart(16, 'e')}`, item_subtotal_minor: p }));
  return s;
}

const kinds = (s: Snapshot) => deriveInsights(buildView(s, null, contracts), contracts, [128, 96, 64]).map((i) => i.kind);

describe('insights', () => {
  it('names the best in-stock value with its evidence row', () => {
    const ins = deriveInsights(buildView(golden(), null, contracts), contracts, [128]);
    const best = ins.find((i) => i.kind === 'best_value_in_stock');
    expect(best?.values.price).toBe(517800);
    expect(best?.rows).toHaveLength(1);
  });

  it('flags retail above every confirmed sale only with at least three sales', () => {
    expect(kinds(golden())).not.toContain('retail_above_sold');
    expect(kinds(withSold(golden(), [250000, 210000]))).toContain('retail_above_sold');
  });

  it('does not flag when retail is within the sold range', () => {
    expect(kinds(withSold(golden(), [600000, 210000]))).not.toContain('retail_above_sold');
  });

  it('lists out-of-stock retail below the reference as a restock watch', () => {
    const s = withSold(golden(), [250000, 260000]);
    s.observations.push({ ...(s.observations[0] as Observation), observation_id: observationId('oos-cheap'), offer_key: 'f_ffffffffffffffff', availability: 'out_of_stock', item_subtotal_minor: 238800 });
    const w = deriveInsights(buildView(s, null, contracts), contracts, [128]).find((i) => i.kind === 'restock_watch');
    expect(w?.values.lowest).toBe(238800);
    expect(w?.values.basis).toBe('sold_median');
  });

  it('reports unknown costs instead of hiding them', () => {
    expect(kinds(golden())).toContain('unknown_costs');
  });

  it('cites the verified AMD reference for the two-DIMM ceiling', () => {
    const ins = deriveInsights(buildView(golden(), null, contracts), contracts, [128]).find((i) => i.kind === 'two_dimm_ceiling');
    expect(ins?.refs).toEqual(['ref_amd_ryzen_9_9950x']);
  });

  it('orders cautions and watches before positives and info', () => {
    const s = withSold(golden(), [250000, 210000]);
    const tones = deriveInsights(buildView(s, null, contracts), contracts, [128]).map((i) => i.tone);
    expect(tones.indexOf('caution')).toBeLessThan(tones.indexOf('positive'));
  });
});

describe('watch board', () => {
  it('builds a SKU x store matrix of latest states', () => {
    const c = coverage(buildView(golden(), null, contracts));
    expect(c.cells['CP2K64G56C46U5']?.['ark']?.state).toBe('in_stock');
    expect(c.cells['CT2K64G56C46U5']?.['mercari']?.state).toBe('sold');
    expect(c.cells['CP2K64G56C46U5']?.['mercari']?.state).toBe('none');
  });

  it('restock list contains only out-of-stock retail and never C2C links', () => {
    const s = golden();
    (s.observations[0] as Observation).availability = 'out_of_stock';
    const list = restockList(buildView(s, null, contracts));
    expect(list).toHaveLength(1);
    expect(list[0]?.url).toBe('https://www.ark-pc.co.jp/i/11650071/');
  });
});
