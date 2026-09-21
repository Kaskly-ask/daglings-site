# Pack wrapper — baked asset spec

The pack body is an **image slot**. `js/pack.js` loads the file below for large
packs; the hand-authored CSS build stays underneath it as the fallback and as
the small-size variant, and every moving layer runs over whichever body loads.

Reference for the material: `docs/pack-reference.png`.

## The file

| | |
| --- | --- |
| **Path** | `assets/pack/pack-body.png` |
| **Size** | **1400 × 2100** px (2:3, 4× the 350px display size) |
| **Format** | PNG-24 **with alpha** |
| **Background** | Fully transparent outside the pouch |

**The alpha is the silhouette.** The pack's drop shadow is a `filter:
drop-shadow` taken from the rendered alpha, so a matte on a rectangle produces
a rectangular shadow. Every pixel outside the wrapper — including between the
serration teeth — must be transparent, and the teeth should be cut cleanly
rather than feathered.

The image is stretched to the pack box (`object-fit: fill`), so it must be
exactly 2:3. Any other ratio distorts.

## What to draw

**The wrapper only, with an empty bay.** Not the creature, not the wordmark,
not the tear line — those stay live layers, so one wrapper serves every season
and every featured Dagling, and the text stays sharp and editable.

1. **The pouch silhouette**, per the profile below.
2. **Both crimp seals**, serrated on the outer edge, corrugated, with the hard
   crease where each seal folds into the body.
3. **The metallized film** — saturated, high value range, hard near-white
   specular crests down the pillowed edges.
4. **The embossed frame plate** around the bay, a raised ridge with its own
   highlight and shadow.
5. **The bay interior** — the recessed panel the art and print sit on. Give it
   the glow, but leave it empty of content.

**Do not draw:** the creature, "DAGLINGS", the emblem, the card-count line, the
tear guide, or any drop shadow (the page adds it).

Palette is ours, not the reference's: void and Kaspa teal (`#49e0c0`), deep
`#01070b` shadows, near-white `#dcfff8` specular. Not the reference's blue.

## Geometry

All figures are percentages of the image, with the pixel equivalent at
1400 × 2100. The CSS build uses these same numbers, so the live layers land
correctly on either body.

### Silhouette

The seal is the **widest** part of the pack. The film is pressed flat between
two bars so it spreads; the body then creases sharply inward and bulges back
out around the cards, never quite reaching the seal's width again.

| | % | px |
| --- | --- | --- |
| Seal band height (each) | 8% of height | 168 |
| Seal outer edge | 0.6% / 99.4% of width | 8 / 1392 |
| Serration teeth per seal | 40 | — |
| Serration depth | ~0.72% of height | ~15 |
| Neck (narrowest body point, ends ~14.3% height) | 7.4% / 92.6% | 104 / 1296 |
| Widest body point (mid-height) | 2.5% / 97.5% | 35 / 1365 |

The crease from seal to neck is a smooth S, not a corner — film creases, it
does not fold at a point.

### Frame plate (outer edge of the emboss)

Chamfered corners, and one step where the narrow upper bay widens into the
lower one.

| | % | px |
| --- | --- | --- |
| Top | 13.5% | 284 |
| Bottom | 87% | 1827 |
| Upper bay sides | 16% / 84% | 224 / 1176 |
| Lower bay sides | 12.5% / 87.5% | 175 / 1225 |
| Step between them | 40% → 45% height | 840 → 945 |
| Corner chamfer | 4.6% of width | 64 |

The ridge itself runs about **1.6% of width (22px)** wide, with the recessed
face starting **3% (42px)** in from the plate's outer edge.

### Keep-clear zones

Live layers sit here. Leave them as clean recessed panel — no print, no
strong gradients that would fight text.

| | % | px |
| --- | --- | --- |
| Art zone | x 20.5–79.5%, y 18.5–52.5% | 287–1113, 388–1102 |
| Print zone (wordmark, emblem, meta) | x 20.5–79.5%, y 54–81.5% | 287–1113, 1134–1712 |
| Tear guide | x 11–89%, y ~11.8% | 154–1246, ~248 |

The tear guide crosses the film just below the top seal, **outside** the plate.
Keep that band free of busy detail so a fine dashed rule reads on it.

## Why the split

Hand-authored CSS gets the silhouette, the emboss and the crests right, but
every gradient is axis-aligned with a smooth mathematical falloff. Real
metallized film has irregular specular that pools and breaks, rounded ridge
profiles, and transitions that are not clean. That is what the bake buys.

What the bake costs: the body is fixed. A new season colourway or a differently
shaped pack needs a new render. The art zone stays generic either way, so a new
featured creature does **not**.

## Stage 2

The tear animation rips along the tear guide, taking everything above it as the
strip that comes away. That is why the guide is a live element with a known
position (`TEAR_Y` in `js/pack.js`) rather than baked into the wrapper — and
why the top seal's geometry above needs to match the CSS build's.
