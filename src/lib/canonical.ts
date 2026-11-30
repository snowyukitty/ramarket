// Deterministic serialization: identical logical content -> identical bytes.

import { createHash } from 'node:crypto';
import type { Observation, Snapshot } from './types.ts';

/** Normalize any RFC 3339 timestamp to UTC `YYYY-MM-DDTHH:MM:SS[.mmm]Z`. */
export function toUtc(ts: string): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) throw new Error('canonical: invalid timestamp');
  const iso = d.toISOString(); // always .mmmZ
  return iso.endsWith('.000Z') ? iso.slice(0, 19) + 'Z' : iso;
}

/** Compact UTC stamp for snapshot ids: 2026-11-30T020000Z */
export function utcStamp(ts: string): string {
  return toUtc(ts).slice(0, 19).replace(/:/g, '') + 'Z';
}

const OBS_KEYS: Array<keyof Observation> = [
  'observation_id', 'offer_key', 'kind', 'store_key', 'sku_id', 'condition', 'listing_type', 'price_basis',
  'availability', 'preorder', 'evidence_grade', 'observed_at', 'sale_confirmed', 'ended_at',
  'ended_at_precision', 'currency', 'item_subtotal_minor', 'tax_included', 'shipping_state',
  'shipping_minor', 'shipping_scope', 'mandatory_fee_state', 'mandatory_fee_minor',
  'listed_module_count', 'purchase_qty', 'pack_normalisation', 'form_factor_verified',
  'conditional_benefits', 'outbound', 'fx_ref', 'caveats',
];

function canonicalObservation(o: Observation): Observation {
  const out: Record<string, unknown> = {};
  for (const k of OBS_KEYS) out[k] = o[k];
  out.observed_at = toUtc(o.observed_at);
  out.ended_at = o.ended_at === null ? null : toUtc(o.ended_at);
  out.caveats = [...o.caveats].sort();
  out.conditional_benefits = o.conditional_benefits
    .map((b) => ({ type: b.type, unit: b.unit, amount: b.amount }))
    .sort((a, b) => `${a.type}|${a.unit}|${a.amount}`.localeCompare(`${b.type}|${b.unit}|${b.amount}`));
  out.outbound = o.outbound === null ? null : { item_id: o.outbound.item_id };
  return out as unknown as Observation;
}

export function canonicalSnapshot(s: Snapshot): Snapshot {
  return {
    schema_version: s.schema_version,
    dataset: s.dataset,
    generated_at: toUtc(s.generated_at),
    capture_method: s.capture_method,
    observations: s.observations.map(canonicalObservation).sort((a, b) => a.observation_id.localeCompare(b.observation_id)),
    retractions: s.retractions
      .map((r) => ({ observation_id: r.observation_id, reason: r.reason, retracted_at: toUtc(r.retracted_at) }))
      .sort((a, b) => a.observation_id.localeCompare(b.observation_id)),
    fx: s.fx
      .map((f) => ({ fx_id: f.fx_id, base: f.base, quote: f.quote, rate_milli: f.rate_milli, as_of_date: f.as_of_date, ref_id: f.ref_id }))
      .sort((a, b) => a.fx_id.localeCompare(b.fx_id)),
    exclusions: {
      evidence_grade: s.exclusions.evidence_grade,
      source_policy: s.exclusions.source_policy,
      retrieval_method: s.exclusions.retrieval_method,
      catalog: s.exclusions.catalog,
      form_factor: s.exclusions.form_factor,
    },
  };
}

export function serialize(value: unknown): string {
  return JSON.stringify(value, null, 2) + '\n';
}

export function sha256(text: string | Uint8Array): string {
  return createHash('sha256').update(text).digest('hex');
}

/** offer_key from a private, stable offer key (listing identity). */
export function offerKey(privateOfferKey: string): string {
  return 'f_' + sha256(`ramarket.offer.v1\n${privateOfferKey}`).slice(0, 16);
}

/** observation_id from a private, stable event key. */
export function observationId(eventKey: string): string {
  return 'o_' + sha256(`ramarket.snapshot.v1\n${eventKey}`).slice(0, 20);
}
