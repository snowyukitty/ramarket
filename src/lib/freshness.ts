// Client-side freshness classification. The no-JS HTML is always neutral and
// past-tense; this only ever *adds* a fresh badge inside the 24 h window, and
// switches to expired styling at exactly 24 h.

import { isBuyableFixed, type EligibilityFacts } from './eligibility.ts';

export const FRESH_WINDOW_MS = 24 * 60 * 60 * 1000;

export type Freshness = 'fresh' | 'neutral' | 'expired' | 'skew';

export interface FreshnessFacts extends EligibilityFacts {
  observed_at: string;
  generated_at: string;
}

export function classify(f: FreshnessFacts, nowMs: number): Freshness {
  const observed = Date.parse(f.observed_at);
  const generated = Date.parse(f.generated_at);
  if (!Number.isFinite(observed) || !Number.isFinite(generated) || !Number.isFinite(nowMs)) return 'skew';
  // An untrusted client clock never produces "just now".
  if (nowMs < observed || nowMs < generated) return 'skew';
  if (nowMs - observed >= FRESH_WINDOW_MS) return 'expired';
  return isBuyableFixed(f) ? 'fresh' : 'neutral';
}

/** Whole hours since observation, for "3 小時前觀測" (fresh state only). */
export function ageHours(observedAt: string, nowMs: number): number {
  return Math.floor((nowMs - Date.parse(observedAt)) / 3_600_000);
}
