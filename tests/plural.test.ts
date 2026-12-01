// English copy agrees with its numbers: "1 offer", never "1 offers".

import { describe, expect, it } from 'vitest';
import { changesLabels } from '../src/i18n/changes.ts';
import { homeLabels } from '../src/i18n/home.ts';
import { insightLabels } from '../src/i18n/insights.ts';
import { fill, pageLabels } from '../src/i18n/pages.ts';

function strings(x: unknown): string[] {
  if (typeof x === 'string') return [x];
  if (x && typeof x === 'object') return Object.values(x).flatMap(strings);
  return [];
}

describe('fill', () => {
  it('inserts values and picks the agreeing form', () => {
    expect(fill('{n} {n:offer|offers}', { n: 1 })).toBe('1 offer');
    expect(fill('{n} {n:offer|offers}', { n: 0 })).toBe('0 offers');
    expect(fill('{n} {n:offer was|offers were}', { n: 3 })).toBe('3 offers were');
    expect(fill('{a} and {b}', { a: 'x' })).toBe('x and ');
  });

  it('the English status line agrees with the in-stock count, not the offer count', () => {
    const t = homeLabels('en').statusLine;
    expect(fill(t, { n: 9, stores: 3, inStock: 1, offers: 4 })).toContain('1 of 4 offers was in stock');
    expect(fill(t, { n: 9, stores: 3, inStock: 2, offers: 4 })).toContain('2 of 4 offers were in stock');
  });

  it('English templates never print a singular count with a plural noun', () => {
    const all = [...strings(insightLabels('en')), ...strings(pageLabels('en')), ...strings(homeLabels('en')), ...strings(changesLabels('en'))];
    const vars = new Proxy({}, { get: () => 1 }) as Record<string, number>;
    for (const t of all) {
      const out = fill(t, vars);
      expect(out, t).not.toMatch(/\b1 (?:\w+ )?(offers|sales|observations|stores|DIMMs|capacities|listings|rows)\b/);
      expect(out, t).not.toMatch(/\b1 \w+ were\b/);
    }
  });
});
