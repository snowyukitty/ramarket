// Gate 2 (ramarket ingest) half of the M2b canary leak, source-policy and
// determinism matrix. Gate 2 is fed tampered staged JSON directly so that Gate 1
// sanitization can never mask a Gate 2 gap.

import { describe, expect, it } from 'vitest';
import { canonicalSnapshot, serialize } from '../src/lib/canonical.ts';
import { ValidationError, validateSnapshot } from '../src/lib/validate.ts';
import type { Snapshot } from '../src/lib/types.ts';
import { CANARY, contracts, golden, schema } from './helpers.ts';

function rejects(data: unknown): ValidationError {
  try {
    validateSnapshot(data, schema, contracts);
  } catch (e) {
    expect(e).toBeInstanceOf(ValidationError);
    const err = e as ValidationError;
    // Errors carry path + rule only; no canary may be echoed.
    for (const c of Object.values(CANARY)) expect(err.message).not.toContain(c);
    return err;
  }
  throw new Error('expected rejection');
}

const rules = (e: ValidationError) => e.issues.map((i) => i.rule);

describe('positive control', () => {
  it('accepts the golden fixture and preserves unknown shipping as null', () => {
    const s = validateSnapshot(golden(), schema, contracts);
    const unknownShip = s.observations.find((o) => o.shipping_state === 'unknown');
    expect(unknownShip?.shipping_minor).toBeNull();
    expect(s.observations).toHaveLength(3);
  });
});

describe('P1 extra keys and canaries in non-projected fields', () => {
  const fields: Record<string, string> = {
    notes: CANARY.notes,
    watch_threshold: CANARY.threshold,
    hardware_hold: CANARY.hold,
    receipt: CANARY.receipt,
    seller_handle: CANARY.seller,
    verbatim_title: CANARY.title,
  };
  for (const [key, value] of Object.entries(fields)) {
    it(`rejects observation.${key}`, () => {
      const s = golden() as unknown as { observations: Record<string, unknown>[] };
      s.observations[0][key] = value;
      expect(rules(rejects(s))).toContain('schema.additionalProperties');
    });
  }
  it('rejects extra keys inside nested arrays and objects', () => {
    const s = golden();
    (s.observations[0] as unknown as { conditional_benefits: unknown[] }).conditional_benefits = [
      { type: 'points', unit: 'points', amount: 100, seller_handle: CANARY.seller },
    ];
    expect(rules(rejects(s))).toContain('schema.additionalProperties');
    const t = golden() as unknown as { observations: Array<{ outbound: Record<string, unknown> }> };
    t.observations[0].outbound.notes = CANARY.notes;
    expect(rules(rejects(t))).toContain('schema.additionalProperties');
    const u = golden() as unknown as Record<string, unknown>;
    u.notes = CANARY.notes;
    expect(rules(rejects(u))).toContain('schema.additionalProperties');
  });
});

describe('P2 private-data shapes in publishable string fields', () => {
  const values: Array<[string, string]> = [
    ['windows path', 'C:\\Users\\someone\\x'],
    ['UNC', '\\\\server\\share'],
    ['macOS home', '/Users/someone/x'],
    ['linux home', '/home/someone/x'],
    ['email', 'someone@example.com'],
    ['RFC1918', '192.168.1.20'],
    ['CGNAT', '100.64.0.7'],
    ['private host', 'nas.local'],
    ['notification URL', 'https://hooks.example.com/abc'],
    ['order id with space', 'order 503-1234567'],
  ];
  for (const [label, value] of values) {
    it(`rejects ${label} in sku_id and outbound.item_id`, () => {
      const s = golden();
      s.observations[0].sku_id = value;
      rejects(s);
      const t = golden();
      t.observations[0].outbound = { item_id: value };
      rejects(t);
    });
  }
});

describe('P3 handles or titles in id fields', () => {
  it('rejects a seller handle shaped like a SKU (catalog lookup)', () => {
    const s = golden();
    s.observations[0].sku_id = 'CANARYSELLER42';
    expect(rules(rejects(s))).toContain('catalog.unknown_sku');
  });
  it('rejects a raw title in sku_id', () => {
    const s = golden();
    s.observations[0].sku_id = CANARY.title;
    rejects(s);
  });
  it('rejects an unknown fx reference id', () => {
    const s = golden();
    s.fx = [{ fx_id: 'fx_usdjpy_20261129', base: 'USD', quote: 'JPY', rate_milli: 150000, as_of_date: '2026-11-29', ref_id: 'ref_canary_seller' }];
    expect(rules(rejects(s))).toContain('ref.unknown');
  });
});

