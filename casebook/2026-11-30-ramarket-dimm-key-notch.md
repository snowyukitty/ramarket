---
slug: ramarket-dimm-key-notch
date: 2026-11-30
project: ramarket
targets: web
essence: observe
style_family: flat-geometric
signature_device: off-centre key notch cut through the gold contact edge
device_family: negative-space-cut
device_detail: 128-unit notch opening the bottom edge, latch notches on both short ends, chip row only on the mark/plate ladder rungs
concept_lens: object
cliche_avoided: bar chart / generic microchip square / price tag
status: shipped
scores_first: legibility=3 distinctiveness=3 balance=3 color=3 scalability=4 craft=4
scores_final: legibility=4 distinctiveness=4 balance=4 color=5 scalability=5 craft=4
iterations: 4
---

## Summary
A public, dated observatory of DDR5 desktop memory prices, with the essence "observe". The winner is one horizontal DDR5 desktop module in site ink, with an ochre contact band. Its off-centre key notch and two end latch notches are its defining profile, so the silhouette names the object instead of a generic chip. A 40-unit paper keyline keeps it on dark tabs, and a `mark plate` ladder rung adds four chips from 64px up without moving the footprint. Headless evidence path; the interactive Review Lab was not used.

## What failed first
- Round 1–2: modules rotated 30° and 45° (4:1) became a thin slash at 16px (legibility 3), and the two-stick kit fused into an equals sign. Fix: keep the module horizontal.
- A 960×448 horizontal module wasted half the tile height at 16px. Fix: 896×512 on the 64-unit grid, notch 128×192.
- The ink mark vanished on the dark tab row (colour 3). Fix: a paper keyline drawn under the mark (L49), not a card.
- A chip-window counter cut through the body read as an ID or SD card (L60). Fix: chips became tonal and ladder-only, so the silhouette stays the module.

## Lessons
<!-- One reusable rule per bullet. `- [ ]` = not yet distilled into the docs;
     flip to `- [x]` after promoting it (see docs/EVOLUTION.md). -->
- [ ] A diagonal 4:1 module turns into a slash at 16px; keep the module horizontal near 1.75:1 so the notch owns two pixels, and let a ladder rung add the chips.
