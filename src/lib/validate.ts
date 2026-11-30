// Gate 2 validation: JSON Schema + public-source policy + catalog/reference
// lookups + leak lint. Errors carry only a JSON path and a rule code; they never
// echo the offending value, so a canary string cannot leak through a log.

import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import type { Contracts, Observation, Snapshot, StorePolicy } from './types.ts';

export interface ValidationIssue {
  path: string;
  rule: string;
}

export class ValidationError extends Error {
  readonly issues: ValidationIssue[];
  constructor(issues: ValidationIssue[]) {
    super(`snapshot rejected: ${issues.length} issue(s): ` + issues.slice(0, 20).map((i) => `${i.path} [${i.rule}]`).join('; '));
    this.issues = issues;
  }
}

// --- leak lint -------------------------------------------------------------

const LEAK_RULES: Array<[string, RegExp]> = [
  ['leak.url', /[a-z][a-z0-9+.-]*:\/\//i],
  ['leak.windows_path', /(^|[^A-Za-z])[A-Za-z]:[\\/]/],
  ['leak.unc_path', /\\\\/],
  ['leak.posix_home', /(^|\/)(Users|home|root)\//],
  ['leak.email', /[^\s@]+@[^\s@]+\.[^\s@]+/],
  ['leak.at_handle', /@/],
  ['leak.ipv4', /\b\d{1,3}(\.\d{1,3}){3}\b/],
  ['leak.private_host', /\b(localhost|[a-z0-9-]+\.(local|lan|internal|home|corp|ts\.net))\b/i],
  ['leak.whitespace_text', /\s/],
];

/** Every property name the schema defines anywhere; other keys are never echoed. */
export function schemaKeys(schema: object): Set<string> {
  const keys = new Set<string>();
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === 'object') {
      const rec = node as Record<string, unknown>;
      if (rec.properties && typeof rec.properties === 'object') for (const k of Object.keys(rec.properties)) keys.add(k);
      Object.values(rec).forEach(walk);
    }
  };
  walk(schema);
  return keys;
}

/**
 * Walk every key and string value; reject anything shaped like private data.
 * Paths use only schema-known property names and numeric indices, so an
 * injected key name can never reach a log line.
 */
export function leakLint(value: unknown, knownKeys: ReadonlySet<string>, path = '$'): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const visit = (v: unknown, p: string): void => {
    if (typeof v === 'string') {
      for (const [rule, re] of LEAK_RULES) {
        if (re.test(v)) {
          issues.push({ path: p, rule });
          break;
        }
      }
    } else if (Array.isArray(v)) {
      v.forEach((item, i) => visit(item, `${p}[${i}]`));
    } else if (v && typeof v === 'object') {
      for (const [k, child] of Object.entries(v)) {
        const known = knownKeys.has(k);
        if (!known) issues.push({ path: p, rule: 'leak.unknown_key' });
        visit(child, known ? `${p}.${k}` : `${p}.<unknown>`);
      }
    }
  };
  visit(value, path);
  return issues;
}

// --- schema ----------------------------------------------------------------

type CompiledValidator = ((data: unknown) => boolean) & {
  errors?: Array<{ instancePath: string; keyword: string }> | null;
};

const compiled = new WeakMap<object, CompiledValidator>();
const keyCache = new WeakMap<object, Set<string>>();

function keysFor(schema: object): Set<string> {
  let k = keyCache.get(schema);
  if (!k) {
    k = schemaKeys(schema);
    keyCache.set(schema, k);
  }
  return k;
}

export function compileSchema(schema: object): CompiledValidator {
  let fn = compiled.get(schema);
  if (!fn) {
    const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, allowUnionTypes: true });
    addFormats(ajv);
    fn = ajv.compile(schema) as CompiledValidator;
    compiled.set(schema, fn);
  }
  return fn;
}

