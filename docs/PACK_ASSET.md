# Pack wrapper — baked asset spec

The pack body is an **image slot**. `js/pack.js` loads the file below for large
packs; the hand-authored CSS build stays underneath it as the fallback and as
the small-size variant, and every moving layer runs over whichever body loads.

Reference for the material: `docs/pack-reference.png`.

## The files

The render arrives on an opaque backdrop at whatever size it came out of the
renderer. `scripts/cut-pack.mjs` cuts it and writes the two delivered files.

| | |
| --- | --- |
| `assets/pack/pack-body-source.png` | the untouched render, so the cut can be redone without re-rendering |
| `assets/pack/pack-body.png` | **master** — 1400 × 2100, PNG-24 with alpha, lossless |
| `assets/pack/pack-body.webp` | **served** — same pixels, lossy WebP, ~0.37 MB |

`js/pack.js` loads the **WebP**. The master is nearly 5 MB — a lossless PNG of
a smooth metallic gradient does not compress — which is not something to put on
a shop page. At q88 / alphaQuality 92 the WebP is indistinguishable at any size
the pack is ever drawn.

```
node scripts/cut-pack.mjs            # cut, scale, write both
node scripts/cut-pack.mjs --measure  # print the geometry, write nothing
```

### How the cut works

A luminance threshold is the obvious approach and the wrong one: the bay
interior is as dark as the backdrop, so thresholding punches a hole through the
middle of the pack. The script floods **inward from the image border** instead
— the backdrop is connected to the border, the bay is not, because the pack
encloses it. Tolerance is per-**step** rather than measured against the seed, so
the flood follows the backdrop's vignette without modelling it and stops at the
pack's dark outline. Then it keeps only the largest connected opaque component,
which drops the faint light wisps the flood has to travel around (858 of them in
the first render).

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

**The render is the truth.** These figures were measured off the delivered
wrapper, not specified in advance — `--measure` re-derives them, and the CSS
build's plate and every overlay position follow from them. If a new render
moves the bay, re-measure and move the overlays; do not force a render to hit
old numbers.

Percentages of the image, pixels at 1400 × 2100.

### Silhouette (measured)

The seal is the **widest** part of the pack: film pressed flat between two bars
spreads. The body is widest just under the seal and tapers slightly toward the
middle, with puffed shoulders at all four corners.

| | % | px |
| --- | --- | --- |
| Pack top / bottom | 0.46% / 98.7% | 10 / 2073 |
| Seal outer edge | 2.05% / 97.85% | 29 / 1370 |
| Body at mid-height | 10.16% / 89.45% | 142 / 1252 |

### The bay (measured — inner face of the emboss)

| | % | px |
| --- | --- | --- |
| x | 27.15% – 73.93% | 380 – 1035 |
| y | 19.3% – 72.4% | 405 – 1520 |

A single rounded bay, no step. The earlier spec asked for a chamfered shape
with a narrow upper bay widening into a lower one; the render has neither, so
the CSS build was changed to match rather than the other way round.

### Keep-clear zones

Live layers sit here. Leave them as clean recessed panel — no print, no strong
gradients that would fight text.

| | % | px |
| --- | --- | --- |
| Art zone | x 28–72%, y 21–46% | 392–1008, 441–966 |
| Print zone (wordmark, emblem, meta) | x 28–72%, y 47.5–69.5% | 392–1008, 998–1460 |
| Tear guide | x 11–89%, y ~11% | 154–1246, ~231 |

The tear guide crosses the film just below the top seal, **outside** the plate.
Keep that band free of busy detail so a fine dashed rule reads on it.

The bay is 47% of the pack's width. Type is sized to that — a wordmark set for
the old 59% bay overflowed the emboss on both sides.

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
