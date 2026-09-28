# Report — overnight item 6: three starter decklists

Branch `design/starter-decks` · preview <https://design-starter-decks.daglings.pages.dev>
· 4 commits on `main` 7a67828 · 2026-09-28 · the method, both matrices, the
lists and all fifteen iterations: `docs/private/ops/DESIGN_STARTERS.md`

**The product is still not on sale**: `data/pricing.json` `starter` is
`available: false`, and `scripts/starters.test.mjs` fails if that changes.

## Two premises in the brief that are not in RULES

- **RULES §2 has no level curve.** The campaign decks' curve was used
  (`CURVE` in `scripts/lib/campaign-decks.mjs`): 16 cards at levels 1–3, 16 at
  4–6, 11 at 7–9, 7 at 10–16.
- **RULES §7 has no copy limit**, and the builder enforces none. Two copies (the
  community decklists' limit) cannot fill Ground/Coolant, which has only 13
  species, so `maxCopies` is 4. **Both are decisions for the owner.**

## The lists

Fifty individuals each (`{species, level, atk, def, finish}`), on the curve, at
most four copies of a species; every roll passes `validateRoll`; no true-extreme
splits. Exactly one holo per list, on its highest-level card (its `signature`,
per RULES §3b); the other 49 are plain.

| list | types | level total | attack lean | holo |
| --- | --- | --- | --- | --- |
| Wildfire `heat-root` | 38 Heat, 12 Root (every Root card allowed) | 276 | 42 | Forgekin 13 |
| Permafrost `ground-coolant` | 27 Coolant, 23 Ground (all 13 species) | 275 | 24 | Carapex 14 |
| Static Front `surge-coolant` | 28 Surge (all allowed), 22 Coolant | 273 | 32 | Overvolt 14 |

Names and blurbs are placeholders in the house voice.

## Head to head (the target: 45–55%)

Win rate of the first-named list; 800 games a cell, the same tier on both
seats, seats swapped on every seed, on two seed sets the tuning never saw;
95% interval about ±3.5 points.

| | Wildfire v Permafrost | Wildfire v Static Front | Permafrost v Static Front |
| --- | --- | --- | --- |
| Easy | 42.1 | 38.1 | 50.3 |
| Medium | 54.5 | 49.8 | 52.6 |
| Hard | 50.2 | 52.8 | 54.3 |
| Ultra | 52.8 | **55.1** (51.7–58.5) | 50.1 |

- **At Medium, Hard and Ultra, eight of nine cells are in band; the ninth is
  55.1%.** (Commit 74fbd88's message says all nine are in band; this table is
  right.)
- **Easy is out of band on purpose:** Wildfire stayed near 38–43% on every
  iteration, and every change that pulled it in at Easy pushed it well past 55%
  at the three competent tiers.
- **The seat matters far more than the list:** whoever goes first wins 54–70%
  of these games, well above the 54.5% on record; the seat swap cancels it in
  the numbers. That interacts with item 3 (the block economy), whose ramp moves
  first-player advantage.

## Against the campaign

Each list against all ten duelists at every tier, 200 games a cell (±7 points).
**Type matchups decide these games, not the lists**: cells run from 3% to 97%
(Static Front beats the Coolant duelists, Pell and Wren, 88–95%, and loses to
the Ground ones, Marrow Vey and Ilse Varga, 3–32%). Averages at Medium and up:
Wildfire 64–68%, Permafrost 58–59%, Static Front 55–57%. **Early walls at
Easy:** Pell beats Wildfire ~87% and Marrow Vey beats Static Front ~87% — a
consequence of the placeholder campaign decks, to settle before a starter is
sold.

## What moved the numbers (15 rounds, 29 variants)

Equal level totals come first — a 45-level gap was worth ~30 points of win
rate. Only cheap cards matter; cards above level 6 are rarely played. The fine
lever is the attack/defence lean of two or three cards at level ≤ 6.

## Files

- `data/starters.json` — the lists, `productEnabled: false`, the declared curve,
  `maxCopies` and `levelTotalTolerance`. PUBLIC: a fixed product's contents are
  owed to a buyer, and every species in it is released.
- `scripts/starters.test.mjs` — in `npm test` and `npm run verify`: legality,
  the curve, copy limits, the one holo, level totals within 3, and the starter
  staying `available: false`. PUBLIC, opted into the mirror in `.gitattributes`.
- `scripts/starter-arena.mjs` — `npm run arena:starters` (`--offset`,
  `--opponents campaign|all`, worker threads). PRIVATE-OPS.
- `data/pricing.json` — only `unavailableWhy` changed (it said the lists "do not
  exist yet"); `available` is still `false`; the shop does not read that text.
- `sw.js` not bumped — no shipped css or js changed.

## Tests

Full `npm test` passed (exit 0, 23/23 click flows).

## Loose ends

- `js/shop-page.js` (~line 765) still says the lists do not exist — left alone so
  this branch ships no js.
- Before a starter can be sold: opening a starter (not built), per-copy serials,
  whether Easy should be balanced too, the campaign's early walls, and the two
  RULES decisions above.

## Note on how this report was written

The subagent's harness blocked it from writing this file; the lead wrote it from
the subagent's report.
