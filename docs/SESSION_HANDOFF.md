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