function schemaIssues(validate: CompiledValidator, data: unknown, known: ReadonlySet<string>): ValidationIssue[] {
  if (validate(data)) return [];
  const seen = new Set<string>();
  const out: ValidationIssue[] = [];
  for (const e of validate.errors ?? []) {
    const path =
      '$' +
      e.instancePath
        .split('/')
        .slice(1)
        .map((seg) => (/^\d+$/.test(seg) ? `[${seg}]` : known.has(seg) ? `.${seg}` : '.<unknown>'))
        .join('');
    const key = `${path}|${e.keyword}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push({ path, rule: `schema.${e.keyword}` });
    }
  }
  return out;
}

// --- policy & catalog ------------------------------------------------------

export function storeIndex(contracts: Contracts): Map<string, StorePolicy> {
  return new Map(contracts.sources.stores.map((s) => [s.store_key, s]));
}

export function outboundEnabled(store: StorePolicy): boolean {
  return store.outbound.mode === 'item_route' && store.outbound.route_status === 'verified';
}

function ms(ts: string): number {
  return Date.parse(ts);
}

function policyIssues(snapshot: Snapshot, contracts: Contracts): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const stores = storeIndex(contracts);
  const skus = new Set(contracts.catalog.skus.map((s) => s.sku_id));
  const refs = new Set(contracts.references.references.map((r) => r.ref_id));
  const fxIds = new Set<string>();
  const generated = ms(snapshot.generated_at);

  const refById = new Map(contracts.references.references.map((r) => [r.ref_id, r]));
  const skuById = new Map(contracts.catalog.skus.map((s) => [s.sku_id, s]));
  // Rate dates are Japanese calendar dates: compare against the JST date of the
  // generation instant, independent of how the offset was written.
  const generatedJstDate = new Date(Date.parse(snapshot.generated_at) + 9 * 3_600_000).toISOString().slice(0, 10);
  snapshot.fx.forEach((fx, i) => {
    const p = `$.fx[${i}]`;
    if (fxIds.has(fx.fx_id)) issues.push({ path: `${p}.fx_id`, rule: 'fx.duplicate' });
    fxIds.add(fx.fx_id);
    if (fx.fx_id !== `fx_usdjpy_${fx.as_of_date.replace(/-/g, '')}`) issues.push({ path: `${p}.fx_id`, rule: 'fx.id_not_derived' });
    const ref = refById.get(fx.ref_id);
    if (!refs.has(fx.ref_id) || !ref) issues.push({ path: `${p}.ref_id`, rule: 'ref.unknown' });
    else if (ref.kind !== 'fx' || ref.status !== 'verified') issues.push({ path: `${p}.ref_id`, rule: 'fx.ref_not_verified_fx' });
    if (fx.as_of_date > generatedJstDate) issues.push({ path: `${p}.as_of_date`, rule: 'time.after_generated_at' });
  });
  // Offer identity rules apply to effective (unretracted) events, so a
  // retracted wrong-SKU or wrong-price event can be corrected under its offer.
  const retractedIds = new Set(snapshot.retractions.map((r) => r.observation_id));
  const offers = new Map<string, Observation[]>();
  snapshot.observations.filter((o) => !retractedIds.has(o.observation_id)).forEach((o) => {
    const list = offers.get(o.offer_key) ?? [];
    list.push(o);
    offers.set(o.offer_key, list);
  });
  for (const [, list] of offers) {
    const first = list[0] as Observation;
    const bad = list.some((o) => o.store_key !== first.store_key || o.sku_id !== first.sku_id || o.currency !== first.currency);
    if (bad) issues.push({ path: '$.observations', rule: 'offer.inconsistent_identity' });
    if (list.some((o) => o.kind === 'sold_comp') && list.length > 1) issues.push({ path: '$.observations', rule: 'offer.sold_comp_shared' });
  }

  const ids = new Set<string>();
  snapshot.observations.forEach((o: Observation, i) => {
    const p = `$.observations[${i}]`;
    if (ids.has(o.observation_id)) issues.push({ path: `${p}.observation_id`, rule: 'observation.duplicate_id' });
    ids.add(o.observation_id);

    const store = stores.get(o.store_key);
    if (!store) {
      issues.push({ path: `${p}.store_key`, rule: 'source.not_allowlisted' });
    } else {
      if (!store.allowed_kinds.includes(o.kind)) issues.push({ path: `${p}.kind`, rule: 'source.kind_not_allowed' });
      if (store.currency !== o.currency) issues.push({ path: `${p}.currency`, rule: 'source.currency_mismatch' });
      if (o.outbound !== null) {
        if (!outboundEnabled(store)) {
          issues.push({ path: `${p}.outbound`, rule: 'source.outbound_not_allowed' });
        } else if (!new RegExp(store.outbound.item_id_pattern ?? '^$').test(o.outbound.item_id)) {
          issues.push({ path: `${p}.outbound.item_id`, rule: 'source.item_id_pattern' });
        }
      }
    }
    if (!skus.has(o.sku_id)) issues.push({ path: `${p}.sku_id`, rule: 'catalog.unknown_sku' });
    const sku = skuById.get(o.sku_id);
    if (sku && o.listed_module_count * o.purchase_qty !== sku.module_count) {
      issues.push({ path: `${p}.listed_module_count`, rule: 'catalog.pack_capacity' });
    }
    if (o.fx_ref !== null && !fxIds.has(o.fx_ref)) issues.push({ path: `${p}.fx_ref`, rule: 'fx.unknown' });
    if (ms(o.observed_at) > generated) issues.push({ path: `${p}.observed_at`, rule: 'time.after_generated_at' });
    if (o.ended_at !== null && ms(o.ended_at) > generated) issues.push({ path: `${p}.ended_at`, rule: 'time.after_generated_at' });
    if (o.ended_at !== null && ms(o.ended_at) > ms(o.observed_at)) issues.push({ path: `${p}.ended_at`, rule: 'time.ended_after_observed' });
    if (o.currency === 'JPY' && o.conditional_benefits.some((b) => b.unit === 'JPY' && b.type === 'points')) {
      issues.push({ path: `${p}.conditional_benefits`, rule: 'benefit.points_unit' });
    }
  });

  const retracted = new Set<string>();
  snapshot.retractions.forEach((r, i) => {
    const p = `$.retractions[${i}]`;
    if (!ids.has(r.observation_id)) issues.push({ path: `${p}.observation_id`, rule: 'retraction.unknown_observation' });
    if (retracted.has(r.observation_id)) issues.push({ path: `${p}.observation_id`, rule: 'retraction.duplicate' });
    retracted.add(r.observation_id);
    if (ms(r.retracted_at) > generated) issues.push({ path: `${p}.retracted_at`, rule: 'time.after_generated_at' });
  });

  return issues;
}

/** Contract self-consistency: every store/catalog/reference rule the site relies on. */
export function contractIssues(contracts: Contracts): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const refs = new Map(contracts.references.references.map((r) => [r.ref_id, r]));
  const seenStores = new Set<string>();
  contracts.sources.stores.forEach((s, i) => {
    const p = `sources.stores[${i}]`;
    if (seenStores.has(s.store_key)) issues.push({ path: p, rule: 'contract.duplicate_store' });
    seenStores.add(s.store_key);
    if (s.store_key === 'kakaku' || s.store_key === 'manual_import' || s.store_key === 'rakuten' || s.store_key === 'suzuri') {
      issues.push({ path: p, rule: 'contract.forbidden_store' });
    }
    if (s.downloads !== (s.retention === 'historical')) issues.push({ path: p, rule: 'contract.downloads_retention' });
    if (s.channel === 'c2c' || s.channel === 'auction') {
      if (s.outbound.mode !== 'none') issues.push({ path: p, rule: 'contract.c2c_outbound' });
    }
    if (s.outbound.mode === 'item_route') {
      const t = s.outbound.template ?? '';
      let url: URL | null = null;
      try {
        url = new URL(t.replace('{item_id}', 'X'));
      } catch {
        issues.push({ path: p, rule: 'contract.template_url' });
      }
      if (url && (url.protocol !== 'https:' || url.search || url.hash || url.username || url.port)) {
        issues.push({ path: p, rule: 'contract.template_shape' });
      }
      if (t.split('{item_id}').length !== 2) issues.push({ path: p, rule: 'contract.template_placeholder' });
      const pat = s.outbound.item_id_pattern ?? '';
      if (!pat.startsWith('^') || !pat.endsWith('$')) issues.push({ path: p, rule: 'contract.item_id_anchor' });
    }
  });
  contracts.references.references.forEach((r, i) => {
    const p = `references[${i}]`;
    let url: URL | null = null;
    try {
      url = new URL(r.url);
    } catch {
      issues.push({ path: p, rule: 'contract.reference_url' });
    }
    if (url && (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash)) {
      issues.push({ path: p, rule: 'contract.reference_shape' });
    }
    if (r.status === 'verified' && !r.checked_on) issues.push({ path: p, rule: 'contract.reference_unchecked' });
  });
  const skuIds = new Set<string>();
  contracts.catalog.skus.forEach((s, i) => {
    const p = `catalog.skus[${i}]`;
    if (skuIds.has(s.sku_id)) issues.push({ path: p, rule: 'contract.duplicate_sku' });
    skuIds.add(s.sku_id);
    if (s.module_count * s.module_gb !== s.kit_gb) issues.push({ path: p, rule: 'contract.kit_arithmetic' });
    for (const ref of s.refs) if (!refs.has(ref)) issues.push({ path: p, rule: 'contract.unknown_ref' });
  });
  const boards = new Set(contracts.catalog.boards.map((b) => b.board_key));
  contracts.catalog.boards.forEach((b, i) => {
    if (!refs.has(b.qvl_ref)) issues.push({ path: `catalog.boards[${i}]`, rule: 'contract.unknown_ref' });
  });
  contracts.catalog.qvl.forEach((q, i) => {
    const p = `catalog.qvl[${i}]`;
    if (!boards.has(q.board_key)) issues.push({ path: p, rule: 'contract.unknown_board' });
    if (!refs.has(q.ref_id)) issues.push({ path: p, rule: 'contract.unknown_ref' });
    for (const s of q.relates_to_sku_ids) if (!skuIds.has(s)) issues.push({ path: p, rule: 'contract.unknown_sku' });
    if ((q.match === 'exact_kit') !== (q.listed_as === 'kit')) issues.push({ path: p, rule: 'contract.qvl_match' });
    if (q.match === 'exact_kit' && (q.relates_to_sku_ids.length !== 1 || q.relates_to_sku_ids[0] !== q.listed_part)) {
      issues.push({ path: p, rule: 'contract.qvl_exact_kit' });
    }
  });
  return issues;
}

/** Full Gate 2 check. Throws ValidationError; returns the typed snapshot on success. */
export function validateSnapshot(data: unknown, schema: object, contracts: Contracts): Snapshot {
  const known = keysFor(schema);
  const leak = leakLint(data, known);
  const schemaErr = schemaIssues(compileSchema(schema), data, known);
  if (leak.length || schemaErr.length) throw new ValidationError([...leak, ...schemaErr]);
  const snapshot = data as Snapshot;
  const policy = policyIssues(snapshot, contracts);
  if (policy.length) throw new ValidationError(policy);
  return snapshot;
}
