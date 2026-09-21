# DAGLINGS — Card & Finish Spec (v1 — LOCKED)

The living visual spec is the "Daglings Card Frame" canvas (claude.ai artifact). This doc records the decisions so they survive outside it. Cards on the canvas are display mockups — the gold board shows a level-1 gold, which is not a legal roll (gold requires level 10+); it exists to show the finish.

## 1. Card architecture — TWO LAYOUTS

- Card ratio 5:7 (mock at 750×1050).
- **Card corners: 26px diagonal chamfer (cut corners, never rounded), via clip-path.**
- **LOCKED — full art is exclusive to holo finishes.** Blue holo, red and gold are full-art; plain blue is windowed. The layout is resolved from the finish, never chosen separately — being full-bleed is part of what a holo *is*, and it is the thing a plain card visibly lacks.

Shared by both layouts:
- Name (+ "Tangled Dagling" subtitle) with the LV hex-block badge. Level appears once — it IS the cost.
- Type pill (+ finish badge) with "BLOCK WIDTH n" tag right → text box (ability or flavor) → stat bar (ATK left / DEF right, biggest numbers on the card) → footer (DAGLINGS · SEASON n · ### · finish | KASPA L1).
- **LOCKED — the text box is a hard 2-line clamp with an ellipsis.** Its height is *stated*, not left to the content, on both layouts. Flavor longer than two lines truncates; it never grows the box. This is what makes the card's vertical arithmetic fixed at every rendered size — without it, one long flavor line pushes the stat bar and footer out through the bottom of the frame.
- Both layouts use the same type scale. A windowed card is not a smaller card: name, pills, text, stat bar and footer are identical cqw sizes to a full-art card.

### 1a. FULL ART (blue holo, red, gold)

- Generated art (3:4, void included) fills the ENTIRE card face, object-fit cover (~5% side trim).
- All UI floats over the art as translucent chips (rgba dark panels ~0.84, 1px borders).
- Name chip sits in a top bar; everything else stacks at the bottom.
- Art composition rule: creature focal point in the upper two-thirds; bottom ~30% is overlay territory. The bottom stack must stay inside that 30% — it is not allowed to climb into the focal area.

### 1b. WINDOWED (plain blue)

- Art sits in a **square (1:1)** chamfered window across the top, with a thin type-color trim. Below it, a solid frame panel carries the name bar, type pill, block-width tag, text box, ATK/DEF bar and footer. Nothing overlaps the art.
- Same 26px cut corners on the card itself; the window uses a smaller 2.2cqw chamfer.
- **The window is narrower than the frame and centred.** The split is derived, not chosen: the panel must fit the shared type scale, which measures 54.3cqw, so the square window is 78cqw (frame content height is 134.5cqw). A full-width square would need 94.5cqw of height and leave the panel too short — which is exactly how the first build of this layout broke.
- Because window and art are both 1:1, `object-fit: cover` fits exactly: no letterbox, no backfill, no seam.

**Square art comes from one of two places, in order:**

1. `assets/daglings/square/<id>_blue.png` — a **natively generated 1:1 image**, composed as a square. This is the target state.
2. `assets/daglings/sq/<id>_blue.png` — a crop of the 3:4 portrait, written by `scripts/make-square.mjs`. A **stopgap** until the generated square lands, nudged per species with `crop_y` in `data/daglings.json` (0 = flush top, 0.5 = centred, default 0.1).

The card picks `square/` when it exists and falls back to `sq/` otherwise, decided from the art manifest rather than by trying a URL and handling the 404. So each creature ultimately has **two** pieces of art: a 3:4 portrait for the full-art finishes and a 1:1 square for the windowed one.

*History: a windowed layout was tried once before with the raw 3:4 art `contain`ed into a landscape window, which needed a void backfill and a vignette to hide the letterbox seam. That version was rejected. Square crops remove the whole problem — the window and the art are the same shape — which is what made the layout worth reinstating.*

**clip-path trap (bitten three times).** clip-path discards any `border` or `box-shadow` on the element it clips — they are drawn on the element's *rectangle*, so the corners are cut away and a border survives only as edge slivers. Anything that needs a clipped outline (the card trim, the art window trim, the LV hex badge) is built as two stacked clipped layers: an outer one filled with the trim color, and an inner one inset by the trim width. Outer glows use `filter: drop-shadow`, which follows the clipped silhouette. For an even trim around a 45° cut, the inner chamfer is `c = chamfer − 2t − t√2`, not the outer chamfer.

## 2. Finishes

| Finish | Layout | Art | Frame | Type shown | Badge | Foil |
|---|---|---|---|---|---|---|
| Blue plain | **windowed** | blue variant, square crop (`sq/`) | dark navy #10151f | own type | — | none |
| Blue holo | full art | blue variant | dark navy | own type | — (HOLO in footer) | rainbow |
| Red | full art | red/inverted variant | red-shift #170f14 | OPPOSITE type | HOLOGRAPHIC (red) | rainbow (always) |
| Gold | full art | red variant + gold grade | gold trim #f2c94c, gold stats | OPPOSITE type | HOLOGRAPHIC (gold) | GOLD foil (exclusive) |
| **Purple** | full art | red variant + **violet grade** | violet trim #b06cf0, violet stats | OPPOSITE type | HOLOGRAPHIC (purple) | **VIOLET foil (exclusive)** |

- **Missing red art — red announces, gold does not.** Red and gold both want `<id>_red.png`, and both fall back to the blue art when a species has none. On a **red**, that stand-in is plainly the wrong art, so the card prints a visible RED ART MISSING banner naming the file it wants. On a **gold**, the gold grade flattens the difference between red and blue source art to near-nothing, so the fallback is silent. Gold still prefers the red file wherever it exists — a gold is a gilded red.
- Red rule (replaces "reversed wheel"): a red card BECOMES the type its species normally beats. Opposite mapping: Heat→Root, Root→Ground, Ground→Surge, Surge→Coolant, Coolant→Heat. Same stats, same ability. The card simply prints the opposite type; no special mechanic to teach. (A red may carry its origin type's signature ability — the tell of what it was.)
- **Gold gate: red + level 10–15 + true extreme (x/0 or 0/x).** The upper bound
  is new: level 16 is purple's, and purple is *instead of* gold, not on top of
  it.
- **PURPLE gate — the apex: red + level EXACTLY 16 + true extreme.** Built the
  same way gold is and for the same reason: no unique art, the red variant
  under a programmatic grade (color-blend `#9b5de5` @0.92 + soft-light
  `#3a1070` @0.45), a violet frame and stats, and its own exclusive foil. Like
  gold it is emergent — it is never assigned, it is what a red *is* when the
  individual underneath it clears the gate.
- **PURPLE IS CURRENTLY UNPULLABLE, AND THAT IS THE DESIGN.** No species band
  reaches 16, so `P(level = 16)` is zero and no pack can produce one. The
  finish exists, renders, is legal and is enforced everywhere — and nothing
  can roll it until the first **Titan-band** species ships. Do not "fix" this
  by widening a band; purple debuts with that species.
- `?force=purple` therefore **refuses and says so** rather than fabricating an
  illegal card: forcing a finish means rebuilding the individual to clear the
  gate, and with no band-16 species there is nothing legal to build.
- Gold art pipeline: NO unique gold art. Gold = red-variant art + programmatic gold grade (color-blend #e8b84b @0.92 + soft-light #8a5f14 @0.45) + gold frame. Zero extra art cost, perfectly consistent.

## 3. Holo effect — LOCKED recipe (the "barberpole" construction)

Two layers between art and UI chips:

**A. Band layer** — fixed diagonal color bands scrolling one direction.
- Angle MUST be 135° (or 45°): screen-periodic angles are the only ones that tile seamlessly. (115° caused the original seam — structural, unfixable.)
- Stops in px. Rainbow spectrum: cyan(80,220,255) → mint(120,255,200) → gold(255,230,120) → pink(255,120,200) → violet(140,120,255) → wrap, 236px apart, cycle P=1180px, alpha 0.55.
- Gold foil spectrum: gold(255,215,110) → cream(255,245,200) → amber(240,180,70) → pale gold(255,230,150) → deep amber(230,160,60) → wrap, same geometry, alpha 0.6.
- Violet foil spectrum (purple's exclusive): violet(168,96,245) → pale lilac(236,186,255) → indigo(120,58,220) → magenta(255,138,236) → deep indigo(86,64,200) → wrap, **same geometry**, alpha 0.6. The 135deg angle and the 236px/1180px numbers are not a per-finish choice — they each encode a fixed bug, so a new finish changes the stop COLOURS and nothing else.
- background-size: exactly P×√2 square (1668.77px). Loop: background-position 0 → P√2 horizontally. Both are required for zero seam and zero loop-pop.
- Speed: one full cycle per 4s, linear. Blend: color-dodge. Opacity 0.30 (blue/gold/purple), 0.26 (red).

**B. Glare layer** — white sheen bar, 45% card width, rotated 18°, gradient transparent→white(0.18)→transparent, blend overlay, crossing every 6s ease-in-out.
- CRITICAL: keyframe endpoints must place the bar FULLY off-card on both sides (rotation widens its footprint; use ≈ −120% → +380% translateX). On-card endpoints cause a periodic flash — this was the hardest-to-diagnose bug of the build.

Game-client note: reproduce as shader (bands + glare, additive over art); tilt/pointer can drive the glare angle. The two bug classes to avoid are documented above.

## 4. Assets & pipeline

- Art is generated per the locked style header (DAGLINGS_ART_PROMPT.md), void included — the card needs no separate background asset.
- Red variant art: generated via the red modifier prompt (inverted palette, red void).
- Blue holo: blue art + rainbow foil. Red: red art + rainbow foil. Gold: red art + gold grade + gold foil.

## 5. The card back

**LOCKED — one uniform back for every card.** It carries no species, no finish, no roll, no collection number. The moment a back encodes anything card-specific it stops being a back: backs exist so a face-down card is anonymous, and so a stack reads as one product.

Drawn in CSS and inline SVG at the same 750×1050 proportions and the same 26px chamfer as the face — not an image, so it stays sharp at any size and costs nothing to ship.

- **Ground:** near-black void `#070d1a`, with a faint teal radial lift behind the emblem.
- **Blocks:** a scatter of small teal blocks gathering toward the bottom edge, echoing the art style's floor of blocks. **Fixed, hand-placed positions** — never random, or two backs would differ.
- **Emblem:** a glowing teal block held inside a knot of four angular chain links arranged as a rough hexagon — the creature caught in the chain, reduced to a mark.
- **Wordmark:** DAGLINGS in Chakra Petch beneath the emblem, widely tracked.
- **Trim:** a thin teal inner chamfer line, same even-ring geometry as the front (`c = chamfer − 2t − t√2`).

### 5a. Showcase

Clicking any card anywhere on the site brings it forward: it flies to a centred overlay over a dimmed backdrop, performing **one full 360° Y-rotation** during the ~900ms ease-out so the back passes the camera mid-flight and the card lands face-front. Front and back are 3D siblings with `backface-visibility: hidden` under a `preserve-3d` holder.

- The card is **moved**, not cloned, so its running foil and its tilt keep working while showcased; a placeholder of the same size holds the grid open so nothing reflows.
- Backdrop click or Esc returns it with a quick reverse.
- Under `prefers-reduced-motion`: no spin, no fly — it opens centred, instantly.
- **The grid never flips.** The 360 belongs to the showcase transition only; a hover-flip on a wall of cards is noise.
