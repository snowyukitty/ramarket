# Information design

The site answers one question first — *what does the market look like right now?* — and
lets the reader descend only as far as they need. Every page follows the same ladder.

## The chunk ladder

| Level | Chunk | Where | Reader's question |
| --- | --- | --- | --- |
| 1 | **Status line** — one generated sentence (observations, stores, in-stock ratio) | Home, top | "Is anything available at all?" |
| 2 | **Capacity cards** — one per tier, four numbers each | Home | "What does 128 / 96 / 64 GB cost?" |
| 3 | **One figure** — price per GB across every tier | Home | "How do the tiers and channels compare?" |
| 4 | **How to read** — three rules (evidence, past tense, unknown ≠ zero) | Home, then `/methodology/` | "Can I trust these numbers?" |
| 5 | **Tools** — calculator, compatibility, guides, data | Home | "What do I do next?" |
| 6 | **Tier page** — KPIs, spread gauge, ladder, full table | `/market/<n>gb/` | "Show me every row." |
| 7 | **SKU dossier** — drawing, spec status, QVL, observations | `/sku/<id>/` | "Is this exact part right for me?" |

Rules that keep the chunks honest:

1. **A card carries at most four numbers**, each with its sample size. A number that
   cannot be computed shows `—`, and the card says *why* (e.g. "4 more with unknown
   shipping, not in the median") instead of hiding the rows.
2. **When nothing is in stock, say so first**, then show the lowest *listed* price as a
   labelled reference — never as a buyable price.
3. **Summaries never introduce a fact the tables do not contain.** Every card number is
   produced by `src/lib/selectors.ts`, the same module that fills the tables.
4. **One figure per question.** The home page has one chart; tier pages add the spread
   gauge and their own ladder; sold history lives on `/sold/`.
5. **Past tense everywhere in static HTML.** Freshness badges are a client-side
   enhancement that only ever adds "observed N h ago" within 24 hours.
6. **Same structure in every locale.** zh-Hant is primary; ja and en mirror every data
   page. Long-form guides are zh-Hant only for now.

## Visual grammar

- Shape = evidence grade; hollow = not buyable when observed; dashed = landed price unknown.
- Vermilion = in-stock retail, ochre = secondhand, indigo = sold, slate = out of stock or stale.
  Colour is never the only signal (shape, fill and labels repeat it).
- Numbers use IBM Plex Mono with tabular figures; zh-Hant pages add a 萬 reading.
