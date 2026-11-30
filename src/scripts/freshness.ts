// Visitor-side freshness. Reads facts from data-* attributes rendered at build
// time; never fetches anything. Without this script the page stays neutral.

import { ageHours, classify, type FreshnessFacts } from '../lib/freshness.ts';

function apply(): void {
  const root = document.documentElement;
  const badgeTpl = root.dataset.freshBadge ?? '';
  const expiredTpl = root.dataset.freshExpired ?? '';
  const now = Date.now();
  document.querySelectorAll<HTMLElement>('[data-fresh]').forEach((el) => {
    const d = el.dataset;
    const facts: FreshnessFacts = {
      observed_at: d.observedAt ?? '',
      generated_at: d.generatedAt ?? '',
      kind: d.kind === 'listing' ? 'listing' : 'sold_comp',
      listing_type: d.listingType === 'fixed_price' ? 'fixed_price' : 'auction',
      price_basis: d.priceBasis === 'asking' ? 'asking' : d.priceBasis === 'current_bid' ? 'current_bid' : 'final_sale',
      availability: (d.availability as FreshnessFacts['availability']) ?? 'unknown',
      evidence_grade: (d.grade as FreshnessFacts['evidence_grade']) ?? 'snippet_only',
      form_factor_verified: d.ff === '1',
      preorder: d.preorder !== '0',
    };
    const state = classify(facts, now);
    const live = el.querySelector<HTMLElement>('.live');
    if (state === 'fresh') {
      el.dataset.state = 'fresh';
      if (live) live.textContent = badgeTpl.replace('{grade}', d.gradeLabel ?? '').replace('{h}', ageHours(facts.observed_at, now) < 1 ? '<1' : String(ageHours(facts.observed_at, now)));
    } else if (state === 'expired') {
      el.dataset.state = 'expired';
      if (live) live.textContent = expiredTpl;
      el.title = expiredTpl;
    } else {
      // neutral or untrusted clock: keep the static past-tense label only
      delete el.dataset.state;
      if (live) live.textContent = '';
    }
  });
  document.querySelectorAll<HTMLElement>('[data-fresh-scope]').forEach((el) => {
    const anyExpired = el.querySelector('[data-state="expired"]') !== null;
    el.toggleAttribute('data-has-expired', anyExpired);
  });
}

apply();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') apply();
});
window.setInterval(apply, 60_000);
