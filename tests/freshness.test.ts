// M4 fake-clock freshness spec.

import { describe, expect, it } from 'vitest';
import { classify, type FreshnessFacts } from '../src/lib/freshness.ts';

const base: FreshnessFacts = {
  observed_at: '2026-11-29T00:00:00Z',
  generated_at: '2026-11-29T00:00:00Z',
  kind: 'listing',
  listing_type: 'fixed_price',
  price_basis: 'asking',
  availability: 'in_stock',
  evidence_grade: 'page_verified',
  form_factor_verified: true,
  preorder: false,
};
const at = (iso: string) => Date.parse(iso);

describe('24 h boundary', () => {
  it('fresh at 23h59m and at 23:59:59.999', () => {
    expect(classify(base, at('2026-11-29T23:59:00Z'))).toBe('fresh');
    expect(classify(base, at('2026-11-29T23:59:59.999Z'))).toBe('fresh');
  });
  it('expired at exactly 24h00m', () => {
    expect(classify(base, at('2026-11-30T00:00:00Z'))).toBe('expired');
  });
  it('+09:00 timestamps behave identically', () => {
    const jst = { ...base, observed_at: '2026-11-29T09:00:00+09:00', generated_at: '2026-11-29T09:00:00+09:00' };
    expect(classify(jst, at('2026-11-29T23:59:59.999Z'))).toBe('fresh');
    expect(classify(jst, at('2026-11-30T00:00:00Z'))).toBe('expired');
  });
});

describe('clock skew', () => {
  it('now before observed_at -> skew, never "just now"', () => {
    expect(classify(base, at('2026-11-28T23:59:00Z'))).toBe('skew');
  });
  it('now before generated_at -> skew', () => {
    expect(classify({ ...base, generated_at: '2026-11-29T06:00:00Z' }, at('2026-11-29T05:00:00Z'))).toBe('skew');
  });
});

describe('a new generated_at never refreshes an old observation', () => {
  it('stays expired', () => {
    expect(classify({ ...base, generated_at: '2026-11-30T12:00:00Z' }, at('2026-11-30T12:30:00Z'))).toBe('expired');
  });
});

describe('never buyable styling for non-actionable rows inside the window', () => {
  const now = at('2026-11-29T01:00:00Z');
  const cases: Array<[string, Partial<FreshnessFacts>]> = [
    ['ended', { availability: 'ended' }],
    ['out_of_stock', { availability: 'out_of_stock' }],
    ['unknown', { availability: 'unknown' }],
    ['snippet_only', { evidence_grade: 'snippet_only' }],
    ['unverified form factor', { form_factor_verified: false }],
    ['sold comp', { kind: 'sold_comp', availability: 'ended', price_basis: 'final_sale' }],
    ['preorder', { preorder: true }],
    ['live auction bid', { listing_type: 'auction', price_basis: 'current_bid' }],
  ];
  for (const [label, patch] of cases) {
    it(label, () => {
      expect(classify({ ...base, ...patch }, now)).toBe('neutral');
    });
  }
});
