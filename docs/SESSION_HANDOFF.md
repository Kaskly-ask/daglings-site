# Session handoff

Read this **plus `CLAUDE.md`**. Between them you should need nothing else to pick up.

Last commit: `510b6f2` — *"Red gets its recorded reveal; the sample ladder is complete"*.
Working tree at handoff: `css/card.css`, `css/site.css`, `docs/DAGLINGS_CARD_SPEC.md`,
`js/card.js`, `js/pack.js` — all of it the held batch below.

---

## 1. The held batch — uncommitted, awaiting one approval

Four threads, one commit. **Nothing commits until the owner approves the batch together.**

### a. Rounded card corners — DONE and verified

Cards moved from the site's chamfer to a physical-TCG radius: `--radius: 3.4667cqw`
(~26px at the 750px reference), **on cards only**. The chamfer remains the identity of
the site UI and is untouched.

The "corners still show a faceted POINT" report was chased and fixed. The audit found
**zero residual clip-paths** anywhere in the card. Two real faults:

1. **The four `.dc-card__side` edge planes were the facet.** They had been extended to
   full length (`top: 0; bottom: 0`) in an earlier round to close a gap at 90°. Their
   ends are square and they sit on the flip's **square** box, so at every corner they
   protruded past the rounded face as a hard right angle. Reverted to insetting them by
   the radius (`top/bottom: var(--radius)`, `left/right: var(--radius)`).
   The tradeoff is commented in place: a soft dark notch at the extreme ends when dead
   side-on, versus a hole straight through the card. The chamfer gave the hole.
2. **`.dc-card__frame` had `border-radius: 0`** while sitting 10.39px inside a
   13.07px-radius stock. Fixed with `border-radius: calc(var(--radius) - var(--border-w))`.

Nesting re-audit — every ring at `r − inset`:

| ring | expected | actual | |
| --- | --- | --- | --- |
| trim → stock | 13.07 | 13.07 | OK |
| stock → frame | 2.68 | 2.67 | OK |
| drop-shadow source (`.dc-card__slab`) | — | 13.87px radius | rounded, shadow silhouette matches |
| edge planes | 4, inset 13.87px | = the radius | OK |

Zoomed 4×-DPR corner shots (flat and tilted) show a continuous arc through trim, stock
and the printed rule. **Shown to the owner; not yet signed off.**

### b. Rest-state edge parallax inversion — DONE and verified

The revealed edge must appear on the side **lifting toward** the viewer, i.e. opposite
the cursor — the pointer side is being pressed down. Fixed in `.dc-card__slab`:

```css
transform: translate(
  calc(var(--card-edge-reveal) * (0.25 - var(--edge-x, 0) * 1.05)),
  calc(var(--card-edge-reveal) * (0.45 - var(--edge-y, 0) * 0.95))
);
```

Verified by a synthetic slow drag: every position correct, and the offset crosses zero
smoothly (dx 3.01 → 1.95 → 0.63 → −0.69 → −1.75 from far-left to far-right), so the edge
walks across rather than snapping sides.

`--edge-x`/`--edge-y` have exactly **one** consumer (that slab transform), and the slab's
`drop-shadow` carries no pointer-driven x-offset — there is no second inverted
relationship anywhere.

### c. Thickness system — built, awaiting two numbers

Two dials at `:root` in `css/card.css`:

```css
--card-thickness: 1.8667cqw;   /* 14px at the 750px reference */
--card-edge-reveal: 0.9cqw;    /* ~7px of stock showing under the face */
```

`--card-thickness` drives the 3D box (the front/back translateZ split **and** all four
edge planes, so they cannot drift apart); `--card-edge-reveal` is only how much the drawn
slab shows at rest. **Both are deliberately exaggerated** — 14px is roughly 4× real card
stock — so the system is visible while it is being tuned.

The root cause of the original "thickness isn't landing" was a broken preserve-3d chain;
`.dc-card` now carries `transform-style: preserve-3d`. A dev slider
(`attachThicknessDial()`, gated on the same `/__assets.json` dev-server check as the
stale-art banner) is live on the showcase for finding the values by eye.

**BLOCKED ON THE OWNER: the two dial values.** Nothing else here is outstanding.

### d. Spin easing — NOT IMPLEMENTED