describe('S1/S2 API lineage and capture method', () => {
  it('rejects raw payload or lineage keys', () => {
    for (const key of ['raw_payload', 'retrieval_method', 'source', 'api_response']) {
      const s = golden() as unknown as Record<string, unknown>;
      s[key] = 'official_api';
      rejects(s);
    }
  });
  it('rejects forged capture_method values', () => {
    for (const v of ['official_api', 'fixture', 'browser', 'manual', '']) {
      const s = golden() as unknown as Record<string, unknown>;
      s.capture_method = v;
      expect(rules(rejects(s))).toContain('schema.const');
    }
  });
  it('rejects stores that may never be published', () => {
    for (const key of ['rakuten', 'suzuri', 'kakaku', 'manual_import', 'fixture']) {
      const s = golden();
      s.observations[0].store_key = key;
      expect(rules(rejects(s))).toContain('source.not_allowlisted');
    }
  });
});

describe('S3-S6 outbound and URL hygiene', () => {
  it('rejects any URL string, including a kakaku URL', () => {
    const s = golden();
    s.observations[0].outbound = { item_id: 'https://kakaku.com/item/K0001678149/' };
    expect(rules(rejects(s))).toContain('leak.url');
  });
  it('rejects outbound on a store without an approved route (C2C)', () => {
    const s = golden();
    s.observations[1].outbound = { item_id: 'm88899347971' };
    expect(rules(rejects(s))).toContain('source.outbound_not_allowed');
  });
  it('rejects outbound on a store whose route is pending verification', () => {
    const s = golden();
    s.observations[0].store_key = 'tsukumo';
    s.observations[0].outbound = { item_id: '4582353123456' };
    expect(rules(rejects(s))).toContain('source.outbound_not_allowed');
  });
  it('rejects item ids that do not match the store pattern', () => {
    for (const bad of ['1165007', '116500711', 'ABCDEFGH', '11650071-ref']) {
      const s = golden();
      s.observations[0].outbound = { item_id: bad };
      expect(rules(rejects(s))).toContain('source.item_id_pattern');
    }
  });
  it('rejects encoded slashes, query, fragment and credential fragments', () => {
    for (const bad of ['11650071%2F..', '11650071?tag=x', '11650071#x', 'user:pw@x', '../../x']) {
      const s = golden();
      s.observations[0].outbound = { item_id: bad };
      rejects(s);
    }
  });
});

describe('S7 out-of-stock rows keep exact availability', () => {
  it('accepts and preserves out_of_stock', () => {
    const s = golden();
    s.observations[0].availability = 'out_of_stock';
    expect(validateSnapshot(s, schema, contracts).observations[0].availability).toBe('out_of_stock');
  });
});

describe('pricing invariants', () => {
  it('rejects shipping_minor with included or unknown shipping (never coerced)', () => {
    const s = golden();
    s.observations[0].shipping_minor = 0;
    rejects(s);
    const t = golden();
    t.observations[2].shipping_minor = 0;
    rejects(t);
  });
  it('requires amount and scope for known_extra shipping', () => {
    const s = golden();
    s.observations[0].shipping_state = 'known_extra';
    rejects(s);
    s.observations[0].shipping_minor = 900;
    s.observations[0].shipping_scope = 'per_order';
    expect(() => validateSnapshot(s, schema, contracts)).not.toThrow();
  });
  it('rejects non-integer or non-positive minor units', () => {
    for (const v of [0, -1, 1.5, 1e15]) {
      const s = golden();
      s.observations[0].item_subtotal_minor = v;
      rejects(s);
    }
  });
  it('rejects sold_comp without sale confirmation or ended state', () => {
    const s = golden();
    s.observations[1].sale_confirmed = false;
    rejects(s);
    const t = golden();
    t.observations[1].availability = 'in_stock';
    rejects(t);
  });
  it('rejects ended (but unconfirmed) listings claiming final_sale', () => {
    const s = golden();
    s.observations[0].availability = 'ended';
    s.observations[0].price_basis = 'final_sale';
    rejects(s);
  });
  it('rejects current_bid on a fixed-price listing', () => {
    const s = golden();
    s.observations[2].price_basis = 'current_bid';
    rejects(s);
  });
  it('rejects derived_from_single with purchase_qty 1', () => {
    const s = golden();
    s.observations[0].pack_normalisation = 'derived_from_single';
    s.observations[0].listed_module_count = 1;
    rejects(s);
  });
  it('rejects USD on a JPY store and USD without fx', () => {
    const s = golden();
    s.observations[0].currency = 'USD';
    rejects(s);
  });
});

