# Report — overnight item 5: the roster at 150 species

Branch `scale/roster-150` · preview <https://scale-roster-150.daglings.pages.dev/daglabs.html>
· 7 commits on `main` 7a67828 · 2026-09-28 · full detail in HANDOFF §38

## How it was measured

`scripts/lib/synthetic-roster.mjs` builds the real 35 species in order plus 115
invented but legal ones (all 5 types, all 12 classes, 11 of 150 reaching band
16), each borrowing real art under its own filename so image requests and bytes
are honest. It is never written to `data/daglings.json`: `npm run perf:roster`
serves it by request interception, and `scripts/roster-scale.test.mjs` feeds it
to the pure modules. The pipeline was timed on scratch copies of the art.
**Caveat:** five other agents held the CPU near 100% for much of the run, so
counts (elements, requests, bytes) are exact and times show direction and rough
size only.

## Findings at 150

| surface | finding |
| --- | --- |
| **Daglabs** | the real break: 13,808–20,462 elements, 4.7 s to a full grid and 4.2–4.5 s to clear a filter on a throttled phone. Images were already fine (zero PNGs). |
| **battle fallback deck** | a bug: past 50 species the generated deck was one of every species — 150 cards instead of 50 |
| `data/daglings.json` | not a problem: ~44–48 KB (~13 KB gzipped), 1.6 ms to parse on a throttled phone |
| **deck builder** | cost follows the wallet, not the roster, but it had no search |
| campaign decks | still legal at 150, but only 8–17 of each 50 survive the theme; themed decks become 20–50 singles |
| odds | correct at 150, ~1 ms; the rules page's purple sentence is derived, so it stays true. 11 band-16 species move purple from 1 in 5.6M to 1 in 4.4M and gold from 1 in 116K to 1 in 91K |
| asset pipeline (forced rebuild) | 5.9 min at 35, 26.8 min at 150; `assets/daglings/` 229 → 961 MB; share images 17 → 70 MB |
| share images | ~470 KB each, served by nothing yet; the collection number is in their freshness record, so inserting a species mid-roster restales every image after it |
| silhouettes, home, trade, shop, My cards | nothing needed |

## What was implemented

1. **Daglabs builds cards as they approach** (`js/daglabs.js`): past 60 cells,
   every cell and its number is in the grid from the first frame (the catalogue's
   gaps stay in place), the first 24 cards are built at once, and the rest are
   built within a screen of view. At ≤ 60 the old path runs. At 150: 1.8 s to a
   full grid (was 4.7), 2,468–3,578 elements (was 13,808–20,462), 0.43–0.67 s to
   clear a filter (was 4.2–4.5). Flow: `scripts/clicks/daglabs-scale.mjs`.
2. **A Find box in the deck builder** (`js/deck-build.js`, `.dkfind`): every
   typed word against name, type and class; "N of M cards"; resets to page 1
   without a history entry; says so on a miss. **The one visible change.** Flow:
   `scripts/clicks/deck-find.mjs`.
3. **The fallback battle deck stays 50** past 50 species (`js/battle-pool.js`),
   one species per fiftieth of the roster by cost, seeded from the deal. **At 35
   the deal is asserted identical to before.**
4. **The asset pipeline runs four files at a time** (`scripts/lib/pool.mjs`,
   `ASSET_JOBS`, 1 for the old serial run) in the compositor, thumbnails and
   scene cutouts: 5.9 → 4.5 min at 35, composites at 150 1,054 → 507 s. A forced
   parallel rebuild reproduced every committed file byte for byte. Share images
   stay serial on purpose.
5. `npm run perf:roster`, `roster-scale.test.mjs` in `npm test`, PUBLIC.md
   lines, sw.js `v51-scale`, HANDOFF §38, a CLAUDE.md note.

**35 is visually unchanged.** Snapshot diff before/after: 2 of 62 captures
differ, both `deck-build-demo` (390 and 1440), and only by the Find box and the
52 px it pushes the grid down — intended. Every Daglabs capture is identical.

## Needs a decision

1. **How Daglabs should look at 150** — ~19,000 px tall at 1440: a denser binder
   view, sections by line or type, a jump-to-number box, or full virtualisation.
   A full scroll on a throttled phone still drops ~200 frames.
2. **Art in the repo** — ~1.5 GB at 150, redeployed on every push. Drop share
   images until something serves them, or make them JPEG, and take the
   collection number out of their freshness record.
3. **Campaign decks** — pin each duelist's species pool, or write the ten real
   decklists before the roster grows.
4. **Copy that counts species** — `index.html`'s Rumor ("the two kinds") and
   `lore.html`'s meta description ("thirty-five") are typed by hand; and every
   band-16 species changes the published purple and gold rates (announce it?).
5. **Title milestones stop at 24 species.**
6. **The lore page** needs the same lazy build if it gets an entry per species.
7. **Faster forced rebuilds** need worker threads (the compositor and scene
   cutter are JavaScript pixel loops).
8. **The service worker's art cache has no size limit** (~16 MB after one full
   Daglabs scroll on a phone at 150).
9. **The fallback deck's curve at 150** — 50 singles, no second copy of the
   cheapest.
10. **Flows fail on a freshly started dev server under load** — not this
    branch's; see "Tests".

## Tests

`npm test` green — every unit check, the new `roster-scale: ok (35 and 150
species)`, and 25/25 click flows (23 plus the two new) — **against a warm dev
server on this worktree** (`DAGLINGS_PORT=8930`). Runs that start a fresh server
fail the shop and Story flows on this machine under load, and an untouched copy
of `main` fails the same way: `isDevServer()` waits on `/__assets.json`, which a
freshly started `tools/serve.py` answers only after its first full content-hash
art check (HANDOFF §36). That predates this branch and is reported in the
overnight summary.

## Note on how this report was written

The subagent's harness blocked it from writing this file; the lead wrote it from
the subagent's report.
