# Instructions for coding agents

This repository is **public**. Everything committed here is published.

## What this is

A static Astro site (`output: 'static'`) plus a public snapshot contract. Data enters only
through Gate 2 (`npm run ingest`), never by hand-editing `data/`.

## Commands

```sh
npm ci
npm run verify          # guard:source -> tests -> build -> guard:dist
npm run check           # astro check + test type check
npm run ingest -- <staged.json>            # production data (data/)
npm run ingest -- <staged.json> --data-dir .tmp/preview-data --allow-fixture
RAMARKET_DATA_DIR=.tmp/preview-data npm run build    # preview build from fixture data
```

## Hard rules

- Pure static output. Never add `functions/`, `_worker.js`, `_routes.json`, a `wrangler.*`
  config, server endpoints, or an SSR adapter. `guard:source` and `guard:dist` enforce this.
- No free text, URLs, seller handles, listing titles, personal data, local paths or private
  project names in snapshots, contracts, code, docs or commits. Store links are rebuilt from
  `contracts/public-sources.v1.json` route templates only.
- No scraping code, platform API clients, affiliate parameters, analytics, tracking pixels,
  third-party fonts/scripts, or merchant images.
- Unknown shipping/tax/fees stay unknown; points and coupons are never subtracted from cash.
- Availability is past tense in static HTML; only `src/scripts/freshness.ts` may add a fresh
  badge, and only through `src/lib/eligibility.ts`.
- Contract changes (`contracts/*`) are breaking for downstream exporters that pin their sha256:
  change them deliberately, with tests, and note the change in the commit message.
- Icons, favicons and OG images come from the shared icon toolchain (IconFlow; the OG card is
  codebrush source in `brand/og-card.mjs`), never hand-edited. Regenerate per `docs/brand.md`.
- Snapshots are cumulative. Anything that describes the present (cards, tier tables, figures,
  counts) reads `view.current`, one latest row per offer; `view.rows` is the full history
  (part dossiers, sales, the change list in `src/lib/movement.ts`).
- English counts use `fill()`'s `{n:one|other}` form; `tests/plural.test.ts` rejects "1 offers".
- Guide copy lives in `src/i18n/guides/`; ja/en must keep the zh-Hant structure and spec tokens
  (`tests/guides.test.ts`).
- Stage explicit paths; never commit `.tmp/`, `dist/`, `node_modules/` or `mcps/`.
- Code, comments, commits and docs in English. Site copy: zh-Hant primary, ja/en mirrors.
