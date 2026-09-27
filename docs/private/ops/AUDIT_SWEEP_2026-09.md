# Repository sweep — 2026-09

Branch `sweep/2026-09`, measured against `main` at `e4ca331` (sw.js v46).

This is Phase 1: measure and report. Nothing in it was changed to produce it.
Phase 2 (the fixes) is recorded in **Outcome** at the end, which was added when
it finished.

**The rule for Phase 2 was no change to what the site does, how it looks or how
it sounds.** So every finding below that WOULD change something a player sees
is reported and left alone, in its own section: *Found, and deliberately not
fixed*.

## How it was measured

| dimension | tool |
| --- | --- |
| JS dead code, cycles, boundaries | an import graph built with acorn over every `<script>` in every page, `sw.js`'s precache list, dynamic `import()` (including inside puppeteer `page.evaluate`), namespace member reads and the `data-act` dispatch tables. knip was not used: it has no idea an HTML page is an entry point. Every "dead" claim was then grepped across html, css, json, md, py and txt. |
| JS undefined / unused names | eslint 8, `no-undef` and `no-unused-vars` only, over `js/`, `dev/`, `sw.js` and `scripts/` |
| CSS | every rule parsed with its `@media`/`@container` nesting; class tokens from html, js, json and `sw.js` (tests never count as use); one-word classes (`.step`, `.strip`) re-checked for a real class context, because plain token matching finds them in prose; the 64 runtime-built class names checked by hand against the values the code can produce |
| Assets | a fetch log of a crawl at 1440×900 and 390×844 of every page, with the stub wallet, the 18+ gate, all five Daglabs finish tabs, three forced pack opens, a quick duel, and in Story every Scenes-menu item of all ten duelists clicked to the end (63 scenes per viewport), the barks, Ladder complete, the opening and a dev duel against each duelist. Plus a static reference scan, and the inputs and outputs of every script in `npm run assets`. |
| Shipped bytes | CDP `encodedDataLength` per page, first load, cache disabled, empty storage |
| Docs | every `##`/`###` section of HANDOFF classified against the code; every `HANDOFF §` reference from code, CSS and docs traced; `git log -S` for renames |
| Tests | every step of `npm test` timed; the two failing flows run alone, repeatedly, under synthetic CPU load, and against a fresh server on another port; connections mapped to server PIDs with netstat |

## Ranked findings

Risk is the chance that acting on it changes what a player sees or breaks a
contract. Size is lines or bytes. Highest-value first.

| # | finding | size | risk of fixing |
| --- | --- | --- | --- |
| 1 | **The intermittent test failures are four orphaned dev servers co-bound to :8731** (see Tests) | the whole gate | none (tooling) |
| 2 | **`sizes` hints pull 1.4–2.7 MB PNGs into small card slots**: Daglabs 21 MB on load, 63 MB scrolled; battle at 390 pulls 8.9 MB for 41px cards | tens of MB per visit | **visible** (which resolution a player gets) |
| 3 | 34 `sq/` crops no card can request, and their 34 thumbs | 79 MB in the tree | none |
| 4 | HANDOFF is 5,374 lines, with 329 lines of stacked merged-branch history in §16 and wrong pointers in CLAUDE.md, code and docs | ~1,100 lines | low (reasoning must survive) |
| 5 | `el()` copied into 24 files; five other helpers copied 2–5 times | ~280 lines | none if byte-identical |
| 6 | The printed red card and the engine each carry their own type wheel | 7 lines | a divergence would print one type and battle as another |
| 7 | Pages import purchase and mint straight from the fake ledger, so going real would not be the promised small change | 2 imports | none |
| 8 | Five click flows can pass with their feature broken, and the harness hides a page that never boots | — | none |
| 9 | Dead exports and unreachable branches | ~150 lines | none |
| 10 | Eleven files over ~800 lines (seven JS or script, four CSS) | 16,900 lines | low if the seam is real |
| 11 | Page CSS on the battle page styles the cards in the play and graveyard sheets | 2 rules | **visible** |
| 12 | Dead CSS, all in `site.css` | ~2.5 KB | none |
| 13 | Comments that explain code by the 150/90px card tiers CLAUDE.md says were deleted | 9 places | none |
| 14 | Unlinked pages precached into every installed reader's app | 3 pages | none |

---

## 1. Dead code

### JavaScript

