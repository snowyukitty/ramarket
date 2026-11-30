import type { Locale } from '../index.ts';
import { guides as en } from './en.ts';
import { guides as ja } from './ja.ts';
import type { GuidePack, GuideSlug } from './types.ts';
import { guides as zh } from './zh-Hant.ts';

export type { GuidePack, GuideSlug } from './types.ts';

const PACKS: Record<Locale, GuidePack> = { 'zh-Hant': zh, ja, en };
export const guidePack = (locale: Locale): GuidePack => PACKS[locale];

/** Index order: the most common costly mistake first. */
export const GUIDE_SLUGS: readonly GuideSlug[] = ['udimm-vs-sodimm', 'am5-2dimm-vs-4dimm', 'jedec-vs-expo'];

export const AMD_9950X_URL = 'https://www.amd.com/ja/products/processors/desktops/ryzen/9000-series/amd-ryzen-9-9950x.html';
export const AMD_CHECKED = '2026-11-30';
