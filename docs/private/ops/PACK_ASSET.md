# Pack wrapper — baked asset spec

The pack body is an **image slot**. `js/pack.js` loads the file below for large
packs; the hand-authored CSS build stays underneath it as the fallback and as
the small-size variant, and every moving layer runs over whichever body loads.

Reference for the material: `docs/private/ops/pack-reference.png`.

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

The Season 1 export ships a transparency **checkerboard baked in as real
pixels** — it is not alpha. So "backdrop" means bright and achromatic, with a
wide band because the checker is noisy (whites land 248–255, greys 199–215).

That test also passes on the wrapper's white sashes and its specular
highlights, which is why the cut is a **flood from the image border** and not a
global mask. The sashes stop short of the silhouette behind the pack's dark
rolled edge, so they are never connected to the backdrop and the flood cannot
reach them. Then two cleanups:

- **Fringe.** The checker is antialiased against the pack, so boundary pixels
  are a blend of both and fail the test. Left alone they ring the silhouette in
  a pale halo. One pixel is cut back, but only where the pixel still looks like
  checker contamination — the pack's own dark rolled edge has to survive or the
  silhouette loses its outline.
- **Islands.** Only the largest connected opaque component is kept, which drops
  stray scraps the flood had to travel around.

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

### Freshness

`assets/pack/` is covered by the same stale-derivative guards as the creature
art: `npm run assets` re-cuts when the source is newer, `npm run assets:check`
exits non-zero if it is, and `tools/serve.py` warns at startup and in the
in-page banner. Replacing the source and forgetting to re-cut leaves the site
serving the old wrapper, which is exactly as confusing as half-updated art.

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
spreads. The body tapers in from the seal and puffs at all four corners.

| | % | px |
| --- | --- | --- |
| Pack top / bottom | 0.13% / 98.96% | 3 / 2078 |
| Seal outer edge | 0.78% / 98.83% | 11 / 1384 |
| Body at mid-height | 8.69% / 91.31% | 122 / 1278 |

### The bay (measured — inner face of the emboss)

| | % | px |
| --- | --- | --- |
| x | 23.14% – 76.86% | 324 – 1076 |
| y | 18.42% – 74.54% | 387 – 1565 |

High-centre, with **chamfered corners** — the same cut as the cards' 26px
chamfer. Overlays keep a margin wider than the cut so nothing runs into a
corner.

Below the bay the wrapper has a **black lower zone**, roughly y 75–92%. That is
where the card count prints.

### Live layers

Leave these areas clean — no print, no strong gradients that would fight text.

| | % | px |
| --- | --- | --- |
| Art (upper bay) | x 27.5–72.5%, y 21–47% | 385–1015, 441–987 |
| Wordmark + brand mark (lower bay) | x 27.5–72.5%, y 50–72% | 385–1015, 1050–1512 |
| Card count (black zone, below the bay) | x 18–82%, y ~79% | 252–1148, ~1659 |
| Tear guide (just under the top crimp) | x 11–89%, y ~9.6% | 154–1246, ~202 |

The tear guide sits on the film just **below** the top crimp, where the film is
single-thickness and will actually give. Keep that band free of printed detail
that would fight a fine dashed rule — on the crimp itself the corrugation won.

The bay is 53.7% of the pack's width, and type is sized to the bay rather than
to the pack. Type set to the pack's width overflows the emboss on both sides.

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
