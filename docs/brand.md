# Brand, icons and the Open Graph card

Every file in `public/` that carries the mark is generated. Edit the sources here
and regenerate; never edit a PNG, ICO or the manifest by hand.

## The mark

- **Source:** `master.svg` (1024 viewBox) is one horizontal DDR5 desktop module in site ink
  `#1b1f24`, with an ochre contact band `#b8860b`.
  - The silhouette carries its identity: an off-centre key notch opening the bottom edge, and
    latch notches on both short ends.
  - A 40-unit paper keyline keeps it readable on dark browser tabs.
  - The chip row is on the `mark plate` ladder rung only (64px and up).
- **Brief and contract:** `iconflow.toml` holds the essence "observe", the clichés avoided, the
  `web` target, the paper background and `maskable_scale = 0.7`.
- **Review:** `master-review.json` is the source-bound receipt, scored from headless evidence
  with every axis ≥ 4. The case is in `casebook/`.

Regenerate after changing the mark:

```sh
iconflow check --config iconflow.toml
iconflow review --config iconflow.toml --evidence work/icon/evidence   # read every sheet
iconflow score --config iconflow.toml --evidence work/icon/evidence --scores "..." --rationale ... --out master-review.json
iconflow ship --config iconflow.toml --review master-review.json        # -> icon-out/
cp icon-out/{favicon.svg,favicon.ico,apple-touch-icon.png,icon-192.png,icon-512.png,icon-512-maskable.png,site.webmanifest} public/
```

`icon-out/`, `brand-kit/` and `work/` are ignored build outputs. The `<head>` tags live
in `src/layouts/Base.astro`.

## Lettering

- **Wordmark and taglines:** `brand/wordmark.svg`, `brand/tagline*.svg` are outlined paths
  made by `iconflow brand outline` from Noto Serif TC and Noto Serif JP at weight 600. Those
  fonts are SIL OFL 1.1, and the licence note is written into each SVG.
- **Instance the variable fonts first.** Their default instance is ExtraLight (`wght` 200).
  Instance them with `fontTools.varLib.instancer` at `wght` 600 before outlining.

## Open Graph card (`public/og.png`, 1200 × 630)

- **Source:** `brand/og-card.mjs` is a codebrush picture. On the left it lays out the mark and
  the outlined lettering, flat. On the right it paints a two-stick kit standing on its shadows,
  in front of a pale price band with one vermilion observation tick.
- **What it avoids:** product photos, real prices and dates. That keeps it evergreen, because
  a preview image is cached by every platform that fetches it.

```sh
node "<codebrush>/codebrush.mjs" render brand/og-card.mjs --out work/og-NN   # new folder each time
python -c "from PIL import Image; Image.open('work/og-NN/hero.png').convert('RGB').save('public/og.png', optimize=True)"
```

Before replacing `og.png`, open the hero and the `detail-*.png` crops. Two relationships
in the source header must hold: each gold contact edge sits on its shadow, and no paint
crosses the text column.