Named as part of this batch twice, but no change has been made. The showcase spin is
still a single `easing: SHOWCASE_EASE` across `SHOWCASE_SPIN_MS`, which is why it reads
flat: it spends only **74ms within ±8° of side-on — 4.4 frames at 60fps — out of 1800ms**.
That number is measured, not estimated, and it is the real explanation for "the spin
effectively vanishes at side profile", not any flattening bug.

The work is to reshape `SPIN_KEYS`' easing so it **loiters through the profile** instead
of sweeping past. Confirm with the owner whether it joins this batch or ships separately.

### Debugging aid: `?freeze=`

`js/card.js` reads a `freeze` query param — `?freeze=90` (degrees, plus `&wobble=`),
`?freeze=spin`, or `?freeze=pause&t=430` (ms into the spin). The auto-open block
**must stay below `let devServer`** — it calls `isDev()`, and hoisting it above the
declaration throws a TDZ `ReferenceError` at module evaluation, which kills `card.js` and
blanks **every page on the site**. That happened once and only a headed browser caught it.

---

## 2. Committed and stable — don't re-litigate

- **The full pack-opening experience.** Suspense tear (3 rips, shakes, pauses) that
  *travels* from one end, with the strip reading as one continuous piece that bends
  rather than separate fragments; glow tell; deck visibly rising out of the torn mouth,
  gliding to centre stage while the pack is swept aside.
- **Baked pack wrapper.** The pack body is a rendered image at
  `assets/pack/pack-body.png` (1400×2100, clean alpha including between the serration
  teeth) with the CSS pack as fallback and small-variant. **The render is the truth** —
  overlay zones were moved to match it, not the other way round. This is locked Season 1
  packaging. Hand-authored CSS could not reach the reference's material quality; that was
  called rather than iterated on forever.
- **Sound.** Synthesized in `js/sound.js`, with a sampled reveal ladder
  (holo / red / gold / purple) and a recorded crinkle for the sweep. See CLAUDE.md's
  Sound section for the override convention — it is the authority.
- **Roll rules.** Pack size **10**, **no holo guarantee**. Gold per
  `docs/DAGLINGS_RULES.md` §3c — red + level 10 + extreme split — about **1 in 13k packs**.
- **PURPLE, the apex above gold.** Red + level **exactly 16** + a true extreme split
  (x/0 or 0/x). **It is now LIVE.** It was unpullable by construction for most of the
  project — no band reached 16 — and **Forgekin (10–16)** and **Overvolt (10–16)** ended
  that. Nothing in the roll engine changed to allow it: a band moved, which is the only
  lever purple was ever meant to have. Measured: `P(level = 16)` ≈ 6.2% on those two, so
  roughly **1 in 320,000 pulls of Forgekin or Overvolt**. Every other species still
  cannot roll one. `openPack()` still refuses to fabricate an illegal purple when forced
  on a species whose band cannot reach 16.
- **Ledger sweep + mint legality**, wallet / deck / shop / trading stubs with an honest
  ledger, multi-page site, DAGnight rebrand.

---

## 3. Standing rules

- **Show before commit on anything visual or taste-driven.** Screenshot or live page
  first, approval second, commit third. This has been the discipline all the way through.
- **Stale art derivatives: regenerate and commit without asking.** `npm run assets`.
  It is a mechanical consequence of an art change, not a decision.
- **Lowercase filenames, always** — art and audio alike. Windows is case-insensitive and
  a real web server is not.
- **Cards are rounded objects; the interface stays chamfered.** Two different materials,
  deliberately.
- **Messaging boundary:** mining is lore; users collect, open and own. Never copy that
  reads as an instruction to run a miner.
- **Any synth sound is overridable** by a recording at `assets/sfx/<name>` (no extension
  in the name; `.mp3`, `.wav`, `.ogg` tried in that order).
- **Read the docs in `docs/` before designing anything.** A gold gate was once invented
  from scratch when `DAGLINGS_RULES.md` §3c already specified it verbatim.
- **Verify, don't assume.** Headless captures under `--virtual-time-budget` have a
  **frozen frame clock**: rAF ticked 4 times across an entire run and CSS transitions
  never advance off their start value. Two parallax verification passes measured the
  harness rather than the card before this was spotted. If rAF or a transition sits
  between the input and the thing being measured, take it out of the loop (sync rAF shim
  installed before the module imports, `transition: none`) or capture from a real headed
  window.