**No module is unreachable and there are no import cycles.** All 58 `js/`
modules are reachable and all are precached. What is dead is inside them:

| item | where | lines |
| --- | --- | --- |
| `getDeck`, `renameDeck`, `removeCard` — superseded by the builder's working copy and `commitDeck` | `js/decks.js` | 25 |
| `STATUSES`, `tradeHolding`, `resetTrades`, the `PLAYER_ADDRESS` re-export | `js/trade.js` | 28 |
| `isGuest`, `FAKED_EXPRESSIONS` (describes a rule nothing enforces), `resolveLayout` | `loaner.js`, `scene-cues.js`, `card.js` | 9 |
| `case "hand"` — no control emits `data-act="hand"` | `js/battle-page.js:580` | 1 |
| `lastCost` and its write-only diagnostic; its comment says `ai-arena.mjs` reports it, which it does not | `js/ai-search.js` | 9 |
| `figureKey` — written twice, never read | `js/cutscene.js` | 3 |
| `probeRaw`, `mean`, `clickIn`, `PACK_USD`, `rng`; unused imports in 7 scripts | `scripts/` | ~25 |
| `node_modules/lighthouse` — installed, in neither `package.json` nor the lockfile | untracked | — |

About 45 more exports are used only inside their own file. Dropping `export`
changes nothing, and it was not done: it is churn with no reader.

**Kept on purpose, though nothing calls them:** the four `forget(address)`
functions and `forgetAnswer()`. Each is commented as the answer to "reset my
data" that is not "clear all site data", and `agegate.js` says the
responsible-play panel is meant to offer it. `getStatus()` (wallet contract),
`toJSON()` (match-log server contract), `sampleInfo()` (diagnostic) and
`destroyTilt()` (documented API) also stay.

**The dev thickness dial** (`attachThicknessDial`, ~55 lines plus `.dc-dial`
CSS) is marked TEMPORARY and has been an open item since §16 was written. It
is dev-gated, but it costs production one `/__assets.json` 404 per page that
opens a showcase. Deleting it removes a tool the owner may still want, so it is
an open item, not a Phase 2 deletion.

### package.json scripts

- `check:odds` — an alias for a test `npm test` already runs; nothing mentions it.
- `scene-art` — the same shape as `portraits` and `og` (one pipeline step on its own). Kept, and now listed in HANDOFF §1.
- `scripts/check-mobile.mjs` is described in CLAUDE.md as a gate but had no npm script.

### Data fields nothing reads

| field | file | verdict |
| --- | --- | --- |
| `identity`, `treasury`, `mint`, `burn.label/note`, `api.source/unit`, `explorer.transaction` | `data/chain.json` | keep: placeholders for the purchase contract (HANDOFF §22e) |
| `evolves_to` | `data/daglings.json` | keep: CLAUDE.md calls it lineage metadata |
| `_note`, `_counts`, `_authors`, `_random`, `unavailableWhy` | `decklists.json`, `pricing.json` | keep: in-file documentation |
| `cutscenes[]._cutscene` | `data/campaign.json` | a parser flag leaking into the output; harmless. Not changed, because the output is drift-checked against the docs. |

### CSS

**About 2.5 KB is dead, and all of it is in `css/site.css`.** The other eight
stylesheets are clean, all 41 keyframes are referenced, and every `[data-*]`
and ID selector has a live writer.

- `.steps`, `.step*` and `.step__tag` (the old "How mining works" section), `.finishes` and `.finish*` (the old "4. Finishes"), `.strip*` (only `dev/composites.html` builds a `.strip`, and it does not load `site.css`), `.section--alt`, `.tradebar__mine`, `.record__hex`, `.bands__copy`, `.square`, and `.display` / `.steps > *` / `.finishes > *` from shared selector lists.
- `--void-deep`, a custom property nothing reads.
- Three declarations that never win: `.dkcard__view { opacity: .85 }` under `hover: none` (a later block sets `.9`), the first `.band` transition, and the 520ms `.opening__pack` transition in `open.css` (a later rule sets 700ms, which is what plays).

HANDOFF said `.steps`, `.step*` and `.bands__copy` were kept in case "The
First" section came back. Git has them if it does.

### Unlinked pages

