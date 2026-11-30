// Deterministic integer money math. Shared by build-time tables and the
// calculator island. Unknown stays unknown (null); nothing is coerced to zero.
// Conditional points/coupons are never subtracted from cash.

export type Known = number | null;

export interface CostInput {
  /** Tax-inclusive price of one listed unit, in minor units. */
  subtotalMinor: number;
  qty: number;
  shippingState: 'included' | 'known_extra' | 'unknown';
  shippingMinor: number | null;
  shippingScope: 'per_order' | 'per_item' | null;
  feeState?: 'none' | 'known_extra' | 'unknown';
  feeMinor?: number | null;
  /** null = tax status unknown -> landed total unknown */
  taxIncluded?: boolean | null;
}

export interface ResaleInput {
  enabled: boolean;
  priceMinor: number | null;
  /** Platform fee in basis points (1000 = 10%). */
  feeBp: number | null;
  sellerShippingMinor: number | null;
}

export type CalcErrorCode =
  | 'price.invalid'
  | 'qty.invalid'
  | 'gb.invalid'
  | 'fee_rate.out_of_range'
  | 'shipping.contradictory'
  | 'shipping.invalid'
  | 'resale.invalid';

export class CalcError extends Error {
  readonly code: CalcErrorCode;
  constructor(code: CalcErrorCode) {
    super(code);
    this.code = code;
  }
}

const isPosInt = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n > 0;
const isNonNegInt = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

/** Landed cash L. null when any component is unknown. */
export function landedTotal(c: CostInput): Known {
  if (!isPosInt(c.subtotalMinor)) throw new CalcError('price.invalid');
  if (!isPosInt(c.qty)) throw new CalcError('qty.invalid');
  let shipping: Known;
  if (c.shippingState === 'included') {
    if (c.shippingMinor !== null && c.shippingMinor !== 0) throw new CalcError('shipping.contradictory');
    shipping = 0;
  } else if (c.shippingState === 'known_extra') {
    // Confirmed free shipping is 'included'; a known extra charge is always positive.
    if (!isPosInt(c.shippingMinor) || c.shippingScope === null) throw new CalcError('shipping.invalid');
    shipping = c.shippingScope === 'per_item' ? c.shippingMinor * c.qty : c.shippingMinor;
  } else {
    if (c.shippingMinor !== null) throw new CalcError('shipping.contradictory');
    shipping = null;
  }
  let fee: Known = 0;
  if (c.feeState === 'known_extra') {
    if (!isPosInt(c.feeMinor)) throw new CalcError('price.invalid');
    fee = c.feeMinor;
  } else if (c.feeState === 'unknown') {
    fee = null;
  }
  if (c.taxIncluded === null || c.taxIncluded === false) return null;
  if (shipping === null || fee === null) return null;
  return c.subtotalMinor * c.qty + shipping + fee;
}

/** Net resale proceeds R = price - floor(price * fee) - seller shipping. */
export function resaleProceeds(r: ResaleInput): Known {
  if (!r.enabled) return 0;
  if (r.feeBp !== null && (!Number.isSafeInteger(r.feeBp) || r.feeBp < 0 || r.feeBp > 10000)) {
    throw new CalcError('fee_rate.out_of_range');
  }
  if (r.priceMinor !== null && !isPosInt(r.priceMinor)) throw new CalcError('resale.invalid');
  if (r.sellerShippingMinor !== null && !isNonNegInt(r.sellerShippingMinor)) throw new CalcError('resale.invalid');
  if (r.priceMinor === null || r.feeBp === null || r.sellerShippingMinor === null) return null;
  const fee = Math.floor((r.priceMinor * r.feeBp) / 10000);
  return r.priceMinor - fee - r.sellerShippingMinor;
}

export function netCost(landed: Known, resale: Known): Known {
  if (landed === null || resale === null) return null;
  return landed - resale;
}

/** Exact per-GB in hundredths of a minor unit, rounded half away from zero. */
export function perGbHundredths(amountMinor: Known, gb: number): Known {
  if (!isPosInt(gb)) throw new CalcError('gb.invalid');
  if (amountMinor === null) return null;
  const sign = amountMinor < 0 ? -1 : 1;
  const abs = Math.abs(amountMinor) * 100;
  return sign * Math.floor((abs * 2 + gb) / (2 * gb));
}

/** "820.83" from 82083 hundredths. */
export function formatHundredths(h: number): string {
  const sign = h < 0 ? '-' : '';
  const abs = Math.abs(h);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** USD cents x (JPY/USD x 1000) -> JPY hundredths (reference conversion only). */
export function usdCentsToJpyHundredths(cents: number, rateMilli: number): number {
  if (!isPosInt(cents) || !isPosInt(rateMilli)) throw new CalcError('price.invalid');
  // Exact integer arithmetic: cents x rate can exceed 2^53 within the schema range.
  const product = BigInt(cents) * BigInt(rateMilli);
  const q = product / 1000n;
  const rem = product % 1000n;
  const rounded = rem * 2n >= 1000n ? q + 1n : q; // half up (operands positive)
  const out = Number(rounded);
  if (!Number.isSafeInteger(out)) throw new CalcError('price.invalid');
  return out;
}

export interface UpgradeInput {
  cost: CostInput;
  resale: ResaleInput;
  targetGb: number;
  existingGb: number;
}

export interface UpgradeResult {
  landed: Known;
  resale: Known;
  net: Known;
  perTargetGbHundredths: Known;
  /** null when unknown, 'n/a' when the upgrade adds no capacity. */
  perAddedGbHundredths: Known | 'n/a';
}

export function upgrade(u: UpgradeInput): UpgradeResult {
  if (!isPosInt(u.targetGb)) throw new CalcError('gb.invalid');
  if (!isNonNegInt(u.existingGb)) throw new CalcError('gb.invalid');
  const landed = landedTotal(u.cost);
  const resale = resaleProceeds(u.resale);
  const net = netCost(landed, resale);
  const added = u.targetGb - u.existingGb;
  return {
    landed,
    resale: u.resale.enabled ? resale : null,
    net,
    perTargetGbHundredths: perGbHundredths(net, u.targetGb),
    perAddedGbHundredths: added > 0 ? perGbHundredths(net, added) : 'n/a',
  };
}
