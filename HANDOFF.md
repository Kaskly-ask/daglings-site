# HANDOFF

Working handoff for `C:\Users\payde\daglings-site`. Written 2026-09-24; §1 and §16 brought up to date 2026-09-27.

| | |
| --- | --- |
| Live | <https://daglings.com> |
| Repo | <https://github.com/Kaskly-ask/daglings-site> |

**Read `CLAUDE.md` first.** It is the authority on vocabulary, brand, the card
system, the wallet/trade stubs and the asset pipeline. This file covers repo
layout, current state, and what is in flight — it does not repeat CLAUDE.md.

There is also `docs/SESSION_HANDOFF.md`. It predates this file and parts of it
are **stale** — see "Corrections to docs/SESSION_HANDOFF.md" below. It is no
longer untracked; it went into the first commit.

---

## 1. Repo layout, build, and commands

### Top level

| path | what it is |
| --- | --- |
| `index.html` | Home. Hero + a six-section scrolling lore story. |
| `daglabs.html` | **Daglabs** — the catalogue. Was the Roster. Silhouettes until mined. |
| `roster.html` | **A redirect to `daglabs.html`.** Nothing else lives here now. |
| `shop.html` | Pack shop. |
| `trade.html` | Trading. Three views behind `?view=board\|create\|room`. |
| `deck.html` | My Deck — the only page that renders real individuals. |
| `battle.html` | Battle — a duel against the house AI, and **Story Mode** behind its Quick Duel / Story switch (§31). |
| `story.html` | A redirect to `battle.html?mode=story`. Not a page. |
| `lore.html` | Lore. **No prose in the markup** — every word comes from `data/lore.json` (CLAUDE.md). |
| `404.html` | The error page. Needs its `<base href="/">` (§15). |
| `dev/` | **Dev-only pages**, gated on `/__assets.json`, not in the nav, not precached: `composites.html` (placement tool — nudge, scale, Save through `POST /__placement` on the dev server) and `composites-sheet.html` (every composite on one screen, blue / red / windowed tabs). §34. Deployed as files, but they render one line and fetch nothing in production. |
| `rules.html` | **Rules** — the player-facing rules. A rewrite of what `docs/DAGLINGS_RULES.md` settles, not a render of it. See §19. |
| `data/pricing.json` | **The prices.** A list of products; one edit changes what one costs, on both sides. §20, §22c. |
| `data/chain.json` | **The addresses.** The burn address, and `TODO`s for treasury / mint / identity. §22d. |
| `gallery.html` | **Superseded by daglabs.html.** Delete once nothing links to it. |
| `card-material-preview.html` | Temporary art-direction page. Not in nav. |
| `pack-preview.html` | Pack art-direction page. Not in nav. |
| `js/` | ES modules, no bundler. |
| `css/` | `card.css`, `site.css`, `open.css`, `pack.css`, `shop.css`, `battle.css`, `story.css`, `lore.css`, `rules.css`. |
| `data/daglings.json` | Species only. 35 entries. Bare JSON array. Also carries per-species composite corrections (`art_*`, `red_*`, `window_*`) — §34. |
| `data/campaign.json` | **Generated** from the two campaign docs by `npm run campaign`. Never edit it by hand. |
| `data/scene.json` | **Generated** by `scripts/cut-scene-cutouts.mjs`: the scene art the cutscenes can use. §33. |
| `assets/Daglings_NoBackground/` | **Source of truth for card art**: creature cutouts with real alpha, `<id>_blue.png` / `<id>_red.png`. Drop one in, run `npm run assets`. §34. |
| `assets/masterbackgroundimage/` | The master voids the cutouts are composited onto (3:4 blue, 3:4 red, 4:4 window). |
| `assets/scene/`, `assets/scene-src/` | Scene derivatives (generated), and the drop-in slots for new scene art — poses, expressions, stills (§33, `docs/AUDIT_CUTSCENES.md`). |
| `assets/daglings/` | Creature art + generated derivatives + `manifest.json`. |
| `docs/` | Specs. Source of truth for rules and visuals. |
| `scripts/` | Offline art pipeline, the unit tests and the click checks (`*.mjs`, run under node). `scripts/lib/placement.mjs` is the composite placement math, shared by the compositor and the dev tool. |
| `tools/serve.py` | The dev server. |

### js/ modules

| file | role |
| --- | --- |
| `card.js` | `createCard(species, roll, opts)`. The card component. Also `enableShowcase`, `classesOf`, `squareThumbUrl`, `resolveFinish`, `resolveLayout`, `setArtManifest`, `buildEmblem`, `FINISHES`, `OPPOSITE_TYPE`. |
| `roll.js` | `rollFor`, `validateRoll`, `openPack`, `isGoldRoll`, `isPurpleRoll`, `PULL_RATES`, `GOLD_LEVEL`, `PURPLE_LEVEL`. Pure, DOM-free, node-importable. |
| `data.js` | `loadRoster()` → `{species, season}`; also fetches `manifest.json` and calls `setArtManifest`. Does **not** return the manifest. |
| `chrome.js` | Injected nav + footer. `mountChrome(current)`, `isDevServer()`, `VOID_DENSITY`. The nav tab list is the `PAGES` array at the top. |
| `home.js` | Home page: hero card, story cards, evolution band chips, scroll reveal. |
| `daglabs.js` | Daglabs grid. `TYPES` (5) and `CLASSES` (12) are hardcoded here. |
| `discovery.js` | What this wallet has ever held. Holdings ∪ a local per-address record. |
| `paginate.js` | 50-a-page slicing, the `?page=` URL contract, and the pager control. |
| `decks.js` | Decklists: named lists of card serials, per wallet. Validity, and the active deck the battle tab plays. |
| `deck-build.js` | The two-pane deck builder. |
| `card-sort.js` | One sort order for cards, used by every list that shows them. |
| `card-viewer.js` | Showcase a card from a page whose cards are controls. |
| `tilt.js` | The pointer tilt, **and the idle sway for cursorless devices** (§17b). `addTilt(scene, max, {sway})`, `tilted(card, max, {sway})`. Was four copies; `open.js` and `pack.js` still have their own. |
| `dag-flow.js` | The animated blockDAG on the home page. Emits `dagwidth`; changes nothing outside its canvas. |
| `deck.js`, `shop-page.js`, `trade-page.js`, `gallery.js`, `open.js`, `pack.js` | Per-page controllers. |
| `wallet.js`, `trade.js`, `stub-ledger.js` | **Stubs.** See CLAUDE.md. |
| `sound.js` | Synthesized audio + sample overrides. |
| `battle-engine.js` | The rules. Pure, DOM-free, node-importable. `newGame`, `dispatch`, the `check*` validators, `CONFIG`, `SPECIES`, `registerSpecies`. |
| `battle-ai.js` | The opponent. One legal action per call; reads only what its player can see. |
| `battle-pool.js` | The seam: registers `data/daglings.json` into the engine and builds the 50-card deck. Owns the engine-ability table for the real species. |
| `battle-page.js` | The battle UI. Renders every Dagling with `createCard()`. Emits the campaign's bark triggers. |
| `ai-view.js`, `ai-search.js` | What the AI may know (every hidden card replaced by one prior), and the searching tiers, capped in work, never time (§29, §30a). |
| `match-log.js` | Every duel records `{seed, decks, actions[]}` and can be replayed with the AI re-asked (§31a). |
| `campaign.js` | Story Mode data, progress (a cache: wins, losses, duels, first-ever lines heard) and unlocks. |
| `campaign-triggers.js` | Which bark triggers a state change fired, and which ONE line is said. Reads state, never the log; never names a face-down card. |
| `story.js` | The ladder, loss scenes, rematch lines. `playSceneFor(kind, id)` is the one place a scene is started. |
| `cutscene.js`, `scene-cues.js` | The cutscene player, and the pure module deciding what each beat does (cue vocabulary in `docs/AUDIT_CUTSCENES.md` §4). |
| `loaner.js` | The Field Guide: loaner decks, so the first duelists play with no wallet. |
| `agegate.js` | The 18+ gate, shop and trading only — a modal over an inert page. |
| `responsible.js`, `odds.js`, `pricing.js`, `burn.js` | Spend cap / cool-down / self-exclusion; the published odds (derived from `roll.js`); prices; the burn counter. |
| `titles.js`, `journal.js`, `journal-panel.js` | Catalogue titles (derived, never granted — kompu gacha); the Field Journal streak. |
| `decklists.js`, `deck-lists-pane.js`, `dev-deck.js`, `deck-stack.js`, `notes.js` | Community decks and the "you own X/50" overlay; the dev deck; the pictured deck; nicknames and field notes. |
| `share.js` | Share images of a pull and a binder page — never with a price on them. |
| `lore.js`, `rules.js`, `rules-diagrams.js`, `toc.js` | The lore and rules pages, and their sticky table of contents. |
| `kaspa-mark.js` | `buildKaspaMark()`. Imports nothing, so components can use it (CLAUDE.md). |
| `pwa.js` | Service-worker registration — **off on the dev server** unless `?sw=1`. |

### Commands — type these exactly

```
python tools/serve.py          # dev server, http://localhost:8731/
npm run serve                  # same thing
npm install                    # once; installs sharp and puppeteer-core

# THE GATE. Run this before any commit.
npm test                       # battle rules, the hidden-information and replay
                               # tests, the sw precache check, the lore and
                               # campaign drift checks, the campaign deck and
                               # dialogue-trigger and scene-cue checks, and
                               # TWENTY-TWO gating click flows in a real browser
DAGLINGS_PORT=8741 npm test    # same, against a server on another port (a worktree)

# Generated data — edit the doc, run the script, commit both. npm test fails on drift.
npm run lore                   # docs/DAGLINGS_LORE_PAGE.md    -> data/lore.json
npm run campaign               # the two CAMPAIGN docs         -> data/campaign.json

# Art. Every derivative is content-hash-checked against the inputs recorded in
# the sources.json beside it (§36). Never mtime: a fresh clone is as current as its source.
npm run assets                 # regenerate ALL stale derivatives + manifest
npm run assets:check           # list stale and why, exit non-zero (CI); ~3.5s
node scripts/assets.mjs --check --json   # the same, as JSON (what serve.py runs)
npm run assets:force           # rebuild everything, ignore freshness
                               # (the chain starts with composite-cards and
                               # ends with cut-scene-cutouts and make-og)
npm run composites             # just the card composites (§34)
node scripts/composite-cards.mjs --only <id>   # re-composite one species
npm run portraits              # just the ten campaign duelists
npm run crops                  # crop review contact sheet
npm run icons                  # regenerate the PWA icon set from the site emblem

# Simulation and profiling
npm run sim                    # 1000 AI-vs-AI games; expect errs:{} and deterministic true
npm run arena                  # each AI tier vs Medium, win rates (§29)
npm run perf:deck -- --phone   # deck builder, 390x844 at 4x CPU throttle (§30d)
npm run perf:mobile            # page-level mobile performance

# Browser checks, not in the gate
npm run check:clicks           # every click flow, including the one that is not gating
npm run check:clicks -- battle # just the flows whose names match
npm run check:battle           # the battle ones
npm run check:pwa              # installability, in a real browser. 24 checks
npm run check:sw               # the precache list against the repo
npm run check:safearea         # notch and home-indicator insets
node scripts/check-mobile.mjs  # 390 + 768, real viewport, touch on, plus the
                               # 18+ gate at 390/768/1440. Expect 0 issues.
                               # Takes a base URL: ... http://localhost:8741
```

**Do not assume the dev server is running, and do not assume it is not.** The
click checks start `tools/serve.py` if nothing is answering on 8731 and stop it
again **only if they were the one that started it** — so they will not kill a
server you are using, and they will not leave one behind that you did not ask
for. Start it yourself with the command above when you want to browse the site.

**There is no build step for the site** — static files and vanilla ES modules.
`package.json` and `node_modules` exist only for the offline art pipeline and
the checks.

**`npm test` NEEDS A BROWSER, and `puppeteer-core` is a real devDependency** —
5.8MB, and it downloads no browser of its own, it drives the Edge already on
this machine. A plain `npm install` is enough. (This paragraph used to say
puppeteer was deliberately *not* a dependency and arrived with lighthouse; that
stopped being true at §27, when every click-driven flow got a check.)

**What `npm test` actually covers**, because it is no longer "the battle rules
only":

| | |
| --- | --- |
| engine | the rules, the hidden-information rule (§29), and **replay** — a logged match re-asked of the AI move by move (§31a) |
| data | the lore and campaign docs against their generated JSON, the campaign's placeholder decks played out, and every written dialogue line checked reachable (§31e) |
| shell | the service-worker precache list against the repo |
| clicks | **twenty-two gating flows in a real browser** (23 files; `battle-turn` is flaky and excluded) — wallet, the 18+ gate, shop odds and limits, pack purchase and reveal, Daglabs titles, share images, journal, deck builder, decks, community decks, notes, trade picker, battle ×3, story ladder, loaner, reward, loss and staging |

No runner; just node, `node:assert` and puppeteer-core. One click flow
(`battle-turn`) declares itself `flaky` and is excluded from the gate while
still run by `npm run check:clicks` — see §27 before softening it.

**`git` is on PATH** now (`C:\Program Files\Git\cmd\git.exe`), in PowerShell and Git Bash.

**The dev server listens with a backlog of 128.** Python's default of 5 refused
connections under a burst of ES-module imports and made a *different* click
flow fail each run ("Failed to fetch dynamically imported module"). If that
error comes back, restart the server before suspecting the code.

---

## 2. Current state

### Git

> **This section is superseded. Go to §16 — "Where things stand".**
>
> Everything §2 and §5 describe as an uncommitted batch **has since been
> committed and pushed.** The working tree is clean and the branches are
> listed in §16. Both sections are kept because the reasoning in them is
> still worth reading; their *state* is not.
>
> Of §5's three blockers: the split (3) went away when the batch was
> committed whole, and `docs/SESSION_HANDOFF.md` (2) is tracked. The
> thickness dial (1) is **half done** — the values are baked
> (`--card-thickness: 1.8667cqw`, `--card-edge-reveal: 0.9cqw`, card.css:23)
> but `attachThicknessDial()` and the `.dc-dial` rules are still in the tree.
> Deleting both halves is still open; see §16.
>
> Current: **one branch, `main`, at `38c54a6`**, clean, pushed and live.
> `sw.js` is at `v11`.

### Tabs

Nav tabs come from `PAGES` in `js/chrome.js:19`:

```js
const PAGES = [
  { id: "home",    label: "Home",       href: "index.html" },
  { id: "daglabs", label: "Daglabs",    href: "daglabs.html" },
  { id: "lore",    label: "Lore",       href: "lore.html" },
  { id: "shop",    label: "Shop Packs", href: "shop.html" },
  { id: "trade",   label: "Trading",    href: "trade.html" },
  { id: "deck",    label: "My Deck",    href: "deck.html" },
  { id: "battle",  label: "Battle",     href: "battle.html" },
  { id: "rules",   label: "Rules",      href: "rules.html" },
];
```

**EIGHT TABS, AND STORY MODE IS NOT ONE OF THEM.** The campaign lives under
Battle — `battle.html` carries a Quick Duel / Story switch (§31b) — and
`story.html` is a redirect to `battle.html?mode=story`, not a page. A ninth nav
entry for it was built and then deliberately taken back out.

Adding a tab means adding an entry here — not editing eight HTML files.
Battle deliberately has **no `VOID_DENSITY` entry**: every other page is read,
that one is played, and a field of blinking blocks behind the board competes
with the card the player is trying to track.

### Finished

- Card component: both layouts, 3D thickness with corner walls, foils, showcase.
- Home page story: six sections, live cards, evolution band chips, scroll reveal.
- Roster with finish tabs and type/class filters.
- Pack opening, sound, wallet/trade/ledger stubs.
- 35 species, 12 evolution links, all back-linked with non-overlapping bands.

### Half-done / in flight

- ~~**Card thickness is not tuned.**~~ **Done** — the values are baked
  (`--card-thickness: 1.8667cqw`, `--card-edge-reveal: 0.9cqw`, card.css:23).
  The dev slider `attachThicknessDial()` and the `.dc-dial` rules are still in
  the tree and should now be deleted; §16 open item 3.
- **The windowed layout redesign** is built and verified but unreviewed.
- **Overlay alpha change** on full-art chips is built and unreviewed.

### Known broken / wrong

- `docs/DAGLINGS_PROJECT_BRIEF.md` records **class level gates** the data
  violates: *Humanoid ≥8* (Kindling is 1–4, Forgeling 5–9) and *Corrupt ≥6*
  (Staticling is 1–5). Data is authoritative per CLAUDE.md; the brief is stale.
  Unresolved — ask before "fixing" either side.
- `gallery.html` is dead weight.

---

## 3. Conventions

### CSS

- **Card internals are prefixed `.dc-`** and live in `css/card.css`. Page CSS
  must never style card internals — use child selectors (`.finish > h3`) in
  page CSS. This has bitten twice.
- Site chrome is in `css/site.css`. Per-page CSS files for `open`, `pack`, `shop`.
- **Cards are rounded (`--radius`); the interface is chamfered (`.cut`).** Two
  different materials, deliberately.
- Card lengths are in `cqw` (container query units) against `.dc-card`, which is
  the container. **`cqw` written on `.dc-card` itself resolves against an
  ancestor, not its own box** — so every cqw length lives on child layers.
- Ring nesting rule: an inset ring's radius is `r - inset`, always, or corners
  facet.
- New shared styles go in `css/site.css`; card-only styles in `css/card.css`.

### JS

- ES modules, no bundler, no transpile. Import by relative path.
- Shared components live in `js/` and are imported, never copy-pasted.
  `chrome.js` injects nav and footer — pages carry `<div id="nav-mount">` and
  `<div id="footer-mount">`.
- A new page: add the HTML file, add a `PAGES` entry in `chrome.js`, call
  `mountChrome("<id>")` from its module.
- Species data shape: `classes` is an **array** (`["Aquatic","Beast"]`).
  `card.js:classesOf()` still accepts the legacy singular `class` string during
  the transition — delete that tolerance once nothing carries the old key.

### Verifying rendering (headless)

`--virtual-time-budget` alone fast-forwards timers but does **not** wait for
image decode, and `loading="lazy"` never fires headless. The working recipe:

```
& "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" `
  --headless=new --disable-gpu --no-sandbox --hide-scrollbars `
  --run-all-compositor-stages-before-draw --virtual-time-budget=30000 `
  --force-device-scale-factor=2 --window-size=W,H `
  --screenshot="out.png" "http://localhost:8731/page.html"
```

Use the 400px WebP srcset and force `img.loading = "eager"`; do not pass
`eager: true` to `createCard` for captures (it drops the srcset for a 2MB PNG
that will not decode in time).

Also: headless captures have a **frozen frame clock** — rAF ticks a handful of
times and CSS transitions never advance. Take rAF/transitions out of the loop
or capture statically.

---

## 4. Decisions made this session (not obvious from the code)

**A broken CSS comment was deleting rules.** `css/card.css` had a comment that
closed early, leaving prose in the stylesheet that swallowed the next selector.
CSS error recovery dropped the whole `.dc-card__side` rule, so the card's edge
planes had no `position: absolute` and no background — the card vanished at 90°.
`css/open.css` had the identical bug killing `.opening__glow.is-holo`, so the
holo glow tell had been silently dead. Both fixed. **A scanner for stray `*/`
outside comments is worth re-running after editing any stylesheet.**

**Corner walls are inscribed chords, 3 per corner.** `CORNER_CHORDS` in
`js/card.js` is the single dial; geometry is generated, not hand-written.
Inscribed (not circumscribed) because inside the arc can only hide the wall,
while outside would poke past the rounded corner — the original fault. 3 chords
leaves ~0.89px of arc overhang at the 750px reference; 4 halves it.

**The slow-through-side-on spin easing was reverted.** It was diagnostic — built
to prove the edge planes were visible, back when the real fault was the CSS
comment above. `?freeze=` is the permanent diagnostic surface instead.

**Full-art overlay chips went from opaque ink back to translucent** (0.58 body,
0.65 top) with a backdrop blur and text-shadow lift. This reverses the earlier
"printed labels, not smoked glass" material decision — deliberately, on request.
Windowed **panel** chips stay opaque (`backdrop-filter: none`): translucency over
printed stock buys nothing and costs a composite.

**`squareThumbUrl()` picks art from the manifest, never from file existence.**
The pipeline writes derivatives but never prunes them, so a rename leaves stale
files that still resolve over HTTP. Picking by existence served the wrong
creature's art once already.

**The home page's gold card is a constructed legal roll**, not a seeded one
(Overvolt, level 12, 24/0). Its paragraph claims a true extreme, so a seeded
6/6 would have the card contradicting its own copy.

**Gunkra was renamed to Pitchling** (art + data + derivatives), and
**Dredghmaw → Dredgmaw** (spelling locked: no `h`). Both are renames, not new
species.

**Purple is now live.** It was unpullable by construction because no band
reached 16. Forgekin (10–16) and Overvolt (10–16) ended that. Nothing in the
roll engine changed — a band moved, the only lever purple was meant to have.
Measured `P(level = 16)` ≈ 6.2% on those two, so ~1 in 320,000 pulls of them.

**Band chip columns are `4fr / 5fr / 7fr`** on the home page — the bands' own
spans in blocks, summing to 16 — so they align to the width chart by
construction rather than by eye.

---

## 5. Open items / TODO

> **State superseded — see §16 "Open items".** The batch this section blocked
> was committed whole long ago. Of the three below, only the thickness dial's
> *deletion* is still outstanding. The reasoning is kept; the status is not.

**Blocking the whole uncommitted batch:**

1. **Two thickness dial values.** `--card-thickness` and `--card-edge-reveal`,
   in px at the 750px reference. Tune at `?freeze=90` with the dev slider. Once
   set, bake them and **delete `attachThicknessDial()` in `js/card.js` and the
   `.dc-dial` rules in `css/card.css`** — both halves.
2. **`docs/SESSION_HANDOFF.md`** is untracked. Decide: commit, separate commit,
   or delete (this file supersedes it).
3. **The commit cannot be split cleanly.** `data/daglings.json` uses the
   `classes` array; HEAD's `js/card.js` and `js/roster.js` read the old
   singular `class`. Committing data without that code leaves every class pill
   dimmed and the roster filter dead. Art, data and the class-reading code are
   one atomic unit, and that unit reaches into the layout batch. Either commit
   it all together or hold it all.

**Other:**

- `css/open.css` holo-glow fix is unrelated to the batch and wants its own commit.
- `addTilt` was duplicated 4×. `js/tilt.js` is the shared one and `home.js`
  uses it; **`open.js` and `pack.js` still have their own.** The pack's copy is
  fairly argued (different shape, different pivot); the pack-opening grid's is
  not. Note the idle sway lives only in the shared module.
- `gold-reveal.wav` (2.5MB) and `purple-pull.wav` (1.1MB) are still WAV. Dropping
  MP3s alongside is picked up automatically.
- Foil band paint animation is a perf watch on the roster grid; the new
  backdrop-filters (6 per full-art card) land on top of it.
- `gallery.html` — delete once nothing links to it.
- Red art exists for only 10 of 35 species; 25 fall back to blue.
- Native squares exist for 13 of 35; the rest use `sq/` crops.

### Corrections to `docs/SESSION_HANDOFF.md`

- Its purple section is updated, but its spin-easing numbers are wrong: the
  original spin spends **78ms per pass** within ±8° of side-on, not "74ms out of
  1800" total.
- Its "held batch" section describes an older, smaller batch.

---

## 6. The Battle tab

Built and integrated. `battle-drop/` is gone; everything in it now lives in the
repo proper.

### Where it went

| was | is |
| --- | --- |
| `battle-engine.js` | `js/battle-engine.js` — ES module, named exports |
| `battle-ai.js` | `js/battle-ai.js` |
| `battle-ui.js` | `js/battle-page.js` |
| `battle-tab.html` | `battle.html` + `css/battle.css` |
| `battle-rules.test.js` | `scripts/battle-rules.test.mjs` (`npm test`) |
| `battle-sim.js` | `scripts/battle-sim.mjs` (`npm run sim`) |
| `daglings-battle.html` | dropped — it was the standalone reference build |
| `BATTLE_HANDOFF.md` | its rules went into `docs/DAGLINGS_RULES.md`; the rest is here |

`window.DaglingsBattle` is gone. Nothing on this site uses globals.

### The three things worth knowing

**1. The cards are the site's cards.** Every Dagling on the table is built by
`createCard()` from `js/card.js` — the same component the roster and My Deck
use. The build's own `.dg-card` markup and its stand-in foil recipe are
deleted; `css/card.css` already had the real locked foils.

Two consequences to keep in mind when editing `css/battle.css`:

- It styles `.dc-card` **as a box only** — opacity, transform, a ring around
  it. Page CSS must never reach inside the component (CLAUDE.md, twice bitten).
- Selection and targeting rings are drawn on the `.tilt-scene` wrapper, not on
  the card. The card's rounding lives on an inner layer, so a ring painted on
  `.dc-card` itself would be a **rectangle around a rounded card**. The
  wrapper is selected with `:has()`.

Cards are handed **effective** stats (`effAtk`/`effDef`), so a Dagling under a
Shift shows the number it will actually fight with, not what it was printed
with. The finish decides the printed type inside the component, which is the
same rule the engine applied — so they agree by construction.

**2. A card's tap is a move, so the viewer has its own control.** The site's
click-to-showcase would collide with selecting an attacker, so table cards are
built with `showcase: false` and the enlarged view is re-offered three ways: a
**View** button on the card (hover/focus), a **long press** on touch, and **`v`**
on a focused card. The long press suppresses the click that follows it.

`openViewer()` builds a **second card** and showcases that, rather than
hijacking the one on the table. That keeps the table card's click, outline and
layout slot intact, and it settles face-down cleanly — the viewer's copy is
always face-up, because the viewer is only ever offered for a card you may see.

Face-down cards use the site's back:

- **Yours** — a real card with `dc-card--flipped` (new, in `card.css`), so it
  can be turned over. You are entitled to see it.
- **The rival's** — `createCardBack()` (new, in `card.js`), which is a back
  with *no face behind it*. Not a card with its name hidden: a card with no
  name in the document at all. There is nothing to read in devtools and no
  view affordance on it.

The old `#dg-inspect` side panel is gone, replaced by the viewer. What it used
to say now lives on the card, in the lane's status line, and on the play sheet.

**3. The species pool is the real roster.** The engine keeps its own
ten-species placeholder POOL (but no longer its own roll — see §18) — the
tests and the sim run against it, because a
rules test must not change meaning when an artist adds a creature. The **site**
registers `data/daglings.json` over the top at boot, through
`js/battle-pool.js`, which is also where three things the roster does not carry
are decided:

- **Engine abilities.** The roster's `ability` field is printed prose, not a
  rules object. The table in `battle-pool.js` follows the signature-per-type law
  in RULES §9 (Heat→Burn, Root→Blocks, Ground→Guard, Surge→Flip,
  Coolant→Freeze) across 13 of 35 species. **Magnitudes and costs are
  provisional** — that is still an open item in RULES.
- **Copies.** Every species once, plus a second copy of the fifteen cheapest:
  35 + 15 = 50, which is RULES §7's deck size exactly.
- **Bands** reshaped from `{min,max}` to the engine's `[lo,hi]`.

Evolution lines come straight from `evolves_from`, so they are the real ones.

### Verification

```
npm test        # rules + the roster seam
npm run sim     # 1000 games on the placeholder pool, 250 on the real roster
```

Both clean. **These numbers moved when the engine stopped rolling its own
cards** — see §18 — and the move is expected, not a regression:

| | before (engine's own roll) | now (js/roll.js) |
| --- | --- | --- |
| first / second / draw | 545 / 446 / 9 | **545 / 446 / 9** |
| median turns, p90 | 33, 66 | **34, 67** |
| holo | 5.2% | **5.05%** (1010 / 20000) |
| red | 1.0% | **1.15%** (230 / 20000) |
| gold | a handful | **0** |

`errs: {}` and `deterministic true` throughout; the real roster plays to the
same shape (median 37, p90 68) with no illegal actions.

**Gold at 0 is correct, not a broken roll.** Gold needs red × extreme ×
level 10–15, and the extreme rate went from the engine's 1/30 to roll.js's
1/200 — so the expectation over 20,000 sampled cards is about one, times
P(level 10–15) on a placeholder pool whose bands mostly sit lower. It was only
ever appearing because the engine's rate was 6.7× too high. Holo and red are
unchanged in intent; they shift a whisker because roll.js decides both from
**one** rng draw where the engine used two.

Rendering was checked in headless Edge per §3.

### Known gaps

- **Interaction is not automatically tested.** The engine is covered; clicking
  through a turn in a browser is not. The rules tests cover what dispatch does,
  not what the page does with it.
- **Trap slots are drawn but empty.** Trap cards are not in the game.
- **The deck is generated, not held.** `newGame({ decks })` already takes a
  deck spec list, so wiring the wallet is building that list from holdings and
  passing it — the engine needs no change. See `battle-pool.js`.
- **Deck-out ends ~1% of games in a draw**, because `CONFIG.deckOut` is
  `'skip'`. That is the largest open rules decision left; it and the rest are
  tabulated at the bottom of `docs/DAGLINGS_RULES.md`.
- **First player wins 54.5%.** `CONFIG.firstPlayerDraws` is the obvious lever
  and is still undecided.

---

## 7. Daglabs (was the Roster)

`roster.html` + `js/roster.js` became `daglabs.html` + `js/daglabs.js`. The old
URL is a redirect — meta refresh, `location.replace`, `rel=canonical`, query
string carried across — because there is no build step and `tools/serve.py` is
a static file server, so a 301 is not available. The nav label, the footer link
and both home-page CTAs point at the new page.

**A species is a silhouette until the connected wallet has held one.** The
whole rule lives in `js/discovery.js`; §"Discovery" in CLAUDE.md is the
explanation. In short: discovery is current holdings ∪ a local per-address
record, the record exists so a card you traded away stays discovered, and the
record can only ever add to what the chain says.

Two things worth not undoing:

- **An undiscovered card carries no species data in the DOM.**
  `createCardSilhouette()` (new, in `card.js`) builds it from the art alone —
  no name, type, band, stats or flavor. CSS-hiding them would make the
  catalogue a spoiler with a stylesheet over it.
- **The silhouette is NOT `filter: brightness(0)`,** which is what the brief
  assumed. The art is creature *and* void baked into one opaque PNG with no
  alpha, so blacking it out blacks out the whole rectangle and the shape goes
  with it — which is what it did on the first attempt. It is thresholded
  instead (grayscale → brightness → contrast → invert) and multiplied against
  a lit window, so the creature comes through as a real black shape. The
  glowing blocks in the void survive the threshold and read as flecks around
  it, which suits "still tangled in the chain" well enough to keep.

A discovered entry also carries the holder's own record: finish chips (Blue ·
Holo · Red · Gold, lit for finishes held) and the 1–16 width scale with the
levels held lit. Widths outside the species' band are drawn differently from
widths merely not held yet — one is "never", the other is "not yet", and a
reader counting gaps deserves to know which is which.

The reveal on first discovery reuses the pack opening's vocabulary: the card's
bloom is `dc-surface` in `card.css`, and the flecks are `labs-fleck` in
`site.css`, which is `opening-ember` from `open.css` falling instead of rising.

The click-to-centre viewer works on discovered cards only — silhouettes are
built `dc-card--static` and never get `enableShowcase`.

---

## 8. Wallet lists are paged

`js/paginate.js`, 50 a page, on **My Deck** and the **trade picker** — the only
two lists that grow with the wallet. (`shop.html` renders no wallet cards, so
it is untouched; the trade board and room show one trade's cards, which cannot
run away.)

- Only the current page is in the DOM. Not hidden — absent.
- `?page=3` in the URL, `pushState` for paging and `replaceState` for a reset,
  so refresh, shared links and the back button all work.
- Order is filter → sort → paginate.

`watchFoils()` (new, in `card.js`) pauses the foil animation of any card
scrolled out of view. That mechanism already existed — it was a local copy in
`roster.js` and `.dc-card--offscreen` in `card.css` — and has moved into the
component, because the component owns the class. My Deck and the trade picker
never had it and now do.

**`?demo=N` on My Deck is DEV ONLY** (`seedDemoHoldings` in `stub-ledger.js`).
It mints N legal cards into the stub ledger and connects, so paging can be
exercised against a deck nobody would collect by hand. Gated on the same
`/__assets.json` check as the stale-art banner. Verified at 420 cards: 9 pages,
`?page=99` clamps to 9, the readout tracks.

### The page reset now has a user

When §8 was written, "reset to page 1 when the filter changes" had nothing to
reset — neither list had a control that changed its contents. The **sort
control** added with the deck builder is that control, and My cards and the
collection pane both call `resetPage()` when it changes: a re-sort makes the
current page mean something else, so staying on page 6 strands the reader
mid-order.

---

## 9. The deck builder

`deck.html` is two tabs behind `?tab=`: **My cards** (what was there) and
**Build my decks** (`js/deck-build.js`).

### What a deck is

`js/decks.js`. A decklist is a **named list of card serials** — specific
physical cards, not species and not counts. CLAUDE.md's "A deck is a list of
card IDs" is the explanation; two consequences worth repeating:

- One card can be in several decklists. Nothing is moved or locked by being
  listed, and you cannot play two decks at once.
- A deck can go stale. Trade a card away and the deck that listed it is
  flagged and invalid until that card is removed or replaced. **It is not
  silently dropped** — editing somebody's decklist because the chain moved is
  worse than telling them.

Ownership is never stored in a decklist. `decks.js` takes holdings as an
argument, which is what keeps it honest when the wallet goes real.

50 cards exactly (RULES §7). An invalid deck **saves but does not play**.

### The battle seam

`activeDeckSpecs()` turns the active deck's serials into the engine's
`{species, level, atk, def, finish}`. The battle tab calls it on every deal; if
it says no, the tab deals a generated deck **and prints the reason** under the
log. Falling back is right — refusing to deal because you have not built a deck
yet is a worse first experience — but doing it silently would have somebody who
traded a card out of their deck playing a stranger's cards and wondering why.