`gallery.html` + `js/gallery.js` (CLAUDE.md: "delete it once nothing links to
it" — nothing does), `card-material-preview.html` and `pack-preview.html`. All
three are precached into every installed reader's shell. `gallery.html` alone
transfers 42.7 MB on first load at 1440.

## 2. Duplication

| what | copies | identical? |
| --- | --- | --- |
| `el(tag, class, text)` | 24 files | yes, in six textual variants |
| the decoration LCG | `card.js`, `pack.js`, `open.js`, `share.js` (and `stub-ledger.js`) | yes; share's guards a zero seed |
| `isDevServer` / the `/__assets.json` probe | `chrome.js`, `card.js`, `shop-page.js`, both dev tools | `shop-page.js`'s lacked `cache: "no-store"` |
| the type wheel | `card.js OPPOSITE_TYPE`, `battle-engine.js BEATS`, plus the five-type list in `daglabs.js` and `card-sort.js` | yes today, and they decide the same thing: a red card's type |
| the per-address localStorage read/write | `journal.js`, `notes.js`, `responsible.js`, `campaign.js` | three identical; `campaign.js` returned a non-object value as-is |
| `FINISH_ORDER` | `odds.js`, `daglabs.js` | yes |
| storage keys retyped in checks | `check-mobile.mjs` ×3, `story-dev.mjs`, `responsible.test.mjs` | yes — and a key bump would hollow those checks out silently |

**Deliberately not merged:** the two mulberry32 generators (`battle-engine.js`
and `roll.js`). One is part of the match-replay contract and the other is the
mint roll. The `prefers-reduced-motion` check is copied ten times, but three
copies snapshot the setting at load and seven read it live, so merging them
would change behaviour. The pointer-tilt copy in `open.js` differs from
`tilt.js` in a way that would change the reveal grid.

## 3. Module boundaries

- **No import cycles.** No component imports a page module.
- **Pages reach into the fake chain.** `shop-page.js` imports `packsOf, addHeld, heldOf, takePack, mint, payForProduct` from `stub-ledger.js`, and `story.js` imports `mint`. CLAUDE.md's promise is that going real touches `wallet.js` and `trade.js`; these two pages would break too.
- `pwa.js` loads on every page and pulled in `chrome.js` → `wallet.js` → `stub-ledger.js` → `roll.js` to run one fetch.
- `home.js` and `rules.js` look up card-internal `.dc-*` classes to draw their diagram wires. They only read them, but renaming a card class would silently detach a wire. Reported, not changed.
- **Page CSS styling card internals: one live leak** — see *Found, and deliberately not fixed*.

## 4. Unused assets

`assets/` is 593 tracked files, 455.4 MB. By what reaches them:

| class | files | MB |
| --- | --- | --- |
| runtime — fetched in the crawl | 244 | 170.1 |
| runtime — reachable only via a larger srcset candidate, a `<picture>` fallback or a meta tag | 43 | 54.4 |
| dev-only (`/dev/composites.html` before-images) | 69 | 4.2 |
| pipeline sources (cutouts, masters, portraits, card backs, pack and deck sources) | 63 | 123.8 |
| **pipeline intermediates no page can request: `sq/` crops** | 34 | **74.3** |
| **orphans** | 106 | **24.9** |
| unsure: blue scene cutouts no current line stages | 34 | 3.7 |

The orphans:

| what | files / MB | why nothing reads it |
| --- | --- | --- |
| `og/<species>.png` | 35 / 16.3 | only `og/daglings.png` is in any meta tag; `make-og.mjs` generates the rest ahead of a per-card share route that does not exist yet |
| `thumbs/sq/*` (not Gravern) | 34 / 1.6 | made from the orphaned crops above |
| `pack/pack-body.png` | 1 / 4.1 | the site uses the WebP; the PNG is written as the "delivered pair" |
| `scene/creatures/*_red-*` | 22 / 2.2 | `figureOf()` in `cutscene.js` is only ever called for blue |
| `scene/voids/cardbackground_3x4_blue-1080.webp` | 1 / 0.04 | `voidFor()` takes the widest void of a colour, and blue has the 4x4 |
| `precomposite/*_red.webp` | 10 / 0.6 | the dev page never shows a red before-image (but `composites.json` still names them) |
| `.gitkeep` ×3 | 3 / 0 | the directories have files |

The questions asked, answered:

- **The original baked-background art in `assets/daglings/*.png`** is gone already. Those paths are now the compositor's OUTPUT, and all of them are runtime art (the 1086w srcset candidate, the eager hero, the pack front). `gravern_blue.png` is the one source left, because Gravern has no cutout.
- **`precomposite/`** is the one-time "before" archive for `/dev/composites.html`. It is live dev data. CLAUDE.md already says to delete it whenever the comparison stops being useful: an owner call.
- **Old square crops:** the 34 above. **Old thumbs:** only those made from them. **Red square crops:** none exist.
- **Portrait originals that were re-cut:** none. The 10 portrait PNGs are sources, and all 20 WebPs are fetched.
- **Scene art no scene references:** the 22 red cutouts, one void, and 34 blue cutouts reachable only if a future line names that species.
- **Sound files nothing plays:** none. All five are fetched on the shop page. The reverse is the finding: **every page that plays a scene makes 12 same-origin 404s**, because `SCENE_SAMPLE_NAMES` preloads four sample names that have no file, three extensions each.
- **OG images for cut species:** none. The 35 match the current roster exactly.
- **Anything unreachable from a page, a scene, the manifest or the service worker:** the tables above, and nothing else. The precache holds nothing dead beyond the unlinked pages.
- `docs/private/ops/pack-reference.png` is loaded by nothing but is cited as the material reference by `css/pack.css`, `js/pack.js` and `docs/private/ops/PACK_ASSET.md`. Keep.

**One pipeline trap found on the way:** asset freshness is mtime-based, so a
fresh clone or a new worktree reports every derivative stale. `assets:check`
is described as "for CI", and on a CI checkout it would fail every time.

## 5. Stale docs

- **Species names.** Renamed: Triblidag → Carapip, Gunkra → Pitchling, Cremor → Megabyte (art file), Geyserfin/Geysergil → Scaldra (art file), Steagle → Scalder (inferred from the evolution line and the flavor; there is no rename commit), Dredghmaw → Dredgmaw. Cut: Voltrahound, Cindercub, Gattlurk, Wispire. They lived in `PROJECT_BRIEF` (as canon), `BASE_ROSTER` and `ART_PROMPT` history. **One is in locked copy: "Wispire-type" in `DAGLINGS_CAMPAIGN_CAST.md:76`**, which generates `campaign.json`. It is flagged here and not edited. The battle engine's placeholder pool uses retired names on purpose, per its own comment.
- **`ROSTER_EXPORT.txt`** matched the data on 35/35 names, types, classes and bands, but three flavors (Ruckus, Brontle, Galvin) predate the last flavor edit.
- **HANDOFF.md.** Every section was classified. Well over a thousand lines are history whose conclusion is already in CLAUDE.md or a later section: §16's stacked "Superseded — this was the state before…" blockquotes (329 lines), §2, §5, the branch/preview/version intros of §17–§31, and verified-number tables. About 35 references from code, CSS and docs cite HANDOFF sections by number, so **renumbering would break them**.
- **Wrong pointers:** CLAUDE.md cites §30a for the work-cap rule (it is §31a); `js/cutscene.js` and HANDOFF §33c cite "HANDOFF §5" for a trap that was only in `SESSION_HANDOFF.md`; `rules.html` and `js/rules.js` point at a HANDOFF heading "Rules page" that does not exist (§19d); HANDOFF §34 points at a `SESSION_HANDOFF` §6 that does not exist.
- **Wrong in place:** §23a describes the baseline-plus-negative-margin alignment that §23g calls silently wrong; §29 "Cost" describes a 150ms clock cap that `STATE_BUDGET` replaced; §33f says the twins cross the stage; §25 describes a `scripts/check-battle.mjs` that does not exist; §1 says 22 gating flows (23).
- **`docs/SESSION_HANDOFF.md`** predates HANDOFF and is mostly stale. Two things in it exist nowhere else: the full list of properties that destroy `preserve-3d`, and the WAAPI transform-list trap.
- **Audits.** `AUDIT_2026-09.md` is fully resolved (its regulatory checklist is still live). `AUDIT_CUTSCENES.md` is not: code cites it as the slot list and the cue vocabulary, and it had drifted (26 of 35 cutouts where there are 34; the twins' old staging; a cue table missing `cast`, `voice`, `figure` and the four stage-direction cues).
- **PROJECT_BRIEF** still lists dropped class level gates, evolution at 75% of level (engine and rules say half), a gold gate with no ceiling, and the retired Cyborg class. **CARD_SPEC §5** (locked) describes the old card back.
- **CLAUDE.md** says Daglabs has four finish tabs (five), its "Adding a creature" example uses the retired singular `class` key and a band Pinchill does not have, it has an empty `## Card system` heading, and it undercounts the renders that arrive with a baked checkerboard.
- **Scratch files:** `docs/.gitkeep`; the three unlinked pages above.

## 6. Tests

### Runtime

The baseline `npm test` took **9m18s and failed**: 21 of 23 gating flows, 7
assertions.

| part | time |
| --- | --- |
| unit checks (15 scripts) | ~47s, 78% of it `campaign-decks` and `battle-rules` |
| gated click flows | ~473s |
| **of which fixed sleeps** | **~242s** — every `open()` slept 2.2–3.2s whether or not the page was ready; `deck-builder` alone had 26.8s of fixed waits, `shop-agegate` 2.4s on each of seven pages |
| battle-turn (not gated) | 184s — up to three whole games against a live AI |

### The intermittent failures — the cause

**Four `tools/serve.py` processes were listening on 127.0.0.1:8731 at once**:
orphans from earlier sessions, started 9/24 and 9/25. Three predate the fix
that raised the listen backlog from 5 to 128.

- `allow_reuse_address = True` is `SO_REUSEADDR`, and **on Windows that lets a second process bind a port that is already listening.** So restarting the server after the backlog fix added a new one beside the old ones instead of replacing them.
- The oldest listener got every connection: 39 of 40 test connections were accepted by the 3-day-old backlog-5 process.
- `ensureServer()` reused whatever answered on the port, so `npm test` never started the current server.
- Backlog 5, HTTP/1.0 (a new connection per module) and a CPU-starved accept loop produced `ERR_CONNECTION_REFUSED` on random module imports, **but only under load**. That is why flows passed alone and failed in a full run.

**It was silent** because the harness dropped every "Failed to load resource"
error regardless of origin, had no `requestfailed` listener, and never checked
that a page booted. A page whose modules never loaded simply read as "expected
Ultra, got undefined" or "log had 0 entries". A refused `/__assets.json` also
made `isDevServer()` false, which registered the service worker on the dev
server; the worker then controlled the next flow's page in the shared browser.

**Proof:** the unmodified gate, run twice at the same moment under the same
load, got **12/23 against :8731 and 23/23 against a fresh server on :8751**.

`battle-turn`'s flakiness is a different class: every deal is seeded from
`Math.random()`, so each run is a different game.

### Overlap

Flows that walk the same path: `pack-purchase` and `pack-reveal` (a whole
10-card reveal twice); `shop-agegate`, `shop-odds` and `shop-limits`;
`daglabs-titles` and `share-images`; `deck-notes` and `deck-lists`;
`story-loss` and `story-reward`; and `battle-difficulty`'s turn, which is the
first iteration of `battle-sheets`' loop. No unit test duplicates another.

### Flows that could pass with the feature broken

1. `story-loaner` "no card reached any wallet" always passed: it read the holdings of a wallet that is never connected.
2. `battle-difficulty` passed if End turn did nothing: the wait accepted the End button still being there.
3. `journal` never exercised duel → journal; it called `logDay()` directly.
4. `story-ladder` "progress does not leak between wallets" was a tautology, because nobody had beaten Pell yet.
5. Every negative check made after a navigation ("stays disconnected", "home shows no journal") passes on a blank page. Set active was never actually clicked anywhere.

## 7. Size

| file | lines |
| --- | --- |
| `css/site.css` | 4,104 |
| `css/card.css` | 1,968 |
| `js/card.js` | 1,621 |
| `js/battle-page.js` | 1,564 |
| `js/open.js` | 1,319 |
| `js/shop-page.js` | 1,249 |
| `js/deck-build.js` | 1,159 (one 1,053-line closure) |
| `css/story.css` | 1,139 |
| `scripts/build-campaign.mjs` | 1,015 |
| `js/story.js` | 916 |

The largest functions are `createBuilder` (1,053 lines), `class PackOpening`
(979), `mountDagFlow` (526) and `playScene` (504).

**Shipped bytes per page, first load at 1440** (KB, uncompressed, wire):

| page | total | JS | CSS | images | JS modules |
| --- | --- | --- | --- |
| index | 3,983 | 264 | 214 | 3,366 | 15 |
| daglabs | 21,339 (62,788 scrolled) | 221 | 214 | 20,793 | 14 |
| deck | 593 | 290 | 214 | 3 | 19 |
| battle | 974 (9,618 at 390) | 353 | 280 | 227 | 22 |
| story view | 1,663 | 520 | 280 | 531 | 29 |
| shop | 725 | 367 | 287 | 3 | 18 |
| trade | 502 | 224 | 214 | 3 | 14 |
| rules | 662 (33,333 scrolled at 390) | 249 | 235 | 35 | 14 |
| lore | 745 (67,799 scrolled at 390) | 198 | 227 | 3 | 12 |
| gallery (unlinked) | 42,711 | 141 | 79 | 42,381 | 9 |

CSS gzips to 64–88 KB per page. About 60% of `site.css`'s rule bytes are used
by one page each. **Comments are not the weight problem:** they are 42–62% of
the raw CSS bytes but about 23 KB gzipped. Images are the weight problem, and
finding #2 is the whole of it.

**Comments.** The code's comments are overwhelmingly reason-why; the heuristic
found six that merely restate the next line. The stale ones matter more: nine
places explain code by the 150/90px compact card tiers CLAUDE.md says were
deleted (`open.js`, `home.js`, `open.css`, `site.css` ×2, `battle.css`), and
one keeps a fallback anchor only those tiers needed. `open.js` names a
`roster.js` that does not exist, the Ultra AI is described as "a beam" in two
headers (it is a greedy rollout), and two comments say `terrorbyte_red.png`
does not exist (it does, as an auto-red).

## Found, and deliberately not fixed

Each of these would change what a player sees, hears or downloads, so it is
out of scope for a no-visible-change sweep. They are listed for a decision.

1. **Image weight — the biggest thing in this report.** There is nothing between the 400w thumb and a 1.4–2.7 MB lossless PNG, and several grids pass `sizes` hints wider than they render. Daglabs at 1440 renders 265px cards against a `420px` hint, so every card takes a 1.7 MB `square/*.png`. The battle board at 390 DPR3 passes `180px` for 41px cards. **A mid-size WebP candidate (~800w, ~100–150 KB) plus accurate `sizes` would take Daglabs from ~62 MB to single-digit MB.** It changes which pixels are delivered, so it should be looked at on a real screen.
2. **Battle-page CSS resizes cards inside the play and graveyard sheets.** `#dg-battle .dg-sheet h3` and `.dg-sheet p` (`css/battle.css:570`, `:574`) out-specify the card's own rules: a graveyard card's name is set at 22px, and its subtitle and text at 14px muted grey. This is the same failure CLAUDE.md records for `.finish h3`. Scoping them to the sheet's own text would change how those cards look.
3. **The Story ladder's hidden notice still draws.** `#dg-battle .dg-story__notice { display: flex }` (`css/story.css:145`) has no `[hidden]` guard, and `story.js` hides the notice in the ordinary case, so it probably renders as an empty bordered bar. **`.hero__flip`** gets `inline-flex` in the phone/touch block, so on phones it shows before JS runs.
4. **Every cutscene makes 12 same-origin 404s** for sample names that have no file. Either add the four samples or stop preloading them.
5. **`lore.html` is the only content page that does not load `js/pwa.js`.** A reader who lands there never registers the worker. Nothing says whether that is deliberate.
6. **The home page's Rumor copy is out of date** ("None of them can produce the card"; Forgekin and Overvolt are band 10–16, so purple is pullable). This is already HANDOFF §16 open item 7.

## Outcome

Phase 2 landed as seven commits on `sweep/2026-09`, each built from this
sweep's final tree and each green on the full `npm test` before it was
committed (the report commit, which touches no code, excepted). The finished
tree was checked equal to the sweep file for file.

**Nothing a player sees changed.** 62 captures (31 page states, each at
390×844 and 1440×900) of every rendered element's text, attributes, computed
styles and layout box are identical to `main`. The only differences are which
JS modules a page loads, the two previews' new URLs, and the deleted gallery.

### Before and after

| | before (`main` e4ca331) | after |
| --- | --- | --- |
| tracked files | 775 | 713 |
| text lines (tracked, excluding lockfile and images) | 82,247 | 81,565 |
| tracked bytes | 481.8 MB | 402.2 MB |
| HANDOFF.md | 5,374 lines | 4,325 |
| `npm test` | 9m18s, **failing** (21/23; 22 gating flows of 24) | **~1m45s, green** (23/23 gating, `battle-turn` included), and green under a 12-worker CPU load |
| largest JS file | `card.js` 1,621 | `open.js` 1,232 |

Shipped bytes, first load at 1440 (KB):

| page | JS | CSS | JS modules |
| --- | --- | --- | --- |
| index | 264 → 264 | 214 → 205 | 15 → 22 |
| daglabs | 221 → 221 | 214 → 205 | 14 → 20 |
| deck | 290 → 288 | 214 → 205 | 19 → 26 |
| battle | 353 → 350 | 280 → 271 | 22 → 29 |
| story view | 520 → 524 | 280 → 271 | 29 → 38 |
| shop | 367 → 367 | 287 → 276 | 18 → 28 |
| trade | 224 → 223 | 214 → 205 | 14 → 21 |
| rules | 249 → 249 | 235 → 226 | 14 → 20 |
| lore | 198 → 200 | 227 → 217 | 12 → 19 |

CSS is 9–11 KB lighter on every page. JS bytes are flat: the removed copies
are small, and each page now loads 6–10 more small modules (the shared
helpers are files of their own). Image weight did not move here, by design:
that is finding #2, handled on its own branch.

### Deleted

- **Code:** the dead exports and branches in §1, the dead CSS in §1, `check:odds`.
- **Pages:** `gallery.html`, `js/gallery.js`.
- **Assets (79 MB):** 34 `assets/daglings/sq/*.png`, 34 `assets/daglings/thumbs/sq/*.webp`, three `.gitkeep`.
- **Docs:** `docs/SESSION_HANDOFF.md` (its two unique traps moved into HANDOFF §3), `docs/.gitkeep`.
- **Tests:** `scripts/clicks/pack-purchase.mjs`, folded into `pack-reveal.mjs` with every assertion.

### Moved

- `card-material-preview.html`, `pack-preview.html` → `dev/`, out of the precache.
- `card.js` → `card-back.js`, `card-showcase.js`; `open.js` → `pack-tear.js`; `shop-page.js` → `responsible-panel.js`; `build-campaign.mjs` → `scripts/lib/campaign-{box,decks,script}.mjs`.
- Copied helpers → `js/dom.js`, `lcg.js`, `types.js`, `dev.js`, `store.js`; purchase and mint → the `js/mint.js` seam.

### Archived

**Nothing.** Everything that was unsure is either a pipeline output (the
per-species OG images, `pack-body.png`, the red scene cutouts), which the next
`npm run assets` would simply write back, or something that still reads it
(`precomposite/`, which the dev comparison view fetches). Archiving them would
have been a decision about the pipeline, not a tidy-up, so they are listed in
§4 for the owner instead. Note that Cloudflare Pages has no way to exclude a
folder from a no-build deploy (`_redirects` supports only 301–308), so an
`archive/` folder would still have been uploaded.

### Left, with reasons

- **`battle-page.js` (1,564), `open.js` (1,232), `deck-build.js` (1,159), `story.js` (916)** are not split. Each is one stateful unit: a module-level game state read everywhere, a 979-line state-machine class, a 1,053-line closure, and a dev block that shares mutable state with the ladder. A split would need a context object threaded through every function, which adds code rather than removing it.
- **`css/site.css` (3,982) is not split.** Its sections are interleaved, and a late MOBILE PASS block overrides earlier page sections by source order. Moving page rules into later-loaded files would reorder that cascade and change which rule wins on phones. It wants a per-page split that carries each page's mobile overrides with it, verified with the snapshot tool.
- The `forget()` functions, the dev thickness dial, the reduced-motion copies and `open.js`'s local tilt (see §1 and §2), and everything in *Found, and deliberately not fixed*.

### Found during Phase 2

- **The first cut of the faster suite had a race of its own.** `pack-reveal` clicked the shop's first inventory slot the moment the page booted; under a parallel run the inventory draws later, the click hit nothing, and the flow failed on the first full run of the staged commits. It now waits for the slot and asserts it.
- **Asset freshness is mtime-based**, so every fresh checkout reported stale art. That is being replaced on its own branch.
