# DAGLINGS — Card & Finish Spec (v1 — LOCKED)

The living visual spec is the "Daglings Card Frame" canvas (claude.ai artifact). This doc records the decisions so they survive outside it. Cards on the canvas are display mockups — the gold board shows a level-1 gold, which is not a legal roll (gold requires level 10+); it exists to show the finish.

## 1. Card architecture — TWO LAYOUTS

- Card ratio 5:7 (mock at 750×1050).
- **Card corners: 26px diagonal chamfer (cut corners, never rounded), via clip-path.**
- **LOCKED — full art is exclusive to holo finishes.** Blue holo, red and gold are full-art; plain blue is windowed. The layout is resolved from the finish, never chosen separately — being full-bleed is part of what a holo *is*, and it is the thing a plain card visibly lacks.

Shared by both layouts:
- Name (+ "Tangled Dagling" subtitle) with the LV hex-block badge. Level appears once — it IS the cost.
- Type pill (+ finish badge) with "BLOCK WIDTH n" tag right → text box (ability or flavor) → stat bar (ATK left / DEF right, biggest numbers on the card) → footer (DAGLINGS · SEASON n · ### · finish | KASPA L1).

### 1a. FULL ART (blue holo, red, gold)

- Generated art (3:4, void included) fills the ENTIRE card face, object-fit cover (~5% side trim).
- All UI floats over the art as translucent chips (rgba dark panels ~0.84, 1px borders).
- Name chip sits in a top bar; everything else stacks at the bottom.
- Art composition rule: creature focal point in the upper two-thirds; bottom ~30% is overlay territory. The bottom stack must stay inside that 30% — it is not allowed to climb into the focal area.

### 1b. WINDOWED (plain blue)

- Art sits in a **square (1:1)** chamfered window across the top, with a thin type-color trim. Below it, a solid frame panel carries the name bar, type pill, block-width tag, text box, ATK/DEF bar and footer. Nothing overlaps the art.
- Same 26px cut corners on the card itself; the window uses a smaller 2.2cqw chamfer.
- **The square art is a pre-generated crop, not a CSS fit.** `scripts/make-square.mjs` writes a 1:1 crop of every variant to `assets/daglings/sq/`: full image width, anchored near the top (the locked art style puts the focal point in the upper two-thirds). Per-species nudging via `crop_y` in `data/daglings.json` — 0 = flush top, 0.5 = centred, default 0.1.
- Because window and art are both 1:1, `object-fit: cover` fits exactly: no letterbox, no backfill, no seam.

*History: a windowed layout was tried once before with the raw 3:4 art `contain`ed into a landscape window, which needed a void backfill and a vignette to hide the letterbox seam. That version was rejected. Square crops remove the whole problem — the window and the art are the same shape — which is what made the layout worth reinstating.*

**clip-path trap (bitten three times).** clip-path discards any `border` or `box-shadow` on the element it clips — they are drawn on the element's *rectangle*, so the corners are cut away and a border survives only as edge slivers. Anything that needs a clipped outline (the card trim, the art window trim, the LV hex badge) is built as two stacked clipped layers: an outer one filled with the trim color, and an inner one inset by the trim width. Outer glows use `filter: drop-shadow`, which follows the clipped silhouette. For an even trim around a 45° cut, the inner chamfer is `c = chamfer − 2t − t√2`, not the outer chamfer.

## 2. Finishes

| Finish | Layout | Art | Frame | Type shown | Badge | Foil |
|---|---|---|---|---|---|---|
| Blue plain | **windowed** | blue variant, square crop (`sq/`) | dark navy #10151f | own type | — | none |
| Blue holo | full art | blue variant | dark navy | own type | — (HOLO in footer) | rainbow |
| Red | full art | red/inverted variant | red-shift #170f14 | OPPOSITE type | HOLOGRAPHIC (red) | rainbow (always) |
| Gold | full art | red variant + gold grade | gold trim #f2c94c, gold stats | OPPOSITE type | HOLOGRAPHIC (gold) | GOLD foil (exclusive) |

- Red rule (replaces "reversed wheel"): a red card BECOMES the type its species normally beats. Opposite mapping: Heat→Root, Root→Ground, Ground→Surge, Surge→Coolant, Coolant→Heat. Same stats, same ability. The card simply prints the opposite type; no special mechanic to teach. (A red may carry its origin type's signature ability — the tell of what it was.)
- Gold gate: red + level 10+ + true extreme (x/0 or 0/x). Unchanged.
- Gold art pipeline: NO unique gold art. Gold = red-variant art + programmatic gold grade (color-blend #e8b84b @0.92 + soft-light #8a5f14 @0.45) + gold frame. Zero extra art cost, perfectly consistent.

## 3. Holo effect — LOCKED recipe (the "barberpole" construction)

Two layers between art and UI chips:

**A. Band layer** — fixed diagonal color bands scrolling one direction.
- Angle MUST be 135° (or 45°): screen-periodic angles are the only ones that tile seamlessly. (115° caused the original seam — structural, unfixable.)
- Stops in px. Rainbow spectrum: cyan(80,220,255) → mint(120,255,200) → gold(255,230,120) → pink(255,120,200) → violet(140,120,255) → wrap, 236px apart, cycle P=1180px, alpha 0.55.
- Gold foil spectrum: gold(255,215,110) → cream(255,245,200) → amber(240,180,70) → pale gold(255,230,150) → deep amber(230,160,60) → wrap, same geometry, alpha 0.6.
- background-size: exactly P×√2 square (1668.77px). Loop: background-position 0 → P√2 horizontally. Both are required for zero seam and zero loop-pop.
- Speed: one full cycle per 4s, linear. Blend: color-dodge. Opacity 0.30 (blue/gold), 0.26 (red).

**B. Glare layer** — white sheen bar, 45% card width, rotated 18°, gradient transparent→white(0.18)→transparent, blend overlay, crossing every 6s ease-in-out.
- CRITICAL: keyframe endpoints must place the bar FULLY off-card on both sides (rotation widens its footprint; use ≈ −120% → +380% translateX). On-card endpoints cause a periodic flash — this was the hardest-to-diagnose bug of the build.

Game-client note: reproduce as shader (bands + glare, additive over art); tilt/pointer can drive the glare angle. The two bug classes to avoid are documented above.

## 4. Assets & pipeline

- Art is generated per the locked style header (DAGLINGS_ART_PROMPT.md), void included — the card needs no separate background asset.
- Red variant art: generated via the red modifier prompt (inverted palette, red void).
- Blue holo: blue art + rainbow foil. Red: red art + rainbow foil. Gold: red art + gold grade + gold foil.