---

## 4. Known open items

| item | state |
| --- | --- |
| The two thickness dial values | **Blocked on the owner.** |
| Dev thickness dial (`attachThicknessDial()` + `.dc-dial` CSS) | Delete once the values are baked in. Both halves. |
| `gold-reveal.wav` (2.5MB), `purple-pull.wav` (1.1MB) | Still WAV. MP3s dropped alongside are picked up automatically — `.mp3` is tried first. |
| `addTilt` duplication | 4 copies: `roster.js:78`, `home.js:19`, `open.js:98` (card scenes, `max` 8/9/8) and `pack.js:308` (a pack, different shape). Consolidate the three card ones at least. |
| Showcase rAF background-tab fix | **Landed.** `js/card.js:621` uses a forced reflow (`void unit.offsetWidth`) instead of an awaited rAF; the same fix is in `js/open.js`. An awaited rAF hung the entire opening sequence when frames stopped. |
| Foil band paint animation | Known perf watch on the roster grid — many cards, each animating a large painted gradient. Not yet a measured problem. |
| `gallery.html` | Superseded by `roster.html`; delete once nothing links to it. |

---

## 5. Traps this codebase has already sprung

Each of these cost real time. They are in the specs too, but they are worth one line here.

- **`clip-path` discards `border` and `box-shadow`; `border-radius` does not.** This is
  why the card silhouette is radius-based and why the slab uses `drop-shadow`.
- **`transform-style: preserve-3d` is destroyed by** `filter`, `opacity < 1`, `overflow`,
  `clip-path`, `mask`, `isolation`, `mix-blend-mode`, `backdrop-filter` and
  `contain: paint` — anywhere in the chain. This was the original flat-card bug.
- **Container query units (`cqw`) resolve against an ancestor container, never the
  element's own box.**
- **A WAAPI transform animation on an element replaces that element's transform list.**
  The showcase keeps flip, tilt and scene on three separate elements so the browser
  composes them instead of one overwriting another — that is what keeps the cursor live
  mid-spin.
- **The locked holo geometry in `css/card.css`** — the 135° band angle, `P=1180px`,
  `1668.77px`, the fully-off-card glare endpoints — each encodes a fixed bug. Do not tidy
  those numbers. Same for the gold and violet band geometry that clones them.
- **Page CSS must never style card internals** (see CLAUDE.md).

---

## 6. Card art is composited from cutouts (`card-compositing`)

**The cutouts are the source of truth now.** Adding a species's art is: drop
`<id>_blue.png` (and `<id>_red.png` if there is a red render) into
`assets/Daglings_NoBackground/`, run `npm run assets`, commit. Nothing else.
The full rule set is in CLAUDE.md under "Card art is COMPOSITED"; this is the
working behind it.

### What the run does

`scripts/composite-cards.mjs` is the first step of `npm run assets` (and of
`assets:check` / `assets:force`), so `make-square` and `make-thumbs` build the
`sq/` crops, thumbs and manifest hashes from the composites. Per species with a
cutout it writes three files to the paths `js/card.js` already reads — full-art
blue (1086×1448), windowed blue (`square/`, 1254×1254 — each master's native
size) and full-art red. Species with no cutout are not touched.

At the time of writing: **34 of 35 composited, 23 of them auto-red, 1
hand-made red kept (Weldpeck), 1 still on old art (Gravern, no cutout yet).** The run prints this at the end and
writes it to `assets/daglings/composites.json`.

### Placement — defaults and why

The figure is trimmed to its alpha bounding box and fitted, aspect intact, into
a box, standing on the box's floor and centred across it:

| layout | box (fractions of frame) | why |
| --- | --- | --- |
| full art | x 0.03–0.97, y 0.06–0.84 | The 5:7 card covers the 3:4 art, trimming ~2.4% a side, so 3% clears the trim. The floor at 0.84 is a little inside the bottom-30% chip zone on purpose: the chips are translucent, and feet under the text box stand on the grid, where a creature ending at 0.70 hovers. |
| window | x 0.03–0.97, y 0.04–0.95 | Nothing overlaps the window, so the creature can nearly fill it. |