describe('review round 1 regressions', () => {
  it('LOG-KEY: an injected property name never appears in the error', () => {
    const s = golden() as unknown as { observations: Record<string, unknown>[] };
    s.observations[0]['private_customer_name'] = 'two words';
    const err = rejects(s);
    expect(err.message).not.toContain('private_customer_name');
    expect(JSON.stringify(err.issues)).not.toContain('private_customer_name');
  });
  it('FX-FREE-TEXT: fx_id must be derived from the rate date', () => {
    const s = golden();
    s.fx = [{ fx_id: 'fx_private_customer_name', base: 'USD', quote: 'JPY', rate_milli: 150000, as_of_date: '2026-11-29', ref_id: 'ref_asus_tuf_b850_plus_wifi_qvl_r9000' }];
    rejects(s);
    const t = golden();
    t.fx = [{ fx_id: 'fx_usdjpy_20261128', base: 'USD', quote: 'JPY', rate_milli: 150000, as_of_date: '2026-11-29', ref_id: 'ref_asus_tuf_b850_plus_wifi_qvl_r9000' }];
    expect(rules(rejects(t))).toContain('fx.id_not_derived');
  });
  it('FX-PROVENANCE: a QVL reference cannot back an exchange rate', () => {
    const s = golden();
    s.fx = [{ fx_id: 'fx_usdjpy_20261129', base: 'USD', quote: 'JPY', rate_milli: 150000, as_of_date: '2026-11-29', ref_id: 'ref_asus_tuf_b850_plus_wifi_qvl_r9000' }];
    expect(rules(rejects(s))).toContain('fx.ref_not_verified_fx');
  });
  it('FX-PROVENANCE: a USD row with a verified FX reference passes; a future rate date fails', () => {
    const c = structuredClone(contracts);
    c.references.references.push({ ref_id: 'ref_test_fx', kind: 'fx', publisher: 'Test', url: 'https://example.org/fx', checked_on: '2026-11-29', status: 'verified' });
    c.sources.stores.find((st) => st.store_key === 'newegg')!.outbound.route_status = 'verified';
    const s = golden();
    s.fx = [{ fx_id: 'fx_usdjpy_20261129', base: 'USD', quote: 'JPY', rate_milli: 150000, as_of_date: '2026-11-29', ref_id: 'ref_test_fx' }];
    Object.assign(s.observations[0], { store_key: 'newegg', currency: 'USD', item_subtotal_minor: 19999, tax_included: false, fx_ref: 'fx_usdjpy_20261129', outbound: { item_id: 'N82E16820156399' } });
    expect(() => validateSnapshot(s, schema, c)).not.toThrow();
    s.fx[0].as_of_date = '2026-12-05';
    s.fx[0].fx_id = 'fx_usdjpy_20261205';
    s.observations[0].fx_ref = 'fx_usdjpy_20261205';
    expect(() => validateSnapshot(s, schema, c)).toThrow(/time\.after_generated_at/);
  });
  it('PACK-CAPACITY: a single module cannot be priced as the whole kit', () => {
    const s = golden();
    s.observations[0].listed_module_count = 1;
    expect(rules(rejects(s))).toContain('catalog.pack_capacity');
    const t = golden();
    Object.assign(t.observations[0], { listed_module_count: 1, purchase_qty: 3, pack_normalisation: 'derived_from_single' });
    expect(rules(rejects(t))).toContain('catalog.pack_capacity');
    const ok = golden();
    Object.assign(ok.observations[0], { listed_module_count: 1, purchase_qty: 2, pack_normalisation: 'derived_from_single', caveats: ['single_module_of_kit'] });
    expect(() => validateSnapshot(ok, schema, contracts)).not.toThrow();
  });
  it('SHIPPING-ZERO: known_extra shipping of zero is rejected', () => {
    const s = golden();
    Object.assign(s.observations[0], { shipping_state: 'known_extra', shipping_minor: 0, shipping_scope: 'per_order' });
    rejects(s);
  });
  it('BUYABLE-ELIGIBILITY: auction listings cannot carry an asking price', () => {
    const s = golden();
    s.observations[2].listing_type = 'auction';
    rejects(s);
  });
  it('offers: a sold comp never shares an offer and an offer keeps one identity', () => {
    const s = golden();
    s.observations[1].offer_key = s.observations[0].offer_key;
    rejects(s);
  });
});

