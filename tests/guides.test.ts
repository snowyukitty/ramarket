// The ja/en guide summaries are translations of the zh-Hant pack: same
// structure, same figure label keys, and every spec number carried over.

import { describe, expect, it } from 'vitest';
import { GUIDE_SLUGS, guidePack } from '../src/i18n/guides/index.ts';

const zh = guidePack('zh-Hant');
const shape = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(shape) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shape(x)])) : typeof v;
// Spec tokens that must survive translation verbatim.
const SPEC = /\b(?:DDR5-\d{4}|CL\d{2}|\d{3}\.\d{1,2} mm|\d+(?:\.\d+)? V|[24]x[12]R|\d×\d{2} GB|CT2K64G56C46U5|9950X)\b/g;
const specs = (s: string) => [...s.matchAll(SPEC)].map((m) => m[0]).sort();

describe('guide packs', () => {
  for (const loc of ['ja', 'en'] as const) {
    const L = guidePack(loc);
    it(`${loc}: same structure as zh-Hant`, () => {
      expect(shape(L)).toEqual(shape(zh));
    });
    it(`${loc}: keeps {date} and every spec token`, () => {
      expect(L.checkedOn).toContain('{date}');
      for (const slug of GUIDE_SLUGS) {
        const a = zh.items[slug];
        const b = L.items[slug];
        const all = (x: typeof a) => [x.lede, x.figure.caption, x.figure.aria, ...Object.values(x.figure.labels), ...x.points].join(' \n ');
        expect(specs(all(b)), slug).toEqual(specs(all(a)));
      }
    });
  }
});