A first pass at 0.07–0.93 / 0.10–0.80 read as a small creature in a big void
next to the old art; this is the second.

**Figures cut off by their own render.** Several cutouts run off their canvas
(Prismek's pipe, Weldpeck's post, Huskrit's legs, a claw here and there). Placed with air round
them, that edge would be a straight line through mid-card. So each side's
longest run of opaque border pixels is measured; at ≥1.5% of the side it counts
as cut and the figure is pushed so that side bleeds past the frame edge (both
opposite sides cut: it spans them; all four: it covers). Below 1.5% it is a
speck of spray or spark and nobody can see it is cut. The preview tags these.

**Per-species overrides** (all in `data/daglings.json`, only where needed):

| species | override | why |
| --- | --- | --- |
| coaxolotl | `art_scale 0.9` | Its splash is part of its bounding box and reached the card's side trim. |
| carapace, carapex, pinchill, barrelice, kindling, rublet | `window_scale 1.1`, `window_offset [0, 0.03]` | Cut on the right, so pushed to the right edge; in the square that left a quarter of the window empty. Larger and a touch lower reads as framed rather than shoved. Full art was fine as-is. |

Changing any of these marks exactly that species stale: each composite records
an **input key** — cutout bytes, master bytes, effective placement, `RECIPE` —
in `composites.json`, and a key mismatch is stale alongside the usual mtime
rule. `RECIPE` in the script is bumped when the compositing code changes.

### Auto-red, and what was chosen

A species with no `_red` cutout gets a red derived from its blue one. Not a
photo negative — inverting lightness turns every ink outline white. Lightness
is kept and hue is **mirrored**, `h' = 200° − h`: blue/cyan land on crimson, any
true red already on the creature goes blue (which is what the hand-made reds
do — Coaxolotl's fins). Oranges, browns, golds and tans (12–70°) are protected,
because the hand-made reds keep them and mirroring them turns lava and fur
teal. The ramp out of that band is 6°, and inside it the mirrored colour is
**blended in RGB**, never reached by turning the hue part-way: a partial hue
move travels round the wheel, and it bit twice — the first pass (band 25–70°,
12° ramp) gave Kindling green lava, and the second gave Scalder's fins a
magenta-to-violet rainbow fringe.

What that looks like: cool creatures (the Carapace line, Pinchill, Barrelice,
Kiwatt's lightning) come out convincingly red. Warm and earthy ones (Bramblet,
Dredgill, Dredgmaw, Rublet, Huskrit, Ruckus) barely change — their red card is
carried by the red void — and the lava species (Forgeling, Forgekin, Gloamaw)
turn their red-orange cracks blue. **Every auto-red is a first pass to be
replaced by a `_red` cutout**, and the preview filters to them.

**A hand-made red is never overwritten by auto-red.** A species with a real
`<id>_red.png` render and only a blue cutout keeps the render on its red card
(flagged `kept`) — Weldpeck is in exactly that state today, and Sapsik was
until its red cutout arrived. Detection: a red portrait that exists with no recorded
composite key. So **do not delete `composites.json`** — without it every
auto-red would look hand-made on the next run and be frozen.

### The alpha check

Every cutout is read raw (never through `ensureAlpha`, which fabricates an
opaque channel) and must have ≥5% transparent pixels and ≥50% of its border
transparent. A failure is loud, and that file is skipped. All 44 cutouts pass.

### The preview, and the "before" art

`/dev/composites.html` on the dev server. It lives in `dev/` so
`scripts/check-sw.mjs` (root pages and `js/` only) does not demand it be
precached; it is not in the nav; and it gates on `/__assets.json`, so in
production it prints one line and fetches nothing. It shows the 400px thumbs
(each links to the full PNG), card guides (5:7 crop, name bar, bottom 30%), and
filters for auto-red / kept / old art / cut at source.

The art each card showed before its first composite is archived once as 540px
WebPs in `assets/daglings/precomposite/` (~4.8MB), never overwritten, never
precached. Delete the folder whenever the comparison stops being useful; the
originals are in git history regardless.

### The dev server knows too

`tools/serve.py`'s stale list (and so the in-page banner) now includes a
cutout or master newer than its composite, and a cutout that has never been
composited. The placement key it leaves to `npm run assets:check`, which has
the hash.