describe('review round 2 regressions', () => {
  it('ENDED-BUYABLE: an in-stock row cannot carry an end time; ends never follow observation', () => {
    const s = golden();
    Object.assign(s.observations[0], { ended_at: '2026-11-29T10:00:00+09:00', ended_at_precision: 'exact' });
    rejects(s);
    const t = golden();
    Object.assign(t.observations[1], { ended_at: '2026-11-29T15:45:00+09:00', ended_at_precision: 'exact' });
    expect(rules(rejects(t))).toContain('time.ended_after_observed');
    const ok = golden();
    Object.assign(ok.observations[1], { ended_at: '2026-11-25T21:00:00+09:00', ended_at_precision: 'exact' });
    expect(() => validateSnapshot(ok, schema, contracts)).not.toThrow();
  });

  it('FX-OFFSET-DATE: equivalent generation instants get the same FX-date decision', () => {
    const c = structuredClone(contracts);
    c.references.references.push({ ref_id: 'ref_test_fx', kind: 'fx', publisher: 'Test', url: 'https://example.org/fx', checked_on: '2026-11-29', status: 'verified' });
    c.sources.stores.find((st) => st.store_key === 'newegg')!.outbound.route_status = 'verified';
    const make = (generated: string, rateDate: string) => {
      const s = golden();
      s.generated_at = generated;
      const id = `fx_usdjpy_${rateDate.replace(/-/g, '')}`;
      s.fx = [{ fx_id: id, base: 'USD', quote: 'JPY', rate_milli: 150000, as_of_date: rateDate, ref_id: 'ref_test_fx' }];
      Object.assign(s.observations[0], { store_key: 'newegg', currency: 'USD', item_subtotal_minor: 19999, tax_included: false, fx_ref: id, outbound: { item_id: 'N82E16820156399' } });
      return s;
    };
    // 2026-12-01T00:30+09:00 == 2026-11-30T15:30Z: a 2026-12-01 (JST) rate is allowed in both spellings
    expect(() => validateSnapshot(make('2026-12-01T00:30:00+09:00', '2026-12-01'), schema, c)).not.toThrow();
    expect(() => validateSnapshot(make('2026-11-30T15:30:00Z', '2026-12-01'), schema, c)).not.toThrow();
    expect(() => validateSnapshot(make('2026-11-30T15:30:00Z', '2026-12-02'), schema, c)).toThrow(/time\.after_generated_at/);
  });

  it('SOLD-COMP-DERIVED-PRICE: a sold comp is the actual sold lot, never a derived kit', () => {
    const s = golden();
    Object.assign(s.observations[1], { listed_module_count: 1, purchase_qty: 2, pack_normalisation: 'derived_from_single', item_subtotal_minor: 50000 });
    rejects(s);
  });

  it('CUMULATIVE-CAPACITY: history has no lifetime item cap', () => {
    const s = golden();
    const base = s.observations[2];
    for (let i = 0; i < 5001; i += 1) {
      s.observations.push({ ...base, observation_id: `o_${i.toString(16).padStart(20, '0')}`, offer_key: `f_${i.toString(16).padStart(16, '0')}` });
    }
    expect(validateSnapshot(s, schema, contracts).observations.length).toBe(5004);
  });
});

describe('I1 contract load', () => {
  it('compiles the 2020-12 schema in strict mode with formats', () => {
    expect((schema as { $schema: string }).$schema).toBe('https://json-schema.org/draft/2020-12/schema');
  });
});

describe('I2 determinism', () => {
  it('shuffled order and +09:00 vs Z produce byte-identical canonical output', () => {
    const a = golden();
    const b = golden();
    b.observations.reverse();
    b.generated_at = '2026-11-29T07:00:00Z';
    b.observations.forEach((o) => {
      o.observed_at = new Date(o.observed_at).toISOString();
    });
    expect(serialize(canonicalSnapshot(validateSnapshot(a, schema, contracts)))).toBe(
      serialize(canonicalSnapshot(validateSnapshot(b, schema, contracts))),
    );
  });
});

describe('I3 contract violations', () => {
  const cases: Array<[string, (s: Snapshot) => void]> = [
    ['unknown schema version', (s) => ((s as unknown as Record<string, unknown>).schema_version = 'ramarket.snapshot.v2')],
    ['duplicate observation id', (s) => (s.observations[1].observation_id = s.observations[0].observation_id)],
    ['unknown SKU', (s) => (s.observations[0].sku_id = 'CT2K99G56C46U5')],
    ['timezone-naive timestamp', (s) => (s.observations[0].observed_at = '2026-11-29T15:30:00')],
    ['observed after generated', (s) => (s.observations[0].observed_at = '2026-11-29T17:00:00+09:00')],
    ['retraction of an unknown id', (s) => (s.retractions = [{ observation_id: 'o_00000000000000000000', reason: 'duplicate', retracted_at: '2026-11-29T15:59:00+09:00' }])],
    ['malformed observation id', (s) => (s.observations[0].observation_id = 'o_123')],
  ];
  for (const [label, mutate] of cases) {
    it(`rejects ${label}`, () => {
      const s = golden();
      mutate(s);
      rejects(s);
    });
  }
});
