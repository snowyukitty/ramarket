# Information design

The site answers one question first — *what does the market look like right now?* — and
lets the reader descend only as far as they need. Every page follows the same ladder.

## The chunk ladder

| Level | Chunk | Where | Reader's question |
| --- | --- | --- | --- |
| 1 | **Status line** — one generated sentence (offers in their latest state, stores, in-stock ratio), then one line naming what changed since the previous observation | Home, top | "Is anything available at all? Did anything move?" |
| 2 | **Capacity cards** — one per tier, four numbers each | Home | "What does 128 / 96 / 64 GB cost?" |
| 3 | **Observations** — evidence cards (caution → watch → value → note), each with its rows | Home (top 6), tier pages (that tier), `/watch/` (all) | "What stands out?" |
| 4 | **Figures** — price bands by capacity, then every observation per GB | Home | "How do the tiers and channels compare?" |
| 5 | **How to read** — three rules (evidence, past tense, unknown ≠ zero) | Home, then `/methodology/` | "Can I trust these numbers?" |
| 6 | **Tools** — watch board, calculator, compatibility, guides, data | Home | "What do I do next?" |
| 7 | **Tier page** — KPIs, spread gauge, observations, ladder, full table | `/market/<n>gb/` | "Show me every row." |
| 8 | **SKU dossier** — drawing, spec status, QVL, observations | `/sku/<id>/` | "Is this exact part right for me?" |
| — | **Watch board** — changes since the previous observation, SKU × store heatmap, restock checklist, Atom feed | `/watch/`, `/feed.xml` | "What should I keep an eye on?" |

Rules that keep the chunks honest:

1. **A card carries at most four numbers**, each with its sample size. A number that
   cannot be computed shows `—`, and the card says *why* (e.g. "4 more with unknown
   shipping, not in the median") instead of hiding the rows.
2. **When nothing is in stock, say so first**, then show the lowest *listed* price as a
   labelled reference — never as a buyable price.
3. **Summaries never introduce a fact the tables do not contain.** Every card number is
   produced by `src/lib/selectors.ts`, the same module that fills the tables.
4. **One figure per question.** The home page answers two: where each capacity sits
   against its sales range (price bands) and where every observation sits per GB (price
   ladder). Tier pages add the spread gauge; sold history lives on `/sold/`.
5. **Past tense everywhere in static HTML.** Freshness badges are a client-side
   enhancement that only ever adds "observed N h ago" within 24 hours.
6. **Observations are rules, not opinions.** Each card comes from `src/lib/insights.ts`,
   cites the rows it rests on, needs a minimum sample (three confirmed sales before
   comparing retail with sales), and is phrased as an observation about the snapshot,
   never as personal purchase advice. Private targets or budgets are never published.
7. **History is evidence, the present is the latest row.** Snapshots are cumulative, so
   every figure, card, tier table and count reads each offer in its *latest* state
   (`view.current`); the full history appears only on the part dossiers and in the change
   list. A change compares an offer only with its own previous observation
   (`src/lib/movement.ts`), shows both dated rows, and compares prices only when both
   have an exact landed total or the same unknown cost terms. An ended listing is reported
   as ended and never hides a live listing in the same watch cell.
8. **Same structure in every locale.** zh-Hant is primary; ja and en mirror every data
   page. Long-form guides are full articles in zh-Hant; ja and en carry summaries that draw
   the same figures.

## Visual grammar

- Shape = evidence grade; hollow = not buyable when observed; dashed = landed price unknown.
- Vermilion = in-stock retail, ochre = secondhand, indigo = sold, slate = out of stock or stale.
  Colour is never the only signal (shape, fill and labels repeat it).
- Numbers use IBM Plex Mono with tabular figures; zh-Hant pages add a 萬 reading.
