// The single definition of a "buyable fixed-price offer when observed".
// Used by KPIs, chart lanes and the client freshness badge, so a row can never
// be buyable in one place and neutral in another. Kept dependency-free because
// it ships in the client bundle.

export interface EligibilityFacts {
  kind: 'listing' | 'sold_comp';
  listing_type: 'fixed_price' | 'auction';
  price_basis: 'asking' | 'current_bid' | 'final_sale';
  availability: 'in_stock' | 'out_of_stock' | 'ended' | 'unknown';
  evidence_grade: 'page_verified' | 'search_verified' | 'import_only' | 'snippet_only';
  form_factor_verified: boolean;
  preorder: boolean;
}

/** Grades that may support purchase language (DECISION_EVIDENCE_FLOOR = import_only). */
export const ACTIONABLE_GRADES: ReadonlySet<string> = new Set(['page_verified', 'search_verified', 'import_only']);

export function isBuyableFixed(f: EligibilityFacts): boolean {
  return (
    f.kind === 'listing' &&
    f.listing_type === 'fixed_price' &&
    f.price_basis === 'asking' &&
    f.availability === 'in_stock' &&
    ACTIONABLE_GRADES.has(f.evidence_grade) &&
    f.form_factor_verified &&
    !f.preorder
  );
}
