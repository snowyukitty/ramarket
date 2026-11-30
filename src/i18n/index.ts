import { en } from './en.ts';
import { ja } from './ja.ts';
import { zhHant, type Dict, type DictKey } from './zh-Hant.ts';

export type Locale = 'zh-Hant' | 'ja' | 'en';
export const LOCALES: Locale[] = ['zh-Hant', 'ja', 'en'];

const DICTS: Record<Locale, Dict> = { 'zh-Hant': zhHant, ja, en };

export function t(locale: Locale, key: DictKey, vars: Record<string, string | number> = {}): string {
  return DICTS[locale][key].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}

/** Path prefix for a locale ('' for the default zh-Hant). */
export function prefix(locale: Locale): string {
  return locale === 'zh-Hant' ? '' : `/${locale}`;
}

export function localePath(locale: Locale, path: string): string {
  return `${prefix(locale)}${path}`;
}

export const LOCALE_LABEL: Record<Locale, string> = { 'zh-Hant': '繁體中文', ja: '日本語', en: 'English' };
export const HREFLANG: Record<Locale, string> = { 'zh-Hant': 'zh-Hant', ja: 'ja', en: 'en' };

const JST = 'Asia/Tokyo';

/** Absolute JST time — the no-JS baseline for every observation. */
export function formatJst(iso: string, locale: Locale): string {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: JST,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const stamp = `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
  return locale === 'en' ? `${stamp} JST` : `${stamp}（JST）`;
}

export function formatDateJst(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: JST, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}

export function yen(minor: number): string {
  return `¥${minor.toLocaleString('en-US')}`;
}

export function usd(cents: number): string {
  return `US$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** "（約 23.9 萬）" on zh-Hant pages only. */
export function man(locale: Locale, minor: number): string {
  if (locale !== 'zh-Hant' || minor < 10000) return '';
  return t(locale, 'price.man', { n: (Math.round(minor / 1000) / 10).toFixed(1) });
}

export type { DictKey };

/** One price display rule for every surface: currency-aware, never presents a subtotal as a total. */
export function priceText(row: { obs: { currency: 'JPY' | 'USD' }; landedMinor: number | null; knownMinor: number }): { text: string; exact: boolean } {
  if (row.obs.currency === 'USD') return { text: usd(row.knownMinor), exact: false };
  return row.landedMinor !== null ? { text: yen(row.landedMinor), exact: true } : { text: yen(row.knownMinor), exact: false };
}