A deck built mid-game is picked up on the **next** new game, not the current
one. "New game" re-reads the wallet first, because that is usually why it was
clicked.

### 50 is written down twice

`DECK_SIZE` is in both `js/decks.js` (the site's side) and `js/battle-pool.js`
(the engine's side). They cannot be one constant: `battle-pool.js` is imported
by the node tests and must not reach into browser code. **They are asserted
equal in `scripts/battle-rules.test.mjs`**, so the duplication cannot drift
without something going red. `decks.js` touches `localStorage` only inside
functions, which is what makes it importable from node at all — keep it that
way or that assertion stops working.

### Sorting

`js/card-sort.js`, used by all three lists. Default name A–Z → level desc →
finish. See CLAUDE.md for why that order.

### Two new dev hooks on My Deck, both `isDevServer()`-gated

```
deck.html?demo=420              mint 420 legal cards into the stub ledger, and connect
deck.html?demo=70&demodeck=50   ...and fill the first deck with 50 of them, set it active
```

`demodeck` only ever builds the FIRST deck, so it cannot trample real ones.
Delete both with the rest of the stub.

### Verified

Builder at 420 held cards; a valid 50/50 (battle plays it, side panel reads
`playing "Demo deck"`); an invalid 12/50 (battle falls back with the reason);
missing cards (phantom serials injected from a throwaway same-origin page —
the deck reported 14/50 and listed both with Remove buttons); phone width
stacks with the sticky count.

### Known gaps

- **Sort is not in the URL** and resets on reload. The page number is; the sort
  is in memory. Worth fixing together if either becomes annoying.
- **Rename and delete use `prompt()` / `confirm()`.** Everything else on this
  site is custom chrome. They work and they are honest, but they look like a
  different website.
- **No import/export of a decklist**, and no copy-to-clipboard.
- **Nothing says that two decks share a card.** That is legal by design, but a
  reader who does not know that will read it as a bug.

---

## 10. The home page copy

Rewritten from a supplied set of sections. **The rules the copy has to keep are
written at the top of `index.html` itself**, in a comment, because that is
where someone about to edit a word of it will actually be. Read them there and
in `docs/DAGLINGS_LORE.md` before touching it. In short: one or two plain
sentences of true Kaspa tech, then the lore reading of that same fact, then
stop; the mystery is permanent (lore §2); the verb is locked (lore §4); mining
is world-voice and the reader never mines (CLAUDE.md).

### The flavor text was being sliced mid-glyph, on every card

**Fixed, and the fix is structural — read the comments before moving it.**

`-webkit-line-clamp` only does anything on a real `display: -webkit-box`, and
**a flex item has its display blockified**. `.dc-text` is a child of the flex
column `.dc-bottom`, and the windowed `__rules`/`__flavor` are children of the
flex `.dc-textbox` — so the clamp declared on any of them computed to
`flow-root` and did nothing. It was set inline on the element and still came
back `flow-root`, which is how this was finally pinned down.

With no clamp, the box's stated height and `overflow: hidden` were the only
limit, and they cut whichever line straddled the edge — through the middle of
the glyphs, with no ellipsis. It hit **every card whose flavor runs past the
clamp**, not just the gold one it was reported on.

The clamp now lives on an inner `.dc-text__lines` span, which is an ordinary
child of a block container and so is not blockified. `buildText()` and
`buildTextBox()` in `js/card.js` wrap the text in it. Do not move the clamp
back up onto the box: it fails silently, and it looks fine until a species
gets a long enough flavor line.

### The chain record

Fills the right column of *Mined, not made*: a Carapip in blue holo, and the
record it would have on Kaspa, wired together like a spec callout.

**One source.** The card and every row are built from `RECORD` in
`js/home.js`, so the panel cannot end up describing a different card than the
one it points at. The roll is written out (level 3, 4/2 — legal: Carapip's
band is 1–5 and atk + def = 2 × level) rather than seeded, because the panel
quotes it; a seeded roll that changed would leave the callout lying.

**Two rows are placeholders and are marked as such.** MINTED and HOLDER have
no source — the wallet is a stub and nothing stores a block height or an
owning address. They render in a dimmed italic `is-todo` style so they cannot
be read as live data, with a `TODO(chain)` on the object. TOKEN uses the real
collection number (`#0001`), which is what the card's own footer prints.

**The connector lines stop at the panel's edge**, at the height of the row
they belong to — not at the value. Running them on to the value means
crossing the label column, and a hairline through the middle of the word
SPECIES reads as a strikethrough rather than a callout.

They are drawn from live geometry (`getBoundingClientRect` on the card's own
`.dc-name__name`, `.dc-lv`, `.dc-stats` and `.dc-footer__left`) and redrawn on
resize, on `document.fonts.ready` and on the art's `load` — all three move the
things the lines point at. Below 1040px they are `display: none` and the draw
is skipped.

FINISH points at the **footer**, not at a badge: a blue holo prints no
HOLOGRAPHIC badge — that is red and gold only — so the footer is where the
word HOLO actually is.

**Animation:** the values type in on `.is-in` (the section's existing
`data-reveal` class), then one pulse runs down the wires. The type-in is a
width animation in `ch`, which is exact because the panel is monospace — no
per-character timer — and the row is already at full width without it, so
turning the animation off leaves the panel simply present. Nothing loops.
Both are off under `prefers-reduced-motion`.

### The name fan

Three real cards beside *The names*: one blue, one blue holo, one red, so the
colour split reads without a caption. **The list is fixed in the markup** —
the point is the split, which has to be the same every load. Kiwatt is the
blue because the windowed layout wants a native square crop and it has one;
Weldpeck is the red because it **has red art** — most species do not, and a
red without it prints a "Red art missing" flag, which is right on the roster
and wrong in a decoration. Check `assets/daglings/*_red.png` before changing
it.

Three transform layers, and they have to stay separate or the last one wins:
the slot carries the fan, `.namefan__float` carries the idle drift, `.tilt`
carries the pointer tilt.

### Two accuracy traps, both commented in place

- **"first proof-of-work blockDAG"** is defensible. "first blockDAG" is not.
  Do not shorten it.
- **GHOSTDAG red blocks are ordered INTO the ledger**, not discarded — though
  transactions in them can be rejected where they conflict with blue ones.
  "Red blocks stay in the ledger" is the safe phrasing. It looks like an error
  and is not.

### One line was changed from what was supplied

The Mined section was given as *"You never buy one into being. You mine it
out."* That is second person, and CLAUDE.md's vocabulary rule exists
specifically to stop the site telling the reader they will mine a Dagling —
its litmus test is "if a sentence could be read as an instruction to go run a
miner, rewrite it." It now reads **"Nothing is bought into being. It has to be
mined out."** Same words, world-voice. There is a comment beside it saying so.

### Gold now hedges, and points at the rumor

**"It's almost the rarest thing in the game."** followed by a one-word
`.story__close` link — **"Almost."** — to `#the-rumor`. DAGLINGS_RULES.md §3b
puts purple above gold, and the page has never named purple; the link points
without explaining, which is what keeps the rumor a rumor.

**Related, and still stale:** `FINISH_NOTE.purple` in `js/daglabs.js` says
*"No species band reaches 16 yet, so purple is unpullable."* Forgekin and
Overvolt are both band 10–16, so purple has been reachable since that art
drop. One line, wrong on a different page.

### Triblidag is gone

It was used as the "two of the same species are two different Daglings"
example, but it is not on the roster — a reader could not go and look it up.
Replaced with **Carapip** everywhere. One consequence worth knowing:
`carapip` is now also a key in the engine's own placeholder pool, so
`registerSpecies()` replaces that entry with the real Carapip when the site
boots. That is what registration is for and the site is unaffected (its
Coolant traps are barrelice and clatter), but **the rules tests rely on the
placeholder's on-reveal Freeze**, so the roster-seam block must stay last in
`scripts/battle-rules.test.mjs`. There is a note on the pool entry saying so.

### Sections that were dropped, and one that came back

- **The Rumor** — the purple one, `#the-rumor` / `.story--rumor`: violet
  edge-tint, `#b08cf0` kicker, the line about a colour past gold. Dropped in
  the rewrite and since **restored** in its original position between Gold and
  the close, with its original styling. Its CSS had been left in `site.css`,
  so restoring it was markup only. Note it was added in an uncommitted
  session, so `git diff HEAD` does not show it as a deletion — HEAD predates
  it entirely.
  **Its copy is out of date:** "None of them can produce the card" was true
  when purple needed a band nobody had. Forgekin and Overvolt are both band
  10–16, so purple has been pullable since that art drop.
- **The First** (the Carapip prose) is still gone — it was not in the supplied
  set. Its card mount survives: `#card-first` now illustrates *Level and block
  width*, which is where a widths 1–5 specimen belongs anyway.

`.steps` / `.step*`, `.bands__copy` and `.story__close` in `css/site.css` are
unused as a result. Left in place rather than deleted, in case The First comes
back too.

The **Enter** section was kept although it is not in the supplied set: it
carries the CTAs, and the note under them is the one place CLAUDE.md requires
the site to say plainly that decks and boosters are real products.

### Two TODOs left in the markup

The old captions carried a red rate ("roughly one in a hundred") and a gold
rate ("one in thousands of packs"). No rates were supplied for the rewrite and
inventing one was out of the question, so both captions now carry an HTML
comment marking where a number goes. DAGLINGS_RULES.md §3b has the current
figures.

---

## 11. The DAG over the width scale

`js/dag-flow.js` paints an animated blockDAG scrolling left to right, its
width changing as it goes. It sits **full-bleed under the Tangled in the chain
paragraph** — outside `.wrap`, because this is the net being cast forward
rather than a figure in the text column.

**The widget never reaches out of its canvas.** It reports its own state on a
`dagwidth` CustomEvent (`detail.width`, 1–16) and `js/home.js` decides what
that means — the ruler marker and the lit evolution stage, both a whole
section further down the page, follow the event. That separation is what let
the canvas move without either of them changing.

**The observer's `rootMargin: "150% 0px"` is load-bearing, not slack.** The
ruler and the stage chips freeze the moment the canvas stops producing
columns, and the canvas is now a section away from them. Treating "off-screen"
as "a viewport and a half away" keeps them moving while the reader is looking
at them, and still parks the animation once the section is properly behind
you. Narrow it and the ruler goes dead while you are reading it.

Three things worth not undoing:

- **It arrived as a plain script with an IIFE and a self-mounting
  `querySelectorAll`.** It is an ES module now — the site has no globals, and
  self-mounting at import time would have fired the first columns before any
  listener existed.
- **The stage ranges are read from the chips, not hardcoded.** `mountBands()`
  writes each band's own `min`/`max` onto its element, so the highlight comes
  from `data/daglings.json`. Nothing says 1–4 / 5–9 / 10–16 anywhere in code.
- **The canvas writes its own CSS height** from `data-height`, in `resize()`.
  This is what keeps the blocks square: with only the attribute set, the
  element lays out at `H × dpr` CSS pixels tall while the transform still maps
  `H` logical pixels into it, so everything is stretched vertically by the
  device pixel ratio — and only on high-DPR screens, which is why it can look
  fine on the machine it was written on. `css/site.css` sizes everything about
  `.dag-flow` **except** its height.

**Colour.** The blocks are Kaspa teal (`#49eacb`, dim `rgba(73,234,203,.35)`,
edges `rgba(73,234,203,.2)`) — the same object the void field, the footer
scale and the deck piles are made of, so a block is one thing wherever it
appears on the site. The stragglers stay red and read from `--chain-red` so
they cannot drift from the red finishes on the cards. Red is allowed here, and
only here outside a card: GHOSTDAG literally colours its blocks, and a red
block in a blockDAG is exactly the chain reference CLAUDE.md reserves red for.

**The width walk is choppy on purpose.** Stepping one block at a time toward a
target draws a smooth ramp, which is a picture of a chain that does not exist.
`nextWidth()` is roughly 6% spike into 14–16, 18% hard jump, 32% jitter by one
or two, and 44% walk toward the target in steps of one to three. `pickTarget()`
keeps the low bias — about half of all targets land in 1–4 — because the whole
rarity story is that the chain rarely runs wide.

The width readout that used to sit in the canvas's top-right corner is gone —
the ruler marker says the same number in the one place it also means
something.

### Verified

The chain renders with blue and red blocks and curved parent edges; the marker
sits at the current width with its number above it; the covering stage lights
and the other two dim. **Note for the next person taking screenshots of this
page:** headless will not scroll to a fragment usefully here, and everything
below the hero is `opacity: 0` until an IntersectionObserver fires that
headless does not trigger. The way through is a throwaway copy of the page
with `data-reveal` stripped and `.hero { min-height: 0 }`, shifted up with a
negative `body` margin.

---

## 12. Mobile pass

Audited with `node scripts/check-mobile.mjs` (needs `npm install --no-save
lighthouse` first, for puppeteer-core). It opens every page at 390 and 768 in
a **real viewport with touch emulation** and fails on horizontal overflow,
tap targets under 44px and text under the floor. Currently **0 issues**.

**Use that script, not an iframe.** The first version ran each page in a
390px-wide iframe and was wrong twice: an iframe cannot report `pointer:
coarse`, so every rule gated on it was invisible to the audit, and it
disagreed with a real 390px window about overflow in the nav. Both were real
bugs it reported as fixed.

### What was wrong, and is not now

- **The nav had no menu.** Below 720px `.nav__links` was `display: none`, so a
  phone could not reach any page but the one it was on; between 721 and ~960
  it overflowed instead (at 768 the row wanted 910px inside a 722px wrap, and
  daglabs.html genuinely scrolled sideways). The same list is now a panel
  under a hamburger at ≤960px.
- **The menu painted under the page.** `.page-head` and `main` are both
  `z-index: 1` and `main` comes later, so the nav loses on document order.
  Fixed with a root class that lasts exactly as long as the menu is open —
  raising the header permanently flips a worse bug, because the battle play
  sheet is `position: fixed` INSIDE `main` and must cover the nav.
- **Cards were illegible when small.** On the battle board a card is ~46px and
  its name rendered at 2.4px. Now handled by container queries in
  css/card.css — see "Compact card" there. Three tiers: drop the prose, drop
  the furniture, then drop everything but art and level.
- **Tap targets and type floors** across every page. Two standing decisions
  are written at the top of the MOBILE PASS block in css/site.css: 44px
  applies on coarse pointers *and* small screens, and uppercase tracked
  micro-labels stop at 12px rather than 14px on purpose.
- **Hover-only affordances.** The shop's pack "open" hint was revealed on
  hover, i.e. never on a phone; the deck builder's View button likewise.
- **Foils** are now paused off-screen on the home page too (eight animated
  foils on one long page), via the same `watchFoils()` the grids use.

### Left alone deliberately

Print on an illustrated OBJECT is not UI text and is not held to the type
floor: a card's footer and the booster pack's "10 CARDS" scale with the thing
they are printed on, the way they would in the hand. `check-mobile.mjs`
excludes `.dc-card` and `.pack` for that reason.

---

## 13. PWA

Installable. Verified with `npm run check:pwa` — **24 pass, 0 fail**.

**Lighthouse cannot verify this any more.** The PWA category, and with it the
`installable-manifest` and `service-worker` audits, was removed in Lighthouse
12; version 13.5 offers only accessibility, best-practices, performance, seo
and agentic-browsing. `scripts/check-pwa.mjs` checks Chrome's actual install
criteria instead, in a real browser.

**Do not check a service worker with `--virtual-time-budget`.** Registration
never settles under it, and a screenshot-based check reports a timeout whether
or not the worker is fine. That cost an hour; check-pwa.mjs drives a real
clock through puppeteer.

### Pieces

| file | what |
| --- | --- |
| `manifest.webmanifest` | Relative `start_url`/`scope`, so it works under a subpath (GitHub Pages) as well as at a root. |
| `sw.js` | Three rules: chain reads network-first, navigations network-first with a cached fallback, everything else cache-first. |
| `js/pwa.js` | Registration (**gated off on the dev server** — see below), the install prompt, the iOS hint. |
| `scripts/make-icons.mjs` | `npm run icons`. Renders the whole set from the site's own emblem. |
| `scripts/check-sw.mjs` | Fails if a page, stylesheet or module exists that is not precached. Runs inside `npm test`. |

### The worker does not register on the dev server

**This is the fix for a bug that wasted a whole round of "I changed the CSS and
the page did not change".** `sw.js` is cache-first for css and js and never
calls `skipWaiting()`, so on localhost it served a stylesheet from a previous
session's cache and kept serving it through reloads — hard reloads included,
because the old worker still controlled the page. Meanwhile `tools/serve.py`
was correctly sending `no-store` and the file on disk was correct. Disk, server
and rendered page all disagreed, with nothing anywhere to say why. The symptom
presented as "your fix isn't working"; the real state was a `daglings-shell-v7`
cache being replayed.

`js/pwa.js` now gates registration on the same `/__assets.json` probe as every
other dev affordance, so it cannot reach production — only the dev server
answers that path. It also **tears down any worker and `daglings-*` cache it
finds on the dev server**, because the gate arrives after the damage and anyone
who loaded localhost earlier still has one. Note the clean render is **one
reload away, not zero**: unregistering does not evict a live controller.

**`?sw=1` forces registration back on.** `npm run check:pwa` passes it (see
`package.json`), which is how the real worker is still exercised — the check has
to run against a server and the dev one is the only one it has. Verified: plain
localhost registers nothing and the page is uncontrolled; `?sw=1` registers and
fills `daglings-shell-v11`; a worker left over from before the gate is gone after
one plain load; production still registers normally.

### Three things worth not undoing

- **Card art is cache-first and that is safe** only because art URLs carry a
  `?v=` content hash from the asset manifest: a changed file is a changed URL,
  so a cache hit can never be stale art.
- **The maskable icon is a different render**, not the same PNG reused.
  Android crops to the launcher's shape and only the middle 80% survives, so
  it draws the mark at 56% on a full-bleed ground.
- **No `skipWaiting`.** An updated worker takes over when the last tab closes.
  Skipping would swap the worker under a page already running the old one.

### TODO(chain)

`CHAIN_PATHS` in sw.js is speculative. js/wallet.js is a stub reading
localStorage, so **nothing on this site currently fetches ownership over the
network** and the network-first branch never fires for a real holding. The
rule is written now so the seam is already right when the wallet goes real:
add the API's prefix to `CHAIN_PATHS` and nothing else changes.

---

## 14. Kaspa branding, the hero flip, and four bugs off a real phone

### The mark

`assets/brand/Kaspa-logo.svg` is the **icon mark alone — no wordmark**.
`viewBox="0 0 197.05 196.86"` (square), zero `<text>` elements, two shapes: a
`#1a1a1a` circle and a `#6fc7ba` path. So every use has to supply its own word,
which is why the three placements below each pair it with text rather than
letting it stand on its own. `Kaspa-logo.svg.webp` is deleted.

**It is used as shipped.** Never recoloured, never redrawn, never scaled
non-uniformly. `.kaspamark__logo` sets `flex: none` so a tight row cannot squash
it out of square, and `.kaspamark`'s `gap: 0.6em` is the mark's clear space —
it scales with the text it sits beside, so the breathing room holds at every
size the mark is used at.

One deliberate deviation, and it is background rather than mark: the logo's
centre is `#1a1a1a`, which all but vanishes on `#0a0e16`. `.kaspamark__logo`
puts `rgba(255,255,255,.06)` *behind* the disc so the core stays readable. Not
one colour inside the file is touched. The hero lockup and the record panel
both turn it off, because they sit on lighter grounds already.

### Wording

**"Built on Kaspa".** Kaspa is a community project with no company behind it,
so there is nobody to be official with or partnered to. Never write either word.
The hero says "Minted on Kaspa", which is a claim about where the NFT lives and
is true.

### Where it is

| place | text | size |
| --- | --- | --- |
| footer, every page | Built on Kaspa → `https://kaspa.org` | 16px |
| `index.html` hero, under the h1 | Minted on Kaspa | 12px, caption-quiet |
| the record panel's title | ON-CHAIN RECORD | 14px, replaced the generic hex |
| **card face's footer** | — | **not used** |
| booster pack footer line | KASPA L1 | cap height of a 2.7cqw line — **§23b** |
| card back, fine print | KASPA L1 | cap height of a 2.1cqw line — **§23c** |

The footer mark is built by `buildKaspaMark()`, which has since **moved to
`js/kaspa-mark.js`** so the pack and the card can use it too — see §23a. It
still lands on every page from one place, the same way the nav does.

**The last two rows are under the ~8px collapse threshold this section is
about**, at 1.5–5.8px of ink. They were added on request, at cap height, and
the consequence is measured and unresolved in **§23e**. Nothing else should
join them until that is settled.

**Why the card footer prints "KASPA L1" with no mark.** The footer's type is
7.5px, so the mark would be ~8px. Rendered at 4× and looked at: at that size the
arrow glyph inside the disc collapses and the whole thing reads as a teal
bullet, not as Kaspa. A logo nobody can identify is not branding, it is a dot.
It stays text.

### The hero flip

`mountHeroFlip()` in `js/home.js`. 600ms, `preserve-3d`, backfaces hidden; the
button is right-aligned to the card's own box (`.hero__cardbar`) and its label
toggles Flip / Flip back with `aria-pressed`. The foil is on the front face only
— a back has no art to catch light.

**The tilt is paused for the duration and resumed after.** A tilt handler writing
its own `rotateY` into the middle of a 600ms Y rotation fights the flip for the
whole animation. `addTilt()` returns `{pause, resume}` for exactly this, and
`pause()` returns the card to square first so the flip starts from rest rather
than from wherever the cursor left it. `js/home.js` had its own copy of the tilt
code; it now imports the shared one, which is what made the handle possible.

### The DAG canvas

Two bugs, one cause each.

**Blocks were tall blurry rectangles.** `resize()` measured `clientWidth` before
the canvas had a CSS width, so it read the 300px intrinsic default and sized the
buffer to it; the browser then stretched that buffer to the real box. The order
is the fix and it is four steps that cannot be reordered: set the CSS box →
measure it → size the buffer to `measured × dpr` → `setTransform(dpr,0,0,dpr,0,0)`.
A `ResizeObserver` plus one `requestAnimationFrame(resize)` at mount covers the
case where layout has not settled yet. Verified square at both widths: 1440 gives
`sx:1 sy:1`, 390 gives `css 390×180 / buf 780×360, sx:2 sy:2`.

**Mobile was slow and cramped.** `METRICS` now carries per-breakpoint `colGap`,
`rowGap` and `speed`, so the phone gets a faster scroll and double the column
gap. **The values here have since moved twice — §16 has the current table.**

### Three bugs a real phone found that a narrow window did not

**No nav on mobile.** Fixed with a `.nav__toggle` from `js/chrome.js`. Two
things in it are load-bearing: it is `display: block` rather than `flex`
(Safari collapses the three bars under flex) with `i + i { margin-top: 6px }`,
and the open menu raises the page via a **root class that is only set while the
menu is open**. `.page-head` and `main` are both `z-index: 1`, so the menu
painted underneath them — but raising the nav permanently would put it over the
battle sheet, which is why the raise is scoped to the open state.

**The type-in and connector pulse never ran.** Both were gated on an observer
watching `#mined`, the section heading, which on a phone scrolls past before the
panel it animates is anywhere near the viewport. The observer now watches **the
panel**, and sets `.record.is-live` on it.

**The 1–16 ruler stopped updating.** `mountDagFlow` only ran while the canvas
itself was intersecting, and on a phone the canvas leaves the viewport while the
ruler it drives is still on screen. It now takes `wakeWith: [...]` and runs while
**any** watched element intersects, with `rootMargin: "120% 0px"`.

### The regression that came back twice

A `--cw: 50px` rule I added at ≤768 overrode the existing ≤680 rule and pushed
the battle board to 406px inside a 390px viewport. It is gone. If you add a
width variable at a breakpoint, check what narrower breakpoints already say
about it.

### Verification

`npm test` (rules + check-sw), `npm run check:pwa` (**24 pass, 0 fail**) and
`node scripts/check-mobile.mjs` (**0 issues** across six pages at both
viewports). The branding pass itself introduced two failures that the mobile
check caught and are now fixed: the footer credit was a 19px-tall tap target,
and the flip button's 11px label sat under the 12px floor.

`sw.js` `VERSION` is bumped to `v2`. **Bump it on any deploy that changes a
shell file.** css and js are cache-first and carry no content hash — only art
does — so without a bump an already-installed reader keeps serving the old
`chrome.js` and never sees a word of this.

---

## 15. Deployment

The site is hosted on **Cloudflare Pages**.

| push | lands at |
| --- | --- |
| `main` | **https://daglings.com** — production |
| any other branch | `https://<branch>.daglings.pages.dev` — a preview |

So a branch push is a shareable preview with no extra step, and merging to
`main` is the deploy. There is no build command: Pages serves the repo as-is,
which is the same thing `tools/serve.py` does locally.

### Bump `sw.js` VERSION on any css/js change

`VERSION` at the top of `sw.js` names both caches, and changing it is the only
thing that makes an installed reader re-fetch the shell. **Everything except
art is cache-first with no content hash** — only art URLs carry `?v=` from
`assets/daglings/manifest.json` — so without a bump someone who installed the
app keeps running the old `css/site.css` and `js/chrome.js` indefinitely and
sees nothing you deployed.

It is a one-character edit and the cost of forgetting is invisible, which is
the bad combination. Bump it with the change, in the same commit.

**This goes away when the precache gets content hashes.** The real fix is the
same one the art pipeline already has: hash the contents of each shell file
into its URL, at which point a changed file is a changed URL and the cache can
never serve a stale one. Until then, the version string is doing that job by
hand.

### 404.html

Pages serves `404.html`, with a real 404 status, for any path that matches no
file. **Before it existed, Pages fell back to `index.html` at status 200** —
`/definitely-not-a-real-file.webp` returned the home page. That is worse than
cosmetic here: `sw.js` is cache-first for everything that is not a navigation
or a chain read, so one mistyped art URL would put an HTML document in the
cache under an image URL and keep serving it.

Two things about the file are load-bearing:

- **`<base href="/">`.** Pages renders this page *at the requested URL*, so a
  request for `/assets/brand/nope.webp` gives the document that path, and every
  relative link in it — including all the ones `js/chrome.js` injects — would
  resolve against `/assets/brand/`. The base tag fixes all of them at once. It
  does mean the site would need editing to live under a subpath, which
  `manifest.webmanifest` otherwise allows for.
- **The skip link is repointed in script**, because `<base>` also retargets
  in-page anchors — `#main` would become a navigation to the home page.

It is precached like any other page, so the installed app has its own error
page rather than falling through to the cached home page.

### The footer carries two Kaspa facts

`Built on Kaspa` (a link to kaspa.org) and **`daglings.kas`**, which is
deliberately **not a link**: a `.kas` name does not resolve in a normal
browser, so linking it would hand most readers a dead end. It is printed, the
way an address is printed on a card. It also keeps its own lowercase while the
bar around it is uppercase — a domain set in caps reads as a heading rather
than as something you could paste into a wallet.

### One bug this turn found on its way past

The nav's wallet button was shipping clipped at 390px on **every page** —
"ONNECT WALLE". The label wants 176px in a 137px button, and the
`text-overflow: ellipsis` meant to handle that could never fire: the tap-target
pass had made the button `inline-flex` for its 44px minimum, and text-overflow
needs a block box. Centred overflow then clips both ends rather than one.

It now drops a word instead of truncating — `Connect Wallet` becomes `Connect`
below 960px, via a `.wallet__word` span, the same split the wordmark already
uses for `· Daglings`. **If you make a control narrow and it still overflows,
check whether something made it a flex container** — that is the second time
this exact interaction has cost an afternoon (the first was `-webkit-line-clamp`
on the card's flavor text, §"Two rules that have each bitten twice" in
CLAUDE.md).

---

## 16. Where things stand — read this first

### Since v38 — the current state (sw.js v46)

Everything below this block describes the site at `v38`; this block is what
changed after it, newest last. All on `main`, all deployed.

**Card art (§34 has the detail).** The one-size mass-box fit is retired. A
cutout is now placed **as the generator framed it**: full art puts the whole
canvas on the 3:4 background edge to edge; the windowed art fits the trimmed
body to the height of the window the card shows (`WINDOW_BAND`, derived from
`css/card.css`) and centres it left-right. The old fit is opt-in per species
(`"art_fit": "mass"`); `"art_feather": true` fades a cut side left inside the
frame, and is on for the 12 renders cut at a side, all on §34's regeneration
list. `window_*` corrections no longer inherit `art_*`. Full-art values for
Carapip, Gigabyte, Dredgmaw, Wattson, Rublet, Pitchling. The contact sheet's
windowed tab checks every card touches the window's top and bottom and is even
left-right.

**Panels.** Every section's content goes in a `.wrap`; the Field Journal was
mounted without one. `.framed > .framed__in` pads `max(var(--c), --pad-*)` so no
text sits in a cut corner. `check-mobile` gained a **column rule** (1440) and a
**corner rule** (1440 and 390). CLAUDE.md has both.

**Story dev tools.** Unlock all, Ladder complete, and a Scenes menu per duelist
tile, dev server only, writing nothing (`scripts/clicks/story-dev.mjs`).

**Campaign v3.1 → v3.3.** `docs/DAGLINGS_CAMPAIGN_DIALOGUE.md` is the v3.3 text:
- **v3.1** rewrote every scene for clarity (a new player can always say who is
  talking, where, and what they want). The box lint went from **two lines of 38
  to three**: the rewrite put 29 boxes on a third line and none over, so nothing
  was split or trimmed. The cast doc's quotes point at the dialogue doc.
- **v3.2** replaced the opening (twelve captions from the brief, played as
  fourteen: captions 4 and 7 were over three lines and split, 4 with a comma
  turned into a full stop). Wren is named in the opening, so the script names
  him too (Marrow excepted: his voice sheet never says the name). Every creature
  mention carries one physical detail from the catalogue.
- **v3.3** relaxed that pass: a scene names its subject at the start and again
  only when another noun intervenes, so it reads as speech. Buttons became
  controls ("Battle <name>" / "Go find <next>" / "Back to the ladder" /
  "Again." / "One more."), the beats the old flavour buttons carried moved into
  the duelists' last lines, and the game stopped being "cards" ("Beat them in a
  battle").
- `docs/CAMPAIGN_SCRIPT.txt` is the whole script as plain text, generated by
  `npm run campaign` and drift-checked.

**Staging.** The opening is staged by four new stage-direction cues in
`js/scene-cues.js` — "stage clears", "portraits" (the nine), "<Name>'s
silhouette" (Wren, beat 14), "Daglabs interior" — drawn by `js/cutscene.js`.
**A portrait crosses the stage only when a different duelist speaks**: the Colts'
shared portrait stays put, the nameplate changes, and a `voice` cue dims the half
not speaking (Ash left, Ember right, by `speakers` order). Seraphine has no
frame at all now: a soft gold halo behind her shoulders and a faint gold rim
light along her silhouette, and Halloran a red glow with no hard shape — on the
ladder tile, in the cutscene and in the battle HUD ring (`css/story.css`).

**Art freshness is content, not mtime (§36 — branch
`assets/content-hash-freshness`, not merged at the time of writing).** Every
derivative has a record in a `sources.json` beside it; `npm run assets:check`,
the dev server's startup line and its banner are one check
(`scripts/assets.mjs`). A fresh clone or worktree is now clean.

**Docs.** The art header (ART_PROMPT v6) asks for a flat solid background, since
the compositor supplies the voids. The Daily Sighting has three supply bounds.
DAGLINGS_RULES.md has an Open decisions section on the block economy (median
played level 2, p90 level 6).

`npm test` is **23 gating click flows** (new: `story-dev`) plus the unit checks.

### Branches

> **Current state. Detail is in §33 (cutscenes), §34 (card compositing) and the
> Story Mode docs.**
>
> **One branch, `main`, live on daglings.com.** `sw.js` is at **`v38`**. Two
> branches were merged into it, in this order, and then **deleted locally and on
> origin**. Their `*.daglings.pages.dev` previews **still answered 200** after the
> deletion (checked twice, hours apart) — unlike earlier branches, Cloudflare kept
> the aliases, so remove them in the Pages dashboard if they should go:
>
> | branch | what it carried |
> | --- | --- |
> | `campaign-cutscenes` | The campaign rewritten against `docs/RESEARCH_CAMPAIGN_WRITING.md`: the ladder reordered (Varga 4 at medium, Tam 6 at hard), a 38×2 box lint and a no-trailing-comma rule that fail `npm run campaign`, 12–24 barks per duelist on new state triggers (`start`, `player-wide`, `lost`, `kill`, `red-enters`, `finishing-blow`, `idle`, low life at 12/50), loss scenes whose button restarts the duel, rematch pools, Wren seeded in eight intros — and **a fix for a leak**: `play:<species>` and `signature` barks used to fire on a face-down play and name the card. Then §33: creatures on stage as cutouts, portraits that move and react, the opening rebuilt, scene sounds, and art slots that drop in by filename. |
> | `card-compositing` | §34: every card with a cutout in `assets/Daglings_NoBackground/` is composited onto the master voids by `scripts/composite-cards.mjs`, with auto-red where there is no red cutout, an alpha check, and `/dev/composites.html`. **The cutouts are the source of truth: a new species's art is a cutout and `npm run assets`.** No square crops of red art any more (red is always full-art). |
>
> Also on `main` directly: **the 18+ gate is a centred modal** (it was a panel
> pinned to the left edge with its chamfer cut off), audited by `check-mobile`
> at 390/768/1440 and by its click flow; the click harness takes
> `DAGLINGS_PORT` so a worktree can test its own server; and **`tools/serve.py`
> listens with a backlog of 128** — the default of 5 refused connections under
> a burst of module imports, which showed up as a *different* click flow
> failing each run with "Failed to fetch dynamically imported module".
>
> `npm test` is **twenty-two gating click flows** (new: `story-loss`,
> `story-staging`) plus `scene-cues.test`. Kestrel Duane is a woman (cast doc).
>
> **Then the composites were re-placed, after the merge, on `main`** (§34 has the
> rule): every creature is sized by its visible mass to one target — 75% of the
> card's width, inside a safe area clear of the name bar and the chip zone, void
> on every side — and centred on its alpha-weighted centre of mass. Cutouts cut
> at a canvas edge shrink like everyone else and **fade out at the cut** instead
> of bleeding. Only Pinchill (`art_scale 0.85`, it is small) and Kindling
> (`art_offset [-0.03, 0]`) carry corrections. Tuned by eye on
> **`/dev/composites-sheet.html`** (full-art blue / red / windowed tabs) and
> **`/dev/composites.html`** (nudge, scale, Save — Save is `POST /__placement`,
> which exists only in `tools/serve.py`). Both pages are dev-only, but note they
> are deployed: in production they render one line and fetch nothing.
>
> **Still waiting on art:** fresh cutouts with air on every side for Overvolt
> (cut all four sides), Huskrit, Barrelice and Rublet (the fade crosses the
> face), Prismek and Weldpeck; and any cutout at all for Gravern, the one
> full-bleed card left. The cutscene art list is in `docs/AUDIT_CUTSCENES.md` §6.
>
> **Superseded — this was the state before the two merges above.**
>
> **One branch, `main`, live on daglings.com.** `sw.js` was at **`v29`**. It
> carries everything below plus §32 — **the retention and compliance pass**.
>
> `research-loop` was fast-forward merged into `main` and **deleted, locally and
> on origin**, so `https://research-loop.daglings.pages.dev` now 404s — the same
> fate as every branch before it. Nothing was lost; the work is in `main`'s
> history, and unlike previous branches the reasoning is not only in this file:
> **`docs/AUDIT_2026-09.md` is the record**, with a before/after score for all 22
> recommendations, the deferred list and a regulatory checklist.
>
> ```
> d2a668b  Nicknames and field notes, and the price that cannot go in one
> fc61ffd  Community decks with a "you own X/50" overlay
> 03a2b07  The Field Journal: a daily streak that is hard to lose
> 9864cb7  Shareable images of a pull and a binder, and a social preview
> 06e85c4  A spend cap, a purchase statement, self-exclusion, and a cool-down
> 9e2a245  An 18+ gate on the shop and trading, and on nothing else
> d68450b  The Field Guide: the first two duelists play with no wallet
> 2e72a4e  Completing the catalogue grants a name, never a card
> 1749503  The burn is cost and provenance, not supply
> ec87457  The pack reveal stops telling you what you have before it shows you
> 79f51ab  The pack odds are published above the Buy button
> 90a1814  The confirm panel leads with the dollar price, not the KAS amount
> 38cb498  HANDOFF audited against the repo, not against memory        <- was main
> ```
>
> **THE THREE THINGS THE SITE WAS DOING THAT IT SHOULD NOT HAVE BEEN**, all found
> by scoring the site against `docs/RESEARCH_TCG_RETENTION.md` rather than by
> looking for bugs:
>
> | | |
> | --- | --- |
> | the pack reveal **telegraphed rarity before the flip** — and there was no flip: `seatNext()` built the card face-up, the glow flashed `is-${best}` before any card was seen, and only rare cards got an anticipation pause, so the PAUSE said what was coming | fixed in `js/open.js` |
> | the burn was described as **supply** on the home page ("gone from the supply for good") | fixed in `index.html` |
> | **Story Mode gated the first match behind a wallet** | fixed by `js/loaner.js` |
>
> **NINE NEW MODULES, AND SIX RULES THAT NOW FAIL THE BUILD.** The pattern
> throughout is that a rule which was true and had nothing keeping it true gets a
> scanner or a derivation, not a comment:
>
> | rule | enforced by |
> | --- | --- |
> | the published odds describe the engine | `scripts/odds.test.mjs` — analytic vs 40,000 rolled packs |
> | no page writes a pull rate in prose | `odds.test.mjs` check 6 — **this caught a live bug**, `js/daglabs.js`'s "Roughly one in twenty" |
> | the burn is never framed as supply or value | `odds.test.mjs` check 6b |
> | catalogue completion mints nothing | `scripts/titles.test.mjs` — kompu gacha |
> | a share image cannot carry a price | `scripts/share.test.mjs` — imports, strings, call sites, captions |
> | a streak cannot be bought | `scripts/journal.test.mjs` |
>
> **`npm test` IS TWENTY GATING CLICK FLOWS NOW**, up from ten, plus eight unit
> suites. `node scripts/check-mobile.mjs` is 0 issues and `npm run check:pwa` is
> 24/0. There is a new asset step, `npm run og`, in the `assets` chain.
>
> **`check-mobile.mjs` now answers the 18+ gate before it audits.** Without that
> it measured the gate instead of the shop and reported both paid pages clean —
> a silent loss of coverage on the two pages with the most controls on them.
>
> **PAID PACKS ARE STILL NOT LIVE** and that is what makes this deploy safe: the
> payment is a stub, the starter deck is `available: false`, and the shop says
> plainly that nothing is charged. `docs/AUDIT_2026-09.md` ends with the
> **"regulatory must-do before paid packs go live"** checklist — age verification
> that is not self-declared, geo-restriction, server-side enforcement of the
> spend cap and self-exclusion, per-market counsel, and a rating decision. **Read
> it before wiring a real payment.**
>
> **Superseded — this was the state before §32. Detail is in §29, §30 and §31.**
>
> **One branch, `main`, live on daglings.com.** `sw.js` was at **`v26`**. It
> carries §29 (the four AI difficulties), §30 (the deck builder — the leak, the
> phone pass, and Save / My decks / dev deck) and §31 (**Story Mode**).
>
> `story-mode` was fast-forward merged into `main` and **deleted, locally and on
> origin**, so `https://story-mode.daglings.pages.dev` now 404s — the same fate
> as every branch before it, with the same consequence: **the preview links in
> §31 are dead.** Nothing was lost; the work is in `main`'s history.
>
> ```
> 5b5ec4d  Save is authoritative, a dev deck in one tap, and Replay intro
> 3be54d2  Merge main: the phone perf pass, Save UX, My decks and the dev deck
> 654c41f  Story Mode: ten duelists, a ladder under the Battle tab, and a card
> c88ab6a  Deck builder: a visible Save, a My decks panel, and a dev deck   <- was main
> ```
>
> **THE SITE HAS A CAMPAIGN NOW.** Ten duelists, a ladder, a cutscene player
> and a card for a first win — all under the **Battle tab**, not beside it: the
> nav still has one Battle entry and `battle.html` carries a Quick Duel / Story
> switch. `story.html` is a redirect to `battle.html?mode=story`.
>
> **The three rules this work added, all in CLAUDE.md**, because each is the
> kind that is easy to undo by accident:
>
> | | |
> | --- | --- |
> | §31a | the AI's search is capped in **evaluated states, not milliseconds** — a clock made the opponent's move a function of the machine, so a match played on a phone would not have replayed on the server that validates it |
> | §30 | a grid of cards must not accumulate; anything attaching to a page-lifetime object on behalf of an element must be able to let go |
> | §30e | the deck builder's **Save is authoritative** — the builder edits a working copy and the store does not move until it is pressed |
>
> **`v26` is the bump the campaign needs.** `story-mode` was deliberately kept a
> version ahead of `main` for exactly this merge: had both said `v25`, the Story
> Mode deploy would have landed with no cache change at all and every installed
> reader would have kept the pre-campaign shell.
>
> **If a fix looks like it has not shipped, check this first.** The worker
> claims but deliberately does not `skipWaiting`, so a new version takes over
> only once every tab of the site is closed. A tab left open from before a
> deploy keeps running the old JS, which is indistinguishable from the fix not
> working.
>
> **`npm test` is ten gating click flows now**, plus the campaign drift check,
> the placeholder-deck check and the dialogue-trigger check. `npm run sim`
> returns the §6 baseline unchanged, `npm run check:pwa` and
> `node scripts/check-mobile.mjs` are clean, and `npm run assets:check` includes
> the ten duelist portraits.
>
> **The next piece of work starts a new branch off `main`.** Pushing it is the
> preview, no extra step (§15).
>
> **Superseded — this was the state before §31. Detail is in §29.**
>
> **One branch, `main`, live on daglings.com.** `sw.js` was at **`v23`**.
>
> `ai-difficulty` was fast-forward merged into `main` and **deleted, locally and
> on origin**, so `https://ai-difficulty.daglings.pages.dev` now 404s — the same
> fate as every branch before it, with the same consequence: the preview links in
> §29 are dead. Nothing was lost; the work is in `main`'s history.
>
> ```
> d5a51a9  Four AI difficulties, and the hidden-information rule made structural
> 31e9a6a  The nav under the notch, and the check that would have caught it  <- was main
> ```
>
> **The battle page has an opponent picker now** — Easy, Medium, Hard, Ultra,
> default Medium, remembered across reloads, locked at deal so a game in progress
> keeps the opponent it was dealt against. Two new modules, `js/ai-view.js` and
> `js/ai-search.js`, are precached.
>
> **The rule §29 exists to enforce: the AI reads only what its player can see.**
> It is enforced structurally — every tier decides on a redacted state — not by
> discipline at the call sites. CLAUDE.md carries it.
>
> The suites pass on the merged tip: `npm test` (7/7 gating click flows, the
> hidden-information test among them), and `npm run sim` returns the §6 baseline
> unchanged, which is what says Medium still plays exactly as it did.
>
> **Superseded — this was the state before §29. Detail is in §25–§28.**
>
> **One branch, `main`, live on daglings.com.** `sw.js` was at **`v22`**.
> Recent work went straight to main rather than through a branch, because the
> last four pieces were live breaks or the checks that catch them:
>
> | | |
> | --- | --- |
> | §25 | the play sheet's controls were dead — **had been since it shipped** |
> | §26 | the trade picker's Post offer and Cancel were dead |
> | §27 | a click check for every flow, in `npm test` |
> | §28 | the nav sat under the notch, worst in the installed PWA |
>
> **Two dead controls on two tabs in two weeks**, both from a click that never
> reached the thing that would have acted on it, neither throwing, neither
> logging. §27 is the answer to that and it found the second one.
>
> **`npm test` needs a browser now.** `puppeteer-core` is a real devDependency
> (5.8MB, downloads no browser of its own), so a plain `npm install` is enough.
>
> Everything below about §23 and §24 still stands.
>
> `lore-page` was fast-forward merged and **deleted, locally and on origin**,
> so `https://lore-page.daglings.pages.dev` now 404s. Same as every branch
> before it.
>
> **The site has eight tabs now.** `lore.html` sits beside Daglabs in `PAGES`,
> and the footer's "Lore" link points at it instead of at the markdown doc.
>
> ```
> 192aeba  Lore page merged: HANDOFF 24, and the CRLF trap in the drift check
> a656a94  The lore page, built from the doc rather than typed
> fbc4098  Roster export for lore writing              <- was main
> ```
>
> The suites pass on the merged tip: `npm test` (58 shell files, lore in step
> with the doc), `npm run check:pwa` (24/0), `node scripts/check-mobile.mjs`
> (0 issues across **nine** pages), `npm run assets:check` clean.
>
> **The state below this line is older than the paragraph you just read.**
>
> `pack-footer-kaspa-mark` was **fast-forward merged into `main` and then
> deleted, locally and on origin** — the same thing that happened to
> `card-back-kaspa`, `mobile-and-pwa`, `rules-page-and-dag-cubes` and
> `pricing-and-burn` before it, and with the same consequence: **its preview URL
> is gone.** `https://pack-footer-kaspa-mark.daglings.pages.dev` now 404s, and
> every link to it in §23 is dead. Nothing was lost; all eight commits are in
> `main`'s history.
>
> The suites that guard a deploy all pass on the merged tip: `npm test` (54
> shell files), `npm run check:pwa` (24/0), `node scripts/check-mobile.mjs`
> (0 issues), and `npm run assets:check` clean with 3 card-back variants.
>
> ```
> 5eab93b  HANDOFF 23h and the back-fingerprint rule CLAUDE.md has to carry
> e1278af  Rendered card backs on the battle board, discovered from a list
> 53fc17f  HANDOFF 23e settled, 23g added, and the two rules CLAUDE.md now has to state
> 6ac2ad8  The pictured deck: one render wherever a deck is shown as an object
> 66b7c34  The 8px ink gate: show the Kaspa mark only where it can be read as one
> 42677cf  HANDOFF 23 and the Kaspa mark rule: what shipped, and the one open call
> f4342d1  Card back: the house emblem at the centre, KASPA L1 at the foot, a sediment field
> 0f76c0c  The Kaspa mark on the booster pack's footer line
> 5bae1de  HANDOFF 16: one branch again, and it is main   <- was main
> ```
>
> **THE ASSET PIPELINE GREW TWO STEPS.** `npm run assets` now also runs
> `cut-deck.mjs` and `cut-cardbacks.mjs`. Three separate renders on this site
> arrive with a transparency checkerboard baked in as real pixels, and all three
> are cut the same way — see CLAUDE.md and §23g/§23h before touching any of them.
>
> **The next piece of work starts a new branch off `main`.** Pushing it is the
> preview, no extra step (§15).
>
> **Superseded — this was the state before §23.**
>
> **There is one branch: `main`, and it is live on daglings.com.** It carries
> everything in §19–§22: the rules page, the DAG cubes and the round-robin tip
> rule, product pricing, the mobile performance pass, the two-product shop, the
> burn counter, and the rules-doc corrections. `sw.js` is at **`v15`**.
>
> `rules-page-and-dag-cubes` and `pricing-and-burn` were fast-forward merged
> into `main` and then **deleted, locally and on origin** — the same thing that
> happened to `card-back-kaspa` and `mobile-and-pwa` below, and with the same
> consequence: **their preview URLs are gone.** Every
> `<branch>.daglings.pages.dev` link in §19, §20 and §22 now 404s. Nothing was
> lost; every commit either carried is in `main`'s history.
>
> The suites that guard a deploy all pass on the merged tip: `npm test`,
> `npm run check:pwa` (24/0), `node scripts/check-mobile.mjs` (0 issues across
> eight pages).
>
> ```
> 6bfc505  Withdraw the starter deck until its decklists exist
> bdde5bf  RULES 3b: the holo-per-booster figure was calibrated against 20 cards
> d2a7d34  Two products, the burn, and the rules doc caught up with the engine
> 73bd4f6  Mobile performance: measure first, then change six things
> 1993da0  A pack costs two dollars, paid in KAS at the market rate
> b7e1046  Rules page, GHOSTDAG parents, and cubes on the DAG canvas
> 578a953  One roll engine: roll.js is the single source of truth   <- was main
> ```
>
> **The next piece of work starts a new branch off `main`.** Pushing it is the
> preview, no extra step (§15).

**Historical, from when this section was written — there was one branch,
`main`, at `38c54a6`:**

| branch | at | state |
| --- | --- | --- |
| `main` | `38c54a6` | pushed, **live on daglings.com** |

`card-back-kaspa` and `mobile-and-pwa` were both fast-forward merged into
`main` and then **deleted, locally and on origin**. Nothing was lost — every
commit either carried is in `main`'s history — but two consequences are worth
knowing:

- **Their Cloudflare preview URLs are gone.** A preview exists only while its
  branch does, so `card-back-kaspa.daglings.pages.dev` and
  `mobile-and-pwa.daglings.pages.dev` now 404. `mobile-and-pwa`'s had been
  shared around, which is the only reason it had been kept this long.
- **The next piece of work starts a new branch off `main`.** Pushing it is
  the preview, no extra step (§15).

```
38c54a6  Windowed panel: the same two rows as full-art below 150px
7e2c11e  Bring HANDOFF back in step with the branch
1eee051  Packs open on a tap, the nav mark reads, and two empty boxes go
81c9df9  Idle sway on touch, the Kaspa mark in the nav, and a shorter DAG
053433e  Kaspa card back, back-face depth, and the compact card tiers
b1c84c8  404 page, daglings.kas in the footer, an un-clipped wallet button
```

**None of §17 has been reviewed by eye on a real device.** Every number in it
came from a measurement and the three suites pass, but it went to production
on the strength of that rather than on somebody looking at it and saying yes.
The windowed panel in §17c is what that costs: it measured correct and was
visibly wrong, and it shipped to `daglings.com` before it was caught. **Look
at the site on a phone.**

### The deploy flow

See §15 for the whole of it. The two things that bite:

- **A push to `main` deploys `daglings.com`; a push to any other branch gets a
  preview at `https://<branch>.daglings.pages.dev`.** No build step.
- **Bump `VERSION` in `sw.js` in the same commit as any css or js change.**
  Everything but art is cache-first with no content hash, so the cache name is
  the only thing that tells an installed reader to re-fetch. **It is at `v11`.**

### What is verified, and by what

Every number quoted in §17 came from a real browser at a real viewport
(puppeteer-core, which arrives with lighthouse), not from an iframe or a narrow
window — an iframe cannot report `pointer: coarse` and got nav overflow wrong
twice. The standing suite:

```
npm test                      # battle rules + check-sw (precache drift)
npm run check:pwa             # 24 checks, real install criteria
node scripts/check-mobile.mjs # 7 pages x 2 viewports: overflow, 44px, 12px
```

All three pass on `main` at `38c54a6`: `npm test` ok, check-pwa
**24 pass, 0 fail**, check-mobile **0 issues** across seven pages at both
viewports.

**None of them covers a card's layout, the pack screens, or the nav mark.**
Everything in §17b and §17c was measured by a throwaway puppeteer script
against the real pages — `isMobile: true, hasTouch: true` for a genuine
`pointer: coarse`, since puppeteer's `emulateMediaFeatures` does not accept
`pointer` at all. Two traps worth inheriting:

- **The pack reveal is click-driven** ("Click to reveal", one card per click),
  so a script that only waits measures an empty grid and concludes the layout
  is broken. Click the stage once per card.
- **`.inv__count` on shop.html sits behind the opening overlay** and is only
  repainted when it closes, so it reads stale during an opening. Assert
  against `packsOf()` in the ledger, not against the DOM.

**Not covered by any of them**, and therefore only ever checked by eye or by a
throwaway script: how a card looks at a given size, where the record panel's
connector lines land, whether the pack grid fits on screen, and anything about
the DAG canvas. If you change a card tier, a grid, or the record layout, you
are re-opening ground no test guards. §17 says how each was measured.

### Three rules that now have numbers attached

**Cards. THE RULE: a compact card is the same card, smaller.**

`.dc-card` is a container and every length on it is in `cqw`, so the whole card
— band line, type pill, text box and its flavor, ATK/DEF plates, footer —
scales with the box it is given. **Nothing hides and nothing rearranges at any
width**, in either layout, on any surface.

**There are no compact tiers any more.** Three container queries at 150px, 90px
and 76px used to drop the prose, then the printed furniture, then everything but
the art and the level. They are deleted, along with the table that used to sit
here. **Do not reintroduce them**; `css/card.css` ends with a block saying so and
why. The short version:

- A tier fired on whatever got small **without that layout opting in**, so a grid
  that was fine yesterday lost its type pill today with nothing in its own CSS to
  explain it.
- Hiding parts of one layout and not the equivalent parts of the other made the
  two **diverge as they shrank**. The windowed card was progressively rebuilt to
  imitate the full-art one, which is not a smaller card — it is a different card.
  That is what settled it.

**If small text is unreadable, fix the layout that made the card small** — fewer
columns, more room — not the card. The battle board is the outstanding case; see
open item 1.

**The DAG canvas** (`js/dag-flow.js`) derives its own height so the widest
column always fits — `data-height` is an optional minimum and is not set on the
page. `METRICS` at the top of the module is the whole dial. Per breakpoint:

| | colGap | rowGap | speed | canvas height |
| --- | --- | --- | --- | --- |
| desktop | **190** | 14 | **90 px/s** | 226px |
| mobile (≤768) | 68 | 14 | 45 px/s | 226px |

**The height is DERIVED and must stay that way.** `heightFor(rowGap)` is
`(16 - 1) * rowGap + BLOCK + GLOW * 2`, so a 16-wide column always fits:
change the row gap and the canvas follows it, with no second number to keep
in step. That is a bug fix, not a convenience — the height used to be a
hand-set `data-height="180"` against a row gap of 14, which needs 222, so the
widest columns (the ones the whole rarity story is about) were clipping off
the top and bottom at every breakpoint.

**The row gap went 14 → 42 → 28 → 14 and is back where it started**, and the
lesson is in that round trip: the figure never needed height, it needed
horizontal room. 42 gave a 646px canvas that ate most of the fold, 28 gave
436px, and neither fixed the actual complaint — at a 34px column gap the
columns packed into one solid band with no edges between them. **The spread
belongs in the column gap**, which has now been opened twice — 34 → 100 → 190.
At 190 a column reads as a discrete event rather than as part of a texture,
which is about seven columns on a 1440 screen: **fewer on purpose**, because
the figure is a chain arriving one block at a time and a screenful of columns
says "many" where the point is "one, then the next".

**Speed tracks the column gap, not the pixels.** The eye times this by columns
passing: 52 px/s at 34 apart, 70 at 100, 90 at 190. Widen the gap without
touching the speed and the flow immediately feels becalmed.

**The record panel is side by side at every width.** It is one figure — a card
with lines running to the rows that describe it — and stacked it is two
unrelated objects. The old rule admitted this by hiding the wires. Under 600px
the card takes 33% of the row and the panel the rest; the connector lines are
measured from live geometry, never written down.

### Open items

Ordered by how likely they are to matter.

00. ~~**Nothing else on this site has an interaction check.**~~ **Done — §27.**
   Every click-driven flow has one now and they run in `npm test`. The
   suspicion was right: writing them found §26, a second dead control on a
   second tab, in the trade picker.

   What is left of it: **`battle-turn` does not gate** (§27). It needs a way to
   set up a board state without playing a whole game against a live AI — a dev
   hook in the spirit of `?demo=` on My Deck — before its face-attack
   assertion can be relied on every run.

0. **`assets/daglings/terrorbyte_red.png` does not exist, and the lore page
   needs it.** "The Rejected" (§24) is a **red Terrorbyte** because the copy
   names the species and the finish, and Terrorbyte is one of the 25 species
   with no red art — so that entry currently renders the BLUE art under a red
   frame. It is the only place on the site where a specific red card is named
   by prose rather than chosen for having art, which is why this one matters
   more than the other 24.

   The card would normally print a "Red art missing" flag over itself; the
   named entries pass `redFlag: false` to suppress it, because a debug label
   across an in-world article is a worse lie than the stand-in. **That option
   is not a fix and must not be used to make this item go away** — Daglabs
   still shows the flag, and the note in `js/card.js` says so. Generating the
   art is the fix. Afterwards: `npm run assets`, and nothing else changes.

1. **The battle board cannot show type or stats on a phone.** Four slots across
   a 390px screen, each cell 1.4x the card to allow the defence rotation, puts
   the ceiling at ~53px — and pushing toward it is what reintroduced horizontal
   scroll once already (§14). At 46px a type pill renders at about 1.3px. The
   ≤90 and ≤76 tiers exist for this. Fixing it means redesigning the board, not
   retuning a number.
2. **§17 is live and has never been looked at by a human.** See "Branches"
   above. It is all measured and every suite passes; none of that is the same
   as someone saying it looks right, and the windowed panel proved it — it
   measured correct, was visibly wrong, and reached `daglings.com` before
   anyone spotted it. **Open the site on a phone**; this no longer blocks a
   merge, it is already out.
3. **The thickness dial is still in the tree.** The values are baked
   (`--card-thickness`, `--card-edge-reveal`, css/card.css:23), so the dial
   has done its job — but `attachThicknessDial()` in `js/card.js` and the
   `.dc-dial` rules in `css/card.css` are still shipping. Delete **both**
   halves. This is the last of §5's blockers still standing.
4. **At 1366x768 the pack deals 147px cards**, three pixels under the flavor
   threshold, so a common laptop sees no flavor text. Nudging the height term
   in `--g-w` fixes it but tightens the three-row fit on a 950px screen.
5. ~~`FINISH_NOTE.purple` in `js/daglabs.js` still reads "No species band reaches
   16 yet" and is stale against the data.~~ **Done — §32.** It was worse than
   stale: the holo note also carried a hand-typed "Roughly one in twenty", which
   was the only pull rate written in prose anywhere on the site and which nothing
   kept true. Both now derive from `js/odds.js`, and `scripts/odds.test.mjs`
   check 6 fails the build on a written-out rate. The same hostage on
   `rules.html` ("only two species reach 16") is generated too.
6. Mobile Lighthouse **Performance is 64**. Never investigated.
7. `carapip` is registered twice in the battle engine — once as the placeholder
   pool's on-reveal Freeze that the tests depend on, once by the real roster,
   which overwrites it. It works; it is a collision waiting to confuse someone.
8. **TODO(chain)**, in three places and all the same cause — the wallet is a
   stub: `CHAIN_PATHS` in `sw.js` is speculative, and the record panel's MINTED
   and HOLDER rows are placeholders rendered in a dimmed `is-todo` style so
   nobody reads them as live data.
9. `gallery.html` is dead weight and **nothing links to it any more** (checked:
   zero references across the html and js). It can simply be deleted.
10. **The PWA install banner paints over the pack-opening overlay.** Seen at
   390×844 while building §17c: `.installbar` is fixed and outranks
   `.opening`'s `z-index: 200`, so it sits on top of a modal. The prompt was
   moved out from under it, but the banner is still over the overlay and
   would cover the summary bar too. Not investigated.

   **§32 made this slightly worse and slightly more findable.** The summary bar
   now carries three options rather than two, and there is a "Reveal all" control
   at the stage's top-left. The cool-down and the note editor are new fixed
   overlays at `z-index: 210`, so they clear `.opening` — but nothing clears
   `.installbar`, which is the actual bug.
11. **`addTilt` is still duplicated in `js/open.js` and `js/pack.js`.**
   `js/tilt.js` is the shared one and `home.js` uses it; the pack's copy is
   fairly argued (a pack is a different shape with a different pivot), the
   pack-opening grid's is not. Note the idle sway lives only in the shared
   module, so open.js's revealed cards do not get it.

---

## 17. What shipped from `card-back-kaspa`

> **All of this is on `main` and live.** The branch it was built on is gone —
> see §16. The section is kept because it is the record of *why* these
> decisions are what they are, not because anything is still in flight.

Four commits. **`053433e` is §17a**, the card back and the compact tiers;
**`81c9df9` is §17b**, the idle sway, the nav mark and the shorter DAG;
**`1eee051` and `38c54a6` are §17c**, the pack screen, the nav mark's real
size, the card back's new arrangement, and the windowed panel — which took
both commits, the first of them wrong. No test or doc changes beyond this
section.

---

## 17a. `053433e` — the card back and the tiers

Six changes. Eight files.

### The card back prints the Kaspa mark

Everything else on it is untouched — background, block field, teal trim,
DAGLINGS wordmark. Only the centre emblem changed: the Kaspa mark over **TCG**
in white, Chakra Petch at 0.34em tracking, in the same 46cqw box the house
emblem had. Clear space is `gap: 4.5cqw`, in `cqw` so it holds at every size
the card is drawn at.

**The logo is used as supplied** — verified in the browser as `filter: none,
transform: none, mixBlendMode: normal, opacity: 1`, and square at every size.

`buildBack()` is called by `createCard()`, `createCardSilhouette()` **and**
`createCardBack()`, so one edit moved all of it. Confirmed on all five
surfaces: the preview page (19 backs), the hero flip (8), the battle board's
face-down cards and deck pile (11), Daglabs (35), and the pack.

**The booster pack still prints the house emblem**, and that is deliberate:
`buildEmblem()` is untouched and `js/pack.js` still calls it. The back is the
one surface where the chain the cards live on is the thing being stated.

### The flipped back has depth now

`slab` and `trim` — the resting thickness, the stock shading and all three drop
shadows — were appended to `.dc-card__front`. The back was a bare `trim > face`,
so a flip threw away every depth cue at once and left a printed plane.

The back now carries the same slab, with the **identical** transform (measured:
front and back both `matrix(1,0,0,1,-1.87,3.11)`), the same three shadows, a
vignette, and a specular that answers the pointer.

Two things not to "fix":

- **The signs are not mirrored.** `.dc-back` is `rotateY(180deg)` inside the
  holder and a flipped card turns the holder another 180deg, so when the back
  is the face you can see its net rotation is 360deg and its local +x already
  points screen-right. Negating `--edge-x` would put the exposed edge on the
  wrong side and the two faces of one card would disagree about the light.
- **The sheen opposes the pointer**, like the slab, rather than following it.
  The pointer pushes its own side away and lifts the far side, so the lifted
  side is both the one you can see under and the one turned toward the light.
  A cursor-following highlight would be a second lighting model.

The four edge planes needed nothing — `backface-visibility: visible`, siblings
inside the preserve-3d holder, so they were always on both sides.

### DAG canvas: roomier and faster on desktop

Row gap 14 -> 42, speed 26 -> 52. Square at both widths (`scaleX === scaleY`).
**The row gap was then taken to 28 in `81c9df9` — see §17b.** Current numbers
are in §16.

**It derives its own height now**, and that fixed a latent bug: `rowY()` spreads
a column `(w-1)*rowGap` tall, so 16 rows at the old gap of 14 needed 222px
against a hand-set `data-height="180"`. **The widest columns — the ones the
whole rarity story is about — had been clipping off the top and bottom at every
breakpoint since it shipped.** `data-height` is now an optional minimum that
cannot cause clipping, and it is no longer set on `index.html`.

### The record panel does not stack

Measured at three phone widths, with the card at 33% of the row throughout:

| | 360 | 390 | 430 |
| --- | --- | --- | --- |
| card | 108px | 118px | 131px |
| panel | 200px | 220px | 247px |
| wires drawn | 4 | 4 | 4 |
| off the nearest row | **0px** | **0px** | **0px** |
| clipped values | none | none | none |

Panel type is **12px**, the top of the 11-12px that was asked for, because
`check-mobile` enforces a 12px floor. Labels all fit unabbreviated.

Two things the compact layout forced:

- **FINISH falls back to the card frame.** A card under 150px hides its footer,
  and a blue holo prints its finish nowhere else (the HOLOGRAPHIC badge is red
  and gold only). Anchors are a list now, first one actually boxed wins, with
  an optional vertical fraction so the frame's wire leaves low rather than
  through the middle of the art.
- **MINTED has a short form** (`block #######`). `.record__val` is
  `overflow: hidden`, so the long value was being silently cut to
  `block ####### · Kas`. The dropped suffix was the redundant half — the
  panel's own title already says Kaspa.

The overlay re-measures on resize, `orientationchange`, the breakpoint change,
font load, image load, **and a ResizeObserver on the record, card and panel** —
the panel reflows when a value swaps, and that fires no `resize`.

The gap between card and panel is 20px because at 12px the lines landed on the
right rows but read as four dashes rather than as wiring.

### The compact tiers were wrong, twice — and are now deleted

> **The tiers this describes no longer exist.** See §16 for the rule that
> replaced them. Kept because the two traps below are real and outlived it.

The pack was dealing ten cards with nothing under the art. Moving the top
threshold from 168 to 150 was not enough, for two separate reasons:

1. **The prose tier was also hiding `.dc-typeline` and `.dc-textzone`** — and on
   a *windowed* card the type pill lives in the first and the ATK/DEF plates in
   the second. So the tier named for flavor text was taking type and stats with
   it. They are in the ≤90 tier now, and `.dc-textzone` shrinks to the plates
   rather than holding a column of nothing above them.
2. **A specificity trap.** `.dc-card--windowed .dc-text.dc-textbox` sets
   `display: flex` at (0,3,0) and beat the tier's (0,2,0) hide. **A container
   query adds no weight of its own**, so the rule silently did nothing. The
   tier now spells the selector out to match. This is the third time this exact
   trap has cost real time — see the two rules in CLAUDE.md.

### The pack grid deals readable cards

| viewport | cols x rows | card | prints |
| --- | --- | --- | --- |
| 1440x950 | 4 x 3 | **187px** | everything, flavor included |
| 1366x768 | 4 x 3 | 147px | name, type, stats, level |
| 390x844 | 3 x 4 | 117px | name, type, stats, level |

Four columns on a phone would divide a 367px stage into 81px cards, under the
90px floor, so `js/open.js` drops to three under 700px. `--g-w` is capped by
**width as well as height** — a height-only rule ran the grid 680px wide inside
a 367px stage. The column and row counts have one definition now
(`--g-cols`/`--g-rows`, set from JS) instead of being re-typed into three
calcs, and the partial top row is centred, since ten cards no longer divide
evenly.

### The name fan

115 / 125 / 138px at 360 / 390 / 430. **The tier reasoning that used to be here
is void** — there are no tiers, so all three print the full card, flavor
included, scaled down. See §16.

**The fan is FANNED at every width, deliberately.** `-8 / 0 / +8deg` with the
outer cards riding `+12px` low and the centre `-10px` high, the way a held fan
sits; only the card size and the overlap change on a phone. There is no
flattening rule and one must not be added — see the note in `css/site.css` for
why, and §17c for how that was established.

---

## 17b. `81c9df9` — the idle sway, the nav mark, the shorter DAG

Three changes. Eight files: `js/tilt.js`, `js/home.js`, `js/card-viewer.js`,
`js/chrome.js`, `js/dag-flow.js`, `css/site.css`, `css/card.css`, `sw.js`.

### The idle sway — the tilt for a device with no cursor

A touch device fires no usable hover, so `js/tilt.js`'s pointer handler never
ran and **every showcased card sat dead flat on the device most readers
arrive on.** The one place a card is meant to read as an object was the one
place it read as a picture. Those cards now sway instead: a slow continuous
rotation driven by a clock rather than by a cursor that is not there.

**THE GATE IS ONE QUERY, ASKED IN THE POSITIVE:
`(hover: hover) and (pointer: fine)` means desktop, and everything else gets
the sway.** Both halves matter — `hover` says the device can hold a pointer
over something, which is the premise of a cursor tilt; `pointer: fine` says it
is precise. `navigator.maxTouchPoints` is **deliberately not consulted**: a
touchscreen laptop has one and is still a desktop, and the query already says
so.

That is a correction. The first version asked backwards — `(pointer: coarse)`
first, then a `maxTouchPoints > 0 && !(pointer: fine)` fallback — and shipped a
desktop regression: showcased cards swayed on desktop **and stopped answering
the cursor entirely**, because the two modes are exclusive and the pointer
listeners were never attached.

**The choice is re-evaluated, not frozen at mount.** `addTilt` keeps both modes
and switches on the media query's `change` event. This matters more than it
looks: toggling Chrome's device toolbar flips the query without a reload, and
so does docking a laptop or pairing a mouse. Deciding once at mount is also
what kept the regression invisible — you had to reload to see the other mode,
so whichever one you landed in looked permanent.

| | |
| --- | --- |
| amplitude | ±6° on Y, ±3° on X |
| period | 7s, one full there-and-back |
| shape | `sin`/`cos` a quarter cycle apart — a shallow ellipse, not a rock along one line |
| easing | the sine itself: slowest at the extremes, where a hanging object dwells |

**It is opt-in** — `addTilt(scene, max, { sway: true })`, and `tilted()`
forwards a third argument for it. Who gets it:

| gets it | does not |
| --- | --- |
| the hero card | Daglabs, My Deck, Battle and the deck builder grids |
| the three story cards | **the record panel's card** |
| the name fan (all three) | the pack-opening grid (`js/open.js` has its own `addTilt`) |
| the card viewer (`js/card-viewer.js`) | the booster pack (`js/pack.js`, different pivot) |

A grid does not get it because sixteen cards breathing at once is a page that
will not hold still, and on the battle board a moving card is one you are
trying to aim at.

**The record panel's card is the one showcased card deliberately left out,
and it must stay out.** Its connector lines are measured off the card's own
`.dc-name__name` / `.dc-lv` / `.dc-stats` / footer and redrawn on resize,
font load and art load — **not per frame**. A card that never stops moving
would walk those anchors out from under wires that are not following them,
and the panel's whole claim is that each line lands on the thing it
describes. The pointer tilt is safe there because it returns to rest.

**The light follows the sway the way it follows the cursor, and literally
so.** `js/card.js` derives `--edge-x`/`--edge-y` from where the pointer sits
across the card, and the tilt derives `--ry`/`--rx` from the same two numbers
(`ry = edgeX * max`, `rx = -edgeY * max`). The sway inverts that relation, so
the slab and the back's sheen get exactly the reading a cursor sitting where
the card points would have given. Measured max error **0.002**. (The foil's
travelling glare is an autonomous 6s CSS sweep in both modes and needs
nothing from the tilt — it never tracked the pointer.)

**Phases are spread by the golden ratio, not by a fixed step.** 0.618 of a
cycle apart stays spread for any number of cards; a fixed step lines them up
again as soon as the count divides the cycle. The name fan's own float keeps
its hand-picked negative delays — a different layer, so the two compose.

Three things worth not undoing:

- **One rAF for the whole page**, the same economy the pointer tilt buys with
  its single delegated listener. It stops itself when nothing is both
  on-screen and unpaused, so a card scrolled away costs nothing rather than
  costing a cheap frame.
- **A swayer whose scene has left the document evicts itself.**
  `js/card-viewer.js` builds a fresh scene on every open, so without that
  check the set would grow for as long as the page is up.
- **`.tilt--sway` (site.css) and `.dc-card--swaying` (card.css) drop the
  0.14s ease-out while the clock is driving.** That easing exists to smooth a
  pointer that jumps between frames; a clock does not jump, so against it
  each one is a transition restarted sixty times a second — it damps the sway
  below its stated amplitude and pays for the privilege. Both come off when
  the sway pauses, so the card still *eases* to square for the hero flip
  rather than snapping to it. The card-side class is in `card.css` on
  purpose: page CSS must never style card internals.

Paused for the hero flip through the `{pause, resume}` handle the flip
already held, parked off-screen by an IntersectionObserver, and **off
entirely under `prefers-reduced-motion`** — `addTilt` already returned a noop
handle there, so both halves of the movement stop together.

### The nav wordmark prints the Kaspa mark

The teal square before DAGNIGHT is `assets/brand/Kaspa-logo.svg` now, used as
supplied, in the 13px box the square had, vertically centred on the wordmark.
The clear space to the text is the mark's own `0.6em` (11.4px at the brand's
19px) rather than a fixed 12px, so it scales with the wordmark. `· Daglings`
keeps its alignment and its 560px drop.

It is built in `buildNav()` in `js/chrome.js`, so it lands on **every page
including `404.html`** from one place — and 404.html's `<base href="/">`
resolves the relative `src` correctly (§15). It borrows `.kaspamark__logo`
for the two things every placement of the mark needs: `flex: none`, so a
tight header cannot squash it out of square, and the `rgba(255,255,255,.06)`
lift behind the disc, because the mark's own core is `#1a1a1a` and all but
vanishes on the void. **Not `loading="lazy"`**, unlike the footer's — this
one is above the fold on every page.

**`.brand .brand__mark` is a descendant selector on purpose.**
`.kaspamark__logo` sets `1.35em` and lives some 2500 lines further down
`site.css`, so a bare `.brand__mark` would tie on specificity and **lose on
document order** — the mark would render at 26px and the rule would silently
do nothing. (0,2,0) settles it wherever either rule moves to. This is the
same class of trap as the container-query one in CLAUDE.md.

**One thing to look at in the review:** at 13px the mark is a dark disc with
a small teal glyph, where the old teal square was a solid bright accent. It
is well clear of the ~8px at which the glyph collapses (which is why the card
footer stays plain "KASPA L1" text, §14), but it is quieter in the bar than
what it replaced. 13px was asked for explicitly; if it reads too faint on a
real screen, the lever is the box size in `css/site.css`.

### The DAG is shorter

Desktop row gap **42 → 28**, which takes the derived canvas height from 646px
to **436px** — most of a fold back. Mobile stays at 14 and 226px. Nothing
else moves: the height has been derived from the gap since `053433e`, so this
is genuinely the one number. Full table and the reasoning in §16.

### Verified

In a real browser at 390 / 768 / 1440 with touch emulation — **not** an
iframe, which cannot report `pointer: coarse` (§12). `isMobile: true,
hasTouch: true` is what makes the browser report coarse; puppeteer's
`emulateMediaFeatures` does not accept `pointer` at all.

| | |
| --- | --- |
| DAG | 436px desktop / 226px mobile, square at both (`scaleX === scaleY`), `data-height` unset |
| nav mark | loaded, 13×13 from a 150×150 source, square, and unmodified — `filter: none, transform: none, opacity: 1, mixBlendMode: normal` — on index, daglabs, battle **and 404** |
| sway amplitude | `--ry` exactly −6.00..6.00, `--rx` −3.00..3.00, one cycle per 7s |
| sway ↔ light | max error 0.002 between `--edge-x`/`--edge-y` and the sway |
| phases | all 7 swaying cards at distinct angles; the fan's three up to 11.2° apart |
| excluded | 0 swaying of 35 cards in Daglabs, 0 of 50 in My Deck, 0 of 11 in Battle, 0 on the record card |
| off switches | 0 swaying under `prefers-reduced-motion`; 0 on a fine pointer; frozen while off-screen; square (`0deg`) during the flip and moving again after |

`npm test` ok, `npm run check:pwa` **24 pass / 0 fail**,
`node scripts/check-mobile.mjs` **0 issues**. `sw.js` `VERSION` v4 → v5.

---

## 17c. `1eee051` + `38c54a6` — the pack screen, the mark's real size, the windowed panel

### The pack opening arrives CLOSED

It used to start tearing the moment the screen appeared, which spends the one
moment the player came for while they are still arriving. `runSealed()` in
`js/open.js` is a new first stage: the pack centred and sealed, an idle, a
prompt, and **nothing plays until it is asked to**.

- **The idle** is the same trade `js/tilt.js` makes for a card — the pack's
  own pointer tilt where there is a pointer, a slow float (`.is-floating`,
  7s) where there is not. Neither under `prefers-reduced-motion`.
- **The prompt** is "Tap to open" on a coarse pointer and "Click to open" on
  a fine one, matching the "Click to reveal" already on the next beat.
- **It rides under the pack**, not at the foot of the screen like the
  reveal's hint: measured at 390×844 the PWA install banner covered that line
  completely, and a call to action another element can sit on is not one.

**The pack is consumed at the TAP, not on arrival**, and that is the one
behavioural change to be careful with. A screen that can be looked at and
walked away from must not spend a pack by being looked at. `take()` still
precedes `mint()` and both still precede any card being drawn — the property
the original ordering protected. Verified **against the ledger, not the DOM**:
5 packs before, 5 while sealed, 5 after Done, 4 after the tap.

**Done is built on this screen as well as on the summary**, because it is a
state a player can sit in and it needs its own way out; it sits top-left,
mirroring the mute button top-right. Escape works from here too, which is why
`close()` calls `abortSealed()` — without it the awaited `start()` would sit
pending forever on a torn-down overlay.

"Open another" lands on the next pack **closed**, with Done still there.

**A class collision, and the kind no test catches.** The sealed screen was
first written as `.opening__sealed` — which `runTear()` already uses for the
copy of the wrapper clipped to "the strip still stuck down". Both elements
exist, both are pack-shaped, and the new screen's geometry was landing on the
tear's strip for the whole tear. It is **`.opening__unopened`** now. It only
surfaced in a frame-by-frame trace of the transition; the tear simply came
out wrong. **Check `js/open.js` for the name before adding an `opening__`
class** — that file already owns about twenty of them.

### The nav Kaspa mark was a dot, and the file says why

**43% of `Kaspa-logo.svg`'s viewBox is a `fill:none` spacer rect.** So the
13px box §17b gave it put **7.4px of actual mark** on screen — right at the
~8px where the glyph inside the disc collapses and the whole thing reads as a
teal bullet, which is the same threshold that keeps the mark off the card
footer (§14). The box was matching the teal square it replaced; the *mark*
was less than half of it.

The box is derived now, from two measured ratios:

```
cap height / font-size  = 0.7368   (Chakra Petch 700, DAGNIGHT)
inked height / viewBox  = 0.5689   (the spacer rect pads the artwork)
box = 1em * 0.7368 / 0.5689 = 1.295em = 24.6px at the brand's 19px
```

which puts **exactly 14px of inked mark against a 14px cap**. In `em`, so it
holds at every breakpoint by construction rather than needing a value per
query. Clear space is half the mark's width, which lands within a hair of the
`0.6em` `.kaspamark` uses everywhere else.

**The disc lift is scaled to the dark core**, not left to fill the box.
`.kaspamark__logo` paints a full-box circle at `rgba(255,255,255,.06)`, which
was invisible at 13px and would have been a visible grey halo at 24.6px; the
core is only 41.6% of the viewBox, so that is all it ever needed to lift.

**If it ever needs resizing, the lever is `--mark-box` in `css/site.css`** —
and remember that 43%: a box is not the mark.

### The windowed panel below 150px -- SUPERSEDED, and instructively so

> **All of this is gone.** It described two attempts at a compact tier for the
> windowed layout, and the tiers themselves have since been deleted. Read it
> as the argument for why, not as current behaviour. **The rule now is in
> section 16: a compact card is the same card, smaller.**

The short history, because it is the best evidence this file has for the rule
that replaced it:

1. `053433e` gave the windowed layout its own compact tier.
2. `1eee051` fixed an empty panel by matching the plates SIZE to the full-art
   stat bar, and called it fixed on box measurements.
3. `38c54a6` fixed the plates CONTENTS -- band line hidden, pill dragged left,
   label beside number -- to make the windowed panel print the same rows as
   the full-art card.

Each pass moved the windowed card further from being a windowed card. By the
end it was a full-art stat bar wearing windowed chrome, and the thing it was
supposed to be a smaller version of was no longer recognisable in it. That is
the failure mode a per-size tier invites: it does not scale a layout down, it
substitutes another one, and it does so gradually enough that each individual
step looks like a fix.

Two process notes worth more than the CSS was:

- **Box measurements cannot see this.** Every number agreed with the full-art
  card while the card was visibly wrong. Only a screenshot showed it.
- **The test harness was hiding what the page actually did.** The script used
  to photograph the fan injected `--fan-rot: 0deg !important` "so the cards are
  not rotated in the shots" -- which happened to be exactly the declaration the
  CSS was failing to apply. It normalised away the very difference under
  investigation, photographed the result, and reported success three times
  running. **Do not normalise the thing you are testing.**
- **And the flattening was never wanted anyway.** The inert rule was made to
  win, the flat row was rejected on sight, and the rule was deleted: the fan is
  fanned at every width on purpose now. Worth holding on to as a caution --
  a rule that has never once taken effect has never been reviewed either, so
  "make it work" is a design question, not a repair. See the note in
  `css/site.css` and the second half of the specificity rule in CLAUDE.md.

### The card back is relaid out

DAGLINGS across the top inside the trim, the Kaspa mark dead centre, TCG
directly under it at **60%** of its old size (8cqw → 4.8cqw) with its clear
space kept. Everything else — block field, teal trim, slab, sheen — is
untouched.

**The wordmark and the emblem are siblings on the face now**, not a stacked
column inside `.dc-back__mark` (which is gone). "Centred on the card" has to
mean the card, and in a shared column the mark could only ever be centred
within the column.

**The group hangs from the centre pulled up by half the MARK, not half the
group.** Centring the group would leave the mark high of the middle by half
of TCG plus the gap, and the mark is what the eye centres on. `--back-mark`
is the one source for both that offset and the image's box, so the two cannot
drift apart.

Measured: wordmark **5.0% down the face**, centred to **0.00px**; mark centred
to **0.00px on both axes**; mark still `filter: none` / `transform: none`.
One component, so confirmed on every surface that builds a back — **hero flip
(8), battle face-down and deck pile (11), Daglabs silhouettes (35),
card-material-preview (19)**. `pack-preview.html` renders packs, not cards,
and correctly has none.

### The pack grid was checked and NOT changed

Reported as still dealing five columns at ~105px. **It does not, on this
branch.** Reached the way a player reaches it — `shop.html`, buy, open,
clicking through the reveal — it deals:

| viewport | cols × rows | card | prints |
| --- | --- | --- | --- |
| 1440×950 | 4 × 3 | 187px | name, type, stats, flavor |
| 1366×768 | 4 × 3 | 147px | name, type, stats |
| 390×844 | 3 × 4 | 116.6px | name, type, stats |

`shop.html` and `pack-preview.html` do **not** share grid code, but that is
not the explanation either: `js/shop-page.js` imports `PackOpening` from
`js/open.js`, which is the code `053433e` fixed, and `pack-preview.html` does
not load `css/open.css` at all. **Five across at ~105px is what `main` still
does** — `main` is three commits behind and does not have `053433e`. If the
old layout appears again, check `--g-cols` on `.opening__stage` in devtools:
4 (or 3 under 700px) is this branch, 5 is a build without it.

---

## 18. One roll engine: `js/roll.js` is the single source of truth

Card rolls are defined in **`js/roll.js` and nowhere else**. `js/battle-engine.js`
imports `rollFor` and `rollFinish` from it for its fallback decks; it used to
carry its own copy, and the two had drifted:

| | engine (was) | js/roll.js |
| --- | --- | --- |
| extreme rate | **1/30** | **1/200** — 6.7x rarer |
| level weight | geometric, `levelDecay 0.7` | power bias, `LEVEL_BIAS 2.4` |
| split shape | mean of 2 uniforms | mean of 3 |
| finish | two rng draws (red, then holo) | one draw across both |
| gold gate | `level >= 10`, **no upper bound** | 10-15; 16 is purple |

**The gold gate is the one that was a real bug, not just drift.** A level-16
extreme red is PURPLE by RULES 3c, and the engine called it gold — so a fallback
deck could deal a card the rules say cannot exist. Nothing compared the two
implementations, so none of this was visible.

### What changed

- `rollCard` is now an adapter: it reshapes the engine's `band: [lo, hi]` into
  roll.js's `{min, max}` and calls `rollFor` + `rollFinish`. The seed
  derivation mirrors `openPack` exactly — one draw off the shared stream
  becomes a per-card seed — so a deck stays reproducible from `buildDeck(seed)`.
- `CONFIG.rates` and `CONFIG.levelDecay` are **deleted**, not defaulted.
- `buildDeck(seed, keys)` — the middle `rates` argument is gone, as is
  `newGame`'s `rates` option. No caller ever passed either.
- **`makeCard` treats purple as a red.** Gold and purple are states of a red, so
  all three print the opposite type (RULES 4). That list had red and gold only.

### The contract that constrains roll.js

`rollFor(species, seed)` is a **pure function of its two arguments** and must
stay one. The mint server will call it with a seed derived from the purchase
transaction hash so a buyer can recompute their card from the chain and check
it. **No `Math.random()` may appear inside `rollFor` or anything it calls.**
The single `Math.random()` in the file is `openPack`'s default seed — an
argument default, outside `rollFor`, which the mint path does not use. The full
statement is at the top of `js/roll.js`.

### The test that stops it drifting again

`scripts/battle-rules.test.mjs` block 17 asserts, **card for card rather than
statistically**: two identical generators, one driven through `E.rollCard` and
one through `rollFor`/`rollFinish` by hand in the same order, must produce
identical cards for every species. It also pins the constants, asserts
`CONFIG.rates`/`CONFIG.levelDecay` are `undefined`, and samples 40,000 rolls
to check the gold gate stops below 16 and that purple implies level 16 + extreme.
It runs **before** the roster seam, so it reads the placeholder pool.

### Three finish tables were missing purple

Worth knowing as a pattern, because each failed silently and differently:

1. `battle-engine.js` `makeCard` — purple printed its normal type instead of
   the opposite.
2. `roll.js` `openPack`'s `force` rank table — `rank[finish]` was
   `undefined`, so every comparison was false and a purple could never be
   picked as the pack's best card.
3. `scripts/battle-sim.mjs` `fin` tally — `fin[finish]++` on a missing key
   yields **NaN**, quietly corrupting the finish statistics rather than throwing.

All three fixed. **If you add a finish, grep for the other tables.**

---

## 19. `rules-page-and-dag-cubes` — the rules page and the DAG cubes

Branch off `main` at `578a953`. Preview: `https://rules-page-and-dag-cubes.daglings.pages.dev`.
`sw.js` `VERSION` is at **`v12`**.

Three pieces. The first two are `js/dag-flow.js` only; the third is a new page.

### 19a. The DAG canvas follows GHOSTDAG's parent rule

**A new column references every TIP — every block nothing has built on yet.**
That is what a miner actually does, and it is also what makes the picture
tidy: the moment a column lands, every block behind it has a child and every
block in it has a parent. **There are no loose ends on screen because the rule
that draws the edges is the rule that says there cannot be any.** The old
version sampled one to three parents out of a pool of the previous column plus
two of the one before, so blocks were routinely left with no child at all.

Three details carry the invariant and none of them is decoration:

- **Tips are computed, not assumed to be the previous column.** In a chain
  that consumes every tip each column those are the same set — but a red takes
  a subset, so the invariant has to hold without that assumption. It walks the
  live blocks, a few hundred cheap reads once per column.
- **One block per column is the ANCHOR and always takes the full tip set.** A
  column that rolled all-red would otherwise reference a subset and strand the
  rest. Rare, and therefore exactly the kind of thing that ships.
- **A red references one or two OLDER blocks instead.** Not "reds are odd": a
  block is red in GHOSTDAG because it was built without seeing what everyone
  else had, so its parents are from further back. It always has at least one.

Non-red blocks also take one or two extra parents deeper in, 30% of the time,
which keeps the mesh from reading as a row of tidy fans.

**The first column now starts at `-colGap * 2`, off the left edge.** It is the
only column that can have no parents at all, and at `x = 0` it was the first
thing on screen at mount — a genesis column of loose ends fading in at the
edge the reader looks at first. Two columns out, it is recycled before it is
ever visible.

Cost: edges per column pair is `w_prev × w_new`, so a 16-wide run against a
16-wide run is 256 beziers. Measured fine; the average column is about 5 wide
because `pickTarget` is biased low.

### 19b. Blocks are paper cubes

A front square, a top face pushed up-right by `DEPTH`, a right face. Front in
the block colour, top lighter, side darker, a hairline crease. **The three
faces are derived from one colour by a multiplier** (`FACE` + `shade()`), not
written out, so teal and red are lit by the same lamp — a second hardcoded
palette is how the two would end up disagreeing about where the light is.

- **`BLOCK` 8 → 10, `DEPTH` 3.** A bit larger so the faces read.
- **The outline is LIGHTER than the front, not darker.** A dark outline on the
  void erases the cube's edge into the background.
- **Drawn silhouette-first:** one hexagon carries the glow for the whole cube,
  then the two lit faces go over it. Glowing each face separately triples the
  shadow cost and leaves a seam of bloom along the creases.
- **The centre passed to `drawCube` is the CUBE'S centre, not the front
  square's**, so the front face is dropped half a depth. Without it every
  column sits half a depth high in its own row, which reads as a drifting
  baseline.

**`heightFor` now adds `DEPTH`.** A cube's lid stands above its front square,
so the outermost row needs that much more room. Adding the cube without this
term would have clipped the top row's lid and the bottom row's right face —
the same clipping bug §17a fixed, one term later.

**Row gap 14 → 16, on both breakpoints, and it is not taste.** `BLOCK + DEPTH`
is 13 against a 14 gap, so a wide column was sixteen cubes with one pixel
between them and read as a striped slab. The canvas follows on its own,
226 → 261px, because the height is derived. Column gaps and speeds are
unchanged.

Verified by eye at 1440 and 390 on the real home page (puppeteer, scrolled so
the section's observer fires — see the trap in §19d).

### 19c. `rules.html` — a real rules page

The footer's **Rules** link used to point at `docs/DAGLINGS_RULES.md`, which
handed a player the dev-facing markdown, complete with OPEN items and the
CONFIG table, **and rendered its em dashes as mojibake** (§19e). It now points
at `rules.html`, and Rules is a **nav tab** (`PAGES` in `js/chrome.js`, last,
beside Battle).

| file | what |
| --- | --- |
| `rules.html` | The page. All the prose lives here. |
| `js/rules.js` | Everything the prose points at: card renders, the anatomy callouts, the worked examples, the TOC. |
| `js/rules-diagrams.js` | The type wheel and the turn-order strip. |
| `css/rules.css` | Page styles. The diagrams' styles are in `site.css` — see below. |

**The dev-facing markdown has not moved and is still the thing to edit when a
rule changes.** This page is a *rewrite* of what that doc settles, not a
render of it. Nothing on it says OPEN or names a CONFIG key; where a rule is
undecided it states what the game does today and says "for now".

Four things worth not undoing:

**1. THE WORKED NUMBERS ARE COMPUTED, NOT TYPED.** Every battle example calls
the engine's own `modAtk()` from `js/battle-engine.js`, and the caption is
generated in the engine's own log grammar (`Weldpeck 8 +3 = 11 vs Huskrit ATK
5 → …`). Change `CONFIG.typeBonus` and the captions change with it. A rules
page with hand-written arithmetic goes quietly wrong the first time a constant
moves, and the type bonus is exactly the sort of constant that moves. The
branch table from RULES §8 *is* reimplemented, in `resolve()`, with a comment
saying the engine is the copy to change and that one is the copy to check.

**2. Every card is a real card with a legal roll.** `createCard()`, and a
dev-only `validateRoll()` pass over every roll on the page (gated on
`isDevServer()`), so an illegal individual warns in the console instead of
teaching a player to read a card that cannot exist. **Rolls are written out,
never seeded** — every one is quoted in a caption beside it, and a seeded roll
that shifted would leave the caption describing a card that is no longer there.

**3. The wheel and the strip are in `js/rules-diagrams.js`, and their CSS is
in `css/site.css`.** That is deliberate: **the battle tab is the intended
second consumer**, for an in-game help sheet, and `site.css` is on every page
while `css/rules.css` is on one. `turnOrderStrip({ notes: false })` is the
compact form that sheet will want. Neither function may reach for anything
only `rules.html` loads.

**4. `js/rules.js` MEASURES card internals and styles none of them.** The
anatomy callouts are placed from `getBoundingClientRect()` on `.dc-name__name`,
`.dc-lv`, `.dc-type` and friends, re-measured on resize, `fonts.ready`, image
load and a `ResizeObserver`. Measuring is not styling, and there is no
selector in `css/rules.css` that matches a `.dc-` class — page CSS reaching
into the component is the rule that has bitten twice (CLAUDE.md). Where the
page moves a card (the defending card lies down) it moves the **`.tilt-scene`
wrapper**, which is free because `js/tilt.js` writes its transform on the
inner `.tilt`.

Two smaller ones: the anatomy card is built `showcase: false`, because the
showcase MOVES the card into a centred overlay and clicking it would fly the
diagram's subject out of the diagram; and **grids with a fixed item count use
explicit column counts, never `auto-fit`** — six turn steps and ten primitives
into an auto-fit track leave an orphan, and the empty cells beside it show the
grid's own hairline background as a grey slab that reads as a cell that failed
to render.

### 19d. Where the docs and the ENGINE disagree — you asked for this list

**The engine won every one of these on the page, because the engine is what a
player actually meets.** Each is commented at the place it lands, in
`rules.html` or `js/rules.js`. None of the docs were edited.

| # | The doc says | The code does | Page says |
| --- | --- | --- | --- |
| 1 | RULES §3b: gold is "level 10 **or higher**", no ceiling | `isGoldRoll()` in `js/roll.js` is `>= 10 && < 16`; 16 is purple's | 10–15 |
| 2 | RULES open-items table: extreme-roll rate **1/30** | `EXTREME_RATE` in `js/roll.js` is **1/200**, and §3b's own IMPLEMENTED note already says 1/200 | the table row is simply stale |
| 3 | RULES §3b and `roll.js` both cite a **"§3c"** for purple | **There is no §3c in `docs/DAGLINGS_RULES.md`.** The purple rule exists only in `js/roll.js`'s comments | written from `roll.js` |
| 4 | RULES §2: a booster is **20 cards** | `PACK_SIZE` in `js/roll.js` is **10**, and the pack art prints "10 CARDS" | the page does not state a pack size |
| 5 | RULES §4: the type bonus is applied "to the attacker, before the comparison" — silent on direct attacks | `doAttack`'s `target === 'player'` branch deals plain `effAtk()`, **no bonus** | no bonus on a direct attack |
| 6 | RULES §9: abilities cost blocks. Silent on an empty bank at the moment of reveal | `doAttack` checks the bank and **skips the ability** if it cannot be paid | a trap is only armed while you have the blocks |
| 7 | RULES §7: a mode change is not allowed "after it has attacked this turn" | `checkChangeMode` only blocks it while the card is **still in attack mode** | identical in practice; noted only because it is a narrower guard than the doc |

> **ALL SEVEN ARE CLOSED — see §22b.** They were fixed **in the doc**, on the
> `pricing-and-burn` branch, on your instruction. The engine was right in every
> one and none of it changed. The table is kept as the record of what was
> found and why each went the way it did.

**And one real gap, which is not a disagreement:** **no entry in
`data/daglings.json` carries the optional printed `ability` prose.** Every card
on the site prints flavour where its ability would go. The engine's abilities
for the real roster are assigned in `js/battle-pool.js` and are **not printed
on the card at all**, so the rules page describes abilities a player cannot
read off a card they are holding. The page says so in as many words rather
than pretending otherwise. Filling that field is a data change, not a code one.

### 19e. The mojibake, and the trap under it

**The docs were never wrong.** All nine files in `docs/` are valid UTF-8 with
no BOM, checked byte by byte. **Nothing was telling the browser how to read
them**: Python's `SimpleHTTPRequestHandler` attaches no charset, and neither
did Cloudflare Pages, so the browser fell back to its locale default —
windows-1252 — and every em dash arrived as `â€"`.

Fixed in **both** places, and they are separate fixes:

- `tools/serve.py` now carries an `extensions_map` that puts
  `charset=utf-8` on `.md`, `.html`, `.css`, `.js`, `.mjs`, `.json`,
  `.webmanifest`, `.svg` and `.txt`.
- **`_headers`** (new, repo root) does the same for Pages, over `/docs/*` and
  `/*.md`.

**Fix one without the other and the bug comes back in whichever environment
you did not test.** Verified on the dev server:
`Content-Type: text/markdown; charset=utf-8`. The whole of `docs/` is covered,
not just the file that was reported — `docs/DAGLINGS_LORE.md` is still linked
from the footer and had the same fault.

> **A trap this turn fell into, worth inheriting.** `Get-Content -Raw` piped
> into `Set-Content -Encoding utf8` **corrupts a repo file twice over**:
> Windows PowerShell 5.1 reads a BOM-less UTF-8 file as the system ANSI
> codepage (so every em dash becomes mojibake — the exact bug being fixed),
> then writes a BOM and CRLF line endings. It turned a 74-line append to
> `site.css` into "142 insertions, 62 deletions" and had to be reverted. **Use
> the editor tools or node for repo text, never PowerShell redirection.**

### 19f. Verification

```
npm test                      # rules + check-sw:  ok, 50 shell files precached
npm run check:pwa             # 24 pass, 0 fail, daglings-shell-v12, 60 entries
node scripts/check-mobile.mjs # 0 issues across EIGHT pages at both viewports
```

`rules.html` was **added to `scripts/check-mobile.mjs`'s page list** — it is a
long read with a sticky TOC, a rotated card and two diagrams, so it has more
small type and more fixed-width figures than any other page. It failed on
first run with 9 issues (a 43px summary, two 36px TOC links, and two 11px
labels) and all nine are closed: 44px tap targets on coarse pointers and small
screens, and the 12px floor, both following the standing decisions in the
MOBILE PASS block of `css/site.css`. **`.diag__mid--sub` was fixed at source in
`site.css`, not overridden from `rules.css`** — the battle tab's help sheet
would otherwise still render an 11px label.

Console is clean on `rules.html`, `index.html` and `battle.html` (no errors,
warnings or failed requests).

**A capture trap that cost real time here.** `msedge --headless=new
--window-size=390,1800` does **not** give a 390px viewport on Windows — it
came back as **477** CSS pixels, so the screenshot was the left 390 of a wider
page and looked exactly like horizontal overflow on a page that had none. The
recipe in §3 is still right for a desktop capture; **for anything where the
viewport width is the thing being tested, drive puppeteer-core and call
`setViewport`**, which is why `scripts/check-mobile.mjs` does. Same for the DAG
canvas: it needs a real clock (headless's frame clock is frozen) and a real
scroll (the section's IntersectionObserver never fires otherwise).

### 19g. Still open after this branch

- **Nothing about the rules page has been looked at on a real device**, only at
  a real 390px viewport in puppeteer. §16 open item 2's warning applies.
- ~~The three doc edits in §19d and the 20-vs-10 pack-size decision.~~
  **Done — §22b.**
- `data/daglings.json` carries no printed `ability` prose on any species.
- The battle tab does not yet use `typeWheel()` / `turnOrderStrip()`. They were
  built to be reused there and nothing consumes them but `rules.html`.

---

## 20. Pack pricing — two dollars, paid in KAS

Same branch. `sw.js` `VERSION` is now **`v13`**.

**A pack costs `$2.00`. The KAS amount moves with the market; the dollar price
does not.** That ordering is the whole design and everything else follows from
it. What was there before was `const PRICE_KAS = 12` with a note saying it was
decorative — **a fixed KAS price is not a price, it is a dollar figure that
drifts.**

| file | what |
| --- | --- |
| `data/pricing.json` | **The single place the price lives.** `packUsd: 2.00`. |
| `js/pricing.js` | Rates, quotes, and the arithmetic. No DOM. |
| `js/stub-ledger.js` | `payForPack(address, quote)` — the payment seam. Still a stub. |
| `js/shop-page.js` | The live price line and the confirm panel. |

### A RATE and a QUOTE are different things

This is the distinction the whole feature turns on, and blurring it is how
this sort of thing goes wrong:

- **A rate** is what the market says now. Cached 60s in memory, with the
  **last good value ever seen** kept in `localStorage` as a fallback. It is
  allowed to be a little stale, and when it is, the line says so.
- **A quote** is a rate that has been locked: an exact KAS amount, the rate it
  came from, a timestamp, and **ten minutes** to pay in. The payment request
  carries the quote's amount and nothing else.

**`lockQuote()` ALWAYS FETCHES and refuses if it cannot.** Not the cache, not
the last-good value, not the number already on screen — **never charge on a
guessed price.** So the two fallbacks are deliberately asymmetric: the line
falls back to the last known rate and stays sellable; pressing Buy at that
moment gets *"Price unavailable — try again"* and no quote. Showing a price
and charging one are different promises.

### What it looks like

```
$2.00 · ≈ 51.29 KAS · 25.65 KAS burned          the line, repainted every 60s
$2.00 · ≈ 51.29 KAS · 25.65 KAS burned · last known rate     market unreachable
$2.00 · KAS price unavailable  [Try again]          ...and never seen before
```

**The tilde is on every reading of the line, not only the stale one.** The
dollar figure is exact and the KAS is a conversion of it, so it is approximate
by construction and will have moved by the time anyone presses Buy. The locked
quote drops the tilde, because that number really is the number.

**Rounding: 8 decimals to charge, 2 to display, and the charge rounds UP.**
KAS carries 8 decimals, so 8 is the finest the chain can express and rounding
down is a buyer paying slightly less than two dollars. The overshoot is at
most one sompi. The confirm panel prints **both** — `51.29 KAS` as the
headline and `Exactly 51.29255969 KAS` under it — so nobody pays a number they
were not shown.

**The burn share is `0.5` and I inferred it from your example** (`41.3 KAS ·
20.65 KAS burned` is exactly half). It is `burnShare` in `data/pricing.json`,
one edit, **and it is the one number in this feature nobody has confirmed.**

### The mint server's side of a quote — WRITE THIS WHEN THE SERVER IS BUILT

**Everything in `js/pricing.js` runs in the buyer's browser, so all of it is
suggestion.** The client's number is never trusted. The rule:

1. **The server issues the quote, and stores it.** The client asks for one; the
   server computes its own rate **from the same source at the moment of
   issue** (`rate.url` in `data/pricing.json`) and records
   `{id, address, usd, usdPerKas, kas, issuedAt, expiresAt}` under a quote id.
   What the browser displays is a copy for the buyer to read.
2. **Settlement looks the quote up by id**, and never reads an amount off the
   request.
3. **Accept when `kasReceived >= quotedKas * (1 - serverTolerance)`**, with
   `serverTolerance` = `0.01` — one per cent, for rate drift between the quote
   and the broadcast. **Otherwise refund**, minus the network fee, and mint
   nothing.
4. **Reject anything arriving after `expiresAt`** and refund it. Ten minutes is
   `quoteTtlSeconds`, and it is in the shared config precisely so the two
   sides cannot disagree about when a quote died.
5. **A quote is single-use and non-transferable.** It names one address; a
   payment from another address against it is refunded.

All five numbers the server needs are in `data/pricing.json`, which is why
`serverTolerance` and `quoteTtlSeconds` are in that file rather than in the
module — **one file, both sides**.

### The campaign server's side of a duel — WRITE THIS WHEN THE SERVER IS BUILT

Story Mode hands out a card for a first win (§31), which makes a win worth
lying about. It sits here, beside the quote contract, because it is the same
rule in a different costume: **everything that decides whether something is
minted runs on the server, and the client's claim is a request, not a result.**

1. **The server issues the match seed.** Not the client. `js/battle-page.js`
   currently does `Math.random()` and the line says so — a player who picks
   their own seed picks their own opening hand, and picks again until they like
   it. The seed goes out with the duel and comes back in the match log.
2. **The server reads the player's deck from their chain holdings**, not from
   the request. `activeDeckSpecs()` in `js/decks.js` is the browser's copy of
   that question; the answer that counts is the one the chain gives.
3. **Each action is validated as it arrives, with the engine's own checks.**
   `checkPlay`, `checkAttack`, `checkChangeMode`, `checkFlip`, `checkDiscard` —
   the same functions, not a second implementation of the rules. A second
   implementation is a second set of rules and they will differ.
4. **The full log is replayed to confirm the win.** `replay()` and
   `replayWithAI()` in `js/match-log.js` do exactly this and are already under
   test (`scripts/battle-rules.test.mjs`); the opponent's moves are re-asked
   from the replayed position and must match what was recorded. **This is why
   the AI is capped in evaluated states rather than in milliseconds** — see
   §31a. A clock would make the replay's answer depend on the server's speed.
5. **Only then is anything minted.** The client's win state is never trusted.
6. **One mint per (wallet, duelist), enforced server-side.** `hasReward()` in
   `js/campaign.js` is a client-side courtesy so the UI does not offer a reward
   twice. It is not the enforcement and must never be mistaken for it.
7. **The mint wallet pays the fee.** A reward the player has to pay to receive
   is not a reward.

**Progress moves server-side with it.** Today `js/campaign.js` keeps
`{beaten, seen}` in `localStorage` keyed by address, and anyone can open
devtools and mark the ladder complete. That is acceptable only for as long as a
win is worth a line of dialogue; the moment it is worth a card, the record has
to be the server's. The module is written as a cache of what the server will
say — `readProgress()` is the one function that changes.

### The stub, and what is left

`payForPack()` in `js/stub-ledger.js` **moves no KAS and checks no balance.**
It is in the ledger, not in `wallet.js`, for the reason at the top of that
file: a real wallet API is read-only, and paying is a chain write. Its doc
comment lists the four things a real one must do — ask the SERVER for the
quote rather than trusting the handed-in copy, build a payment for the
8-decimal amount, handle a refused signature / insufficient balance / failed
broadcast / reorg / expiry-between-signing-and-confirmation, and **credit the
pack only on confirmation**. The stub credits immediately, which is the one
lie of timing in it.

### A bug worth inheriting

`wallet.connect()` fires the wallet subscription, which calls `paint()`, which
**rebuilds the entire shop.** So a click handler that did
`button.textContent = "Connecting…"` and then awaited the connection was
writing to a node that had already been thrown away, and every message after
that point vanished — *"Price unavailable — try again"* silently came back as
*"Buy a pack"*. The button's label is **page state now** (`buyState` +
`BUY_LABEL`), rendered by `renderShop`, one direction only. **If a handler on
this page awaits anything that can change wallet state, it cannot hold on to
a DOM node across the await.**

### Verified

Driven in a real browser (puppeteer), four paths:

| | result |
| --- | --- |
| Market reachable | `$2.00 · ≈ 51.29 KAS · 25.65 KAS burned`, Buy enabled |
| Buy → quote | `Pay 51.29 KAS`, `$2.00 at $0.03899 / KAS`, `Exactly 51.29255969 KAS`, `Good for 9:58` |
| Confirm and pay | packs `0 sealed → 1 sealed`, panel gone, Buy restored |
| Quote expires (TTL forced to 4s) | panel goes `is-expired`, the exact line is dropped, *"That quote expired. KAS moves; the price has to be taken again."* + **Get a new price** |
| Market down, rate seen before | line falls back and says `· last known rate`, Buy still offered |
| ...then press Buy | refuses: *"Price unavailable — try again"*, **no quote panel** |
| Market down, never seen | `$2.00 · KAS price unavailable [Try again]`, Buy **disabled** |

`npm test` ok (51 shell files precached), `check:pwa` 24/0, `check-mobile`
0 issues. Console clean.

**The quote panel and the retry button are not reachable by `check-mobile`** —
both only exist after a click — so their 44px minimums are set by hand in
`css/shop.css` against the same standing decision, and have not been measured.

---

## 21. The mobile performance pass — and what the profile actually said

Same branch. New: **`scripts/perf-mobile.mjs`** / `npm run perf:mobile`.

```
npm install --no-save lighthouse     # for puppeteer-core, as with check-mobile
npm run perf:mobile                  # index, daglabs, shop at 390x844, 4x CPU
node scripts/perf-mobile.mjs index.html --suspects   # attribution
```

It takes a real Chrome trace and sums the standard event names into the four
buckets the Performance panel's summary is drawn from, samples rAF frame
deltas in the page while it scrolls, and prints an inventory of what is
actually moving. `--suspects` re-runs one page with each suspect switched off
on its own, which is the only way to turn "paint is expensive" into "*that*
paint is expensive".

### The headline: two of the three pages were never slow

| page | before (median of 3) | after | |
| --- | --- | --- | --- |
| **index.html** | mean **53.4ms**, p95 **116.7ms**, 18.3 fps | mean **47.2ms**, p95 **100ms**, 21.3 fps | |
| **daglabs.html** | mean 16.8ms, p95 16.8ms, **59.6 fps** | mean 17.0ms, p95 16.8ms, 58.9 fps | already fine |
| **shop.html** | mean 16.7ms, p95 16.8ms, **60.1 fps** | mean 16.7ms, p95 16.7ms, 60.1 fps | already fine |

**Daglabs and Shop hold 60fps at 4x CPU on a 390px viewport**, with 35 cards
and 2371 elements on Daglabs. Whatever "laggy on a real phone" is about, it is
not those two pages in this harness. The main-thread work on both came down a
long way anyway (below) — it just was not what was costing frames.

**The whole of the problem is index.html, and the whole of index.html is the
DAG canvas.** From `--suspects`, with every other suspect switched off one at
a time:

```
  suspect off                 mean    p50     p95    raster   style
  baseline                    46.0   33.3  100.1    4914    1593
  foil animation off          44.0   33.3  100.0    3982    1690
  backdrop-filter off         44.9   33.3  100.0    4976    1684
  blend modes off             50.5   33.4  116.7    4499    1468
  card filters off            44.3   33.3  116.6    1693    1587
  void field static           48.0   33.4  100.1    4953    1644
  tilt/sway transform off     47.2   33.3  116.6    4744    1458
  DAG canvas hidden           23.9   16.7   33.4    6196    2687   <--
  all of the above            23.2   16.7   50.0    5369    2940
```

Everything but the canvas is inside the run-to-run spread. **Hiding the canvas
halves the frame time and doubles the frame count.** Note the two rows that
came out *worse* than baseline — blend modes off, void field static — which is
what noise at this scale looks like and is the reason nothing here is quoted
off a single run.

### Three of your suspects measured as free, and one of them I did not change

**`backdrop-filter` and `mix-blend-mode` on grid cards cost nothing** — the
rows above are unambiguous, and `card filters off` cut raster by 65% while
moving the mean by 1.7ms, which says raster was never the bottleneck on this
page; the main thread was.

So **I have not removed them**, and the reason is your own acceptance
criterion: *"nothing should look different at rest."* Dropping the chips'
blur is a visible change, on every full-art card, and it reverses a material
decision recorded in §4 of this document (full-art overlay chips went back to
translucent-with-blur deliberately, on request). A visible regression for an
unmeasurable gain is the wrong trade. **If you want it anyway it is four
lines**, and they belong in `css/card.css` beside the existing
`.dc-card--windowed` rules that already turn both off for the windowed layout:

```css
@media (pointer: coarse) {
  .dc-card--fullart .dc-chip { backdrop-filter: none; --chip-alpha: 0.86; }
  .dc-card--fullart .dc-foil__bands,
  .dc-card--fullart .dc-foil__glare { mix-blend-mode: normal; }
}
```

(The `--chip-alpha` bump is not optional if you do this — without the blur
behind it a 0.58 chip does not carry its text over art.)

### What was changed, and why each one

All gated on `(pointer: coarse)`. **Desktop is untouched.**

| change | where | measured |
| --- | --- | --- |
| **DAG canvas at 30fps** | `js/dag-flow.js` `frameBudget()` | the one lever that moved the number |
| **Edge strokes batched into 2 Path2Ds** | `js/dag-flow.js` `draw()` | pays back the tip rule (§19a) |
| **Canvas back to 229px** (cube 10→9, depth 3→2.5, row gap 16→14) | `js/dag-flow.js` | ~2ms; the canvas is the cost, so its size is |
| **One swaying card at a time**, nearest the viewport centre | `js/tilt.js` `tickSway()` | style+layout 2425→1600ms |
| **Foil sampled at 30fps** via `steps()` | `css/card.css` | raster −20% on its own |
| **`will-change` off the foil glare** | `css/card.css` | will-change elements 46→10 |
| **Block field static** | `css/site.css` | animations 37→7 |

**The `steps()` trick is the neat one.** A CSS animation cannot be frame-capped
directly, but `steps(120, end)` on a 4s animation advances it 30 times a second
instead of 60 — same sweep, same speed, same endpoints, half the repaints. The
step count is derived from the duration and has to move with it; there is a
comment saying so.

**Inventory, before → after:**

| | index | daglabs | shop |
| --- | --- | --- | --- |
| running animations | 37 → **7** | 16 → **0** | 13 → **1** |
| `will-change` elements | 46 → **10** | 51 → **35** | 13 → **1** |
| style+layout over a 7s scroll | 2425 → **1591ms** | 578 → **5.3ms** | 603 → **145ms** |

### Two experiments that failed, kept as comments rather than as code

Both are written up in `js/dag-flow.js` where someone would otherwise try them
again:

- **Dropping the per-cube `shadowBlur`, and halving the canvas backing store.**
  Expected to be worth a lot — a real blur per cube, and 44% fewer pixels —
  and together worth about 2ms. Both change the picture. Removed.
- **Batching the cube faces by colour** (a couple of hundred cubes down to
  eight draw calls). 47.2ms against 45.6ms, and it allocated four `Path2D` per
  fading cube per frame. Removed.
- **20fps instead of 30** on the canvas. 45.4ms against 47.2ms — noise, against
  visibly choppier motion. Kept at 30.

Read together these three say something worth keeping: **the cost of that
canvas is not what is drawn into it.** It is the surface — clearing, rastering
and compositing a full-width canvas. Only two levers have ever moved it: how
often it draws, and how big it is.

> **§21's "index is ~10% behind main" is SUPERSEDED — see §22.** The tip rule
> was made cheap on the `pricing-and-burn` branch and index is now *ahead* of
> main: mean **35ms** against 42.7, p95 **66.6ms** against 83.3, **28.5 fps**
> against 23.6. Everything else in this section still stands.

### THE CAVEAT, AND IT IS A BIG ONE

**`--disable-gpu` forces software rasterisation, and headless Edge on this
machine will not start without it** — `page.goto` times out in the GPU process
every time, which is why the flag is on and `--gpu` exists to drop it for
anyone whose machine can.

A phone has a GPU. So **every raster figure above is inflated, and inflated
unevenly**: canvas, `mix-blend-mode` and `filter` are precisely what a GPU is
for. Treat the raster column as a ranking, not as milliseconds anyone
experiences. The frame deltas, style+layout and long-task figures are
main-thread work and are not affected.

**This also means the canvas verdict is the least safe finding here.** It is
consistent across every run and every subtraction, and it is exactly the shape
a software-raster artefact takes. **A profile on a real device is the
outstanding check**, and it is the one that decides whether the canvas needs
anything further.

### One thing I have to own

**§19a's tip rule made index.html measurably slower and it is still slower
than `main`.**

```
main (578a953)        mean 42.7ms   p95 83.3ms    23.6 fps
this branch, before   mean 53.4ms   p95 116.7ms   18.3 fps
this branch, after    mean 47.2ms   p95 100.0ms   21.3 fps
```

Referencing every tip makes the edge count `w_prev × w_new` per column pair
instead of one to three per block — up to 256 edges between two 16-wide
columns. Batching the strokes and halving the frames recovered most of it; the
canvas being 3px taller than it was recovers the rest on paper and did not in
practice. **Index is ~10% behind where it started, and that is the price of the
"no dangling blocks" rule.** If it is not worth it, the lever is `addColumn()`
in `js/dag-flow.js` and the fix is to cap how many tips a non-anchor block
takes — which weakens the guarantee rather than breaking it. Your call, and I
did not make it for you.

### Verified

`npm test` ok, `node scripts/check-mobile.mjs` **0 issues across eight pages**,
console clean. The canvas was re-checked by eye at 1440 and 390 after the cube
shrank: the 2.5px of daylight between cubes in a 16-wide column is still there,
and the mesh still has no loose ends.

---

## 22. `pricing-and-burn` — two products, the burn, and the doc caught up

Branch off `rules-page-and-dag-cubes`. Preview:
`https://pricing-and-burn.daglings.pages.dev`. `sw.js` `VERSION` is at **`v14`**.

### 22a. The tip rule got cheap, and index is now FASTER than main

§19a referenced **every** tip from every block — literally GHOSTDAG, and
quadratic: `w_prev × w_new` edges a column pair, up to 256 between two 16-wide
columns. §21 recorded that as a 10% regression it could not fully pay back.

**The tips are dealt ROUND-ROBIN now.** Tip 0 to block 0, tip 1 to block 1,
wrapping. Every tip still gets a child — which is the whole invariant, and the
no-dangling guarantee is untouched — but it gets **one** rather than all of
them. Each block then takes one or two extra parents on top, so the pair costs
`max(w_prev, w_new)` plus about 1.5 per block instead of their product.

```
main (578a953)                 mean 42.7ms   p95 83.3ms    23.6 fps
rules-page-and-dag-cubes       mean 47.2ms   p95 100.0ms   21.3 fps
this branch (round-robin)      mean 35.2ms   p95 66.6ms    28.5 fps
```

**It is 18% faster than `main` was** — and that is on a page which has since
grown a whole extra section with a chain read in it. The `anchor` special case
is gone; round-robin covers every tip by construction, so there is nothing for
an all-red column to strand.

**What is lost, said plainly:** a column no longer reads as "everybody saw
everything". It reads as a chain where the work was shared out. At 68px column
spacing behind a paragraph that difference is invisible, and the mesh is
arguably better for it — the edges read as individual references rather than
as a wash. If this ever becomes a diagram OF consensus rather than a figure
beside one, the quadratic version is three lines away and the comment says so.

### 22b. The rules doc is no longer behind the engine

**Every discrepancy in §19d's table is closed, in the DOC.** The engine was
right in all of them and none of it changed:

- **§2** — booster is **10 cards**, with a note saying it changed from 20 and
  that 10 was always the built and printed answer.
- **§3b** — gold is **10–15**, and says where the ceiling comes from.
- **§3c** — **exists now**, as a real section. Both the doc and `js/roll.js`
  had been citing a §3c that was not in the file; purple's rule lived only in
  a code comment. It covers the gate, the rate (it has none), the fact that
  reachability is a *band* decision and only two species have one, the display,
  and **the foil as the one genuinely open thing** — the violet recipe in
  `css/card.css` reuses gold's locked geometry and swaps the stops, and the
  spectrum has never been specified. Marked as a placeholder rather than left
  to look decided.
- **Open-items table** — extreme rate is **1/200**, with a line on where the
  stale 1/30 came from (the engine's old second copy).
- **§8** — gained two paragraphs the doc never had: **a direct attack gets no
  type bonus** (a player has no type to be strong or weak against), and **an
  on-reveal ability the defender cannot pay for does not fire**.

`js/roll.js`, `js/stub-ledger.js` and the three `ENGINE WINS` comment blocks in
`rules.html` were updated to match — the page now says the doc and the engine
*agree* here, rather than that it is reinterpreting one.

### 22c. Two products

`data/pricing.json` holds a **list** now, and `js/pricing.js` knows nothing
about what a product is — it takes an id, looks up a dollar figure and quotes
it. **A third product is a JSON entry and no code at all**, which is the test
that the rate and quote machinery is genuinely shared rather than called twice.

| | | | |
| --- | --- | --- | --- |
| Season 1 Booster | **$4.00** | 10 cards | on sale |
| Starter Deck | **$10.00** | 50 cards | **priced, withdrawn** |

`burnShare` is **0.5** on both — one figure, not per product, because it is a
property of the purchase contract and not of the thing being bought.

**THE STARTER DECK IS PRICED AND NOT ON SALE.** `"available": false` in
`data/pricing.json`, with an `unavailableWhy` beside it saying which rule is
waiting. `productsOf()` drops it, and **`productById` derives from
`productsOf`**, so it cannot be quoted or paid for either — the gate is one
flag in one place rather than a hidden card with a live Buy behind it. A
missing *price* still warns on the console; `available: false` is silent,
because it is a decision and not a fault.

Two things that follow, and both are deliberate:

- **A deck bought before it was withdrawn still shows in the inventory**, with
  the same "Opening not built yet" slot. Withdrawing a product must not make
  one somebody already holds disappear. The name comes from
  `allProductsOf()`, which lists the withdrawn ones too, so it cannot drift
  from the file.
- **Putting it back on sale is deleting one line.** Nothing else in the shop
  knows how many products there are; it renders whatever `productsOf` returns.
  Do it when the curated variant lists exist and an opening has something to
  deal.

- **One rate, two lines.** Both convert from the same cached `rateForDisplay`
  call, so a second product costs one division rather than one request, and —
  the part that matters — the two lines cannot end up printing different rates
  a second apart.
- **One quote at a time, and it names its product.** `quote.product` /
  `productName`; the panel says *"for one Starter Deck"*. An amount alone
  stopped being enough to say what was being bought the moment there were two
  prices. Taking a price for the deck while a pack quote is open replaces it —
  two clocks with one Confirm button meaning two things is a trap.
- **`buyState` is per product** (`{ product, state }`), so "Connecting…" lands
  on the button that was pressed and the other Buy stays usable.
- **`savedQuote` now also drops a resumed quote whose product is gone or whose
  dollar price has moved.** Ten minutes is short, but a deploy fits inside it.

**The ledger holds two kinds of sealed thing.** `daglings.packs.v1` was
`{ address: n }` with boosters implied; it is `daglings.items.v1`,
`{ address: { booster: n, starter: n } }`, keyed by the product ids. The old
key is **migrated on read** rather than dropped. `payForPack` →
`payForProduct`, and it refuses a quote that does not say what it is for.

**Why it is withdrawn:** RULES §2 makes each variant a fixed curated list and
those lists do not exist, so a starter deck could be bought and never opened.
It was on sale for exactly one commit — flagged at the time as a call not to
make silently — and taken off the shelf in the next. The price stays recorded
because the price is decided; only the selling is not.

**The deck's shot is three of the site's own card backs, stacked.** There is no
box render. That placeholder is at least true — a starter deck really is fifty
of those — and it is built from `createCardBack()` rather than drawn for the
page, so it cannot drift from what a card back looks like.

### 22d. The burn counter

`data/chain.json` (new) holds the addresses; `js/burn.js` (new) reads the
balance and renders the counter; **the shop's burn panel and the home page's
Burned section mount the same component and print the same number from the same
call.** Two counters that could disagree about what has been burned would be
worse than one counter in one place, which is also why its CSS is in
`site.css`.

Live and verified: **11,227,166 KAS** at the burn address, from
`api.kaspa.org/addresses/{address}/balance` (sompi ÷ 1e8), with thousands
separators and a link to `explorer.kaspa.org`.

**THE ONE HONESTY PROBLEM, and it is labelled rather than solved.** That
balance is **not our total — it is everybody's.** The burn address is public
and anyone can send to it. So the label everywhere reads *"KAS at the burn
address"*, never *"burned by Daglings"*. Separating the two needs a transaction
history filtered by sender, which is a much heavier query and cannot start
until the treasury exists. **Do not relabel this counter without doing that
work first.**

**Never a fake number.** No seed, no last-good fallback, no zero standing in
for "unknown": a dash while loading, the dash *kept* plus a "couldn't reach the
chain" line on failure. This is deliberately stricter than the price line,
which *may* fall back to its last good rate — a stale exchange rate is still
roughly true, where a stale burn total is a claim about the chain that gets
worse every minute.

**The site had no Kaspa API to reuse.** `js/wallet.js` is a stub that reads
localStorage, and nothing here had ever made a chain request before this.
`api.kaspa.org` is the Kaspa project's own public REST API. Like CoinGecko it
is cross-origin, so `sw.js` returns early and it can never be served stale from
a cache we control — which is right for a chain read, and worth knowing before
anyone "fixes" it by adding the host to `CHAIN_PATHS` (that check runs *after*
the origin check, so it would do nothing).

### 22e. THE PURCHASE CONTRACT — for the mint server

This sits alongside the quote rules in §20, and it is the half of them that
the burn adds. **None of it is built.** The shop's own note says nothing is
charged in this build.

**A purchase is ONE transaction with TWO outputs.**

| output | gets | where |
| --- | --- | --- |
| treasury | `quote.kas × (1 − burnShare)` | `chain.treasury.address` — **does not exist yet** |
| burn | `quote.kas × burnShare` = `quote.burnKas` | `chain.burn.address` |

1. **THE MINT REQUIRES THE BURN OUTPUT IN THE SAME TRANSACTION.** A payment
   that reaches the treasury without it **is not a purchase and mints
   nothing** — it is refunded like any other unmatched payment. Two
   transactions do not count, however quickly they follow each other: the
   claim the home page makes is that *the transaction that burned the half is
   the same one that mined the cards*, and that is only true if the server
   refuses to mint on anything else.
2. **Both outputs are checked against the SERVER's quote**, looked up by
   `quote.id`. The client's copy is never evidence — §20, rule 2.
3. **The 1% tolerance in §20 applies to the TOTAL**, and the burn output is
   checked against its own share of what actually arrived, not against the
   quoted figure — so a payment 0.4% light still burns exactly half of itself
   rather than burning the quoted amount and shorting the treasury.
4. **Refunds go back whole, from the treasury side.** Nothing sent to the burn
   address can be refunded — there is no key. So a transaction that fails
   validation *after* its burn output has confirmed cannot be made whole, which
   is the reason validation has to happen before broadcast and not after.
   **This is the sharpest edge in the whole design.**
5. `burnShare`, `serverTolerance` and `quoteTtlSeconds` all live in
   `data/pricing.json`, which both sides read. One file, no drift.

**Three `TODO`s are recorded in `data/chain.json` rather than in a ticket**,
because they are the things the site cannot say yet: the **treasury** address
(so the shop cannot name where the non-burned half goes, and does not claim
to), the **mint** address, and **identity** — nothing currently proves any of
these addresses belongs to Daglings, and the site must not imply otherwise
until there is a signature to point at.

### 22f. Verified

```
npm test                      # rules + check-sw: ok, 52 shell files precached
npm run check:pwa             # 24 pass, 0 fail, daglings-shell-v14
node scripts/check-mobile.mjs # 0 issues across eight pages, both viewports
npm run perf:mobile           # index mean 35ms / p95 66.6ms — ahead of main
```

Driven in a real browser, while both products were still on sale: both price
lines correct at the live rate (`$4.00 · ≈ 102.07 KAS · 51.04 KAS burned` and
`$10.00 · ≈ 255.18 KAS · 127.59 KAS burned`), the deck's quote panel landing in
the deck's own product row and naming it, Confirm crediting the deck to the
inventory with its "Opening not built yet" slot, the burn panel showing a real
balance, and the home page's counter showing the same figure with a working
explorer link. Console clean on both pages.

After the withdrawal, driven again against a wallet seeded with one
already-held deck: **one** product on sale (`Season 1 Booster`,
`$4.00 · ≈ 101.84 KAS · 50.92 KAS burned`), **one** Buy button, the held deck
still in the inventory with its locked slot, burn panel intact, console clean.

**The home page has no in-page anchor nav** — only the skip link and the one
`#the-rumor` story link — so there was nothing for the Burned section to be
added to. It has `id="burned"` and is linkable.

---

## 23. `pack-footer-kaspa-mark` — the mark on the pack, and the card back rebuilt

Two commits on a branch off `main`.

```
f4342d1  Card back: the house emblem at the centre, KASPA L1 at the foot, a sediment field
0f76c0c  The Kaspa mark on the booster pack's footer line
```

`sw.js` is at **`v16`**. `npm test` ok (53 shell files), `npm run check:pwa`
**24 pass, 0 fail**, `node scripts/check-mobile.mjs` **0 issues**.

### 23a. The shared mark builder

`buildKaspaMark()` moved out of `js/chrome.js` into **`js/kaspa-mark.js`**.
`pack.js` and `card.js` both needed it and **neither could import `chrome.js`**,
which imports `js/wallet.js` — a printed object on a shop page has no business
depending on the wallet. The new module imports nothing. Its signature took an
options bag on the way (`{ asLink, lazy }`); the nav's own mark is still built
inline in `chrome.js` because it is not a mark-plus-word lockup.

`--mark-ink-ratio: 0.5689` — the inked height of `Kaspa-logo.svg` over its
viewBox, 43% of which is a `fill:none` spacer rect — was hoisted to `:root` in
`css/site.css`. It describes the **asset**, not a placement, and `.brand` had
the only other copy. Re-measure it if the file is ever replaced; nothing else
changes.

**`.kaspamark--cap`** is the cap-height variant, for a mark set inside a line of
running text rather than in a lockup of its own:

```
box = 1em * cap-height-ratio / ink-ratio
```

so that the **ink**, not the box, stands one cap tall. The caller supplies
`--mark-cap-ratio` because cap height belongs to the font: **Chakra Petch
0.7368, IBM Plex Sans 0.698**. The box is then dropped onto the baseline with a
negative `margin-bottom` of `(cap - box) / 2` — the ink is centred in the box,
so left alone the mark rides high over the caps by half the padding.
**`vertical-align` is not the lever and would be silently ignored**: these are
flex items, and a flex item aligns on its bottom margin edge under
`align-items: baseline`.

### 23b. The pack's footer line

It reads `10 CARDS · SEASON 1 · [mark] KASPA L1`. Built by `buildMeta()` in
`js/pack.js`; one call site, so the shop card, the sealed pack on the open
screen and the inventory thumbnails all get it.

**The house emblem did not move.** It stays in the bay under the wordmark. That
is the game's own mark and it is what the pack is branded with; the Kaspa mark
states which chain the cards live on, which is a different claim, so it joins
the words at the foot. Putting the two marks in one lockup would read as a
co-brand, which "Built on Kaspa" specifically is not (CLAUDE.md).

**DO NOT WIDEN THE PRINT ZONE TO FIT A LONGER LINE.** `x 18–82%`
(docs/PACK_ASSET.md) is clearance, not slack. It was tried at 12% to buy room
for the credit and the ends of the line landed on the **specular crests down
the pillowed edges** — "10" and "L1" over near-white highlights, illegible at
4x. The room has to come out of the type, and did: `2.8cqw / 0.24em` →
**`2.7cqw / 0.15em`**, a little off each rather than a lot off one, because the
type size also sets the mark's cap height and the tracking is what makes the
line read as printed micro-type. The line lands at ~59.5% of the pack's width
inside the zone's 64%.

`white-space: nowrap` is on `.pack__meta` deliberately and does **not** make a
long line fit — it makes one that does not fit spill sideways instead of quietly
becoming a second row, which would sit off the black zone and onto the film.

Measured in a real browser at 1440 and 390:

| surface | pack | type | mark ink | line / zone |
| --- | --- | --- | --- | --- |
| shop card | 260px | 7.02px | **5.01px** | 154 / 166 |
| sealed pack, open screen | 300px | 8.10px | **5.80px** | 178 / 192 |
| inventory thumbnail | 140px | 3.78px | **2.66px** | 83 / 90 |
| shop card @390 | 180px | 4.86px | **3.43px** | 106 / 115 |
| sealed pack @390 | 256px | 6.84px | **4.89px** | 150 / 162 |
| inventory @390 | 104px | 2.81px | **1.97px** | 61 / 67 |

One line on every surface with 7–9% slack, mark ink on cap height to within a
hundredth of a pixel, box square, clear space 0.60em.

### 23c. The card back

`buildBack()` in `js/card.js`. One function, so the hero flip, the battle
board's face-down cards, the battle deck piles and
`card-material-preview.html` all changed at once — **all four were confirmed**,
not inferred. (`shop.html`'s starter-deck packshot builds backs too, but the
starter is withdrawn so it renders none.)

- **The centre mark is the house emblem**, the same `buildEmblem()` the pack
  prints, at the `--back-mark` box and on the spot the Kaspa mark had.
- **"TCG" is gone.** DAGLINGS still rides the top.
- **`KASPA L1` is fine print across the bottom** inside the trim, set in the
  face footer's own type (2.1cqw, 0.14em, uppercase, teal), with the mark
  leading it at the line's cap height.

The old emblem rule — hang the column from the centre and pull it up by half
the mark — **went with TCG**. With nothing under it the emblem is simply
centred, `translate(-50%, -50%)`, which is where that arithmetic was trying to
put the mark anyway. Measured at 50.0% on every surface.

**`css/card.css` spells the fine-print lockup out rather than borrowing
`.kaspamark` from `css/site.css`**, and repeats the ink ratio as a fallback to
`:root`'s. `gallery.html` loads `card.css` **without** `site.css`, and a card
that only draws correctly alongside the page chrome is not a component.
`js/card.js` still builds it with the shared `buildKaspaMark()`, so the asset,
the alt text and the wording rule stay in one place; only the presentation is
local.

### 23d. The block field is generated now, not typed

Thirteen hand-placed triples became `BACK_BLOCKS` in `js/card.js`: densest
along the bottom, thinning as it rises, **size and opacity both falling off
with height**, so the field reads as sediment rather than as a scatter. A
squared draw piles the count onto the floor; the size and alpha ramps make the
few that do climb small and faint, so thinning is not carried by count alone.
x is stratified — one block per column, jittered inside it — which spreads the
field without the clumping pure random gives at 34 blocks.

**ONE FIELD, SHARED BY EVERY BACK**, generated once at module load from a fixed
seed. This is the one thing here not to loosen. A back that differed per card
would be **a fingerprint on a face-down card**, and `createCardBack()` exists
precisely so a rival's card has nothing in it to read (§6, CLAUDE.md). Seeded
rather than `Math.random()` so the field is identical on every render, in every
tab, for everyone — which is also what "stable across renders" asks for.

The two limits are load-bearing, both y from the top:

| | | why |
| --- | --- | --- |
| `BACK_FIELD_TOP` | **63.5%** | just under the emblem, whose bottom edge is at 61.1% (31cqw tall, centred, on a card 140cqw tall). The smallest blocks rise ~1.6% above their own bottom edge, so the highest ink is ~61.9%. |
| `BACK_FIELD_BOTTOM` | **92.5%** | above the fine print, not at the card's edge. Teal micro-type over teal-bordered blocks is unreadable at every size a card is drawn. |

**"Fading to nothing about halfway up" could not be taken literally.** The
emblem is centred and 31cqw tall, so its lower half reaches to 61.1%; a field
ending at a true 50% laps over it and the brief also asks for the emblem to sit
in clear space. 63.5% is the nearest the two get to agreeing. If the emblem
ever shrinks, this can come down with it.

Blocks are anchored by their **bottom** edge, not their top, because the field
sits on a floor — anchoring by top lets a big block hang into the print and a
small one leave a gap.

Measured: 34 blocks, field 62.8–92.3%, density 15/14/5 across the lower, middle
and upper thirds of its band, opacity 0.94 down to 0.00, clear of both the
emblem and the print on every surface.

### 23e. The 8px ink gate — SETTLED

> **Resolved.** The mark is now **hidden wherever it would render under 8px of
> ink** and shown where it clears it, and where it shows it stands at **1.5x
> the cap height**, centred on the text. The words never change. What follows
> is the record of the problem; the rule and its two breakpoints are §23g.

**This was the one thing in §23 that wanted a decision.**

§14 and the `.brand` comment in `css/site.css` both record that below **~8px of
actual ink** the glyph inside the Kaspa disc collapses and the mark reads as a
teal bullet. That is the whole reason the mark is kept off the card face's
footer. Sized to cap height, as asked, it lands under that on every surface it
was just added to:

| | mark ink | verdict |
| --- | --- | --- |
| sealed pack, open screen | 5.80px | a dot |
| shop card | 5.01px | a dot |
| card back, preview page (287px card) | 4.25px | a dot |
| shop card @390 | 3.43px | a dot |
| inventory thumbnail | 2.66px | a dot |
| card back, battle board (103px card) | 1.52px | a dot |
| inventory @390 | 1.97px | a dot |

At 4x it is plainly the Kaspa mark and the lockup is correct — cap height,
baseline, clear space, unmodified. At 1x on the real surfaces it is a teal dot
beside the words. **The geometry is right and the outcome is the thing §14
forbids**; the two are not in conflict, because cap height is simply small on a
line of pack micro-type.

Three ways out were on the table, and **the answer was 1 and 3 together**:
grow the mark to 1.5 caps where it shows, and drop it where even that cannot
reach 8px. See §23g.

1. **Break cap height** — size the mark above the caps. Taken, as 1.5x.
2. **Grow the line** — bigger footer type, moving the cap and the mark with it.
   Needs ~1.6x on the shop card and ~3x on the thumbnail, which the print zone
   cannot hold. Not taken.
3. **Drop the mark where it cannot read** and keep the words, as the card face
   already does. Taken. It costs the "same on every surface" property, which is
   the honest trade: the words are on every surface, the mark is on the ones
   that can print it.

### 23f. Also worth knowing

- **The starter deck box does not exist.** `data/pricing.json` marks the
  starter `available: false` (its decklists do not exist yet, §22), and
  `productShot()` in `js/shop-page.js` renders `art: "deck"` as **three of the
  site's own card backs, stacked** — the honest placeholder. So "the same on
  the starter deck box" landed on it anyway, through §23c: those backs are the
  component. When a real box render arrives it takes the footer line from
  `buildMeta()`'s pattern; the mark builder is already shared.
- The card back's upper half — between DAGLINGS and the emblem — is emptier
  than it was, because TCG used to sit below the mark. That is the brief, not a
  regression, but it is the first thing anyone will notice.
- `.dc-back__kaspa` and `.dc-back__tcg` are gone from both `js/card.js` and
  `css/card.css`, with no references left anywhere.

---

## 23g. The 8px ink gate, and the pictured deck

Three more commits on `pack-footer-kaspa-mark`. `sw.js` is at **`v17`**.

### The gate

**The mark is hidden wherever it would render under 8px of ink, and shown where
it clears it.** The words — "KASPA L1" — never change, on any surface, at any
size. Below ~8px the glyph inside the disc collapses and the mark reads as a
teal bullet (§14, and the `.brand` comment in `css/site.css`); a logo nobody can
identify is not branding, so the mark is the part that goes.

**Where it shows it stands at 1.5x the cap height**, not 1x — a mark beside
micro-type stands above the caps rather than sitting in the band with them —
**vertically centred on the text**.

ONE RULE, TWO BREAKPOINTS, because the rule is about ink and the two printed
lines are set at different sizes. Solve for the container width at which the
ink reaches 8px:

```
ink = cap-scale * cap-ratio * font-size(cqw) * W / 100
W   = 800 / (1.5 * 0.698 * font-size-in-cqw)

pack footer,  2.7cqw  ->  283px of pack   (css/pack.css)
card back,    2.1cqw  ->  364px of card   (css/card.css)
```

**Both numbers are derived, not chosen.** Change either line's font-size or
`--mark-cap-scale` and recompute rather than nudging the breakpoint.

Container queries on **named** containers — `container-name: pack` on `.pack`,
`card` on `.dc-card`. These are the first container queries in the repo since
the compact card tiers were deleted; naming them means a container added inside
either one later cannot silently capture the query.

**Hidden is the base state and the query turns it on**, so a query that does not
match can only ever leave the mark off, never leave a half-sized one on. Both
pairs are **order-dependent** — the two selectors tie on specificity and a
conditional at-rule adds none (CLAUDE.md) — so the `@container` block sits
immediately below the rule it overrides in both files. Do not separate them.

`display: none`, not `visibility` or an opacity: the 0.6em `gap` is the mark's
clear space and gap applies only BETWEEN rendered items, so dropping the mark
takes its clear space with it and the line closes up instead of printing an
indent where a mark is not. Measured leftover indent: **0.00px** on every pack
surface.

### Where that lands

| surface | width | mark |
| --- | --- | --- |
| sealed pack, open screen, viewport ≥ ~943px tall | 300px | **shown**, ink 8.68px |
| card back, hero flip | 380px | **shown**, ink 8.37px |
| card back, showcased card | up to 440px | **shown** |
| shop card | ≤ 260px | hidden |
| sealed pack, short or narrow viewport | 240-256px | hidden |
| card back, preview page | 290px | hidden |
| inventory thumbnail | 104-140px | hidden |
| card back, battle board | ~104px | hidden |

The open screen's pack is `clamp(200px, 30vh, 320px)`, so **the same page shows
the mark on a tall window and not on a short one.** That is the rule working,
not a bug: it appears exactly where it is legible.

### THE ALIGNMENT TRAP, which cost a round

The first implementation used `align-items: baseline` with a negative
`margin-bottom` to seat the mark, and **it is silently wrong**. The spec says a
replaced flex item synthesizes its baseline from the bottom MARGIN edge;
**Chromium uses the bottom BORDER edge**, so the margin moves the box's layout
and not its alignment. Measured against a real baseline probe, the mark floated
**4.6px high** on both placements — and every other number (box square, ink on
cap, clear space) still looked right, so nothing flagged it.

It is a plain `align-items: center` now, which is also what "centred on the
text" asks for. That lands within **0.24px** of centring on the cap band at any
line-height: a line box's content area is always `ascent` above the baseline and
`descent` below it whatever the leading, so its centre is a fixed
`(ascent - descent) / 2` up from the baseline — 0.375em in IBM Plex Sans against
a cap-band centre of 0.349em. Half-leading moves the box's edges, never its
centre. **`vertical-align` is not the lever either** — it does nothing to a flex
item at all.

Verified with a zero-size `inline-block` appended to the text, whose bottom
margin edge IS the baseline by definition. Nothing else in the DOM reports it,
and the first attempt's error was invisible without it.

### The pictured deck

`assets/brand/deck-stack.png` — a rendered stack of the new card back —
replaced the three offset `createCardBack()`s everywhere a deck is shown as an
object. Three CSS backs read as three cards; the render has the stock's edge,
its thickness and its perspective, which is what says fifty.

**It arrived with a transparency CHECKERBOARD baked in as real pixels**, exactly
like the pack export. `scripts/cut-deck.mjs` is `cut-pack.mjs`'s flood-from-the-
border, same thresholds (the border ring measured min channel 203, max 255, max
chroma 6 — the same profile), plus a trim to the silhouette. A global brightness
threshold would punch the DAGLINGS wordmark straight out of the artwork; the
flood cannot reach it because dark card stock encloses it.

| file | what |
| --- | --- |
| `assets/brand/deck-stack-source.png` | the untouched render, 1074x1464, kept so the cut can be redone |
| `assets/brand/deck-stack.png` | cut, trimmed, 380x496, **368KB** — the `<picture>` fallback, lossless |
| `assets/brand/deck-stack.webp` | same pixels, **41KB** — what the browser actually loads |

**380px is 2x the largest placement**, the shop's 190px product shot
(`.deckshot`). The battle pile is at most 104px (`--cw`) and the inventory's
held deck 108px. `DELIVERED_W` in `scripts/cut-deck.mjs` and the 190px in
`css/shop.css` move together — raise one and raise the other.

**No aspect ratio is stated anywhere, deliberately.** The delivered image is
380x496 (~0.766), which is NOT a card's 5:7 — a stack in perspective is its own
shape. Every placement gives it a width and lets the height follow; pinning it
to 5:7 squashes a photographed object, which is the one thing a render is bought
to avoid. In the battle slot that means the image sits *shorter* than the 5:7
slot and is centred in it.

`js/deck-stack.js` is the one builder, used by `js/battle-page.js` and
`js/shop-page.js`; `.deckstack` sizing is in `css/site.css` because the two
pages load different stylesheets and a deck has to be the same object on both.

Wired into the freshness guards like the pack: `npm run assets`,
`assets:check`, `assets:force`, and `tools/serve.py`'s startup and in-page
stale banner. `assets:check` reports **`deck     up to date`**.

**Precached: the WebP only.** Every browser that ships a service worker ships
WebP, so the PNG fallback can never run for an installed reader and precaching
both would double the cost for a path that cannot be taken.

### Verified

| | |
| --- | --- |
| battle draw pile | 104px slot, image 104x135.7, WebP served, aspect kept, no overflow |
| — count badge | reads 45 |
| — `is-empty` | `.dg-stack` opacity 0.25, unchanged |
| — `is-draw` | `dg-pulse-warm` 1.2s, label `rgb(255,210,63)`, image intact |
| shop product shot | 190x248 — **exactly half the delivered 380x496**, so 2x holds |
| inventory held deck | 108x141, WebP, alt "Starter Deck, sealed" |
| leftover `.dc-back` | **0** on every deck surface |

The starter deck is still withdrawn (`available: false`), so its product shot
does not render on the real page — it was checked by serving a patched
`pricing.json` to one browser instance.

`npm test` ok (54 shell files), `npm run check:pwa` **24 pass, 0 fail**,
`node scripts/check-mobile.mjs` **0 issues**.

### One trap for the next person on this machine

**Do not rewrite a repo file with `Get-Content -Raw | Set-Content`.** In Windows
PowerShell 5.1 `Get-Content` reads a UTF-8 file that has no BOM as ANSI, so
every em dash comes back as mojibake and `Set-Content -Encoding utf8` then
writes a BOM on top. It silently corrupted `sw.js` and `package.json` here and
was caught by diffing, not by any test. Edit files with an editor, or read and
write bytes explicitly.

---

## 23h. Rendered card backs — battle board only

One commit, `e1278af`. `sw.js` is at **`v18`**.

### What changed, and what did not

**The battle board's face-down cards are rendered images.** Everything else on
the site — the hero flip, the home page's name fan, Daglabs, My Deck, the trade
picker, the preview pages — still shows the **drawn** back from §23c: the house
emblem, DAGLINGS across the top, KASPA L1 in fine print, the block field.
Unchanged.

> The first cut of this put the image on *every* back and retired the drawn one
> to a bare fallback. That was wrong scope and is reverted; the drawn back is
> the default again and the block field and emblem are back in it.

### THE COUNT IS NEVER WRITTEN DOWN

`scripts/cut-cardbacks.mjs` globs `assets/brand/cardback-*.png`, cuts every one
it finds, and writes `data/cardbacks.json`. `js/data.js` hands that to
`setCardBacks()` beside the art manifest.

**Nothing states how many there are** — not the JS, not the CSS, not `sw.js`,
not `tools/serve.py`. Adding a fourth back is:

```
drop assets/brand/cardback-4.png
npm run assets
```

The service worker **reads the list at install** rather than naming the files,
because a literal list there would be the one place the count got written down
and the one place it would silently drift. WebP only, same reasoning as the
deck stack.

### THE VARIANT MAY NEVER DERIVE FROM THE CARD

Not its species, finish, roll, id or serial. **A back that varied with any of
those would be a fingerprint on a face-down card** — readable off the page by
anyone who learned the mapping — and `createCardBack()` exists precisely so a
rival's card carries nothing to read (§6, CLAUDE.md).

This is the single easiest thing in `js/card.js` to "improve" by seeding from
the card id, which is why `pickBack()` argues it at length. The one permitted
input is the **board slot index**: position is already public — everyone can
see which slot a card is in — so keying off it leaks nothing, and it stops the
board reshuffling its backs on every re-render. Both players' boards index the
same set, so slot 2 is the same back on either side of the table.

**That index is also the opt-in.** `pickBack()` returns art only for an integer
slot, so battle-board-only is true *by construction* rather than by convention:
`js/battle-page.js` passes the slot for a card on the board and nothing for a
card in the hand, and a hand card therefore draws like every other card on the
site without that file having to know the rule.

Both backs are built either way and the image simply covers the drawing. That
is what makes the failure path free — if the image 404s or will not decode,
`buildBackArt` removes itself and a complete drawn back is already underneath.

### The cut, and the 5:7 box

The sources arrived with a transparency **checkerboard baked in as real
pixels** — the third set to do so, after the pack and the deck stack. Same
flood-from-the-border, same thresholds. A global brightness threshold would
punch the DAGLINGS wordmark and the frame's specular straight out of the
artwork; the flood cannot reach them, because dark card stock encloses them.

**Delivered at exactly 5:7, and that is the point.** The renders' cards sit at
0.727–0.730 against the front's 0.7143, so each is squeezed to land on it:

| | card in the render | stretch to 5:7 |
| --- | --- | --- |
| cardback-1 | 967×1330 (0.7271) | −1.76% |
| cardback-2 | 968×1329 (0.7284) | −1.93% |
| cardback-3 | 970×1328 (0.7304) | **−2.21%** |

`.dc-back__over` then clips to the front's `--radius`. Between them **a flip
shows the same silhouette on both sides**, which it would not if the render's
own ratio and corners were taken as given. The script warns above 2% and
cardback-3 trips it at 2.21% — imperceptible, and the tripwire is there for a
render that is genuinely wrong, not for this.

**880×1232 is 2× the largest a back is drawn**: the showcase stage, which is
`min(440px, 86vw, 57vh)`. The hero flip is ~380px and the battle board ~104px.

**Sources stay where they are; derivatives go to `assets/brand/cardbacks/`.**
That is the difference from the pack and the deck stack, which are single files
and use a `-source` suffix — this is a set that grows, and a new member should
not need a rename.

### Verified

| | |
| --- | --- |
| board slots 0–3 | cardback 1, 2, 3, 1 — and stable across repeat calls |
| battle hand card | no art, drawn back |
| hero flip, name fan, Daglabs, preview | no art, 34 blocks, emblem, DAGLINGS, Kaspa L1 |
| fit | 290px card → 290×406 image, both at 0.71428 |
| radius | `.dc-back__over` carries the card's own `--radius` at every size |
| defense rotation | a back in `.dg-slot.is-def` paints 145.6×104 where the same back attacking paints 104×145.6, same variant both modes |

`npm test` ok (54 shell files), `check:pwa` **24/0**, `check-mobile` **0
issues**, `assets:check` clean (3 variants).

---

## 24. The lore page

One commit, `a656a94`, plus the merge fix. `sw.js` is at **`v19`**.

### THE COPY IS DATA. There is no prose in lore.html.

Every word on the page comes from `data/lore.json`, which
`scripts/build-lore.mjs` generates from **`docs/DAGLINGS_LORE_PAGE.md`**. The
markdown is the copy. The JSON is a conversion of it and nothing else.

```
npm run lore        rebuild data/lore.json from the doc
npm test            ... and fail if the two have drifted
```

**Do not type prose into `lore.html` or `js/lore.js`.** The drift check
compares the doc to the JSON and this page to neither, so a sentence added to
the markup would be a second source of copy that nothing guards. Edit the doc,
rebuild, commit both.

Verified in both directions before anything was built on it: **all 87 prose
lines of the doc appear verbatim in the JSON, and no paragraph in the JSON is
absent from the doc.** Blocks carry exactly `{ id, title, text, audio }`.

**Ids are the doc's.** Catalogue entries use the roster id — `001`–`035` — so
the block, the card render and a future audio clip all key off one string,
which is also the species' collection number. Checked: the 35 ids map to
roster positions 1:1 and every title matches its species' name.

### The five layouts are chosen by the data

`section.kind` is derived in the build script from the section's own block ids
— three-digit ids are a catalogue, `named-*` are the named ones, and so on —
so **adding a section is a doc edit and a rebuild, not a markup edit.**

| kind | measure | what it is |
| --- | --- | --- |
| `prose` | ~66ch | the cold open (I) and the field notes (II) |
| `catalogue` | ~52ch | 35 rows, card one side, entry the other |
| `named` | ~62ch | 4 individuals, bigger card, much more air |
| `questions` | ~52ch | the closing list, each question a run-in heading |

At ≤720px every two-column row collapses to **card above text**, and the named
card stops being sticky — sticky is right beside a column and wrong above one,
where it would ride down the screen covering the paragraph it belongs to.

### The named ones are specific cards, and the levels are not invented

Each level is **the width that entry's own copy states**. That is the whole
reason they are listed in `NAMED_CARDS` rather than seeded: the Gauge's
paragraph describes a pinned, all-attack extreme, so a seeded 12/12 would have
the card contradicting the copy beside it — the same trap the home page's gold
card documents.

| | card | from the copy |
| --- | --- | --- |
| The First | Carapip, blue, lv3 3/3 | "freed from a width-three block" |
| The Rejected | Terrorbyte, **red**, lv13 13/13 | "a width-thirteen block" |
| The Gauge | Overvolt, gold, lv12 **24/0** | "width-twelve", "Twenty-four and nothing" |
| The Work | Forgekin, blue, lv15 15/15 | "a width-fifteen block" |

Where the copy states a width but not the split, the split is even; where it
states the split, it is quoted. `validateRoll()` re-checks all four, so a band
moving under one of them is reported rather than printed.

Catalogue cards are the **canonical blue example** with the roll seeded from
the species id, like every other example on the site — so this page and Daglabs
show the same individual.

**The Rejected has no red art.** See open item 0; `redFlag: false` suppresses
the "Red art missing" label on the named entries only, and is not a fix.

### Audio is a seam, not a feature

Every block carries `audio: null` and **the play button is built only for a
block whose `audio` is set** — so there are none today. Setting one path in
`data/lore.json` makes one button appear, beside that entry's card.

`build-lore.mjs` **carries existing audio paths across a rebuild**, because the
doc has no audio in it and a plain regeneration would otherwise null out
everything anyone had filled in.

A control that does nothing is worse than no control, which is why the button
is absent rather than disabled: half a season's narration should not leave dead
buttons on the other half.

### The TOC is shared now

`js/toc.js` and the `.toc*` rules in `css/site.css` came out of the rules page
when this one wanted the same rail. The scrollspy's `-45% 0px -50%` margins are
the part that is easy to get subtly wrong, so it moved rather than being
copied. What stayed with each page is only what is about that page's own grid —
both turn the rail into a bar at their own breakpoint.

**rules.html was re-verified after the move**: sticky, static above the
breakpoint, summary hidden, 8 links, 21 cards, no console errors.

### Three flavor edits

`data/daglings.json` now agrees with the catalogue on **Ruckus, Brontle and
Galvin**. Each edit takes the catalogue entry's creature description verbatim
and **stops where the Daglabs-voice commentary starts** — the card prints what
the creature is, the page adds what the building thinks of it. So Brontle's
card gained "…like something asleep under ice that has not decided whether to
wake" but not "Daglabs is not sure that is the same as safe."

### The CRLF trap, which cost a merge

`npm test`'s lore check **passed on the branch and failed the moment it was
merged**, on content nobody had touched.

This repo is worked on with git's `core.autocrlf=true`. A file committed with
LF comes back out of a checkout with **CRLF**, so a byte-exact comparison
between the generated JSON (LF) and the file on disk (CRLF) reports drift on an
identical file. The check now normalises both sides before comparing.

**Line endings are the one difference that cannot mean the copy changed**,
because the doc is read with a `/\r?\n/` split before any of it reaches the
JSON. Any other difference is real.

The same trap is the reason §23g warns against rewriting repo files with
PowerShell's `Get-Content | Set-Content`. Windows line endings have now cost
two separate things on this project.

### Verified

| | |
| --- | --- |
| sections / blocks | 5 / 42, in the doc's order |
| TOC | 5 items, sticky and static ≥901px, collapsed below |
| catalogue | 35 rows, each card's species matching its heading |
| named | 4, each with the card and roll above |
| questions | 6, numbered, with the closing line set off |
| play buttons | **0** — every block's `audio` is null |
| 390px | single column, card above text, 190px card, no overflow |
| console | clean on lore.html and rules.html |

`npm test` ok (58 shell files), `check:pwa` **24/0**, `check-mobile` **0
issues across nine pages**, `assets:check` clean.

---

## 25. The play sheet was dead, and had been since it shipped

**Live break, fixed directly on `main`.** `sw.js` is at **`v20`**.

You could draw. You could not play a card, in any mode.

### The cause

`sheet()` in `js/battle-page.js` wrapped every panel in

```js
inner.addEventListener("click", (e) => e.stopPropagation());
```

*"Clicks inside the panel are the panel's; only the backdrop closes."*

**The page has ONE delegated click handler, on `#dg-battle`, and `#dg-sheet` is
inside it.** So the event stopped at `.framed__in` and never reached the
handler. **Every control in every sheet was dead** — the five play options,
Cancel, New game on the game-over sheet, the graveyard's close. Nothing threw,
so the console was clean and no unit test could see it.

### It is not a regression, and that is the uncomfortable part

`git log -- js/battle-page.js` has three commits and **the line is in the first
of them**. The battle tab has never been playable through the sheet.

§6 already said *"Interaction is not automatically tested … clicking through a
turn in a browser is not"*, and §16 said none of §17 had been looked at on a
real device. **This is what that gap was hiding**, for the whole life of the
feature, on a tab that is one of six in the nav.

None of the obvious suspects was involved, and all were checked first:

| suspect | what was actually true |
| --- | --- |
| the card component swap dropped `data-act`/`data-id` | hand cards carry `data-act="card"` and a real `data-id` |
| the roll unification broke engine fields | `checkPlay` returned **null** for all five options — they rendered **enabled**, with their normal hints, not refusals |
| the active-deck path passes unaffordable specs | the generated deck is affordable; a level-1 card costs 1 against a bank of 2 |
| a busy/animation lock never clears | there is no such lock; the draw completes and the phase moves to `main` |

### How it was proved, not guessed

Listeners at each level of the bubble path: the click reaches the button, then
`.framed__in`, and **stops**. `reachedDelegatedHandler: false`. Then the control
test — remove that one listener and the identical click plays the card: board
0 → 1, hand 6 → 5, sheet closes, lane reads *"You played Megabyte (Lv 1) in
attack mode."*

### The guard was not pointless, so it was not simply deleted

The backdrop carries `data-act="close-sheet"`, and `closest()` walks **up** from
the target — so a click on the sheet's card art (which opens the showcase) would
bubble to the backdrop and dismiss the panel under it. That decision moved to
where it belongs:

```js
case "close-sheet":
  if (el2.classList.contains("dg-sheet-back") && e.target !== el2) return;
```

**Only the backdrop itself closes.** All four dismissal behaviours verified: the
card inside the panel stays open, dead space inside the panel stays open, the
backdrop closes, Cancel closes.

### `npm run check:battle` — the check that should have existed

`scripts/check-battle.mjs` drives the real page the way a player does: load, tap
**your own** deck, tap a hand card, pick a mode. It asserts the card left the
hand and arrived on the board with the slot's `is-def` and the card's `dg-fd`
matching the mode. **One fresh game per mode**, so a failure names one mode
rather than one sequence.

Two things it had to get right to be worth having:

- **It taps a card the page marks `.is-playable`.** Turn 1 banks two blocks and
  a play costs the card's **level** (`playCost` — mode and facing do not change
  it). Without that it was reporting *"Needs 14 blocks — you have 2"*, which is
  the engine working, not the page failing.
- **A deal with nothing affordable is re-dealt up to eight times and then
  FAILS.** A check that can quietly test nothing is worse than no check.

**It was confirmed to catch the real bug**: with the fix stashed it reports all
four modes as `THE CARD WAS NOT PLAYED. Board 0 -> 0, hand 6 -> 6, sheet still
open`. With the fix, 0 failures.

Like `check:pwa` and `check-mobile` it needs a running dev server and
puppeteer-core (`npm install --no-save lighthouse`), so it is **not** in
`npm test`, which stays browser-free.

### The standing lesson

**A delegated handler and a `stopPropagation` in the same subtree is a silent
kill.** Nothing errors, nothing logs, and the feature simply does not respond.
If a control inside a panel on this page stops working, look for an ancestor
that stops the event before `#dg-battle` sees it — that is the second time this
codebase has been bitten by an event that never arrives (the first being the
CSS comment in §4 that deleted a rule).

`npm test` ok, `npm run sim` clean (median 37, p90 68), `check:battle` 4/4,
`check:pwa` 24/0, `check-mobile` 0 issues.

---

## 26. The trade picker's Post offer was dead

Found by writing §27's click suite, which is the whole argument for it.

`renderCreate()` in `js/trade-page.js` declared a local pager

```js
const go = (n) => { setPageInUrl(n, { param: PICKER_PAGE }); renderCreate(); };
```

**which SHADOWED the module-level `go(params)` that changes view** — and both
Post offer and Cancel are defined below it and call that one. So picking cards
and pressing Post offer handed a `{ view, id }` object to the PAGER:

```
?view=create&page=%5Bobject+Object%5D
```

The trade **was created in the store** and the reader was left sitting on the
create form with a junk URL and no feedback at all. Indistinguishable from a
dead button, and the same for Cancel.

The local is `goPage` now. `deck.js` and `deck-build.js` declare the same
pager-shaped local, but neither module has a module-level `go` to collide
with — checked.

**Two dead controls in two weeks, both from a click that never reached the
thing that would have acted on it** (§25 was a `stopPropagation`). Neither
threw. Neither showed in a console. Both were on a tab in the nav.

---

## 27. Every click-driven flow now has a check

`npm test` runs them. `scripts/check-clicks.mjs` is the runner,
`scripts/clicks/*.mjs` is one file per flow.

```
npm test                  the gating flows
npm run check:clicks      all of them, including the one that does not gate
npm run check:clicks -- battle wallet     just the flows whose names match
npm run check:battle      the battle ones
npm run check:clicks -- story             the campaign ones
npm run check:clicks -- deck              the builder ones
```

**A NATIVE `confirm()` DOES NOT FAIL A CHECK — IT HANGS ONE.** The page stops,
`page.evaluate` waits, and the run dies on a protocol timeout that names
nothing. `newPage` therefore dismisses every dialog and records it on
`page.__dialogs`; a flow that needs a yes sets `window.confirm` **in the page**
(`page.evaluateOnNewDocument` when the answer is needed during boot). The deck
builder asks two real questions — "restore unsaved changes?" and
"save / discard / stay" — so this is not hypothetical.

### The rule these are written to

> **ASSERT THE STATE A PLAYER WOULD EXPECT, NEVER "it did not throw".**

A flow that clicks a button and checks the button is still there is worse than
no flow, because it makes the gap look covered. §25 and §26 were both silent:
no exception, no console, every suite green.

### What it covers

| flow | what it actually asserts |
| --- | --- |
| wallet | connect shows a truncated address and the full one on `title`, the button disables while connecting, the session survives a navigation, disconnect restores the button and sticks |
| pack purchase | Buy enables once priced → quote names a KAS amount → **Cancel dismisses it** → Confirm credits a pack → open → **all ten cards revealed one click at a time** → summary tallies → the pack is consumed |
| deck builder | three taps add three cards and badge them `.is-in`, the count reads 3/50, tapping a card in the deck removes it, **and it is all still there after a reload** |
| trade picker | two taps select two, the tally follows a deselection, Post offer opens the **trade room** with the new id and no `?page=` riding along, and the offer is on the board |
| battle play modes | one card in each of the four modes, slot orientation and facing checked |
| battle sheets | graveyard opens (and says "empty" when it is), closes, rival's opens; then **plays turns until the hand goes over `maxHand`** and asserts the discard moves a card from hand to graveyard |
| battle turn | draw → play → attack a Dagling → attack the face → end turn *(does not gate — see below)* |
| battle difficulty | four tiers in order, Medium default, the pick sticks across a reload, **a game in progress keeps the opponent it was dealt against**, and the Ultra opponent actually takes its turn (§29) |
| deck builder ▸ save & decks | the dev deck button gives a legal 50 in one tap; Save is disabled, then dirty with a dot, then confirms; **an edit is NOT in the store until Save is pressed**; the My decks panel's per-row count, active marker and open/duplicate/delete; and the draft is mirrored, offered back on reopen, and **never written to the stored deck on its own** (§30e) |
| story ladder | the Quick Duel / Story switch, the opening playing **once**, ten rungs with only the first open and the tenth a nameless silhouette, Replay intro, the seen flag **per wallet**, the no-deck notice and its dev escape hatch, and an intro that deals a duel **against that duelist** — their deck, their tier, no difficulty picker (§31f) |
| story reward | the win scene, the ladder updating before it is read out, "Take one." with five face-down cards, the flip, **the card really arriving in the wallet** tagged `source: "campaign:<id>"`, a rematch paying nothing, and the lore page's unlocks opening for that duelist only (§31f) |

### Three things that made the difference between a check and a decoration

**It taps what the page marks affordable.** Turn 1 banks two blocks and a play
costs the card's LEVEL, so an early version reported *"Needs 14 blocks — you
have 2"* — the engine working, not the page failing.

**It re-clicks.** `onAdvance` in `js/open.js` ignores a stage click while
`busy`, and `act()` in `js/battle-page.js` returns early on the same flag. Both
are correct. But a script that clicks ONCE and then waits can wait forever for
something its click never asked for: the pack flow failed one full-suite run in
three that way and passed every time it ran alone. `clickUntil` in the harness
re-taps the way a person would.

**A turn arrives in the DRAW phase.** `myTurn()` needs `phase === "main"`, so
End turn does not exist until you have drawn — waiting for it before drawing is
a deadlock, which two flows did on their first version. `waitForMyTurn` returns
which of draw / main / discard / selecting / over it found.

### Only our own faults count

Third-party noise is dropped (the font CDN is not this repo) and same-origin
404s are kept and named. **`/assets/sfx/` is exempt**: `js/sound.js` looks a
sample up by name and tries `.mp3`, `.wav`, `.ogg` in that order, so the three
reveal sounds that ship as WAVs 404 on `.mp3` first, by design (CLAUDE.md,
Sound). Failing on those would only teach everyone to ignore the suite.

### `npm test` needs a browser now, and that is the trade

`puppeteer-core` is a real devDependency — **5.8MB, and it downloads no browser
of its own**; it drives the Edge already on the machine. So `npm test` works
after a plain `npm install`, with no `--no-save lighthouse` step. The runner
starts `tools/serve.py` if nothing is answering and stops it again only if it
was the one that started it, so it will not kill a server you are using.

`check:pwa` and `check-mobile` stay separate: they answer questions about a
deploy. These answer whether the site still works, and a check you have to
remember to run finds the bug after it ships.

### THE ONE FLOW THAT DOES NOT GATE

**`battle-turn` is excluded from `npm test`** and declares it itself, by
exporting `flaky = true`. The runner prints a `skip` line for it, so nobody
discovers later that it quietly stopped being part of the gate.

Every assertion in it is real and it passes about two runs in three. The one
that does not hold is **attacking the face**: the engine only offers the face
as a target when the rival board is EMPTY, and the AI replays what it loses
before your next turn — so it needs a turn where you clear the board and still
hold an unspent attacker. It already tries three fresh games and plays out a
bench of attackers; it still misses sometimes.

It is excluded rather than softened. Loosening it to "if we got there" would
let it pass having never exercised the path, which is the exact failure mode
this suite exists to prevent.

**To make it gate-worthy the page needs a way to set up a board state without
playing a whole game against a live opponent** — a dev hook in the spirit of
`?demo=` on My Deck. That is the open item; it is not a reason to weaken the
assertion.

---

## 28. The nav sat under the notch

**Live break, fixed directly on `main`.** Reported off a real phone.

Every page ships `viewport-fit=cover`, which is what lets the void field reach
the screen edges — and it means the page starts at the physical top. The header
never put the inset back, so the wordmark, Connect and the hamburger sat UNDER
the status bar and **their top edge could not be tapped**.

**Worst once installed.** In a browser tab the URL bar happens to occupy
roughly the space the padding should have taken, so the bug is close to
invisible; in standalone there is no browser chrome and the page really does
begin at pixel zero. The site looked fine in a tab and was broken as an app.

```css
.page-head { padding-top: env(safe-area-inset-top, 0px); }
```

**Padding, not a margin, and on the header rather than the nav inside it**, so
the header's own background and bottom rule cover the inset. A margin would
leave a transparent strip with the void field showing through above a bar that
claims to be the top of the site.

### THE HOME PAGE HAS NO `.page-head` AT ALL

`index.html` mounts the nav straight into `.hero`. The header rule missed the
one page most people arrive on and the one most likely to be installed — and
the first version of the fix shipped past it, because five of six pages passed.

`.hero` carries the inset itself. Padding there too: `.hero` has no top border
or padding of its own, so a child's top margin would **collapse straight out of
it** and push the hero down rather than insetting the nav within it.

Everything else with a top edge pinned to the viewport got the same treatment:

| | |
| --- | --- |
| `.skip` | the skip link pins itself to the top corner |
| `.toc` (rules, lore) | the sticky contents BAR at ≤900px, was `top: 0` |
| `html` | `scroll-padding-top`, so an anchor jump does not land under the bar |
| `.rule__h`, `.lore__head` | `scroll-margin-top` now adds the inset |

The bottom insets were already right — `.foot`, `.installbar`, `.dc-showcase`
and the battle sheet all had them.

### `npm run check:safearea`

iPhone 14 Pro preset (393×852 dpr3, 59px top, 34px bottom), six pages, **in
both display modes** — a check that only ran in a tab would have called the
broken version fine.

Chrome and Edge do not expose iOS's `env()` values, so the inset is injected at
those figures. That limits what this can honestly prove, so it proves it two
ways: it **reads the stylesheet text** to assert the declarations exist and are
`env()` calls, and it **measures positions** with the inset applied. The first
is what actually catches a removed rule, since the injection would otherwise
mask it — confirmed by reverting `css/site.css`: 4 failures, each naming its
missing declaration.

It also **fails a page where it finds fewer than three top controls**, because
a selector that stops matching would otherwise report a green line for a page
it never measured. That guard was added after the first version printed
"0 top control(s)" and still said ok.

Verified: 3 controls on all six pages, all at y=81 (59 inset + 22 nav padding),
in browser and standalone. `check-mobile` 0 issues, `check:pwa` 24/0.

---

## 29. Four AI difficulties, and the hidden-information rule made structural

Branch `ai-difficulty`. `sw.js` at **`v23`**.

The battle page's opponent is selectable: **Easy, Medium, Hard, Ultra**,
default Medium, remembered in `localStorage` under `daglings.ai.tier`.

```
npm run arena                       500 games per tier against Medium
npm run arena -- 200 --tiers hard   fewer games, one tier
npm run arena -- --reply 0.35       re-weight Ultra's reply term
```

### THE RULE THAT SHAPES ALL OF IT

> **The AI reads only what its player can see.**

It is not politeness and it is not a promise in a comment. The same code runs
against a human, and an opponent that plays around a face-down card it has
secretly read is not a hard opponent, it is a cheating one — and from the
outside the two are indistinguishable, which is exactly why it has to be
structural.

**`js/ai-view.js` redacts before anything decides.** Every card the AI cannot
see — the opponent's hand, its deck, its face-down board cards, the same rule
`hiddenFromMe` draws with — is replaced by ONE identical prior. Identical is
the whole trick: if every hidden card is the same card, altering a hidden
card's real level, stats, type or ability cannot change a decision, because no
decision ever touched them.

The prior is a median-band card with `type: null` and `ability: null`. Null
type is not laziness: every type beats exactly one and loses to exactly one, so
no type is neutral against all five, but `modAtk` gives a zero bonus for an
unknown target type — which is precisely the read you have on a card you have
not seen.

**This is also what makes a search legal in a hidden-information game.** Hard
and Ultra decide by running `dispatch` on clones, and dispatch resolves combat
with the real numbers — so simulating an attack into a face-down card would
hand the AI the answer it is not allowed to have. It never sees the real state
at all.

**Redaction cannot make the AI propose an illegal action**, which is the
property that makes it safe. Every legality check that could differ turns out
not to: `checkPlay` reads only the AI's own cards and bank, ability targets are
board positions, and the one rule that depends on a target's ability — Guard
blocking a double-team — already applies to FACE-UP targets only
(`battle-engine.js:395`). The engine had drawn the same line first. 500-game
runs at every tier report **no illegal actions proposed**.

**It fixed two real leaks on the way in.** `pickTarget` in the heuristic sorted
ability targets by `level` in two places without checking `faceDown` first, so
Medium had been reading the level of cards it had not seen. Redaction ends it
without touching the call sites: every hidden card now carries the same level,
so the sort carries no information and settles into board order, which is
public.

### The test is the point

`scripts/battle-rules.test.mjs` ends with a block that cannot be written by
checking what the AI does — only by checking what it does **not** notice. It
searches forward for a live main phase with a face-down rival card, asks all
four tiers for a move, rewrites the hidden fields of all ~50 hidden cards, and
asks again. The answers must be identical.

It refuses to pass vacuously: it asserts a probe position was actually found,
that more than four cards are hidden, that the tamper touched every hidden card
and **no visible one**, and that at least one tier did something other than
draw. **Verified against a real leak** — with redaction disabled it fails with
`hard changed its move when hidden cards were altered`.

It also asserts Easy is deterministic on a repeated state, because Easy is the
one tier with randomness in it.

### The tiers

| | |
| --- | --- |
| **Easy** | the heuristic with the switches off — never double-teams, never pays for Rush, swings at face-down cards with anything — and 30% of the time it plays a *random legal card* instead of its pick |
| **Medium** | the heuristic, unchanged in logic |
| **Hard** | one ply: enumerate every legal action, dispatch each on a clone, score, take the best, repeat until it ends the turn |
| **Ultra** | take the candidates Hard would rank top, **roll the rest of the turn out** with Hard's own policy, then score the finished turn against the rival's best single reply |

Easy's mistakes are a **substitution, not noise everywhere**: it plays the
wrong card, it does not attack at random. An opponent that throws its board
away is not easy, it is broken, and a player learns nothing from it.

**Easy shares the heuristic rather than copying it.** `EASY` and `MEDIUM` are
switch sets the one function reads. A separate easy AI would drift from the
medium one the first time either was touched.

### ULTRA WAS A BEAM AND THE BEAM WAS WRONG

The first implementation was the beam the brief describes: search sequences
within the turn, prune to the best six each ply. **It lost to Hard** — 57%
against Medium where Hard managed 66% — and the reason is structural rather
than a tuning miss.

A turn's good sequences are exactly the ones that **dip before they rise**:
spend the blocks, then swing with what they bought. Ranking half-finished turns
by their current score is a filter that throws those away first. The beam was
pruning the plans it existed to find.

So the shape changed to a **greedy rollout**: rank candidates the way Hard
does, keep the best six, and play the rest of the turn out with Hard's policy
before scoring. Nothing is ever ranked mid-turn, so the sequencing problem
disappears — and **Ultra is at least as good as Hard by construction**, because
the shortlist is ordered by exactly the number Hard maximises, so Hard's own
pick is always in it. Ultra only moves off it when a whole turn plus the
rival's answer says something better.

That took it from 57% to **73.3%** at n=60, and the 500-game numbers are below.

**The reply weight is not load-bearing.** Blending the plan's own score with
the position after the rival's best single reply at 0.6 was measured against
0.35 and 1.0: 73.3 / 73.3 / 71.7. It is 0.6 because pure reply scoring
double-counts caution — `score` already charges an exposure penalty — and the
first version of that ran 45-turn games instead of 32.

### Determinism

No `Math.random` anywhere in the decision path. Easy's mistakes come from
`E.makeRng` seeded off a fingerprint of the state (seed, turn, nextId, and each
player's life, bank and zone sizes), so the same game replays identically and
the same position always draws the same misplay. `npm run sim` still reports
`deterministic true`.

Every enumeration is in a fixed order and every tie is broken by a stable
action key rather than by whichever candidate the engine happened to produce
first.

### Cost

Ultra's budget is 150ms per decision and it does not get near it — the rollout
finishes in about 20ms, so the Web Worker the brief allowed for is not needed
and would only add a message hop and a second copy of the state. The cap stays
as a guard.

### The numbers

`npm run arena`, against Medium, sides swapped every other game (the engine's
first player wins 54.5% — §6 — so a tier that always went first would look
about five points better than it is). Fixed seeds, so a rerun is comparable.

| tier | games | W–L–D | win % | ms / decision |
| --- | --- | --- | --- | --- |
| Easy | 500 | 219–274–7 | **44.4** | 0.77 |
| Medium | — | mirror | **50.0** | 0.68 |
| Hard | 500 | 332–168–0 | **66.4** | 2.48 |
| Ultra | 200 | 141–59–0 | **70.5** | 18.0 |

**Hard beats Medium clearly and Ultra beats Hard**, which was the bar. No
illegal actions proposed at any tier.

Ultra ran 200 games rather than 500 — at ~4s a game the full run is about forty
minutes and the interval is already tight enough to rank it: 70.5% ± ~3.2 at
n=200 against Hard's 66.4% ± ~2.1 at n=500. Re-run it with
`npm run arena -- 500 --tiers ultra` if a change to the scoring needs a finer
read.

**Easy's 44.4% is a gentle handicap, not a broken opponent**, and that is the
brief's four handicaps doing exactly what they say — a 30% wrong-card rate, no
double-teams, no Rush, and swinging at face-down cards with anything. If Easy
should be easier than that, the lever is the mistake rate in `EASY` rather than
anything structural.

---


## 30. The deck builder got slower with every click, and why

Straight to `main`. No `sw.js` bump is needed for a JS/CSS change that ships no
new file — but `v23`'s cache is what an installed reader is holding, so **bump it
before the next deploy that anyone has to see today.**

### 30a. The profile, because the guess would have been wrong

`npm run perf:deck` (new) taps twenty different cards and counts the same things
before and after. The complaint was "it gets slower with each click", which is a
before-and-after question, and a single reading cannot answer it.

| | before | after 20 taps |
| --- | --- | --- |
| listeners | 389 | **9,219** (+8,830) |
| media-query listeners | 51 | **1,261** (+1,210) |
| DOM nodes | 6,127 | **8,587** (+2,460) |
| heap | 1.5MB | 3.5MB |
| ms/tap | 339 (first 5) | 345 (last 5) |

**The node count is the finding.** It is taken after a forced
`HeapProfiler.collectGarbage`, so those 2,460 nodes were unreachable from the
document and *still* uncollectable. Something was holding them.

`js/tilt.js` was. It called `matchMedia(DESKTOP_QUERY)` **per card** and
`addEventListener("change", …)` on the result **per card**, and nothing ever
removed either — `addTilt` returned `{pause, resume}` and there was nothing to
call. So every card ever drawn left a live listener on a page-lifetime object,
and that listener closed over the card's scene, which held the card, which held
its art. **The guess would have been "too many cards"; the answer was "the tilt
never let the old ones go".**

Note that ms/tap barely moved over twenty taps. The wall-clock cost was already
there on tap one — it was the *memory* that grew without bound, which is what a
long session on a phone would have felt.

### 30b. Three changes

**One media query for the module, one listener on it.** A `Set` of subscribers
that **sweeps itself**: an entry whose `scene` has left the document is an entry
whose card is gone. `addTilt` returns a `destroy()` now, and `destroyTilt(node)`
finds the handle from the scene through a `WeakMap`, so a caller tearing down a
grid of fifty does not have to have kept fifty handles.

> **`everConnected` is the guard that makes the sweep safe.** `tilted()` calls
> `addTilt` *before* the scene is appended anywhere, so a sweep landing in that
> window would prune a watcher that was about to be perfectly alive. An entry is
> only pruned once it has been seen in the document **and then left it**.

**The builder's cards are still.** `staticScene()` instead of `tilted()`, and
`createCard(…, { animate: false })` → `.dc-card--still`, which is `animation:
none` rather than `paused` (a paused animation is still an animation, still in
`getAnimations()`). **The flag is on the card component, not in `css/deck.css`** —
a page stylesheet reaching in to stop `.dc-foil__glare` is exactly the rule
CLAUDE.md holds. Fifty running foils is fifty compositor layers animating behind
a page whose whole job is to answer taps.

**A card is built once and then moved.** Nodes are cached per pane by serial, so
a re-render appends what already exists rather than constructing it again.

> Two consequences if you edit `js/deck-build.js`:
> **(1)** a cached node's listener is attached once, so it must not close over
> the deck or the holdings — it closes over the SERIAL and reads the rest at call
> time. A closure over `deck` goes stale the first time the deck changes, and the
> bug looks like "the wrong card came out".
> **(2)** the cache is evicted in `setHoldings`, or a card that left the wallet
> keeps its node forever.

**And a tap patches.** `patch(serial, added)` inserts one card into the deck grid
at its sorted position, toggles one class on the collection card, updates two
counts and rebuilds the summary. **It returns false rather than guessing:**
grouped-by-type, an empty deck, a deck that has just become empty, a card the
wallet no longer holds — each changes the pane's *structure*, and each hands back
to `render()`. A patch that covered those would be a second renderer and the two
would drift.

### 30c. After

| | before | after 20 taps |
| --- | --- | --- |
| listeners | 240 | **338** (+98) |
| media-query listeners | 2 | **2** (+0) |
| animations | 12 | **12** (+0) |
| DOM nodes | 6,227 | 8,707 (+2,480) |
| heap | 1.5MB | **1.7MB** |
| ms/tap | 45 (first 5) | **15** (last 5) |

Most taps are **3–7ms**. The occasional 25–45ms is a tap that took the fallback
path, and the 180–220ms first tap is the full render that creates the deck grid
where the empty state was.

**The node growth is real and correct**: twenty taps put twenty more cards on
screen, at ~124 nodes each. It is the *retained* growth that is gone — heap
+0.2MB against +2.0MB, and not one extra media-query listener.

`scripts/clicks/deck-builder.mjs` now covers both paths: the patched add and
remove, a re-sort, and adding *while grouped by type*, which is the fallback.

### 30d. The phone was still slow, and the desktop numbers had hidden it

§30a–c were measured on a desktop, where a tap came down to 15ms. On a real
phone it still degraded as the deck filled. `npm run perf:deck -- --phone` is
the reading that tells the truth: 390x844 at DPR 3 with **4x CPU throttling**,
and **ms/tap in buckets of ten** rather than as one mean, because "it gets worse
as the deck fills" is a question a mean cannot answer.

**Before, on the phone preset, 40 cards added:**

| cards | script | on-screen |
| --- | --- | --- |
| 1–10 | — | 105ms (median) |
| 11–20 | — | 104ms |
| 21–30 | — | 116ms |
| 31–40 | — | 127ms |

and **122.7 DOM nodes per card added.**

**Where they went.** One deck-builder card was 113 nodes inside `.dc-card`, and
the profiler now prints the breakdown (`one card:` in its output). Sixty-one of
them drew nothing:

- **45 were the card's BACK** — 34 of those the block field's `<i>`s. A grid
  card cannot be turned over. The deck builder's View button builds its own card
  for the viewer.
- **16 were the slab** — four edge planes and twelve corner walls, which are the
  stock's thickness and read only when the card is tilted or spun. Each corner
  wall also carries an inline `filter: brightness()`, which is a compositing
  layer of its own.

So `animate: false` now means **still**, and a still card is not built with a
back, a slab or a travelling foil. `animation-play-state: paused` was the wrong
fix: it stops the motion and keeps the compositing, and compositing is the half
a phone feels.

> **THIS IS NOT "a card is the same card at every size" BEING BROKEN.** That
> rule is about the card's FACE: nothing on it hides or rearranges, at any
> width, in either layout — and none of that changed. What is dropped is a
> second face nobody can turn to and the geometry of an edge nobody can see.

Two more, both about the work not escaping its own box:

- **`contain: layout paint style` on `.dkcard`**, and `layout style` on
  `.dkgrid`. Inserting a card at its sorted position moves every card after it;
  contained, that invalidation stops at the grid instead of walking out into the
  pane, the two-column panes grid and the page.
- **`content-visibility: auto` on `.dkcard`**, with `contain-intrinsic-size`. A
  card scrolled out of view is not laid out, styled or painted at all — on a
  phone, ninety cards across two panes is most of a metre of page nobody is
  looking at.
- The **"Art not mined yet" panel is built on the image's `error`**, not up
  front. Four nodes on every card on the site to say something true of almost
  none of them.
- The **summary is rebuilt a frame later and coalesced**, so ten quick taps
  rebuild it once and none of them wait for it.

**After, same preset, 50 cards added:**

| cards | script | on-screen |
| --- | --- | --- |
| 1–10 | 3ms | 34ms |
| 11–20 | 3ms | 34ms |
| 21–30 | 3ms | 44ms |
| 31–40 | 2ms | 44ms |
| 41–50 | 3ms | 42ms |

**48.0 nodes per card added**, heap 1.7 → 2.0MB, and the **idle frame is 16.7ms
at every deck size** — a flat 60fps whether the deck holds one card or fifty.

**Two honest notes on the targets.**

*Flat:* script is flat at 3ms from card 1 to card 50, and idle frame cost does
not move at all. `on-screen` steps once, by about ten milliseconds, around card
twenty — one extra frame as the deck pane passes a screen in height — and is
then flat to fifty. It is bounded, not cumulative.

*~30 nodes per card:* **not reached, and it should not be chased.** A still card
is 39 nodes inside `.dc-card` and 46 in its wrapper, and the profiler's
breakdown shows all 39 are the printed face — the art, the name, the level, the
type line, the flavour, the two stat plates, the footer. Getting to 30 means
taking printed content off a card in a grid, which is the one thing
"a card is the same card at every size" forbids. 46 is the floor with the rule
intact.

**A measurement trap worth inheriting.** The harness's own wait predicate was
`querySelectorAll(".pane--deck .dkcard")`, re-run on every poll and O(the whole
document) — so as the deck filled, the PROFILER got slower and reported it as
the page getting slower. It showed as a 37→67ms "regression" that was entirely
that line. The headline is now timed inside the page, click to painted frame,
with the driver's round trips excluded.

### 30e. Save became authoritative, and a dev deck in one tap

**Save now writes the deck; nothing else does.** The builder holds a working
copy in memory, and `js/decks.js` does not move until the button is pressed —
so "Unsaved" means the edit exists only in that tab, which is what the word is
for. The rules are in CLAUDE.md; the parts worth knowing here:

- **A draft is crash protection and is never the deck.** The working copy is
  mirrored to `daglings.decks.draft.v1:` on every change and **offered back** on
  reopen rather than applied — silently restoring would show a deck that differs
  from the saved one with nothing to say why, and the reader may have abandoned
  it on purpose. `commitDeck` clears it.
- **Leaving is three answers, so it is two prompts.** Save / discard / stay.
  `confirm()` has two buttons and collapsing "discard" into "cancel" is how
  somebody loses work by pressing the thing that looked like no.
- **No `beforeunload`.** The draft already covers a closed tab, so the dialog
  would warn about a risk that no longer exists — and it blocks every
  navigation, which is how it was found: it hung the click checks on a protocol
  timeout that said nothing about what had asked.
- **`commitDeck` is one call, not a rename plus fifty adds.** A save is one
  event, and a half-applied one is a deck nobody asked for.

**Two bugs the checks found on the way.** `button()` only attached its click
listener when the button did not start disabled — which was doing nothing the
platform was not already doing, and broke the moment Save started disabled and
was enabled in place: pressable and inert. And the Save indicator lives in the
bar, which the patched tap path deliberately does not rebuild, so it only
updated when something else forced a full render — the same class of bug as a
stale count. `syncSave()` is told, exactly as the counts are.

**`js/dev-deck.js`** is sixty holdings and a saved, active fifty-card deck in
one call, gated at every call site on `isDevServer()` (`/__assets.json`, which
only `tools/serve.py` answers). It is offered as a **Dev deck** button in the
builder — placed ABOVE the connected check, because a cold browser is the state
you want it from — and as **Use a dev deck** on the Story ladder's blocked
notice, on both the no-wallet and no-deck states. The campaign refuses to deal
without a legal deck, and that made looking at the ladder a five-minute errand.

**The click checks now answer dialogs.** `newPage` dismisses any native dialog
and records it on `page.__dialogs`; flows that want a yes set `window.confirm`
in the page. An unanswered `confirm()` does not fail a check — it HANGS it, and
the run dies on a protocol timeout that names nothing.

### 30f. What was NOT done, and why

- **The bar, the pagers and the sort controls are still rebuilt** on a full
  render, which is where most of the remaining +98 listeners come from. They are
  a few dozen buttons on nodes that are genuinely dropped and genuinely
  collectable, and caching them would buy very little for real added complexity.
- **`destroyTilt` has no caller yet.** The deck builder has no tilts at all now,
  so there is nothing there to tear down. It exists for Daglabs, the lore page
  and the battle board, which still call `tilted()` per card — the self-sweeping
  Set already keeps those bounded, and `destroyTilt` is the deterministic option
  if one of them ever needs it.

### 30g. ONE REPORTED BUG THAT WAS NEVER REPRODUCED

**Reported:** the deck count stuck at `51/50` after removing a card, correcting
itself only when something else forced a re-render (renaming the deck did it).

**It could not be reproduced**, and the paths were driven deliberately rather
than assumed: remove from the deck pane, remove from the collection pane, add
past fifty and come back, and remove while grouped by type — which takes the
fallback path. All four update the count, the sticky count and the
`is-ok`/`is-bad` flip immediately. `scripts/clicks/deck-builder.mjs` now carries
that as a permanent check **at 51 cards**, the size it was seen at.

**The leading explanation is the service worker, not the code.** It claims but
deliberately does not `skipWaiting`, so a new version takes over only once every
tab of the site is closed — a tab left open from before a deploy runs the old
JS, which is indistinguishable from a fix that did not work. The report arrived
during a run of deploys where `deck-build.js` changed three times.

> **If it comes back: get the `sw.js` VERSION the page is actually running
> (`caches.keys()` in the console) before touching anything.** If it is behind
> the repo, that is the whole answer. If it is current, the check above is the
> place to add the sequence that did it, and the count is patched in `patch()`
> in `js/deck-build.js` — the same place the sticky count and the summary are.

---


## 31. Story Mode

Built on `story-mode`, **merged into `main` and the branch deleted** (§16). It
was deliberately kept one `sw.js` version ahead of `main` all the way through,
so that merging it down could not land a campaign with no cache change behind
it; `main` is at **`v26`** because of that. Its preview URL is gone with the
branch, so the `story-mode.daglings.pages.dev` links below are dead.

Ten duelists, a ladder, a cutscene player, and a card for a first win. The copy
is `docs/DAGLINGS_CAMPAIGN_DIALOGUE.md` and the register is
`docs/DAGLINGS_CAMPAIGN_CAST.md`; both are generated into `data/campaign.json`
by `scripts/build-campaign.mjs`, with a drift check in `npm test`. **No prose
was written for this feature.** Every line on screen came out of a doc.

### 31a. Determinism first: the search is capped in WORK, not in time

This had to come before anything else, and it is the piece most worth
understanding, because it is invisible and it was wrong.

Ultra used to stop searching at a **150ms wall clock**. That is the ordinary way
to bound a search and it is exactly wrong for this one: it makes the AI's move a
function of the machine. The same position and the same seed on a slower phone
searches less and can choose differently — so **a match played on a phone would
not have replayed on the server that has to validate it**, and nothing would
have said so.

It is now a **count of evaluated states** (`STATE_BUDGET` in `js/ai-search.js`),
which is the same number everywhere. Sized from measurement, not taste — with
the cap lifted, over 40 games each on this machine:

| tier | states p50 | p99 | max | ms p50 | p99 |
| --- | --- | --- | --- | --- | --- |
| Hard | 7 | 44 | 65 | 3.2 | 21 |
| Ultra | 52 | 324 | 484 | 18.3 | 145 |

A state costs about **0.4ms** here, almost all of it `structuredClone` inside
`dispatch`. **`STATE_BUDGET` is 400**, a shade under 170ms at the very top. A
mid phone runs this kind of work 3–5× slower, putting the *median* Ultra
decision at 55–90ms there — inside the 150ms the brief asked for — and leaving
the cap doing what a cap is for, bounding the tail. It bites on well under 1% of
positions and never on Hard.

**Read the Ultra row again: p99 was already 145ms on a desktop.** The old clock
was cutting the search short constantly on a phone, silently, and Ultra played
measurably worse there.

**It cost nothing.** 200 games against Medium, sides swapped, after the change:
**Hard 67.5%** (was 66.4%), **Ultra 71.0%** (was 70.5%), no illegal actions.

`js/match-log.js` is the other half: every duel records
`{ v, seed, names, decks, ai: {player, tier}, actions[] }`, which is everything
needed to play it again from nothing. `replay()` re-dispatches it; `replayWithAI()`
**re-asks the AI at every one of its own moves** and fails if it answers
differently. That second one is the check that matters — a replay that only
re-dispatches proves the *engine* is a function of its inputs and says nothing
about the half that searches. Both run in `npm test` across all four tiers, plus
a JSON round-trip, because a log that only replays while the original objects
are in memory will fail on the server for reasons nobody can reproduce locally.

### 31b. Where it lives: under Battle, not beside it

**The nav still has one Battle entry.** `battle.html` carries a mode switch —
**Quick Duel** and **Story** — and the ladder, the cutscenes and the reward all
render inside that page. The last mode chosen is remembered
(`daglings.battle.mode`).

Two pieces of state, and they are not the same thing: `mode` is what the switch
is set to, `campaign` is the duelist of the game in progress. **The board shows
whenever `campaign` is set, whatever the mode** — the ladder is where Story Mode
*sits*; a duel is something it *does*. Leaving mid-duel is a button, not the
switch, because it is a decision rather than a slip.

`story.html` is kept as a **redirect** to `battle.html?mode=story`, the same
arrangement `roster.html` has with Daglabs and for the same reason: `/story` is
an obvious URL to link to, and there is no build step to make a 301 with.
`battle.html?duelist=<id>` starts that duel directly.

**Story Mode is loaded on demand.** `js/campaign.js`, `js/story.js` and
`js/campaign-triggers.js` are dynamic imports (`ensureStory()`), not static
ones. Imported statically they cost enough boot time to push the board's first
render past the point `scripts/clicks/battle-sheets.mjs` was looking for it —
which is the measurable version of "the page felt slower". **Someone who opened
this tab for a quick duel should not wait for the campaign.**

### 31c. The portraits, and the one rule about them

Ten PNGs in `assets/NpcDuelests/`, cut to WebP at 360w and 720w by
`scripts/cut-portraits.mjs`, now part of `npm run assets` and `assets:check`.

**Eight arrived with real alpha and two did not** — Marrow Vey and Odile Rask
came back as three-channel images with the transparency checkerboard flattened
in as ordinary pixels. So the script *asks each file which it is*
(`hasBakedBackdrop`) rather than assuming, because assuming either way mangles
half the cast. The flood-cut is lifted into `scripts/lib/cut-backdrop.mjs`; the
three existing cuts (pack, deck, card backs) are **left alone** — they are
shipped and tuned to their own renders, and rewriting three working cuts to
prove a point is a way to break three working cuts.

**One thing that file does which the older three do not:** a second pass for
**enclosed pockets**. Odile holds a card away from her body and the gap between
her arm and her chest came out as a square of checkerboard in the middle of the
portrait — a border flood cannot reach it, and the largest-component pass cannot
drop it either, because those pixels *are* adjacent to the figure. It is cut by
its signature: a pocket is only removed when it carries **both** of the two
tones the checkerboard alternates between, sampled from that image's own border.
A white shirt has one tone and survives. That test is doing real work — Odile's
shirt is white and is still there.

**THE SITE COMPOSITES THE BACKGROUND, NOT THE IMAGE.** Halloran's red glow,
Seraphine's gold halo and everyone else's blue void are CSS on the slot
(`css/story.css`), so the file is a cut-out figure and nothing else. That is
what lets one portrait serve the ladder tile, the cutscene and the battle HUD
without three versions of it.

The 360w set is precached (~450KB, read from `campaign.json` rather than listed,
like the card backs). **The 720w cutscene portraits are not** — another 1.4MB,
left to the runtime cache exactly as card art is. Precaching them would make
Story Mode cost more to install than every creature on the roster.

### 31d. The decks are placeholders and the data says so

Every duelist's deck carries `"placeholder": true`. **What is real is the
shape** — 50 cards (RULES §7), their own species, a curve you can play out of,
one marked signature. **What is not real is the list**; nobody has designed
these. `deck.cards` is a plain array of the specs `newGame` takes, so swapping
in a designed decklist is a data edit and touches no code.

The cast doc describes decks the way a person does — "the Wattson line",
"Bedrock-type walls", "double-team heavy" — so `build-campaign.mjs` carries three
small tables (`LINES`, `ROLES`, `STYLE`) where that prose is resolved,
deliberately, somewhere it can be read and argued with. **Anything the doc names
as a species is not guessed**: it is matched against the roster and the build
*fails* if it does not resolve, so a renamed creature breaks loudly instead of
quietly dropping out of somebody's deck.

Two decisions worth knowing:

- **Brother Tam plays Root *and* Ground.** Root is three species on this roster,
  none reaching past level 7, so a pure Root deck cannot put a single card above
  level 9 on the board and Tam would be the one rung that cannot fight back.
  Ground is what Root beats (RULES §4), so walls to stall behind while the drain
  works is the natural second colour rather than an arbitrary one.
- **Wren plays Coolant only**, even though her signature Forgekin is Heat. Her
  theme is "walls that never move, one hammer" — *one*. Letting Heat into the
  filler pool gave her twenty Heat cards and turned the last duel on the ladder
  into generic aggro.

**The fill is round-robin, not random.** A uniform draw gave Brother Tam
fourteen Bramblets and thirteen cards above level 8: a small pool sampled fifty
times clumps badly, and a deck that is a quarter one creature is an accident
rather than a theme.

**A finding worth inheriting: the AI mostly plays cheap cards, and that is the
engine, not these decks.** Blocks accrue at 2 a turn and every tier spends them
as soon as it has a legal play, so the bank rarely reaches ten. Measured on the
site's *own* generated deck, Hard against Hard over six games: 111 cards played,
**median level 2, p90 level 6**. `scripts/campaign-decks.test.mjs` therefore
asserts the top end as *composition* (deterministic) and only asserts mid-curve
play in a game — asserting the top end got *played* would be measuring the AI's
spending habits under the name of deck quality. **A real decklist should revisit
the whole economy.**

### 31e. The dialogue triggers, and the check that they can ever fire

`js/campaign-triggers.js` decides which `during` lines a moment earned. It is a
**pure function in its own file** so it can be tested without a browser; it lived
inside `battle-page.js` first, where it could only have been tested by playing a
duel by hand.

**It reads the state, never the log.** The engine's log is prose written for a
person, and matching on it would mean that rewording "Rival attacks directly"
silently costs a line of dialogue nobody would notice missing. Every trigger is
a comparison of the state before an action with the state after it.

`scripts/campaign-triggers.test.mjs` checks the thing no other suite can see:
**a line written for `play:carapex` in a deck with no Carapex is a line nobody
will ever hear, and nothing about the data is wrong.** The deck is legal, the
trigger is spelt right, the scene parses, every other check is green. So it asks
each duelist's fifty cards whether the moment is *possible*, and separately
drives every branch of `triggersFor` with hand-built states.

**The first version of that test played eight duels per duelist and asserted
every line fired in one of them. It was slow and it was wrong** — `low-life`
only fires if the duelist nearly loses, and a signature card is one copy in
fifty on purpose. It reported as broken lines that were merely *rare*, and would
have reported different ones on a different day. **Rarity is a design decision;
impossibility is a bug.** All 50 written lines are reachable; a single duel fires
1–4 of a given duelist's own lines, which is the right feel for "each line at
most once per duel".

### 31f. What is checked by a click

Two gating flows, both in `npm test`:

- **`story-ladder.mjs`** — the switch offers both modes, the opening plays *the
  first time Story is opened* (not on page load, which would ambush someone who
  came for a quick duel), the ladder shows ten with only the first open and the
  tenth a silhouette that does not carry Wren's name, the intro plays with a
  named speaker and a portrait, the player's own line is a **choice button**, and
  answering it deals a duel **against them** — their name on the HUD, their
  portrait, their tier in the panel, and **no difficulty picker**, because in a
  campaign duel the tier is theirs and offering the control would be offering
  one that does nothing.
- **`story-reward.mjs`** — the win scene, the ladder updating *before* the scene
  is read out, "Take one." with five face-down cards, the flip, **the card really
  arriving in the wallet tagged `source: "campaign:pell"`**, a rematch paying
  nothing, and Pell's three lore entries unlocking while Marrow Vey's stay shut.

`story-reward` calls `finishDuel` directly rather than playing a duel out. That
is stated in its header along with what it leaves uncovered — one line in
`battle-page.js` — because a check that quietly tests less than it claims is
worse than no check. Playing it out would take minutes and turn on whether the
AI happened to lose, which is not what is being tested.

**Three bugs this pass caught, all the same bug:** `[hidden]` loses to a class
selector that sets `display`. The duel board sat *under* the ladder fully
interactive, an empty choice button sat under every line of speech, and "Take
it" showed before anything was picked. `css/story.css` now states it explicitly
at the top, scoped to the panes that switch.

### 31g. Replay intro, and the seen flag is per wallet

**Replay intro** sits in the ladder's header and is **not dev-only and not
hidden once the opening has been seen** — it is a piece of the story, people
will want it again, and a cutscene you can only ever see once is one most people
watch while they are still working out what the tab is. It plays the scene and
**touches no progress**: `markSeen` is not called, because un-seeing it would
make the opening ambush them on the next visit.

**The seen flag is per wallet**, and now asserted rather than assumed.
`hasSeen(id, address)` reads `readProgress(address).seen`, keyed by address like
everything else in `js/campaign.js` — so a second wallet on the same browser
gets the opening, and does not inherit the first one's ladder. The check in
`scripts/clicks/story-ladder.mjs` asks both a connected address and a fabricated
one and requires them to disagree.

### 31h. Known limits

- **Progress is in `localStorage` and is editable.** See the campaign server
  contract above. This is the biggest open item in the feature.
- **No audio exists**, so no play button appears on any lore entry. The unlock
  seam is visible from the other side: a locked entry says *who opens it*.
  Unlocked entries with no recording get no control, because a control that does
  nothing is worse than no control — the rule `js/lore.js` already followed.
- **The two docs disagree in one place** and the build prints it rather than
  picking silently: the dialogue doc gives Wren `opening` as an unlock, which is
  not a lore block; the cast doc's UNLOCK MAP gives `discovery`, which is. The
  cast doc wins (`UNLOCK_OVERRIDES`).
- **Signature lines are rare by design.** One gold Overvolt in fifty cards, at
  level 15, will not turn up most duels. That is the card being special, not the
  line being broken.
- **Two portrait files were renamed** to match the paths the dialogue doc gives:
  `SeraphineOkoro.png` → `CrescendoMiner_SeraphineOkoro.png`, and a UUID-named
  file → `Archivist_KestrelDuane.png`.


---

## 32. The retention and compliance pass

`docs/AUDIT_2026-09.md` is the record and this section does not repeat it. What is
here is the part a person maintaining the code needs: what changed, what is now
load-bearing, and what will break if it is undone.

The work was a scored audit of the site against
`docs/RESEARCH_TCG_RETENTION.md` — 22 recommendations and a "things not to do"
list — run three times with a build in between. Fourteen recommendations moved;
every one that was in scope reached 3 of 3; eight are deferred with reasons.

### The three things the site was doing that it should not have been

None of these was a bug. All three were reasonable decisions that the research
names as harmful, which is why scoring against a document found them and reading
the code had not.

**1. The pack reveal telegraphed rarity three ways, and had no flip at all.**

`seatNext()` built the card **face-up**, so the finish was on screen from the
moment it came off the deck — the "reveal" was an already-revealed card moving
sideways. On top of that the glow beat added `is-${best}` to the bloom and played
`sound.bloom(best)` *before any card was seen*, and the anticipation hold fired
only for rare cards: 0ms for a blue, 520ms for a holo, 900ms for a red or better.
So the **pause** said what was coming, and a player who has opened a dozen packs
reads that instantly.

The old comment defended the coloured bloom as honesty — it "told the truth" about
what was inside so a player could learn to trust it. That reasoning is exactly
backwards: a pre-reveal signal players learn to trust is a pre-reveal signal that
*works*. It is the colour-coded rarity tell Larche et al. (2021) used to measure
higher arousal and urge to continue.

Now: cards are seated `dc-card--flipped`, there is one identical 420ms wind-up
with no reference to `card.finish` anywhere between the click and the flip landing,
and sound, haptics and the settle hold all escalate **after** the card is face-up.
`this.best` was deleted from the class rather than merely unused — the cheapest way
to keep a pre-reveal beat honest is to give it nothing to be dishonest with.

**2. The burn was framed as supply.** "Gone from the supply for good" and "a burn
is the only subtraction Kaspa knows" — both true, both one step from deflation and
two from a reason to expect a price to rise.

**3. Story Mode gated the first match behind a wallet**, which is the last line of
the research's not-to-do list. Quick Duel had always dealt a generated deck to a
wallet-less player; it just called it "a generated deck", which sounds like a
placeholder.

### Nine new modules

| file | what it owns |
| --- | --- |
| `js/odds.js` | the published pack odds, derived from `js/roll.js` and the roster's bands. **Types no rate.** |
| `js/titles.js` | catalogue completion. Titles are *derived*, so there is no code path from completion to `mint()` |
| `js/loaner.js` | the Field Guide — the loaner deck's name, labels, and how far it reaches |
| `js/agegate.js` | the 18+ gate, on the shop and trading only |
| `js/responsible.js` | spend cap, purchase statement, self-exclusion, pack cool-down |
| `js/share.js` | pull and binder images, drawn on a canvas |
| `js/journal.js` + `js/journal-panel.js` | the Field Journal streak, and its view |
| `js/decklists.js` + `js/deck-lists-pane.js` | published decklists and the "you own X/50" overlay |
| `js/notes.js` | per-owner nicknames and field notes |
| `scripts/make-og.mjs` | 36 social preview images. New step in `npm run assets` |

### Six rules that now fail the build

The pattern throughout: a rule that was true and had nothing keeping it true gets a
**derivation or a scanner**, not a comment. Each was verified by breaking it.

| rule | where | what breaking it looks like |
| --- | --- | --- |
| the published odds describe the engine | `scripts/odds.test.mjs` 1–5 | widened the holo branch ×1.6 → "published 0.940000, engine rolled 0.909865" |
| no page writes a pull rate in prose | `odds.test.mjs` 6 | **caught a live bug** — see below |
| the burn is never framed as supply or value | `odds.test.mjs` 6b | put the old wording back → "index.html:329 [supply framing]" |
| completion mints nothing | `scripts/titles.test.mjs` | asserts the module's whole exported surface |
| a share image cannot carry a price | `scripts/share.test.mjs` | imports, strings, call-site keys and captions |
| a streak cannot be bought | `scripts/journal.test.mjs` | asserts no export matches buy/repair/wager |

**MOVING A CONSTANT DOES NOT FAIL THE ODDS TEST, AND THAT IS CORRECT.** Setting
`PULL_RATES.holo` to 1/15 leaves every check green, because `odds.js` reads the
same constant `rollFinish` does — the published figure moves with it and there is
nothing to drift. A test that failed there would be testing that nobody ever
retunes the game. What fails is a change to the *shape* of the roll: a pity rule, a
guarantee, a reordered branch.

### The live bug the rate scanner found

`js/daglabs.js` carried `holo: "…Roughly one in twenty."` as prose. It was the only
pull rate written out anywhere on the site, nothing kept it true, and its sibling
was **already wrong**: the purple note said "No species band reaches 16 yet, so
purple is unpullable" months after Forgekin and Overvolt shipped at band 10–16.
`rules.html` had the same hostage ("only two species reach 16").

All three derive now. §16 open item 5 is closed.

### Three things that are load-bearing and look optional

- **`js/share.js` and `scripts/make-og.mjs` import nothing that knows a price.**
  Not by care — by construction, and `share.test.mjs` asserts the import lists, the
  strings, the call-site keys and the captions separately. A share image is the one
  artefact this site produces that *leaves* it and keeps existing.
- **`js/titles.js` imports nothing at all.** Completion titles are a pure function
  of what `js/discovery.js` says the wallet has held. There is no award step and no
  claim endpoint, which is what keeps Daglabs clear of the one collection mechanic
  with a written prohibition against it (Japan's CAA, kompu gacha, 2012). The rule
  is in `CLAUDE.md`.
- **`js/responsible.js` raises a spend cap only after 24 hours** and has no
  `cancelExclusion()`. A limit you can lift the moment it binds has never bound, and
  a self-exclusion with an undo button is a cooling-off period with the door left
  open.

### Four bugs found by driving the new code

All four are the same shape — something that fails silently rather than loudly.

1. **"Reveal all" pressed mid-flight did nothing**, because it bailed on `busy`.
   Mid-flight is the *normal* case: a card takes about two seconds from click to
   landing and that is exactly when somebody decides they have seen enough. It
   queues now.
2. **`navigator.share` hangs** without a settled sheet, and
   `navigator.userActivation.isActive` is **not** a sufficient guard because
   transient activation *expires* — a check written after the fact reads false for a
   call that was activated when it was made. Both it and `clipboard.write` are raced
   against timeouts. Left alone, the share button reads "Drawing…" for ever.
3. **A pending cap *removal* never landed**, because the landing was keyed on the
   pending amount and a removal's amount is `null`. "Remove my cap" looked like it
   worked and did nothing.
4. **The cap confirmation never appeared**, because the handler wrote to a node and
   then called `paint()`, which rebuilds the panel. That is the exact trap the
   `buyState` note at the top of `js/shop-page.js` documents. **It has now bitten
   twice.**

### And one coverage regression, caught

`scripts/check-mobile.mjs` was auditing the **18+ gate** instead of the shop and
trading, and reporting both clean — silently dropping mobile coverage from the two
pages with the most controls on them. It answers the gate before the loop now.

### What is deliberately not built

`docs/AUDIT_2026-09.md` has the full deferred list with reasons. The three worth
knowing here:

- **The Daily Sighting** is designed only (`docs/DESIGN_DAILY_SIGHTING.md`), per
  the brief. Its integrity is "one per wallet per day", which localStorage cannot
  promise. One finding from writing it is worth carrying into any pack work: because
  a Sighting rolls **one known species**, its level distribution is that species'
  band — so on most days a gold is not unlikely, it is *impossible*, and the panel
  can say so. No pack screen can ever honestly say that.
- **A pity/duplicate rule** (rec 10) needs a decision, not an implementation, and it
  changes what the odds panel must disclose. `odds.test.mjs` check 4 asserts the
  foilless-pack figure, so it will go red the day a guarantee lands — which is
  correct.
- **Per-card `og:image` meta tags.** The 36 images exist in `assets/og/`, but an OG
  tag is static and a per-card preview needs a per-card URL. The two honest routes —
  35 generated `card/<id>.html` redirects, or an edge function — are written up in
  `scripts/make-og.mjs`.

### Before a real payment goes in

`docs/AUDIT_2026-09.md` ends with a **"regulatory must-do before paid packs go
live"** checklist. The short version: the 18+ gate is **self-declared and says so on
itself**, which Brazil's ECA Digital explicitly does not accept; the spend cap and
self-exclusion are localStorage and must move server-side; and the closest precedent
this project has is the ESRB's **AO 18+** rating for Gods Unchained. None of it is
client work and none of it blocks the current deploy, because the payment is a stub
and the shop says so.

---

## 33. Cutscene staging — creatures on stage, faces that react, the opening rebuilt

Built on `campaign-cutscenes`. `docs/AUDIT_CUTSCENES.md` is the record — inventory,
the before/after audit at 390 and 1440, the cue vocabulary, the asset slots and the
ranked art asks with paste-ready prompts. This section is what a maintainer needs.

### 33a. Two files, two jobs

- **`js/scene-cues.js` decides; `js/cutscene.js` draws.** The cue module is pure (no
  DOM, no fetch) so every rule is tested in node by `scripts/scene-cues.test.mjs`.
  The player never reads the words of a line; if you find yourself adding a regex
  to `cutscene.js`, it belongs in `scene-cues.js`.
- **Explicit cue wins key by key; everything else is derived.** A line may carry
  `cue: {…}` in `data/campaign.json`. Absent, staging comes from data that already
  exists: speaker order (sides), scene kind (expressions), species and duelist names
  in the line (creatures, mentions), and the caption scenes' bracketed stage
  directions (block, crack, silhouette, widen, black, title, push). The vocabulary is
  `CUE_KEYS`; the test fails on a key or value outside it, so a typo in the dialogue
  doc cannot be silently inert. **The defaults re-derive when the dialogue is
  rewritten** — that is the point of deriving them, and why the test checks rules on
  synthetic lines rather than pinning today's words.
- **`playSceneFor(kind, id, { lines })` in `js/story.js` is the one place a scene's
  options are built.** The ladder, the end of a duel, Replay intro and the audit
  driver all go through it. Pass `lines` to choose a rematch or loss pool and still
  get the staging.

### 33b. The art pipeline, and why it is its own script

`scripts/cut-scene-cutouts.mjs` (in `npm run assets` and `assets:check`, and
mirrored in `tools/serve.py`'s stale banner) writes `assets/scene/**` and
`data/scene.json`. It is **separate from the card-compositing branch's
`composite-cards.mjs` on purpose**: both read `assets/Daglings_NoBackground/`, and
neither may write the other's output.

- **Cutouts are trimmed to their silhouette** (alpha > 24, 1% pad) so a creature
  stands on the floor; each source places its figure differently in its 3:4 frame.
  Expressions are **not** trimmed — they must register on the neutral portrait.
- **Nothing lists species.** The manifest is globbed from the folders; every URL
  carries a `?v=` content hash, so the runtime cache can never serve stale art.
  `data/scene.json` is **shell** (precached) — adding art is PNG, `npm run assets`,
  and a `VERSION` bump.
- **Deleted sources are swept** — the output folder is always exactly the manifest.
- ~7MB of WebP, none precached. The 800-tall cutouts are only fetched on a screen
  that needs them.

### 33c. Rules that are load-bearing

- **Nothing waits on art.** The manifest fetch races a 600ms timer; a creature with no
  cutout is its **card**; an expression with no file is a brightness/tilt fake (none
  for `ready` — the face stays neutral); a pose falls back to the cutout; a still to
  the chain, black or the void.
- **A held beat never holds the reader.** `holding` is checked by `next()` exactly as
  `typing` is: a tap during a pause shows the whole line. The click flows advance at
  220–320ms and depend on it.
- **One handler, no stopPropagation** — unchanged, and the same rule as the battle
  board.
- **Position, pose and breath are three nested elements** (`.dg-cut__portrait` >
  `.dg-cut__pose` > `.dg-cut__breath`). One element would have its transforms
  overwrite each other (§5).
- **A concealed duelist is never shown by a mention.** `duelistIndex` skips
  `hidden: true`, and the test asserts it.
- **"The First" is derived**: the first species the opening names. The
  ladder-complete scene puts it on stage alone; a rewrite of the opening moves both.
- **Reduced motion keeps the content.** No slide, breathe, lean, shake, rise, flicker,
  flash, push or held beat — and every creature, silhouette and title still appears.
  `story-staging.mjs` asserts both halves.
- **`js/dag-flow.js` gained two opt-in dials** (`maxWidth`, `speedScale`, plus setters
  on the handle). Omitted — as on the home page — the chain is byte-for-byte the old
  behaviour.

### 33d. Sound

Four hooks in `js/sound.js` — `sceneAdvance`, `sceneReveal`, `blockCrack`,
`sceneHit` — synth by default, each overridable by `assets/sfx/<name>` per the usual
convention (`SCENE_SAMPLE_NAMES`, preloaded when a scene opens). Until a file exists,
each scene probes three extensions per name and 404s; the click harness already
excludes `/assets/sfx/` for exactly that reason.

### 33e. What is checked

- `scripts/scene-cues.test.mjs` (in `npm test`): naming (plurals, possessives,
  longest-first), the caption directions, sides, expressions, reveal, explicit-cue
  override, hidden-duelist mentions, poses, the vocabulary guard, every real scene
  staging, and every manifest file existing with a hash.
- `scripts/clicks/story-staging.mjs` (gating): the opening's block goes wrong, cracks,
  a silhouette rises and is lit **as a cutout**; an intro's signature stands as a
  cutout, and one with no cutout stands as its **card** (both picked from the
  manifest, not by name); twins take two sides and the portrait visibly moves; the
  player's line takes the right; a win scene's face is drawn differently from
  neutral; a tap during a hold shows the line; reduced motion keeps everything on
  stage. **Verified against a real break** — forcing every creature to its card
  fails six assertions.

### 33f. Open

- The art asks in `docs/AUDIT_CUTSCENES.md` §6, ranked. Every slot is wired.
- The twins cross the stage on every change of voice; if it tires, `side` cues pin it.
- No sample files yet for the four scene sounds.

---

## 34. Card art is composited from cutouts

_Moved here from `docs/SESSION_HANDOFF.md` §6, where the `card-compositing` branch first wrote it; the numbered sections live in this file._

**The cutouts are the source of truth now.** Adding a species's art is: drop
`<id>_blue.png` (and `<id>_red.png` if there is a red render) into
`assets/Daglings_NoBackground/`, run `npm run assets`, commit. Nothing else.
The full rule set is in CLAUDE.md under "Card art is COMPOSITED"; this is the
working behind it.

#### What the run does

`scripts/composite-cards.mjs` is the first step of `npm run assets` (and of
`assets:check` / `assets:force`), so `make-square` and `make-thumbs` build the
`sq/` crops, thumbs and manifest hashes from the composites. Per species with a
cutout it writes three files to the paths `js/card.js` already reads — full-art
blue (1086×1448), windowed blue (`square/`, 1254×1254 — each master's native
size) and full-art red. Species with no cutout are not touched.

At the time of writing: **34 of 35 composited, 23 of them auto-red, 1 still
on old art (Gravern, no cutout yet).** The run prints this at the end and
writes it to `assets/daglings/composites.json`.

#### Placement — as the generator framed it, then an eye (27 Sep)

The math is `scripts/lib/placement.mjs`, a pure module that **both** the
compositor and the dev tool import, so the live preview cannot drift from the
art that gets written. Its header has the full rule.

**The rule: keep the generator's framing.** Nothing is measured to decide the
full art, and nothing is refitted.

- **Full art (blue, holo, red).** The whole cutout canvas goes onto the 3:4
  background **edge to edge**: uniform scale to the binding axis, no trim.
  A 3:4 canvas fills the frame exactly. A squarer canvas (Carapip 1232×1277,
  Gigabyte 1201×1309, Coaxolotl 1132×1390) is width-fitted and sits in the
  middle.
- **Windowed.** On the 4:4 window master, the creature's **trimmed body**
  (every pixel at or over `ALPHA_MIN`, spray included, so nothing at all
  crosses) is scaled, aspect kept, to the **height of the window the card
  shows**. Its top touches the window's top edge and its bottom touches the
  bottom edge, so nothing sits under the text box. It is centred left-right
  with equal gaps. "The window the card shows" is `WINDOW_BAND` (y
  0.0389–0.9524 of the square), **derived from `css/card.css`**: the inner
  window is 98.06 × 89.58cqw and the art is `cover` at `object-position 50%
  45%`. Change the window there and recompute the band.
- **No centroid, no safe area, no edge fade.** A cut side that lands inside
  the frame is **warned about** by the compositor, not faded.
  `"art_feather": true` fades it for that species.
- **`"art_fit": "mass"`** puts one species back on the older machinery
  (`fitMass()`): mass box to 75% width inside a safe area, centre of mass
  centred, cut sides shifted up to 6% and faded. Nothing uses it today.

**Why this replaced the one-size fit.** Windowed cards were off-centre in both
directions: Pinchill and Rublet right, Ruckus left. The card was not the cause.
The window is 98.9 × 90cqw and fills its width, so `object-fit: cover` crops
only vertically, and `crop_y` never touches `square/` art. The cause was the
composites themselves. Every species with a cut side was pushed up to 6% of
the frame **toward** its cut (`CUT_SHIFT_MAX`) and still feathered, and its
centre of mass was taken with the stump excluded. Measured off the written
pixels, the visible centroid was +7.0% (Pinchill), +7.2% (Rublet), −7.2%
(Ruckus) and +7.7% (Weldpeck). Only cut species were off, each toward its own
cut. The window rule below (fit the body to the height, centre it) fixes
centring by construction.

Overvolt's "too small, too far back" was the same machinery. Its render is
cut on all four sides, so the fit height-capped it into the safe area and then
faded all four edges. It is now fitted top to bottom like every other species.

**Corrections** are optional, per species, and only where needed. They apply
after the fit. The scale multiplies the size about the frame's centre; the
offset (fractions of the frame, +x right, +y down) moves the result.

| keys | layout | falls back to |
| --- | --- | --- |
| `art_scale`, `art_offset` | full-art blue (and red, unless set) | `1`, `[0, 0]` |
| `window_scale`, `window_offset` | windowed square | `1`, `[0, 0]`, **not** `art_*` |
| `red_scale`, `red_offset` | full-art red, for a `_red` cutout framed differently from the blue | `art_*` |

**The window does not inherit full-art corrections.** It used to fall back
to `art_*`. But the windowed fit (body to the window's height) does not start
from the full-art framing, so a lift that clears the chip zone would push the
body out of the window. `correctionFor()`, the dev tool's normalising and
`tools/serve.py`'s save all default `window_*` to 1 and [0, 0] now. Red still
follows `art_*`: it is the same full-art framing.

Pinchill's `art_scale 0.85` and Kindling's `art_offset [-0.03, 0]`
corrected the old fit and were removed.

**Full-art values set by eye** (27 Sep), judged with the name bar (top 11%)
and chip line (0.70) drawn. They apply to blue and red; the window is
untouched.

| species | set | why |
| --- | --- | --- |
| carapip | `art_scale 1.08`, `art_offset [0, -0.08]` | Squarer canvas: small and low, face on the chip line. Now the face sits at ~0.6. |
| gigabyte | `art_scale 1.02`, `art_offset [0, -0.14]` | Squarer canvas: head and jaw on the chip line, lower right. A bigger scale pushed the tail off the top, so it is mostly lift. |
| dredgmaw | `art_scale 0.94`, `art_offset [0, -0.08]` | The mouth, most of its face, was under the chips. Shrunk a touch so the lift does not throw the rocks on its back off the top. |
| wattson | `art_offset [0, 0.065]` | The bulb touched the canvas top, under the name bar. Moved **down** rather than shrunk: its `_red` cutout is cut at the right, and a scale-down would expose that cut. |
| rublet | `art_offset [0, -0.06]` | Jaw into the chip zone. Small lift; the lower teeth still touch the line. |
| pitchling | `art_offset [0, -0.04]` | Mouth into the chip zone. Small lift. |

**Temporary: `"art_feather": true` on the 12 windowed cards whose render is
cut at a side.** The body is sized by height, so a left or right cut ends
inside the window. Without the flag it shows as a straight line, and the fade
hides it for now. Top and bottom cuts sit exactly on the window's edges and
need nothing. Full art is edge to edge, so the flag changes nothing there.

**Regeneration list — fresh cutout, with margin on every side.** When a new
cutout lands, **take `art_feather` off that species** and run `npm run
assets`. The compositor warns again if the new render still touches a side.

| species | cut at | notes |
| --- | --- | --- |
| carapace | right | |
| carapex | right | |
| terrorbyte | left | |
| pinchill | right | |
| barrelice | right | The fade crosses the dome. |
| huskrit | left, right, top | Legs at both sides, stalk at the top. |
| prismek | left, right, bottom | A pipe running off both sides. |
| weldpeck | right, top, bottom | The post. |
| ruckus | left | |
| kindling | right | |
| overvolt | all four | A full-bleed render, not a cutout. |
| rublet | right | The fade crosses the jaw. |

Under the generator framing the bottom ~20% of most full-art creatures is
under the chip zone (mass boxes end at 0.85–0.97 of the frame). **That is by
design**: the card spec makes the bottom ~30% overlay territory. Only a face
or mouth under the chips gets a value.

**The contact sheet checks the window.** Each composite's trimmed body is
**measured back off its own pixels** and recorded in `composites.json`
(`measured`). The sheet's windowed tab crops each square to `WINDOW_BAND`,
imported from `placement.mjs` so there is one copy. It draws the window's top
and bottom edges in red and the measured body as a dotted box. It **fails**
any card whose body top or bottom is more than 1% off its edge, or reaches
below the bottom edge into the text box, or whose left and right gaps differ
by more than 3%. A failing card gets a red outline and a FAIL line naming it.
34/34 pass. An earlier version of the check was confirmed to fail on a
tampered measurement.

Changing any value marks exactly that species stale. Each composite's record
in the `sources.json` beside it (§36 — this used to be an input key in
`composites.json`, beside an mtime rule; both are gone) holds the hashes of the
cutout, the master and `placement.mjs` (line endings normalised), and a recipe
of the effective correction, layout, auto-red, frame size and `RECIPE`. Bump
`RECIPE` when the compositing code in the script changes. Editing
`placement.mjs` restales everything by itself.

#### The placement tool — `/dev/composites.html`

Every composited species gets three **live canvases** — full-art blue, red,
windowed — drawn in the browser with `placement.mjs` from each cutout's
recorded `source` (size, trimmed box, mass box, cut sides, centre of mass, all
written to `composites.json` by the compositor). A dotted box is the mass
box. In the window, the **red cross** is the body's centre
and the **faint cross** the window's centre; in full art the red cross is the
centre of mass, for reference. The dashed safe area and the cut-edge fade are
drawn only for a species flagged `art_fit: "mass"` (or `art_feather`). An auto-red is drawn from
the blue cutout (placement exact, colours not); the real composite is beside it.

- **Per canvas:** drag to move, ◀▲▼▶ nudges (0.005 of the frame; Shift ×4), a
  scale slider, **Centre horizontally** (zero that layout's x correction), and
  on red/window **Same as full art** (drop the layout's own keys). Arrow keys
  and +/− work on the last canvas touched while its row has focus. Window and
  red follow full art until you change them.
- **Per species:** **Reset to default** (clear every correction) and **Save**.
- **Page:** search, filters (auto-red, cut, has corrections, unsaved…),
  **Auto-centre all (clear x)** — zeroes every x correction *on the page only*
  and filters to the changed rows — and **Save all unsaved**.

**Save** posts to `POST /__placement`, which exists **only in
`tools/serve.py`** (production is static Pages). It accepts `id` plus the six
correction keys and nothing else; the id must be in `data/daglings.json`,
numbers finite, scale 0.3–3, offsets −1–1 (`LIMITS` in the module); it
requires a same-origin `Origin` and `Content-Type: application/json`. It
drops values equal to their default, edits `data/daglings.json` **as text
inside that species's object** (keys go straight after `"id"`, where the file
keeps them), re-parses the result and refuses to write if anything else
changed, then runs `composite-cards.mjs --only <id>`, `make-square`,
`make-thumbs` and `make-og` (a share card prints the blue art, so a new
composite restales that one card). Each skips what is current by content, so
a Save rebuilds exactly that species's derivatives — verified: `art_scale` 1.05
on Scalder rebuilt its full and red composites, its crop, three thumbs, the
manifest and its share card, and nothing else; Save back to default returned
every byte to the committed file. The page then reloads that species's real images.

`--only <id>` rebuilds that species and leaves every other one exactly as it
was — files **and** records — so anything else that is stale stays
reported stale.

Verified by driving it in Edge: nudge + scale + window drag + a keyboard nudge
on Scalder, Save → `data/daglings.json` changed on Scalder's line only, all
three Scalder composites changed, `assets:check` clean; Reset + Save → the file
byte-identical to before and the three composites byte-identical to the
originals.

#### The contact sheet — `/dev/composites-sheet.html`

Every species on one screen in collection order — full-art blue, full-art red
(both cover-cropped to the card's 5:7 face) or windowed (cropped to the card's
art window, with the centring check above), switched by tabs and
`?view=full|red|window` — with the name bar, chip zone and centre line drawn
(toggleable), each linking to its row in the tool. Cache-busted per load, so it
always shows the composites on disk. Same dev-only rules as the tool.

#### Auto-red, and what was chosen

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
(flagged `kept`) — Sapsik and then Weldpeck were each in that state for part
of this branch, until their red cutouts arrived. Detection: a red portrait that exists and that
this script never composited — no `measured.red` for it in the last `composites.json`. So **do
not delete `composites.json`** — without it every auto-red would look hand-made on the next run
and be frozen.

#### The alpha check

Every cutout is read raw (never through `ensureAlpha`, which fabricates an
opaque channel) and must have ≥5% transparent pixels and ≥50% of its border
transparent. A failure is loud, and that file is skipped. All 45 cutouts pass.

#### The preview, and the "before" art

`/dev/composites.html` (the placement tool above) and
`/dev/composites-sheet.html`. Both live in `dev/` so `scripts/check-sw.mjs`
(root pages and `js/` only) does not demand they be precached; neither is in
the nav; and both gate on `/__assets.json`, so in production they print one
line and fetch nothing. The tool's real-composite strip shows the 400px thumbs
(each links to the full PNG) beside the "before" art.

The art each card showed before its first composite is archived once as 540px
WebPs in `assets/daglings/precomposite/` (~4.8MB), never overwritten, never
precached. Delete the folder whenever the comparison stops being useful; the
originals are in git history regardless.

#### The dev server knows too

`tools/serve.py`'s stale list (and so the in-page banner) is the pipeline's
own check since §36 — composites, placement edits and all.

---

## 35. No card loads the full PNG until it is opened

**The rule:** every card's srcset is two WebPs, `thumbs/` at 400px (~40 KB)
and `w800/` at 800px (~100–160 KB), and `sizes` — each slot's measured width —
picks between them. The full PNG (1.4–2.7 MB) is fetched when, and only when,
a card is opened in the showcase. That covers the single large cards too (the
home hero, the record card, the battle play card): `eager` now only means
loading=eager and high priority.

**Why it was needed.** The full PNG sat in every grid card's srcset as a
`1086w` candidate beside the `400w` thumb, several grids passed `sizes` hints
wider than they render (Daglabs: `420px` for a 265px card; the battle board:
`180px` for a 41px card), and the eager cards skipped srcset altogether. Any
slot wider than 400 device pixels — every card over ~133 CSS px on a 3x phone —
took a lossless PNG.

**How.** `buildArt()` in `js/card.js` sets `src` to the 400px WebP and
`srcset` to both WebPs, and parks the full URL on `data-full`.
`openShowcase()` calls `upgradeArt()`, which fetches and DECODES the full PNG
off-screen and swaps it in only then, so the card never blanks mid-flight; on
failure the WebP stays. `sizes` hints are the widths measured at 360–1920px.
`make-thumbs.mjs` writes `w800/` beside `thumbs/` (portraits, squares, and the
one `sq/` crop still requested — Gravern's), and `tools/serve.py`'s stale list
checks both.

**A first cut shipped only the 400px thumb.** It was right on a desktop and
visibly soft on a 3x phone (a 334px card is ~1,000 device pixels); the 800px
size is what fixed that, at a fraction of the PNG.

**Measured** (CDP wire bytes, cache disabled, fresh context, after scrolling to
the bottom; 1440 is DPR 1, 390 is DPR 3):

| state | 1440 before → after | 390 before → after |
| --- | --- | --- |
| Home | 4.4 → 1.2 MB | 10.2 → 1.6 MB |
| Daglabs (any finish tab, or connected) | 64.3 → 2.0 MB | 64.3 → 4.5 MB |
| My cards (`?demo=60`) | 53.4 → 1.9 MB | 44.7 → 4.0 MB |
| Deck builder (`?demo=60&demodeck=50`) | 2.1 → 2.1 MB | 62.7 → 4.6 MB |
| Trade picker | 7.0 → 0.7 MB | 7.0 → 0.7 MB |
| Battle | 1.1 → 1.0 MB | 9.9 → 1.0 MB |
| Lore | 2.3 → 2.3 MB | 69.4 → 5.1 MB |
| Rules | 1.5 → 1.5 MB | 34.1 → 2.9 MB |

Full-PNG requests on every page went to zero; opening a card in the showcase
fetches exactly one. On a 1x desktop every grid takes the 400px WebP, and on
a 3x phone the 800px one.

---

## 36. Art freshness is content, not mtime

Branch `assets/content-hash-freshness`.

### What was wrong

Every art script said a derivative was stale "when its source has a newer
mtime", and `tools/serve.py` carried its own Python copy of that rule for the
startup line and the in-page banner. A clone, a new worktree or a CI checkout
stamps every file with whenever git happened to write it, so on a fresh
worktree cut from `e4ca331` `npm run assets:check` reported **102 stale
composites** and stopped (the chain was `&&`); run step by step it was 102
composites, 5 crops, 6 thumbs, 20 portraits and every share card — all of
them current. The Python copy had also drifted: it could not see a placement
edit at all.

### The rule now

**`scripts/lib/freshness.mjs`, and nowhere else.** A derivative is current iff
the `sources.json` beside it records the content hashes of exactly the inputs
that produced it, plus its recipe, and those still match — and the derivative
itself still hashes to what was written. One `sources.json` per output folder,
one line per derivative:

```
"scalder_blue.png": {"by":"composite-cards","hash":"…","inputs":{"assets/Daglings_NoBackground/scalder_blue.png":"…",
  "assets/masterbackgroundimage/cardbackground_3x4_blue.png":"…","scripts/lib/placement.mjs":"…"},
  "recipe":{"RECIPE":7,"layout":"full","placement":{…},"auto":false,"size":[1086,1448]}}
```

Hashes are SHA-1, 16 hex (freshness is not adversarial, and SHA-1 is twice
SHA-256's speed here); text inputs are hashed with CRLF folded to LF, because
this repo checks out with `core.autocrlf`.

| step | derivative | inputs | recipe |
| --- | --- | --- | --- |
| composite-cards | `daglings/<id>_{blue,red}.png`, `square/<id>_blue.png` | cutout, master, `lib/placement.mjs` | RECIPE, layout, effective placement, auto-red, frame size |
| make-square | `sq/<id>_blue.png` | the portrait | RECIPE, effective `crop_y` |
| make-thumbs | `thumbs/{,sq/,square/}*.webp` | the PNG | RECIPE, width, quality |
| cut-pack / cut-deck | the PNG + WebP pair | the `-source` render | RECIPE, delivered size |
| cut-cardbacks | `brand/cardbacks/*.{png,webp}` | the render | RECIPE, box |
| cut-portraits | `NpcDuelests/*-{360,720}.webp` | the PNG, `lib/cut-backdrop.mjs` | RECIPE, width, encoder |
| cut-scene-cutouts | `scene/<kind>/*.webp` | the PNG (+ `lib/cut-backdrop.mjs` where the slot cuts) | RECIPE, slot settings, size |
| make-og | `og/*.png` | `make-og.mjs` itself, the blue art | the printed fields: name, type, class(es), band, number |

The recipe carries **the data fields that shape an output, not the data
file**: a flavor edit restales nothing, `art_scale` on one species restales
that species, and `crop_y` now restales its crop (under mtime it never did).
**Bump a step's `RECIPE` when you change code that changes its output** — the
one thing the hashes cannot see. Shared libs are inputs; make-og hashes itself
because its images are mostly its own drawing code (as its mtime rule did).

Aggregates — `manifest.json`, `composites.json`, `data/cardbacks.json`,
`data/scene.json` — have no record: the step computes the exact text a build
would write and compares. `composites.json` lost its `keys` (the sidecars have
them). The hand-made-red test now reads `measured.red` in the last
`composites.json`, which is only ever set when this script wrote that red.

### One process, one check

`npm run assets` / `assets:check` / `assets:force` are `node scripts/assets.mjs`,
which runs the nine steps in order in one process: one hash cache, and in a
check a derivative built from a stale derivative is reported "upstream stale",
so the list is what a build will write rather than the first link of it. Each
step still runs alone. A full check is **~3.5s** (3.0–4.0 measured) over
~480MB; ~1.1s of that is hashing, most of the rest is the compositor's alpha
analysis of 45 cutouts, which it always did (now four decodes at a time).

`tools/serve.py` runs `node scripts/assets.mjs --check --json` beside the
server at startup and caches the answer, re-running only when a path/size/mtime
scan of `assets/`, `data/` and `scripts/` changes — a cache key for **when** to
ask, never the answer. A cached `/__assets.json` answers in ~7ms. No node, or a
check that fails: the answer is `unknown`, the banner stays quiet, the startup
line says `art check  unknown (…)`. Verified with node off PATH.

A run over a current tree writes nothing — no derivative, no sidecar, no
aggregate (all go through a write-if-changed).

### The bootstrap, and how it was proved

The committed art was proved current **before** any record was written:
a scratch clone of `e4ca331` ran the old `npm run assets:force`, and every PNG
and WebP the pipeline makes came back **byte-identical** — sharp's PNG and
WebP encoders are deterministic here. Only JSON differed: three by line
endings alone, and `data/scene.json`, whose `aspect` was read from the trim box
on a build but from the 400px file on a fresh run — the committed file was a
mix (26 of 48 entries disagreed with the delivered files). It is now read off
the largest delivered file on every path, and that one file changed.

Then `node scripts/assets.mjs --adopt` wrote the records (it records an
existing derivative that has no record, and never overrides one that
disagrees). After the change, a clone of the branch ran the **new**
`npm run assets:force`: 180s, and `git status` clean — every derivative, every
sidecar and every aggregate reproduced exactly.

### Proofs

- **(a)** this worktree, untouched: `==> every derivative is current`.
- **(b)** `git clone` of the branch: `assets:check` exit 0, first time.
- **(c)** one byte appended to `Daglings_NoBackground/carapip_blue.png`: exactly
  10 stale in both `assets:check` and `/__assets.json` — its full and square
  composites, both scene cutouts, and upstream: its crop, three thumbs, the
  manifest, its share card (its red, from its own red cutout, stays current).
  Reverted: clean. `art_scale: 1.05` on Scalder: its full and red composites
  (not the window — its fit is its own), crop, three thumbs, manifest,
  `composites.json`, share card; a flavor edit on the same species: nothing.
- **(d)** every file under `assets/ data/ scripts/` touched, then all 434
  recorded derivatives back-dated to 2000 (every source newer than every
  derivative — the old rule's worst case): still current.
- **(e)** `npm run assets` on the clean clone: zero files with a changed mtime.
- **(f)** `npm test` against a server from this worktree (`DAGLINGS_PORT=8781`):
  exit 0, `check-clicks: 23/23 flows ok, 1 not gating`.