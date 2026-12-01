# ramarket

**RAM market observatory for Japan** — a static, illustrated record of DDR5 desktop
memory prices observed at Japanese retailers and secondhand markets, published at
<https://ramarket.pages.dev>.

- Primary locale: Traditional Chinese (`zh-Hant`) at `/`; Japanese at `/ja/` and
  English at `/en/` mirror the data pages. The technical guides are full articles in
  zh-Hant, with ja/en summaries that draw the same figures (`src/i18n/guides/`).
- Every price is a dated, past-tense observation. Nothing on the site is live stock,
  a price guarantee, purchase advice, or an affiliate offer.
- No merchant photos, no scraping, no affiliate links, no tracking scripts.

## How the site is organised

Summary first, detail one click below: a generated status line, one card per capacity,
one cross-capacity figure, how-to-read notes and tools on the home page; full tables on
the capacity pages; part dossiers below those. See
[docs/information-design.md](docs/information-design.md).

## What is in this repository

| Path | Purpose |
| --- | --- |
| `contracts/` | The public snapshot contract: JSON Schema, per-store public-source policy, curated reference table |
| `data/` | Immutable published snapshots and the `latest.json` pointer |
| `src/` | Astro site, build-time SVG figures, Svelte islands |
| `scripts/` | Snapshot ingest (Gate 2) and publish-safety checks |
| `tests/` | Contract, ingest, calculator, freshness and leak tests |
| `docs/` | [Information design](docs/information-design.md) and chunking rules; [brand and icons](docs/brand.md); the [SSD extension plan](docs/ssd-plan.md) (proposal) |
| `master.svg`, `iconflow.toml`, `master-review.json`, `casebook/` | Approved site mark, its IconFlow brief and review receipt |
| `brand/` | Outlined wordmark and taglines, and the codebrush source of the Open Graph card |
| `public/` | Shipped favicons, web manifest and `og.png` (generated; see docs/brand.md) |

Snapshots are cumulative: each one carries every earlier observation unchanged, and the
site reads each offer in its latest state. The watch board lists what changed since each
offer's previous observation (restocked, sold out, listing ended, cheaper, dearer), with
both dated rows.

Snapshots are produced by an upstream, operator-attested research workflow and enter
this repository only through `npm run ingest`, which validates the schema, the
public-source policy, the reference catalog and a leak lint before writing anything.

## Development

```sh
npm ci
npm run verify      # tests + build + dist safety checks
npm run dev
```

The site deploys as pure static files to Cloudflare Pages. The build fails if the
repository or `dist/` contains Pages Functions, `_worker.js`, `_routes.json`, or
Wrangler bindings.

## Corrections

Open a GitHub Issue on this repository. Please do not include personal data.

## License

- Code: [MIT](LICENSE).
- Snapshot data under `data/`: [CC BY 4.0](DATA-LICENSE.md), subject to the per-store
  rules in `contracts/public-sources.v1.json`.
- Product names and trademarks belong to their owners.
