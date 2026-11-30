// M4 calculator arithmetic vectors (frozen formulas from the design spec).

import { describe, expect, it } from 'vitest';
import {
  CalcError,
  formatHundredths,
  landedTotal,
  upgrade,
  usdCentsToJpyHundredths,
  type CostInput,
  type ResaleInput,
} from '../src/lib/money.ts';

const off: ResaleInput = { enabled: false, priceMinor: null, feeBp: null, sellerShippingMinor: null };
const cost = (subtotal: number, shipping: number | null, extra: Partial<CostInput> = {}): CostInput => ({
  subtotalMinor: subtotal,
  qty: 1,
  shippingState: shipping === null ? 'unknown' : shipping === 0 ? 'included' : 'known_extra',
  shippingMinor: shipping === null || shipping === 0 ? null : shipping,
  shippingScope: shipping ? 'per_order' : null,
  ...extra,
});
const fmt = (h: number | null | 'n/a') => (typeof h === 'number' ? formatHundredths(h) : h);

describe('calculator vectors', () => {
  it('2x64, 128000 + 0, resale off', () => {
    const r = upgrade({ cost: cost(128000, 0), resale: off, targetGb: 128, existingGb: 64 });
    expect(r.landed).toBe(128000);
    expect(r.net).toBe(128000);
    expect(fmt(r.perTargetGbHundredths)).toBe('1000.00');
  });

  it('2x48, 95000 + 1000, resale 20000 / 10% / 800', () => {
    const r = upgrade({
      cost: cost(95000, 1000),
      resale: { enabled: true, priceMinor: 20000, feeBp: 1000, sellerShippingMinor: 800 },
      targetGb: 96,
      existingGb: 64,
    });
    expect(r.resale).toBe(17200);
    expect(r.net).toBe(78800);
    expect(fmt(r.perTargetGbHundredths)).toBe('820.83');
  });

  it('4x32, 120000 + 0, resale 19999 / 10% / 800 (fee floors)', () => {
    const r = upgrade({
      cost: cost(120000, 0),
      resale: { enabled: true, priceMinor: 19999, feeBp: 1000, sellerShippingMinor: 800 },
      targetGb: 128,
      existingGb: 64,
    });
    expect(r.resale).toBe(17200);
    expect(r.net).toBe(102800);
    expect(fmt(r.perTargetGbHundredths)).toBe('803.13');
  });

  it('2x48 derived from single: per_order once, per_item twice', () => {
    const perOrder = upgrade({ cost: cost(47000, 900, { qty: 2 }), resale: off, targetGb: 96, existingGb: 0 });
    expect(perOrder.landed).toBe(94900);
    expect(fmt(perOrder.perTargetGbHundredths)).toBe('988.54');
    const perItem = landedTotal(cost(47000, 900, { qty: 2, shippingScope: 'per_item' }));
    expect(perItem).toBe(95800);
  });

  it('unknown shipping leaves L, N and per-GB empty', () => {
    const r = upgrade({ cost: cost(128000, null), resale: off, targetGb: 128, existingGb: 64 });
    expect(r.landed).toBeNull();
    expect(r.net).toBeNull();
    expect(r.perTargetGbHundredths).toBeNull();
  });

  it('included shipping plus an extra amount is contradictory', () => {
    expect(landedTotal(cost(128000, 0))).toBe(128000);
    expect(() => landedTotal({ ...cost(128000, 0), shippingMinor: 500 })).toThrow(CalcError);
  });

  it('conditional benefits never change N (they are not inputs)', () => {
    const r = upgrade({
      cost: cost(95000, 1000),
      resale: { enabled: true, priceMinor: 20000, feeBp: 1000, sellerShippingMinor: 800 },
      targetGb: 96,
      existingGb: 64,
    });
    expect(r.net).toBe(78800);
  });

  it('resale enabled with unknown seller shipping -> R, N unknown; off restores N', () => {
    const on = upgrade({
      cost: cost(120000, 0),
      resale: { enabled: true, priceMinor: 19999, feeBp: 1000, sellerShippingMinor: null },
      targetGb: 128,
      existingGb: 64,
    });
    expect(on.landed).toBe(120000);
    expect(on.resale).toBeNull();
    expect(on.net).toBeNull();
    const offR = upgrade({ cost: cost(120000, 0), resale: off, targetGb: 128, existingGb: 64 });
    expect(offR.net).toBe(120000);
  });

  it('custom 64 GB vs existing 64 GB: per target GB set, incremental is n/a', () => {
    const r = upgrade({ cost: cost(64000, 0), resale: off, targetGb: 64, existingGb: 64 });
    expect(fmt(r.perTargetGbHundredths)).toBe('1000.00');
    expect(r.perAddedGbHundredths).toBe('n/a');
  });

  it('USD 19999 cents at 150 JPY/USD is a 29998.50 JPY reference, never an exact landed total', () => {
    expect(formatHundredths(usdCentsToJpyHundredths(19999, 150000))).toBe('29998.50');
    expect(landedTotal({ ...cost(19999, 0), taxIncluded: false })).toBeNull();
  });

  it('FX conversion is exact at the schema upper bound (half-up boundary)', () => {
    // 99,999,999,501 x 999,999 / 1000 = 99,999,899,501,000.499 -> rounds down
    expect(usdCentsToJpyHundredths(99_999_999_501, 999_999)).toBe(99_999_899_501_000);
    expect(usdCentsToJpyHundredths(1, 1500)).toBe(2); // 1.5 -> 2 (half up)
  });

  it('known extra shipping of zero is invalid (free shipping is "included")', () => {
    expect(() => landedTotal({ ...cost(1000, 0), shippingState: 'known_extra', shippingMinor: 0, shippingScope: 'per_order' })).toThrow(CalcError);
  });

  it('boundary negatives are rejected; resale above cost keeps a negative N', () => {
    expect(() => landedTotal(cost(-1, 0))).toThrow(CalcError);
    expect(() => landedTotal(cost(1.5, 0))).toThrow(CalcError);
    expect(() => upgrade({ cost: cost(1000, 0), resale: off, targetGb: 0, existingGb: 0 })).toThrow(CalcError);
    expect(() =>
      upgrade({ cost: cost(1000, 0), resale: { enabled: true, priceMinor: 100, feeBp: 10001, sellerShippingMinor: 0 }, targetGb: 64, existingGb: 0 }),
    ).toThrow(CalcError);
    const neg = upgrade({
      cost: cost(10000, 0),
      resale: { enabled: true, priceMinor: 20000, feeBp: 0, sellerShippingMinor: 0 },
      targetGb: 64,
      existingGb: 32,
    });
    expect(neg.net).toBe(-10000);
    expect(fmt(neg.perTargetGbHundredths)).toBe('-156.25');
  });
});
