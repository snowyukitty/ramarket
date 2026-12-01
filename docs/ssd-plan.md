# Plan: NVMe SSDs alongside DDR5 (not started)

Status: **proposal, 2026-12-01.** Nothing here is implemented. The upstream research tool
already watches 2 TB M.2 2280 NVMe drives; this is how the public observatory could carry
them without weakening anything it promises for memory.

How this plan was made: an independent model pass drafted it from the public contract
files. Its claims were then checked against the contract and against real store pages
(noted *verified* below). Each decision still needs the owner's approval before work
starts.

## Decisions it proposes

1. **Snapshots stay `ramarket.snapshot.v1`, changed only additively.** The observation
   hash domain and Gate 2 continuity then hold across the change, so existing history
   needs no migration. A new category gets new SSD `caveats` values (for example
   `component_revision_unverified`, `parallel_import_warranty_unclear`,
   `oem_bulk_drive`, `third_party_heatsink_bundled`). For SSD rows,
   `listed_module_count = 1`, `purchase_qty = 1` and `pack_normalisation = "none"`.
2. **The catalog becomes `catalog.v2.json` with a `category` discriminator**
   (`ddr5_udimm` | `nvme_ssd`). SSD entries carry these fields:
   - integer `capacity_gb` (1000, 1024, 2000, 2048, …), never a float `capacity_tb`;
   - `interface` {protocol, `pcie_gen`, lanes};
   - `nand_type` and `dram_cache`, each with `null` meaning unchecked and `"undisclosed"`
     meaning the vendor makes no commitment;
   - `heatsink`, `tbw` and `warranty_years`;
   - the exact vendor `mpn`.

   Boards and QVL stay RAM-only.
3. **`sku_id` keeps its URL-safe pattern.** Real SSD part numbers contain `/` (for example
   `SKC3000D/2048G`), so the display name lives in `mpn`, and `sku_id` is canonicalised
   with `/` → `-`.
4. **The source policy gains a category scope.** At launch, C2C stores (Mercari,
   Yahoo! Flea Market, Yahoo! Auctions) are denied for `nvme_ssd`: drive wear cannot be
   verified from a listing.
   - *Verified 2026-12-01:* Dospara serves SSDs under `/SBR1144/IC…`, not the memory prefix
     `/SBR1534/`. The outbound route template therefore has to become per-category; an SSD
     link built from today's template would point to the wrong place.
5. **The unit is yen per TB of decimal capacity**, `round(landed × 1000 / capacity_gb)`.
   It is never shown in a table next to yen per GB.
6. **Launch tier: 2 TB, PCIe 4.0, bare drive, new, Japanese retail only.** Medians are
   split into DRAM + TLC and DRAM-less / QLC / undisclosed. Otherwise a single median
   mixes price levels two to three times apart and misleads.
7. **The name stays `ramarket`, and the home page stays RAM-first.** SSDs live under their
   own routes (`/ssd/`, `/ssd/2tb/`, `/ssd/sku/<id>/`, plus the same under `/ja/` and
   `/en/`), with one compact card on the home page. RAM routes do not change.

## What makes SSD prices harder to compare than RAM

- **Silent component changes.** The controller or NAND can change under the same model
  number. A SKU is `verified` only against a first-party datasheet for that exact model.
- **Used drives.** Wear cannot be checked, so there is no C2C or sold data until a
  verifiable SMART-health protocol exists.
- **Variants.** Heatsink or PS5 versions are separate SKUs. A heatsink bundled by a store
  is recorded as a caveat.
- **Warranty.** Official Japanese distribution, parallel imports and OEM bulk drives are
  not mixed into one "new" band.

## Phases and gates

| Phase | Scope | Gate |
| --- | --- | --- |
| 0 | Contracts: additive v1, `catalog.v2.json` with 4–6 curated 2 TB SKUs, category-scoped sources | Every published RAM snapshot passes Gate 2 unchanged. An SSD fixture passes Gates 1 and 2. Store routes are verified or `outbound: null`. |
| 1 | Exporter: SSD rows (new, fixed price, no C2C). The private reviewed fields (seller name, value reason, rewards note) never cross. | Leak lint. Two production snapshots with continuity and one tested retraction. All three locales build with no missing labels. |
| 2 | Public launch: nav entry, home card, SSD guide | 2–4 weeks of steady manual cadence at ≥ 3 retailers without RAM going stale |
| 3 | 1 / 4 TB tiers and heatsink SKUs | Only if the cadence holds |

**The biggest risk is manual-capture fatigue.** A second category doubles the checking
work, and a stale observatory is worse than a narrow one. Phase 2 does not start before
the RAM snapshots have a steady rhythm.
