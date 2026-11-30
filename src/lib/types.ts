// Types mirroring contracts/*.json. The JSON Schema is the source of truth;
// these exist so site code and scripts are checked against the same shape.

export type Currency = 'JPY' | 'USD';
export type Kind = 'listing' | 'sold_comp';
export type Availability = 'in_stock' | 'out_of_stock' | 'ended' | 'unknown';
export type EvidenceGrade = 'page_verified' | 'search_verified' | 'import_only' | 'snippet_only';
export type ShippingState = 'included' | 'known_extra' | 'unknown';
export type FeeState = 'none' | 'known_extra' | 'unknown';
export type PriceBasis = 'asking' | 'current_bid' | 'final_sale';
export type Condition = 'new' | 'like_new' | 'good' | 'fair' | 'poor' | 'for_parts' | 'unknown';

export type Caveat =
  | 'bundle_with_other_items'
  | 'coupon_unverified_at_checkout'
  | 'points_campaign_limited'
  | 'marketplace_third_party_seller'
  | 'module_revision_unverified'
  | 'opened_box'
  | 'price_excludes_import_fees'
  | 'ships_from_overseas'
  | 'single_module_of_kit'
  | 'warranty_none'
  | 'warranty_store_only';

export type RetractionReason =
  | 'wrong_sku'
  | 'wrong_price'
  | 'wrong_form_factor'
  | 'not_actually_sold'
  | 'duplicate'
  | 'source_policy_change';

export interface ConditionalBenefit {
  type: 'points' | 'coupon';
  unit: 'JPY' | 'points';
  amount: number;
}

export interface Observation {
  observation_id: string;
  offer_key: string;
  kind: Kind;
  store_key: string;
  sku_id: string;
  condition: Condition;
  listing_type: 'fixed_price' | 'auction';
  price_basis: PriceBasis;
  availability: Availability;
  preorder: boolean;
  evidence_grade: EvidenceGrade;
  observed_at: string;
  sale_confirmed: boolean;
  ended_at: string | null;
  ended_at_precision: 'exact' | 'day' | 'unknown';
  currency: Currency;
  item_subtotal_minor: number;
  tax_included: boolean | null;
  shipping_state: ShippingState;
  shipping_minor: number | null;
  shipping_scope: 'per_order' | 'per_item' | null;
  mandatory_fee_state: FeeState;
  mandatory_fee_minor: number | null;
  listed_module_count: number;
  purchase_qty: number;
  pack_normalisation: 'none' | 'derived_from_single';
  form_factor_verified: boolean;
  conditional_benefits: ConditionalBenefit[];
  outbound: { item_id: string } | null;
  fx_ref: string | null;
  caveats: Caveat[];
}

export interface Retraction {
  observation_id: string;
  reason: RetractionReason;
  retracted_at: string;
}

export interface FxRate {
  fx_id: string;
  base: 'USD';
  quote: 'JPY';
  rate_milli: number;
  as_of_date: string;
  ref_id: string;
}

export interface Snapshot {
  schema_version: 'ramarket.snapshot.v1';
  dataset: 'production' | 'fixture';
  generated_at: string;
  capture_method: 'operator_manual';
  observations: Observation[];
  retractions: Retraction[];
  fx: FxRate[];
  exclusions: Record<'evidence_grade' | 'source_policy' | 'retrieval_method' | 'catalog' | 'form_factor', number>;
}

export interface LatestPointer {
  snapshot_id: string;
  generated_at: string;
  path: string;
  sha256: string;
}

export interface StoreOutbound {
  mode: 'item_route' | 'none';
  template?: string;
  item_id_pattern?: string;
  route_status?: 'verified' | 'pending_verification';
}

export interface StorePolicy {
  store_key: string;
  name_ja: string;
  name_en: string;
  channel: 'retail' | 'marketplace' | 'c2c' | 'auction';
  country: 'JP' | 'US';
  currency: Currency;
  allowed_kinds: Kind[];
  retention: 'historical' | 'point_in_time';
  downloads: boolean;
  outbound: StoreOutbound;
}

export interface PublicSources {
  version: 'public-sources.v1';
  reviewed_on: string;
  stores: StorePolicy[];
}

export interface Reference {
  ref_id: string;
  kind: 'qvl' | 'manufacturer_spec' | 'platform_spec' | 'fx';
  publisher: string;
  url: string;
  checked_on: string | null;
  status: 'verified' | 'pending_verification';
}

export interface References {
  version: 'references.v1';
  references: Reference[];
}

export interface Timing {
  speed_mts: number;
  cas: number;
  timings: string | null;
  voltage_mv: number | null;
}

export interface Sku {
  sku_id: string;
  brand: string;
  line: string;
  form_factor: 'UDIMM' | 'SODIMM';
  ddr: 5;
  module_count: number;
  module_gb: number;
  kit_gb: number;
  rated: Timing & { profile: 'jedec' | 'xmp' | 'expo' | 'xmp_expo' };
  jedec: Timing | null;
  heatspreader: boolean;
  rgb: boolean;
  pcb_sides: 'single' | 'double' | null;
  spec_status: 'verified' | 'pending';
  refs: string[];
}

export interface Board {
  board_key: string;
  vendor: string;
  model: string;
  socket: 'AM5';
  chipset: string;
  dimm_slots: 2 | 4;
  qvl_ref: string;
}

export interface QvlRow {
  board_key: string;
  cpu_family: string;
  listed_part: string;
  listed_as: 'kit' | 'single_module';
  /** exact_kit: the kit part itself is listed; module_family_inferred: only a related single-module part is listed. */
  match: 'exact_kit' | 'module_family_inferred';
  relates_to_sku_ids: string[];
  dimm_population: number;
  tested_speed_mts: number;
  ref_id: string;
  checked_on: string;
}

export interface Catalog {
  version: 'catalog.v1';
  skus: Sku[];
  boards: Board[];
  qvl: QvlRow[];
}

export interface Contracts {
  sources: PublicSources;
  references: References;
  catalog: Catalog;
}
