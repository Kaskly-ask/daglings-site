# Daglings — Website

This is the website for **Daglings**, a creature-collecting TCG on the Kaspa blockchain.

## Vocabulary rule

**Mining is LORE, not a product mechanic.** In-world, a Dagling is *mined*, *pulled from the
tangle*, *freed* — never "dug", never "bought". That is the story of what minting represents.

**But the site must never imply a card comes from running a Kaspa miner.** Nobody mines to get
Daglings. People buy decks and boosters, open them, collect and own them on-chain. So:

- **Mining is what happens in the story.** The chain catches creatures; miners pull them free.
  Always third person, always world-voice.
- **Collecting / opening / owning is what the reader does.** Never write copy telling the
  reader they will mine, dig or earn a Dagling.
- "Buy" needn't appear, but don't contort around it — decks and boosters are real products and
  the site says so plainly at least once.
- Claims about on-chain ownership are true. Keep them.

**The game is never "cards".** The match is a **battle** or a **duel**: "beat them in a
battle", "battle them", never "beat them at cards" or "play cards". "Card" is still the word
for a physical card in hand or on the board ("your face-down card", "Playing a card").
The product's genre ("a collectible card game") is not the match and may stay.

Litmus test: if a sentence could be read as an instruction to go run a miner, rewrite it.

**The home page's copy rules are written at the top of `index.html`**, in a comment, because
that is where someone about to edit a word of them will be. They are this rule plus the shape
every section keeps (one or two sentences of true Kaspa tech, then the lore reading of that
same fact, then stop) and two accuracy notes that look like mistakes and are not — "first
proof-of-work blockDAG" must not be shortened, and GHOSTDAG red blocks stay in the ledger
rather than being thrown away.

## Brand

- **Background:** dark void `#0a0e16`
- **Accent:** Kaspa teal — a seafoam mint-teal, used as glowing squares
- **Fonts:** Chakra Petch (display/headings), IBM Plex Sans (body)

### The Kaspa mark

`assets/brand/Kaspa-logo.svg` is the **icon mark alone, no wordmark** — so every
placement supplies its own word. Use it **as shipped**: never recoloured, never
redrawn, never scaled non-uniformly. `.kaspamark` in `css/site.css` owns the
clear space (`gap: 0.6em`, which scales with the text beside it) and `flex: none`
keeps a tight row from squashing it out of square.

**Kaspa is a community project with no company behind it.** So the credit is
**"Built on Kaspa"** — there is nobody to be *official* with or *partnered* to,
and neither word may appear anywhere on the site.

`buildKaspaMark()` in **`js/kaspa-mark.js`** builds every mark-plus-word lockup
on the site. It imports only `js/dom.js`, which imports nothing, and that is
what lets a component use it — the booster pack and the card back both do, and
neither could import `chrome.js`, where it used to live, because that imports
the wallet.

**A component may import only import-free modules.** Those are `js/dom.js`
(`el()`), `js/lcg.js` (the decoration RNG), `js/types.js` (the type wheel),
`js/dev.js` (`isDevServer()`), `js/store.js` (localStorage JSON) and
`js/kaspa-mark.js`. Each exists because the same helper had been copied into
up to 24 files; add to them rather than copying again.

**Cap-height placements** use `.kaspamark--cap`: the box is derived as
`1em * cap-height-ratio / ink-ratio` so the mark's **ink**, not its box, stands
one cap tall, then dropped onto the baseline. `--mark-ink-ratio` is on `:root`
in `css/site.css` — it measures the file (43% of the viewBox is a `fill:none`
spacer), so there is one copy. The cap ratio belongs to the font and is
supplied per placement: Chakra Petch 0.7368, IBM Plex Sans 0.698.

It is not printed on the **card face's** footer. At the footer's 7.5px the mark
renders about 8px, where the glyph inside the disc collapses and it reads as a
teal bullet rather than as Kaspa. That footer stays plain "KASPA L1" text.

**That threshold is now enforced, not just documented.** The booster pack's
footer line and the card back's fine print both print the mark — but only where
it can be read as the mark:

> **THE 8px INK GATE.** The mark is hidden wherever it would render under 8px
> of ink and shown where it clears it. The words never change. Where it shows,
> it stands at **1.5× the cap height** — a mark beside micro-type stands above
> the caps rather than sitting in the band with them — **centred on the text**.

One rule, one breakpoint per placement, because the rule is about ink and lines
are set at different sizes: `W = 800 / (1.5 × 0.698 × font-size-in-cqw)`, which
is 283px of pack and 364px of card. **Derived, not chosen** — change a line's
size and recompute. Both are `@container` queries on named containers (`pack`,
`card`), hidden by default so a query that does not match can only leave the
mark off. HANDOFF §23g has the working and the per-surface results.

**Centre it with `align-items: center`, never `align-items: baseline` plus a
negative margin.** Chromium synthesizes a replaced flex item's baseline from
the bottom BORDER edge where the spec says margin edge, so the margin moves the
box and not its alignment — that mistake floated the mark 4.6px high with every
other measurement still looking correct. `vertical-align` does nothing to a flex
item at all.

### Type colors

| Type    | Hex       |
| ------- | --------- |
| Heat    | `#ff6a3d` |
| Root    | `#6fe06a` |
| Ground  | `#d9a441` |
| Surge   | `#ffd23f` |
| Coolant | `#3fd9ff` |

## Project layout

- `assets/Daglings_NoBackground/` — creature cutouts, **the source of truth for card art**
- `assets/daglings/` — composited creature art (`<id>_<finish>.png`) and its derivatives
- `assets/brand/` — brand assets, card backs, icons
- `assets/NpcDuelests/`, `assets/scene/` — Story Mode portraits and scene art
- `dev/` — dev-only tools and previews, never precached
- `docs/` — game docs

## The lore page's copy lives in a doc, not in the page

`lore.html` contains **no prose at all**. Every word comes from `data/lore.json`,
which `scripts/build-lore.mjs` generates from `docs/private/story/DAGLINGS_LORE_PAGE.md`. The
markdown is the copy; the JSON is a conversion of it.

- Edit the doc, run `npm run lore`, commit both. `npm test` fails if they drift.
- **Never type prose into `lore.html` or `js/lore.js`.** The drift check compares
  the doc to the JSON and the page to neither, so copy added to the markup is a
  second source that nothing guards.
- Catalogue blocks use the **roster id** (`001`–`035`), so a block, its card and a
  future audio clip all key off the collection number.
- Every block has `audio: null`; setting a path makes that entry's play button
  appear and nothing else changes. A rebuild carries existing paths across.
- **The catalogue's cards are built near the screen and dropped far from it**
  (`js/lore.js`, 1000px in, 3000px out, one card per frame) as still cards with
  400px art (`createCard(…, { animate: false, thumbOnly: true })` in a
  `staticScene`). Every row's TEXT is built at once — anchors, the TOC and
  find-in-page need it — and the card's 5:7 slot keeps its size either way.
  `npm run perf:lore` (phone preset by default) is how you check; HANDOFF §16
  has the before and after. Do not add CSS containment to the slot without
  measuring: `contain` and `content-visibility` both made scrolling WORSE
  there, because they add compositor layers to a page of 3D cards.

## Working rule

**Read the game docs in `docs/` before designing anything.**

`docs/DAGLINGS_TYPES_AND_CLASSES.md` carries the current 12 classes and overrides anything
older in RULES/LORE. **Width bands are a live design decision, not a doc lookup** — they are
set in `data/daglings.json` and the docs lag them (Carapip is band **1–5**, though BASE_ROSTER
was written with every base species at 1–4; its header now says the data overrides it). Take
the data file as current.

## The deck builder's Save is authoritative

The builder edits a **working copy in memory**. Tapping a card changes that and
nothing else; `js/decks.js` — and therefore the battle tab, the campaign and
every other reader — does not move until **Save deck** is pressed. So "Unsaved"
means what it says: the edit exists only in that tab.

> **Every read of "the deck being edited" must be the working copy**, never
> `current()`. `current()` is the *stored* deck: what Save would overwrite and
> what the My decks panel lists. Mixing them is how a builder shows you one deck
> and plays another.

- **A draft is not the deck.** The working copy is mirrored to
  `daglings.decks.draft.v1:` on every change so a crash cannot eat it, and is
  **offered back** on reopen — never applied. Silently restoring would show a
  deck that differs from the saved one with nothing to say why, and the reader
  may have abandoned it deliberately. `commitDeck` clears it.
- **Leaving prompts, and it is three answers, not two.** Save / discard / stay.
  `confirm()` has two buttons, so it is two prompts — collapsing "discard" into
  "cancel" is how somebody loses work by pressing the thing that looked like no.
  The guards are on: switching deck, switching tab, duplicating, new deck.
- **No `beforeunload`.** The draft already covers a closed tab, so a "leave
  site?" dialog would warn about a risk that no longer exists — and it blocks
  every navigation, including automated ones.
- **The panel lists stored decks only**, with stored counts. The live count of
  the open deck is on the pane and the sticky bar.

## A grid of cards must not accumulate

The deck builder got slower with every click, and the cause was not the cards —
it was that nothing let go of the old ones. `js/tilt.js` attached a media-query
listener **per card** and never removed one, so every card ever drawn was held
alive by it: twenty taps left 1,210 of those listeners and 2,460 DOM nodes that
survived a forced garbage collection. HANDOFF §30 has the profile.

> **Anything that attaches to a page-lifetime object on behalf of an element
> must be able to let go.** A media query, `window`, `document`, a module-level
> Set or Map — all of them outlive the card, and a listener on one of them is a
> reference to everything its closure can see.

- `addTilt` returns `{pause, resume, destroy}`. `destroyTilt(node)` tears down
  every `.tilt-scene` inside a node. The module's watcher Set also **sweeps
  itself** — an entry whose scene has left the document is dropped — so
  forgetting is survivable rather than fatal, but call `destroy` when you can.
- **Grids get still cards.** `staticScene()` (no tilt) and
  `createCard(…, { animate: false })` (no travelling foil). The cursor tilt buys
  little on a 170px card someone is scanning, and fifty running foils is fifty
  compositor layers behind a page whose job is to answer taps.
- **`animate: false` is a card-component flag, not page CSS.** A page stylesheet
  reaching into `.dc-foil__glare` is the rule below, broken.
- **Build a card once and move it.** Caching nodes by serial and re-appending
  them is what makes a re-render cheap. A cached node's listener is attached
  once, so it must close over an ID and read everything else at call time —
  never over the deck, the holdings or anything else that changes.
- **`npm run perf:deck` is how you check.** Before and after, on the same page,
  because "it gets slower" is a before-and-after claim. Watch the node count
  after a forced collection: nodes that survive it are a leak, not garbage.

## A card is the SAME CARD at every size

**The rule: a compact card is the same card, smaller.**

`.dc-card` is a container and every length on it is in `cqw`, so the whole card
— band line, type pill, text box and its flavor, ATK/DEF plates, footer —
scales with the box it is given. **Nothing hides and nothing rearranges at any
width**, in either layout, on any surface: the name fan, the pack grid, the deck
builder, Daglabs, the battle board and the trade picker all print the same card.

There used to be three container-query tiers (150px, 90px, 76px) that dropped
the prose, then the printed furniture, then everything but the art and the
level. **They are gone. Do not reintroduce them.** Two reasons, and the second
is the one that settled it:

- A tier fired on whatever got small **without that layout opting in**, so a
  grid that was fine yesterday lost its type pill today with nothing in its own
  CSS to explain why. Every threshold was a standing promise to every grid on
  the site.
- Hiding parts of one layout and not the equivalent parts of the other made the
  two layouts **diverge as they shrank**. The windowed card stopped being the
  windowed card — it was rebuilt mid-shrink to imitate the full-art one, which
  is not a smaller card, it is a different card.

**If small text is unreadable somewhere, fix the LAYOUT that made the card
small** — fewer columns, more room — not the card. Known and outstanding: the
battle board is four slots wide at any viewport, so at 390px a card is ~46px and
its print is sub-pixel. That is a board problem.

## Panels: in the column, and nothing in a cut corner

Two placement bugs that each shipped more than once, both now gated by
`scripts/check-mobile.mjs`:

- **Every section's content goes in a `.wrap`.** A panel mounted straight into
  a `<section>` has no column: it sits at x=0 with its chamfer cut off the left
  edge. The 18+ gate did it, then the home page's Field Journal. Mount into a
  div inside `.wrap` (see `#journal-band` in `index.html`). The **column
  rule** fails any block in `<main>` that starts left of `.wrap` at 1440px;
  full-bleed bands are exempt.
- **A `.framed` panel's inset is a floor, not a default.** `.cut` clips a
  triangle `--c` deep off every corner, so `.framed > .framed__in` pads
  `max(var(--c), var(--pad-y/--pad-x))` on all four sides. **Ask for more
  with `--pad-y` / `--pad-x`, never with `padding`**, which overrides the floor
  and lets text back into the corners ("ELD JOURNAL"). The **corner rule**
  fails any text line or control inside any `.cut` element that meets a
  clipped triangle, at 1440 and 390. It caught a battle pile's count badge
  hanging off its own clipped corner, too.

The check seeds a wallet and a journal day so the state-only panels (journal,
limits, titles, community decks, the nickname editor) are actually drawn, and
it fails if one of them is missing, so a clean run cannot be an empty one.

## Three rules that have each bitten at least twice

**A CONDITIONAL AT-RULE ADDS NO SPECIFICITY — neither `@media` nor `@container`.**
`@media (max-width: 900px) { .namefan__slot { --fan-rot: 0deg } }` is still a
(0,1,0) selector, so it loses to the `.namefan__slot:nth-child(1)` at (0,2,0) that
set the desktop fan — and the rule silently does nothing. **Nothing warns you: the
query matches, DevTools shows it matching, and it still loses.** That one shipped:
the name fan never once flattened on a phone, and every phone had always seen the
fanned version. To make such a rule bite, give its selector equal or greater weight
than the one it is overriding.

**And there is a second half to this rule, which that example earned the hard way.
Before you make an inert rule work, find out what it would change.** When this one
was finally made to win, the flattened row it produced was the *wrong look* — the
fanned version that had been shipping by accident was what the design wanted. The
rule was deleted rather than repaired. An inert rule has, by definition, never been
seen working; treat what the page does today as the status quo to be argued with,
not as the bug.

This has now cost four separate afternoons in three forms (a footer, a text box, a
fan). **When a rule inside `@media` or `@container` appears to do nothing, check
specificity first — and then check whether anyone wants it to do something.**

**Page CSS must never style card internals.** `site.css` had `.finish h3 { font-size: 18px }`
for a caption; the card's name is an `<h3>` inside `.finish`, and that selector outranks
`.dc-name__name`, so it silently resized the card until the panel overflowed. Use child
selectors (`.finish > h3`) in page CSS; card rules are prefixed with `.dc-card` to defend
themselves.

**Daglabs shows the whole world, not just what exists.** All five types and all twelve
classes are always listed as filter pills, with the empty ones dimmed rather than hidden. The
class list is hardcoded in `js/daglabs.js` from `docs/DAGLINGS_TYPES_AND_CLASSES.md` — deriving
it from the data makes the game look like it only has five classes.

The same rule governs discovery: **every species keeps its cell and its collection number
whether or not the holder has mined it.** An undiscovered entry is a silhouette in place, not
an absence. 014 being dark is the information; moving it or omitting it destroys the only
thing a catalogue is for.

## Provisional species — on the site, marked, and not final

The 2026-09 intake added 87 species (`<animal>mk1`–`mk3`, three-stage lines) with
**`"provisional": true`** in `data/daglings.json`: band by stage (MK1 1–4, MK2
5–9, MK3 10–16), and names, types, classes, flavor and lore applied from
`docs/private/story/NEW_ROSTER_NAMES.md` through the intake's save path (the
lore into the lore doc's provisional entries). A type can still be **`"type": null`**. They
are real species everywhere a species is — packs, odds, Daglabs, the deck
builder, campaign pools, share images — so they can be reviewed in place.

- **Every card of one prints a PROVISIONAL tag** (`provisionalTag()` in
  `js/card.js`, `.dc-prov`). A null type prints **Untyped** in grey; the engine
  already scores an unknown type as neutral, and titles give it no row.
- **Daglabs shows a provisional species face-up, held or not** — the one
  exception to the silhouette rule. That rule keeps a FINAL species' data out of
  the DOM so the catalogue is not a spoiler; a provisional entry's data is a
  placeholder that exists to be corrected. Promoted, it follows discovery.
- **Promotion is `/dev/intake.html`** (dev server; `POST /__intake`,
  `tools/intake.py`). It LINTS: a real name (not "Angel MK1"), a type, a real
  flavor and lore. **The lore lives only in the lore doc**
  (`docs/private/story/DAGLINGS_LORE_PAGE.md`), never in the public roster: a
  provisional species' catalogue block has `` `id: 036 · provisional` ``, the
  lore page tags it as Daglabs does, and Save rewrites it. Promote drops the
  flag from the roster and the word from the id line, and rebuilds
  `data/lore.json`.
- `docs/private/story/NEW_ROSTER_2026-09.md` lists all 87 with their art paths,
  cut notes and the renders to send back. `ROSTER_EXPORT.txt` is now generated
  (`npm run roster-export`, drift-checked in `npm test`).
- **Silhouettes**: `assets/daglings/silhouettes/<id>.png` from each blue cutout,
  listed in `index.json` (`scripts/make-silhouettes.mjs`, in `npm run assets`);
  sheet at `/dev/silhouettes.html`. **A scene can stage any species by roster
  id**, in a stage direction or a `species:` cue — ids stay put through a rename.
- **Renders without alpha** go through `scripts/intake-cut.mjs` once (border
  flood; light checker or black; pockets cut only where they alternate at the
  checker's period). A render with a glow painted OVER its checker cannot be cut
  clean — flag it for a re-export, do not tune around it.

**Measure a bigger roster** with `npm run perf:roster`, which serves a synthetic one —
never add fake species to `data/daglings.json`. (Daglabs is paged at 50; the scale branch's
lazy build was dropped in favour of the pager.)

## Discovery — what Daglabs will show you

A species is a **silhouette** until the connected wallet has held one. Discovery is the union
of two sources, and `js/discovery.js` is the only place that knows it:

1. **Current holdings**, read through `js/wallet.js` like everything else on the site.
2. **A local "seen" record**, keyed by address, that holdings are folded into on every read.

The record exists for one reason: **a Dagling you traded away is still a Dagling you mined.**
Without it, the catalogue would un-discover a species the moment the card left your wallet,
which punishes the exact behaviour the trade page exists to encourage.

**The record can only ever ADD to what the chain says.** It is a memory, not an authority.
Clearing site data loses the memory of traded-away cards and nothing else — everything the
wallet still holds comes straight back on the next read. A record that could *withhold*
discovery would be a way to lie about the catalogue; one that can only remember cannot.

An undiscovered card carries **no species data in the DOM at all** — no name, type, band,
stats or flavor. `createCardSilhouette()` builds it from the art alone. Hiding the data with
CSS would make the catalogue a spoiler with a stylesheet over it. Same reasoning as
`createCardBack()`, which the battle page uses for a rival's face-down cards.

## A delegated handler and a stopPropagation in the same subtree is a silent kill

The battle page has **one** click handler, delegated on `#dg-battle`, and every
control says what it is with `data-act`. `#dg-sheet` is inside that element, so a
`stopPropagation()` anywhere between a control and the root means the control
simply never fires. Nothing throws, nothing logs, no test sees it — the play
sheet shipped that way and stayed dead for the whole life of the battle tab
(HANDOFF §25).

**Do not stop click propagation inside `#dg-battle`.** If a click needs to not
trigger an ancestor's action, decide that in the handler — the `close-sheet` case
is the worked example: the backdrop carries the action, so it closes only when
`e.target` is the backdrop itself.

**The same class of bug bit a second time** in the trade picker: a local `const
go` inside `renderCreate()` shadowed the module-level `go(params)`, so Post
offer and Cancel handed a `{view, id}` object to the pager and the reader sat on
the create form with `?page=[object Object]` (HANDOFF §26). Neither bug threw.
Neither showed in a console.

## Every click-driven flow has a check, and `npm test` runs it

`scripts/check-clicks.mjs`, one file per flow under `scripts/clicks/`. Wallet,
buying a pack through to revealing all ten cards, deck builder, trade picker,
the story ladder, and the battle page's play modes, sheets and turn. **All of
them gate** — there is no longer a flow `npm test` skips.

> **ASSERT THE STATE A PLAYER WOULD EXPECT, NEVER "it did not throw".** A flow
> that clicks a button and checks the button still exists is worse than no
> flow, because it makes the gap look covered.

And its corollary, which the 2026-09 audit found broken in fifteen places:
**an assertion has to be able to fail.** A negative ("no reward", "no scene",
"stays disconnected") read after a click or a navigation passes just as well
when the click did nothing or the page never built — so pair it with the
positive that proves the thing happened (the scene played, the duel's promise
resolved, the page booted). Prove a new assertion bites by breaking the site
IN THE BROWSER (a rewritten response via `page.__routes`), never on disk.

Things to know before writing one:

- **Tap what the page marks affordable** (`.is-playable`); a play costs the
  card's level and turn 1 banks two blocks.
- **Re-click.** `onAdvance` in `js/open.js` and `act()` in `js/battle-page.js`
  both ignore a click while `busy`. Use `clickUntil` from the harness.
- **A turn arrives in the DRAW phase**, so End turn does not exist yet. Use
  `waitForMyTurn`.
- **Poll for the knowable end of an action (`until`), never sleep for it.**
  `open()` already proves the page booted (the nav is injected by each page's
  entry module) and waits for the network to go quiet; a fixed `wait()` is
  only for a negative that needs a window to show itself in.
- **A battle is seeded** with `seedAndHurry(page, seed)`, which pins both
  `Math.random()` and `crypto.getRandomValues()` (the 256-bit deal seed comes
  from the latter), and the engine and AI are deterministic from there, so a
  seeded flow plays the same game every run.
- **`export const reducedMotion = true`** when a flow asserts nothing about
  motion; the runner emulates `prefers-reduced-motion`. `pack-reveal` (the
  wind-up) and `story-staging` (holds, typewriter) run at full motion.

**The harness never tests a server it did not start.** Unless `DAGLINGS_PORT`
is set, it starts its own `tools/serve.py` on a port the OS picks and stops it
at the end; every flow gets its own browser context (no localStorage, service
worker or cache crosses between flows); flows run three at a time
(`--jobs=N` / `DAGLINGS_JOBS`). A same-origin request that fails is a failed
assertion, named — which is what finally explained months of "passes alone,
fails in a full run" (HANDOFF §27: four orphaned servers co-bound to 8731).

`puppeteer-core` is a devDependency now (5.8MB, downloads no browser), so
`npm test` works after a plain `npm install`.

**`battle-turn` gates since it was seeded.** Its face attack needs an empty
rival board with an attacker spare — a state the AI has to concede — and it
used to be excluded as flaky. Seed 1 reaches it every run (10/10). It was seed 3,
then 4 after the 2026-09 roster intake (the generated decks deal from the roster),
then 1 when deals moved to the 256-bit seed. If a rules, AI, ROSTER or SEED change
moves it, pick another seed; see HANDOFF §27 before softening the assertion.

## The AI reads only what its player can see

Four difficulties on the battle page — Easy, Medium, Hard, Ultra, default Medium,
remembered in `localStorage`. Hard and Ultra decide by searching, which means
running `dispatch` on cloned states.

> **That is only legal because they never see the real state.** `js/ai-view.js`
> replaces every card the AI cannot see — the opponent's hand, its deck, its
> face-down board cards — with ONE identical prior before any tier decides. If
> every hidden card is the same card, altering a hidden card cannot change a
> decision.

- **Never read `atk`, `def`, `level`, `type`, `species` or `ability` of a card
  the viewer cannot see.** Position, mode, frozen and shifts are public — the
  board draws all four — and the AI is entitled to them.
- The prior's `type` is `null` on purpose: no type is neutral against all five,
  but an unknown target type gives a zero bonus in `modAtk`, which is the read
  you actually have.
- `scripts/battle-rules.test.mjs` rewrites every hidden card and asserts all four
  tiers choose the same move. It has been verified against a real leak — do not
  weaken it.
- **No `Math.random` in the decision path.** Easy's misplays are seeded off the
  PUBLIC state so a game replays identically.
- **The deal seed is 256 bits and the AI never holds it.** `newSeed()` in
  `js/battle-engine.js` (64 hex characters, from the CSPRNG) drives xoshiro128**
  (128-bit state); a 32-bit seed could be searched offline from one's own opening
  hand. A NUMBER seed keeps the old mulberry32, so recorded games and fixtures
  replay exactly. `redact()` deletes `seed` and swaps `rng` for a fixed public
  state, and `battle-rules.test.mjs` forges both at every ply and asserts every
  tier answers the same (verified failing with the seed let back in).
- **Cap the search in WORK, never in time.** `STATE_BUDGET` in `js/ai-search.js`
  is a count of evaluated states, and a wall clock must never come back. A clock
  makes the move a function of the machine: the same position on a slower phone
  searches less and picks differently, so a match played there would not replay
  on the server that has to validate it (HANDOFF §31a). `Date.now()` in a
  decision path is a bug however fast it is.

`npm run arena` plays each tier against Medium and reports win rates. See
HANDOFF §29, particularly for why Ultra is a greedy rollout and not the beam it
started as.

## Rig gear is a BETA, and nothing about it has value

Trap cards became **rig gear** (`docs/private/ops/DESIGN_TRAP_CARDS.md`): twenty, four a type,
one per trigger per type, in `TRAPS` in `js/battle-engine.js`. `CONFIG.traps` still ships
**false**; a game has gear only when it is dealt with it, and the choice is carried in the
state, never re-read from config.

- **The switch.** "Rig gear (beta)" in the Quick Duel settings (`daglings.battle.gear.v1`,
  off by default) deals both sides the same **`STARTER_RIG`** — six, every type, commons and
  rares. Never in a Story duel. Gear is **not minted, not in packs, not in a wallet**: the
  beta is a rules test, and anything that made gear an item would make it worth something.
- **The rig pile** is up to `RIG_MAX` (6), at most `RIG_COPIES` (2) of one, apart from the
  50. `rigProblems()` is the one rule; `newGame({ rig })` throws on an illegal rig and
  `validateDeck()` in `js/decks.js` reports one. `newGame({ traps: true })` with no rig is
  still the experiment's fixed eight (`TRAP_SET`), so old records replay.
- **A rig is an input like the seed**: `newLog({ rig })` records it and replay passes it back.
- **A rig's COMPOSITION is public in the beta** (`player.rig`) because both sides play the
  same starter rig, and Hard/Ultra's `trapRisk` draws the unknown gear from it. Which gear
  sits in which slot is still hidden and redacted. **When rigs become a player's own, the
  composition becomes hidden information** and `redact()` must replace it with a prior.
- Gear renders as a **text-only card marked BETA** — no art exists, and a card that
  pretended to have some is the mocked card the rules page refuses.
- `npm run gear-sim` measures all twenty (random legal rigs) and the starter rig;
  `npm run arena -- 200 --rig starter` the tiers with gear on.

## Story Mode: the client never decides anything that is worth money

Ten duelists under the Battle tab (`battle.html`, Quick Duel / Story switch).
Beating one for the first time hands out a **minted card**, which makes a win
worth lying about.

> **A duel must stay replayable from `{ seed, decks, actions[] }`.** Every game
> records itself through `js/match-log.js`; `replayWithAI()` re-asks the AI at
> each of its own moves and fails if it answers differently. The server replays
> the log before it mints, and the client's win state is never trusted. The full
> contract is in HANDOFF beside the quote contract.

- **The campaign's copy lives in two docs** and is generated into
  `data/campaign.json` by `scripts/build-campaign.mjs`, with a drift check in
  `npm test` — the same rule the lore page follows. **Never type a line of
  dialogue into JSON or into a page.**
- **The site draws the portrait's background, not the image.** Every portrait
  file is a cut-out figure; the blue void, Halloran's red glow and Seraphine's
  gold halo are CSS on the slot. One file serves the ladder, the cutscene and
  the battle HUD. **Red and gold are a glow, never a shape**: a radial halo
  brightest behind the shoulders that reaches zero alpha inside its box (the
  slot is `overflow: hidden`, so a gradient still visible at the edge would
  draw the rectangle it replaced), plus, for Seraphine only, a faint gold rim
  light that is a `drop-shadow` on the figure, never a `box-shadow`.
- **Progress is `localStorage` today and is editable.** `js/campaign.js` is
  written as a cache of what the server will say. `hasReward()` is a UI
  courtesy, not an enforcement, and must never become one.
- **Dev tools on the ladder never write.** On `tools/serve.py` only (`isDevServer`), the
  ladder has **Unlock all** (every duelist, Wren included; a sessionStorage view, not progress),
  **Ladder complete**, and a **Scenes** menu per tile (intro, each rematch line, win, loss, and a
  barks preview grouped by trigger). Every scene goes through `playSceneFor` and nothing marks
  seen, heard, won or rewarded. A duel open only because of Unlock all is a **dev duel**:
  `finishDuel` plays its scene and records nothing. `scripts/clicks/story-dev.mjs` asserts
  campaign progress is byte-for-byte unchanged, and was verified failing when the dev-duel
  guard is removed.
- **The campaign's box lint is three lines of 38** (`BOX_LINES` in
  `scripts/lib/campaign-box.mjs`; the dialogue doc's box rule says the same), plus no
  box ends on a comma and a button is six words or fewer. `npm run campaign` fails a
  box over the limit. Split an over-long box at a sentence boundary without changing a
  word; never trim a bark to fit. The cutscene box and the bark bubble are sized for
  three lines at 390px.
- **The decks are designed, and the deck doc is the decklist.** `build-campaign.mjs` reads
  each duelist's table in `docs/private/story/DESIGN_CAMPAIGN_DECKS.md` (species and counts,
  fixed signature rolls, deck rules, the rig) through `scripts/lib/campaign-decks.mjs`, and
  FAILS on a deck that is not legal — 50 cards, four of a species with reds counted with their
  blue, every roll in its band, a gold that is a gold roll. Edit a deck in the doc, never in
  the JSON. The doc's "Transcription notes" list what was changed to make the first draft
  legal. A rig is carried but **not dealt**: Story duels have no gear. The build also prints a
  note when a `signature` line names a different creature from the deck's signature card.
  `npm run campaign-arena` measures each rung against its tier's rate.
- **`docs/private/story/CAMPAIGN_SCRIPT.txt` is generated** by the same build from the same object
  as `campaign.json` — the whole script in play order, one line per box — and the
  drift check covers it. Never edit it; edit the dialogue doc.
- **A player button is a control before it is a line.** Intro buttons start the duel
  and read **"Battle <first name>"**; win buttons advance the ladder and read **"Go
  find <next duelist>"** (Wren's: **"Back to the ladder"**); loss buttons restart and
  stay **"Again."** / **"One more."**. No action-flavour buttons ("Pour him fresh
  coffee"): a beat worth keeping goes in the duelist's last line.
- **A portrait crosses the stage only when a different duelist speaks** — never for a
  different voice from the same portrait. The Colt twins share one portrait: it stays
  on the left all scene, the nameplate changes, and the `voice` cue dims the half that
  is not speaking, keyed to the duelist's `speakers` order (Ash is the left figure,
  Ember the right). `js/scene-cues.js` `stageDuel`; the staging flow asserts it.
- **Caption scenes are staged from plain-English stage directions**, read by
  `stageCaptions` in `js/scene-cues.js` (vocabulary in `CUE_KEYS`): a named species is
  lit as itself, "lifts out" makes it a silhouette, "stage clears" removes it,
  "portraits" shows the nine ladder duelists, "<Name>'s silhouette" stands one duelist
  alone blacked out, "Daglabs interior" uses that still. A direction that matches
  nothing plays with less staging, never the wrong staging.
- **A dialogue trigger reads state, never the log.** `js/campaign-triggers.js`
  compares before with after; matching on log prose means a rewording silently
  costs a line nobody notices missing.
- `[hidden]` **loses to a class that sets `display`.** Three controls shipped
  visible because of it in one afternoon. If a pane or button is toggled with
  `hidden`, give it an explicit `[hidden] { display: none }`.

## Completing the catalogue grants a NAME, never a card

`js/titles.js`. Daglabs tracks completion per species and per type and pays it
off in **cosmetic titles** and lore. It must never pay off in a minted card, a
pack, a discount, a playable advantage, or anything else with value.

> **This is the one collection mechanic a regulator has explicitly outlawed.**
> On 18 May 2012 Japan's Consumer Affairs Agency ruled that "complete gacha" —
> kompu gacha — is prohibited *card matching* under the Act against Unjustifiable
> Premiums and Misleading Representations, effective 1 July 2012. The banned
> shape is precise: **a prize for completing a set of random items.** GREE's and
> DeNA's shares fell more than 20% around the reports.

Daglabs is a set, packs are random, and packs are paid. All three halves of that
prohibition are already true here, so the only thing keeping the catalogue clear
of it is that finishing it pays out nothing.

**The enforcement is that titles are DERIVED, not granted.** `titlesFor()` is a
pure function of what `js/discovery.js` says the wallet has held. There is no
award step, nothing is written when a title is earned, and there is no claim
endpoint — so there is no code path from completion to `mint()`, and one cannot be
added without dismantling the file. Compare `js/campaign.js`, where beating a
duelist **does** mint a card and therefore needs a server, a replayable match log
and a client whose win state is never trusted; none of that machinery exists in
`titles.js` because a title is worth nothing, so nobody has a reason to lie about
one.

Two consequences worth keeping:

- **A title cannot be lost.** Discovery is a memory that can only add, so trading
  a card away leaves the title standing — the same rule the catalogue follows.
- **The panel says there is no prize, out loud.** `COMPLETION_NOTE` is in
  `titles.js` beside the rule, not in the page, so a page cannot soften it
  without editing the module that explains why it is there. A completion tracker
  that says nothing about the payout is one that looks like it is building toward
  a payout, and a player who assumes a card is coming has been misled by
  omission.

The panel is also deliberately **not** styled as a trophy case — no gold, no
glow, no badges. A tracker that looks like a prize display is the visual form of
the same implication.

## A card back may never say which card it is

The battle board's face-down cards use **rendered back art**, one of a set listed in
`data/cardbacks.json`. Everywhere else on the site shows the **drawn** back (house emblem,
DAGLINGS, KASPA L1, block field).

> **The variant may never derive from the card** — not its species, finish, roll, id or
> serial. That would be a fingerprint on a face-down card, readable by anyone who learned
> the mapping, and `createCardBack()` exists precisely so a rival's card carries nothing to
> read.

The one permitted input is the **board slot index**, because position is already public.
`pickBack()` in `js/card-back.js` takes nothing else, and that is also what makes the art
battle-board-only by construction: it returns art for an integer slot and null otherwise, so
`js/battle-page.js` passing the slot for a board card and nothing for a hand card is the
whole of the rule. The drawn back is built underneath either way, so a failed image needs no
handling.

**The number of variants is written down nowhere.** `scripts/cut-cardbacks.mjs` globs
`assets/brand/cardback-*.png` and generates the list; the service worker reads that list at
install rather than naming files. Adding a back is a PNG and `npm run assets`.

The silhouette is the real art, thresholded and multiplied against a lit window — **not** a
plain `brightness(0)`. The art is creature *and* void baked into one opaque PNG, so blacking
it out blacks out the whole rectangle and the shape goes with it. See `.dc-card--silhouette`
in `css/card.css`.

## A deck is a list of card IDs

`js/decks.js`. A decklist names **specific physical cards by serial**, not species and not
counts of species. Two consequences, both deliberate:

- **One card can sit in several decklists.** A decklist is a plan, not a container — nothing
  is moved or locked by being listed. You cannot play two decks at once, so nothing has to
  stop you planning two that share a card.
- **A deck can go stale underneath you.** Trade a card away and the deck that listed it is
  short one card that no longer exists in your wallet. It is **not silently dropped** — it is
  flagged, and the deck is invalid until it is removed or replaced. Quietly editing somebody's
  decklist because the chain moved is worse than telling them.

**Ownership is never stored in a decklist.** The wallet is the authority on what is held;
`decks.js` holds intentions and takes holdings as an argument whenever it needs to know
whether an intention is still legal. That is what keeps it true when the wallet goes real.

A play deck is **exactly 50 cards** (RULES §7). An invalid deck still **saves** — building is
a process, and a builder that refused to remember 37 cards until you found the other 13 would
be unusable — it just cannot be **played**.

One deck per wallet is **active**, and the battle tab plays it: `activeDeckSpecs()` translates
serials into the engine's `{species, level, atk, def, finish}`. With no valid active deck the
battle tab deals a generated one **and says so** — falling back silently would have somebody
who traded a card out of their deck playing a stranger's cards and wondering why.

## Cards sort the same way everywhere

`js/card-sort.js`. Default is **name A–Z, then level descending, then finish** (purple, gold,
red, holo, blue). Name first because finding a card means finding a creature; level inside a
name because copies of a species are told apart by their roll. Every comparator ends on
serial, or two identical cards reshuffle between renders.

My cards, the builder's collection pane and its deck pane all import it. A card that is third
in one list and thirtieth in another is a card you cannot find twice.

## Lists of a wallet's cards are PAGED

`js/paginate.js`, 50 to a page, on My cards, the builder's collection pane and the trade
picker — the lists that grow with the wallet. Two rules:

- **Only the current page is in the DOM.** Not hidden — absent. Hiding the other 350 keeps
  every cost that made paging necessary (layout, image decode, foil paint) and buys only the
  scrollbar.
- **The page is in the URL** (`?page=3`), so it survives a refresh, a shared link and the
  back button. Paging uses `pushState`; a filter change uses `replaceState`, because page 1
  of a new filter is not somewhere you have been.

Order is always filter → sort → paginate, or page 3 stops meaning the third page of what you
are looking at.

**Daglabs is paged the same way**, 50 cells a page with the pager above and below the grid,
in COLLECTION order (never sorted — every cell keeps its number), silhouettes counting as
cells. Its type and class filters and its search (`?q=`) apply across every page. **The search
finds a silhouette by its NUMBER only** — matching an undiscovered cell by name would light it
up as the answer, which is the spoiler the silhouette exists to withhold.
`scripts/clicks/daglabs-pager.mjs` asserts both, and was shown failing with each broken.

Full-art cards animate their foil forever, so every paged grid also runs `watchFoils()` from
`js/card.js`, which pauses the foil of any card scrolled out of view.

## Species vs. individuals

The single most important distinction in this codebase:

- **A species** is what a creature *is* — type, class, art, flavor, and the **band**: the
  range of block widths it can surface from. Species carry **no stats**.
- **An individual** is one *roll* of that species: `{ level, atk, def }`. Level rolls inside
  the band; `atk + def` always equals `2 × level`.

So `data/daglings.json` holds species only. Never add `level`, `atk` or `def` to it.

**Evolution needs no code.** A final form can't roll weak because its band's floor is high; a
base form can't roll strong because its ceiling is low. The band is the only gate —
`evolves_from` / `evolves_to` are lineage metadata, not rules.

## The wallet is a STUB

`js/wallet.js` is **fake**. There is no chain behind it. It exists so the UI
could be built and reviewed before real integration, and so that integration is
a single-file change.

**Everything reads wallet state through that module and nothing else may know
it is fake.** No page, component or stylesheet branches on "is this real" — if
you find yourself wanting to, the seam is in the wrong place.

The stub: `connect()` waits ~700ms then returns a hardcoded `kaspa:` address;
`getHoldings()` returns four sample holdings; the session persists in
`localStorage` so it survives a reload.

Replacing it means rewriting `js/wallet.js` **only**, keeping this contract:

| export | must do |
| --- | --- |
| `connect()` | `Promise<address>`, **rejecting** if the user declines |
| `disconnect()` | forget the session |
| `getAddress()` / `getStatus()` / `isConnected()` | current state, synchronously |
| `getHoldings()` | `Promise<Holding[]>` for the connected address |
| `subscribe(fn)` | fire on every change, and once immediately |
| `truncateAddress(a)` | presentation only |

A **Holding is one individual**, not a species:
`{ speciesId, roll: { level, atk, def }, finish, serial }`. Its roll must be
legal — level inside the species band, `atk + def === 2 × level`. The card
component renders whatever it is handed and will print nonsense without
complaint, so `js/deck.js` runs `validateRoll()` and warns.

Things the stub does **not** simulate and a real implementation must handle: no
wallet extension installed, a locked wallet, the user rejecting the approval,
network failure reading holdings, the account changing underneath, and paginated
holdings. The reject path is already wired at every call site.

**Vocabulary:** "wallet", "connect", "holdings" are *product* words and are
exempt from the mining-is-lore rule — but the rest of the boundary still
applies. Nothing in this flow may imply the reader runs a miner.

## Settlement is a STUB too

`js/trade.js` owns every trade rule; `js/stub-ledger.js` is the fake chain.
Pages call `trade.js` and render what it says — **no page contains trade logic.**

**Why the ledger is its own file and not part of `wallet.js`:** a real wallet API
is *read-only*. Settling doesn't write to a wallet; it changes chain state, and the wallet
then reports the new balance. Giving `wallet.js` a "move these cards" call would bake in a
promise no real wallet can keep. So the ledger is modelled as what it is — shared state a
wallet reads and a settlement layer moves entries within. When both go real, `stub-ledger.js`
is deleted and neither of the other two changes shape.

**Purchase and mint have the same seam: `js/mint.js`.** Paying for a product, holding and
opening sealed packs, and minting cards (a pack's contents, a Story reward) are imported from
there, never from `stub-ledger.js`. Today it only re-exports the stub; when those writes go to
a server it is the file that changes, and `shop-page.js` and `story.js` do not. Only the
dev-only demo seeding (`deck.js`, `dev-deck.js`) still reaches into the stub directly.

**The safety property, which is the one rule not to soften:**

> Any change to either side's cards voids **both** signatures.

A signature means "I agree to exactly these cards". If the other side can alter the contents
after you sign, your signature means nothing. Every mutation routes through `touch()`, which
resets both and records a reason the UI narrates.

Other rules the stub enforces for real: you can only offer cards your connected wallet holds;
a card can't sit in two active trades; `settle()` runs only at `signed_both` and **actually
moves the instances**, so My Deck tells the truth afterwards. Statuses: `open → negotiating →
signed_one → signed_both → settled | declined | expired`.

What a real implementation must add, none of which the stub simulates: authenticating the
signer (a signature here is a boolean, not a signature over the trade contents), one party
vanishing mid-trade, a real expiry clock, settlement failing *after* both signatures, and
reconciling when the chain disagrees with the local view. Every call is already async-shaped
and returns `{ok}` / `{ok:false, error}` rather than throwing, so server-mediated settlement
first and on-chain escrow later both fit **without the API changing**.

**Directed offers** (`to: <address>`) are not built. `trade.toAddress` exists, always null —
set it at creation and filter on it in `browseListings()`.

**Dev-only second party.** The stub ships a counterparty holding four cards, and the trade
page shows an "act as other side" toggle so the loop can be walked solo. It is gated on
`isDevServer()` — the same `/__assets.json` check as the stale-art banner — so it cannot
reach production.

**Copy:** trades are *offers* and *swaps*. Neither side ever pays; nothing is bought or sold.
The word is trade.

### Pages

Real pages with tabbed nav, not one scrolling page:

- `index.html` + `js/home.js` — Home: hero, the Tangling, the DAGnight strip.
- `daglabs.html` + `js/daglabs.js` — **Daglabs**, the in-world catalogue: the full grid, with
  its own finish tab row (Blue · Holo · Red · Gold · Purple) and type/class filters. `?finish=`
  deep-links a finish and the tab row keeps the URL in step. This was the Roster;
  `roster.html` is kept as a redirect to it (see below).
- `battle.html` + `js/battle-page.js` — Battle: a duel against the house AI. The rules are
  `js/battle-engine.js`, which is pure and DOM-free; the UI never edits state itself.
- `trade.html` + `js/trade-page.js` — Trading. Three views behind `?view=`: `board`,
  `create`, `room`. Cards committed to an active trade show an "in trade" badge on My Deck.
- `deck.html` + `js/deck.js` — My Deck, in two tabs behind `?tab=`: **My cards** (the
  connected wallet's holdings) and **Build my decks** (`js/deck-build.js`). **The only page
  that renders individuals rather than species examples** — every other page seeds a roll
  from the species id for stability, while this one prints the roll and finish each card was
  minted with. It is where the species/individual split earns its keep.
- `js/chrome.js` — the nav and footer, **injected, not duplicated**. Pages carry
  `<div id="nav-mount">` and `<div id="footer-mount">`; `mountChrome("home"|"daglabs")` fills
  them and marks the current tab. Add a page to `PAGES` there, not to every HTML file.
- `roster.html` — **a redirect to `daglabs.html` and nothing else.** There is no build step
  and no server config (`tools/serve.py` is a static file server), so a 301 is not available;
  it carries the query string across and declares `daglabs.html` canonical. Keep it: the
  footer linked there for the whole first build, and the docs still reference it.
- `dev/card-material-preview.html` and `dev/pack-preview.html` — dev previews of the card
  and the pack. They live in `dev/` so the service worker does not precache them into every
  installed reader's app; each carries `<base href="/">` so its paths resolve from the root.
- `css/site.css` — page chrome that more than one page can match. A rule only one page can
  match is in that page's file — `css/home.css`, `daglabs.css`, `deck.css`, `trade.css` —
  linked straight after site.css, in site.css's original order and with its share of the
  MOBILE PASS. Those files now win every specificity tie against site.css, so read the
  header of one before moving a rule between them. Keep selectors in all of them OFF card
  internals (see below).
- `js/card.js` — `createCard(species, roll, { finish, season, number, eager })`. The back
  (`js/card-back.js`) and the click-to-showcase (`js/card-showcase.js`) are split out and
  re-exported from `card.js`, so pages import all three from there. It renders
  whatever roll it is handed; it does not generate or correct one.
- `js/roll.js` — `rollFor(species, seed)` produces an individual. Pure, seedable and
  isolated, because **this becomes the real booster roll logic**. Keep it free of DOM and
  data-loading. `validateRoll(species, roll)` checks the invariants.
  The site seeds by species id, so each species shows a stable example individual.
- `css/card.css` — the frame, plus the **locked** holo foil from `DAGLINGS_CARD_SPEC.md` §3.
  The 135° band angle, the `P=1180px` / `1668.77px` geometry and the fully-off-card glare
  endpoints each encode a fixed bug. Do not "tidy" those numbers.

### Running it

ES modules and `fetch` need a server, not `file://`:

```
python tools/serve.py          # http://localhost:8731/
```

Use this rather than `python -m http.server`. It is the same thing with caching switched off.

**The service worker does NOT register on the dev server**, and that is load-bearing
rather than incidental. `sw.js` is cache-first for css and js and never calls
`skipWaiting()`, so on localhost it served a stylesheet out of a previous session's
cache and went on serving it through reloads — hard reloads included, because the old
worker still controlled the page. That silently defeats the whole reason
`tools/serve.py` exists, and it is invisible: disk, server and rendered page all
disagree with nothing to say why. `js/pwa.js` now gates registration on the same
`/__assets.json` probe as every other dev affordance, and tears down any worker and
`daglings-*` cache it finds there (one reload for the clean render — unregistering
does not evict a live controller).

**`?sw=1` forces it back on**, which is how `npm run check:pwa` still exercises the
real worker. If you are testing PWA behaviour on localhost, use that flag.
Plain `http.server` sends no `Cache-Control`, so browsers apply heuristic freshness and can
keep serving an **old image after the file on disk has changed** — a normal refresh reloads
the HTML but not necessarily the art. That presents as "my art update didn't work" when disk,
server and page are all correct. If you ever do hit a stale asset, hard-reload (Ctrl+F5).

This is a dev convenience only. Real cache-busting for a CDN wants content-hashed filenames
or a generated manifest — the component cannot know a file's mtime at runtime, so there is no
no-build way to version art URLs per file.

### Public and private — every file is one or the other

**Pages deploys the whole repo root, so every tracked file is a URL on
daglings.com unless `_redirects` says otherwise.** Until v51 that included this
file, HANDOFF and every story and ops doc.

- **`PUBLIC.md` classifies every tracked file** as PUBLIC, PRIVATE-STORY
  (spoils the game: dialogue, cast, lore bible, unreleased roster) or
  PRIVATE-OPS (handoff, audits, design, research, dev scripts).
  `scripts/check-public.mjs` in `npm test` fails on an unclassified file.
  **Add a file, add its line.**
- **Private docs go in `docs/private/story/` or `docs/private/ops/`**, never
  loose in `docs/`, which holds only the public rules and types docs.
- **Three separate mechanisms, and they do different things.** `_redirects`
  keeps a path off the live site; `.gitattributes` `export-ignore` keeps it out
  of a `git archive` public mirror (HANDOFF §37); `docs/private/` is only where
  the files live. A new private *folder* needs all three thought about.
- **The story JSON the game loads** (`data/campaign.json`, `lore.json`,
  `scene.json`) is PRIVATE-STORY but stays in place and stays served.
- **Never publish this repository or its history** — every private doc ever
  written is in it, and the owner's email is on every commit. A public release
  is `git archive` of one commit into a separate repo (HANDOFF §37).

### Deploying — and the one thing to remember

Cloudflare Pages, no build command. **A push to `main` deploys
https://daglings.com; a push to any other branch gets a preview at
`https://<branch>.daglings.pages.dev`.**

**STANDING INSTRUCTION — bump `VERSION` in `sw.js` in the same commit as any
css or js change.** Everything but art is cache-first with no content hash (only
art URLs carry `?v=`), so the cache name is the only thing that tells an
installed reader to re-fetch. Forget it and they keep running the old
stylesheet forever, with nothing in the browser to say so. This stops being
necessary once the precache gets content hashes, and not before.

`404.html` exists so Pages stops answering unknown paths with `index.html` at
status 200 — which, under a cache-first worker, meant a typo'd art URL could
park an HTML document in the cache under an image URL. It needs its
`<base href="/">`; see HANDOFF §15.

## Sound

`js/sound.js` synthesizes everything from filtered noise and a couple of
oscillators, so the site ships no audio it has to wait on.

**Any synth sound can be overridden by a recording.** Drop a file at
`assets/sfx/<name>.mp3` (or `.wav`, `.ogg`), run `npm run assets`, and
`preload("<name>")` it somewhere ahead of the moment it is needed; the matching
export plays the sample instead — falling back to its synth silently if the
file will not decode.

**What exists is READ, never guessed.** `npm run assets` writes
`assets/sfx/manifest.json` (name → file with a content `?v=`), `js/sound.js`
fetches it once, and **a name it does not list is its synth with no request at
all**. It used to try `.mp3`, `.wav` and `.ogg` in turn — twelve 404s on every
page that opened a cutscene. The click harness now fails on any same-origin sfx
404, so a recording dropped in without `npm run assets` is caught. Names are
lowercase and hyphenated; the call site never carries an extension.

Wired today:

| sample | plays as |
| --- | --- |
| `crinkle.mp3` | the pack being swept away |
| `blue-holo-reveal.wav` | a holo's pause-and-shine |
| `red-reveal.mp3` | a red's |
| `gold-reveal.wav` | a gold's |
| `purple-pull.wav` | a purple's |

The reveal ladder is fully sampled. Length and level climb with the tier
(1.4s/0.34 for holo up to 2.4s/0.50 for purple) so the ladder is audible as
well as visible. The synth reveals are still there and still cover all four if
a file goes missing.

`sound.REVEAL_SAMPLE_NAMES` is the list to preload — take it from there rather
than retyping the names, so adding a finish cannot leave its sample unfetched.

The sample is not necessarily played whole, and there are two modes:

- `strongest: true` finds the **highest-energy window** of the buffer by
  scanning summed squares, trims to it, and normalises so its peak sits on the
  same ladder as the synths. Right for a *texture* — the crumple's interesting
  part is somewhere in the middle, and this survives the file being replaced
  with a longer or quieter take.
- the default plays **from the attack**. Right for a *stinger*: a reveal sound
  is composed to be heard from its start, and hunting for its loudest second
  would chop the front off it.

Either way the tail is faded in code to fit the moment it plays under.

Two rules that apply to sound the same way they apply to art:

- **Lowercase the extension.** `crinkle.MP3` works on Windows and 404s on a
  real web server. A case-only rename needs a two-step through a temp name or
  Git and the filesystem disagree about what changed.
- **Never before first interaction.** The AudioContext is not constructed
  until something asks to play, by which point a click has happened. Sample
  *bytes* are fetched without one (that needs no gesture) and decoded as soon
  as a context exists.

The audio toggle lives on the opening overlay, persists in `localStorage`, and
turning it off closes the context — which invalidates every decoded buffer, so
they are dropped and re-decoded from the kept bytes if it is turned back on.

## Music

`js/music.js`, one `<audio>` element per page. Battle duels play the two battle
tracks (a random first pick, then alternating — never the same twice running),
**every other page plays the menu track** (started once, from `mountChrome` in
`js/chrome.js`), Wren's campaign duel plays his.
**Which track plays where is `assets/BattleMusic/playlists.json`**; the sources
beside it are looped by `scripts/make-music.mjs` (in `npm run assets`) into
`assets/music/<id>.m4a` + `.ogg` and a manifest. The loop points are searched,
not chosen, with a 1 s crossfade at the seam; the waveform of every seam is in
`docs/private/ops/music-seams/`. **Those were checked by eye, never by ear.**

- **It starts as early as the browser allows, and never asks.** On load it
  probes with one `play()` of a silent clip: allowed (Chrome, on a page reached
  by a click from another of ours), the music starts then; refused, the refusal
  is caught silently and the first interaction ANYWHERE on the page starts it
  (tap, click, key; a scroll probes again). The listeners stay until something
  actually plays, because on iOS not every event unlocks audio. The session
  remembers it has interacted (`daglings.music.touched.v1`). Safari does not
  carry a gesture across pages, so there it is always the first interaction.
  **No prompt, no overlay, ever.**
- **Nothing is fetched until the browser has said yes** — not the manifest, not a
  track. `scripts/clicks/music.mjs` asserts zero requests in a fresh session.
- **Puppeteer's `page.evaluate` is a user gesture.** One `until()` and the page
  counts as interacted with, so the flow judges "without an interaction" from a
  bare `goto`, a wait, and the request log, before evaluating anything. A check
  that evaluates first would pass whether autoplay worked or not.
- **iOS: one tap unlocks both.** Inside that first touch handler, `unlockNow()`
  resumes the sfx AudioContext (`sound.unlock()`), creates the music context,
  and "blesses" the element with a silent `play()`; the element is
  `playsinline`. Volume goes through a GainNode, because iOS ignores
  `element.volume`. `navigator.audioSession.type = "ambient"` honours the
  silent switch where the browser supports it.
- **Never under a cutscene** — a `dg:scene` event from `js/cutscene.js` ducks it
  to zero. **One exception:** a duelist with his own track (Wren) starts it at
  half volume during his intro, and it comes up to full at the deal.
- **The menu track continues across every non-battle page** through sessionStorage
  (`daglings.music.menu.v1`); the battle page takes over and the menu resumes on
  return.
- **A track is fetched whole and played from a blob URL, never streamed.**
  Cloudflare Pages ignores Range and answers 200 with the whole file; Safari
  will not reliably play a source that does not answer 206, and Chromium treats
  one as unseekable, so the resume was silently dropped. The click check serves
  the music exactly as Cloudflare does (`tools/serve.py` answers 206, which is
  kinder than production) and was verified failing on the streaming version.
- **The service worker never touches `/assets/music/` or a Range request.**
- Prefs are `daglings.music.v1` (`on`, `volume`, default 25%): the battle
  page's Sound box (toggle, slider, Now playing) and the menu pages' footer
  toggle write the same one. It pauses with the tab hidden and fades out on game
  over.

## Asset pipeline

The **site** has no build step — it is static files and vanilla ES modules. The **art** does
have an offline pipeline, which is the only reason `package.json` and `node_modules` exist.
Nothing the browser loads is generated at runtime.

### Card art is COMPOSITED from cutouts — the cutouts are the source of truth

`assets/Daglings_NoBackground/<id>_blue.png` (and `<id>_red.png` where a red
render exists) are creature figures with **real transparency**.
`scripts/composite-cards.mjs` — the first step of `npm run assets` — stands each
one on a master void from `assets/masterbackgroundimage/` and writes the three
files a card reads:

| composite | from | written to |
| --- | --- | --- |
| full-art blue | `_blue` cutout on `cardbackground_3x4_blue.png` | `assets/daglings/<id>_blue.png` |
| windowed blue | `_blue` cutout on `card_background_4x4_blue.png` | `assets/daglings/square/<id>_blue.png` |
| full-art red | `_red` cutout (else **auto-red**) on `cardbackground_3x4_red.png` | `assets/daglings/<id>_red.png` |

Those are the paths the card already reads, so `js/card.js` did not change and
`sq/`, `thumbs/` and `manifest.json` are made from the composites. No windowed
red (red is always full-art); gold and purple stay CSS grades over the red.

> **Adding a species's art is: drop the cutout in, run `npm run assets`.**
> Never hand-edit `assets/daglings/<id>_blue.png`, `_red.png` or `square/` for a
> species that has a cutout — the next run overwrites it.

- **Nothing knows the roster.** Cutouts are globbed and matched to species by
  id through `data/daglings.json`. A cutout with no species entry is a warning,
  not a crash; a species with no cutout keeps its art untouched.
- **Alpha is checked, not assumed.** A cutout with too few transparent pixels
  or an opaque border is reported loudly and not composited.
- **Placement: as the generator framed it, then an eye.**
  `scripts/lib/placement.mjs` — pure, imported by the compositor AND the dev
  tool, so the preview cannot drift from the written art. **Full art** puts
  the whole cutout canvas on the 3:4 background **edge to edge** (uniform
  scale, no trim, no refit), so the creature sits exactly where the generator
  put it. **Windowed** stands the creature's whole trimmed body on the 4:4
  window master, scaled to the height of the window the card shows
  (`WINDOW_BAND`, derived from `css/card.css`, so change both together): top
  touching the top edge, bottom touching the bottom edge, nothing under the
  text box, centred left-right. **No centroid, no safe area, no edge fade** by
  default. Per species, only where the eye says so: `"art_scale"` (default
  `1`, about the frame's centre) / `"art_offset"` (`[x, y]` fractions of the
  frame, default `[0, 0]`), `"window_scale"` / `"window_offset"` for the
  square (defaulting to `1` / `[0, 0]` on their own — the window's fit is
  independent, so a full-art lift must not move it) and `"red_scale"` /
  `"red_offset"` for the red (falling back to `art_*`). The HANDOFF §34
  regeneration list is the set of species on a temporary `art_feather`. `"art_feather": true` fades a cut side left inside the frame;
  `"art_fit": "mass"` puts one species back on the old one-size fit (mass box,
  safe area, centre of mass, cut shift and fade). The old fit's 6% shift toward
  a cut side is what threw the windowed cards off-centre, toward their cuts.
  `crop_y` is unrelated and still only frames the `sq/` fallback crop.
- **A red is the red-block variant, in whatever palette the artist delivered.**
  A Dagling freed from a red block comes up different (its own colours,
  sometimes its own markings), not necessarily red and **never inverted by
  rule** — the red void is what marks it (DAGLINGS_LORE.md §6). So a delivered
  `_red` cutout is composited as it arrives and **never recoloured**; the plan
  throws if a hue move is ever asked of one. The card and Daglabs call the
  finish **"Red block"**, not "Red".
- **Auto-red is a placeholder.** A species with no `_red` cutout gets a red
  derived from its blue one by a hue *mirror* (blue ↔ red), lightness kept —
  never a photo negative — flagged `auto-red` and listed in
  `composites.json` → `needsRealArt.red` as needing real art. A red portrait
  somebody made by hand is **kept**, not overwritten by a guess. A `_red`
  cutout replaces either.
- **Freshness** is the pipeline's one content-hash rule (below): each
  composite's record in `sources.json` beside it holds the hashes of its
  cutout, its master and `scripts/lib/placement.mjs`, plus its recipe (the
  species' effective placement among it), so editing one species's
  `art_scale` marks exactly that species stale — and a flavor edit, nothing.
- **Tune by eye** at `/dev/composites.html` on the dev server: live canvases
  (full-art, red, windowed) drawn with the compositor's own placement module,
  a crosshair on the centre of mass, a faint one on the safe-area centre, the
  safe area and the mass box drawn;
  drag / nudge / scale / centre horizontally / reset per layout, and **Save**,
  which POSTs to `/__placement` — an endpoint that exists **only in
  `tools/serve.py`** — to write that species's keys into `data/daglings.json`
  (as text, in place, nothing else touched) and run
  `composite-cards.mjs --only <id>` plus the incremental derivative steps.
  `/dev/composites-sheet.html` shows the whole roster on one screen as the
  card shows it — full-art blue, red or windowed (`?view=`). The windowed tab
  crops each square to the card's window, draws its top and bottom edges, and
  **fails any card whose body does not touch both edges, crosses into the
  text box, or has uneven sides**, measured off the composite's pixels. **Judge sizes
  there, as one screen.** Both are dev-only (gated on `/__assets.json`), not in the nav,
  not precached. The "before" art is a one-time archive of 540px WebPs in
  `assets/daglings/precomposite/`; delete it whenever the comparison stops
  being useful.

HANDOFF §34 has the rule, every value set by eye and why, and the cutouts
that need regenerating rather than nudging.

### Renders that arrive with a checkerboard baked in

`assets/pack/pack-body-source.png` and `assets/brand/deck-stack-source.png` are
approved renders that ship a transparency **checkerboard as real pixels** — it
is not alpha. (So do the card backs and some portraits and scene cutouts:
`cut-cardbacks.mjs`, `cut-portraits.mjs` and `cut-scene-cutouts.mjs` handle theirs
the same way.) `scripts/cut-pack.mjs` and `scripts/cut-deck.mjs` flood it off
from the image border and write each one's delivered pair (a lossless PNG and
the WebP the browser loads). **A flood, never a global brightness threshold**:
both renders contain near-white artwork of their own — the pack's sashes and
specular, the deck's DAGLINGS wordmark — which a threshold punches straight out
and a flood cannot reach, because dark stock encloses it.

Both are under the same content-hash freshness rule as the creature art, so a
replaced source that is not re-cut is reported by `npm run assets:check` and by
the dev server. The delivered size is **2× the largest placement**; that multiple is
written down in each script beside the CSS value it is derived from.

### After ANY art change, run this

```
npm run assets
```

**STANDING INSTRUCTION — do not ask first.** Whenever art has changed, or a stale-derivative
warning fires (startup line, in-page banner, or `assets:check`), regenerate and commit the
result without checking in. It is a mechanical consequence of an art change, not a decision:
the alternative is a site that silently serves half-updated art.

That is the whole step. It regenerates everything stale across `sq/`, `square/`, `thumbs/`
and `manifest.json`, and skips everything current, so it is safe and fast to run always.

**Changing a PNG without running it leaves the derivatives stale**, and the symptom is
confusing: holo and gold pick up the new art (they use the portrait directly) while the
windowed layout keeps showing the old one (it uses the `sq/` crop). If art looks half-updated,
this is why.

Three guards make that hard to miss now, and **all three are the same check**:

| | |
| --- | --- |
| `npm run assets:check` | lists stale derivatives and why, exits non-zero — for CI |
| `python tools/serve.py` | prints a warning at startup if anything is stale |
| any page, in dev | shows a banner: "N stale art derivative(s) … Run `npm run assets`" |

The banner comes from `/__assets.json`, which only the dev server answers — in production the
fetch fails and nothing renders. The dev server does not judge freshness itself: it runs
`node scripts/assets.mjs --check --json` and caches the answer until something under
`assets/`, `data/` or `scripts/` changes. If node is missing or the check fails, the answer is
"unknown" and the banner stays **quiet** — a dev tool that cannot tell must not cry wolf.

Other commands:

```
npm install         # once; installs sharp
npm run assets:force  # rebuild everything, ignoring freshness
npm run crops         # crop review grid, for tuning crop_y
npm run serve         # the no-cache dev server
```

### Freshness is content, never mtime

**One rule, in one place: `scripts/lib/freshness.mjs`.** A derivative is current **iff** the
`sources.json` beside it records the content hashes of exactly the inputs that produced it,
plus its recipe, and those still match — and the derivative still hashes to what was written.

- **Why not mtime.** It used to be "stale when the source is newer". A clone, a new worktree
  or a CI checkout stamps every file with whenever git wrote it, so a fresh worktree reported
  100+ current derivatives stale, and the dev server lit its banner for them. Content does
  not care when git wrote it. **No timestamp is consulted anywhere in the rule** — the dev
  server's mtime scan only decides *when to re-ask*, never the answer.
- **The record** (one line per derivative): `by` (the step), `hash` (its own bytes),
  `inputs` (repo path → hash; text inputs hashed with CRLF folded, because this repo checks
  out with `core.autocrlf`), and `recipe` — the step's `RECIPE` version, sizes and encoder
  settings, and **the data fields that shape it, not the data file**: a composite's
  placement, a crop's `crop_y`, a share card's name/type/class/band/number. So a flavor edit
  restales nothing and an `art_scale` edit restales one species. Shared code that shapes
  output is an input (`scripts/lib/placement.mjs`, `scripts/lib/cut-backdrop.mjs`, and
  `make-og.mjs` itself, whose images are mostly its own drawing code).
- **Bump a step's `RECIPE`** when you change code in it that changes its output. That is the
  one thing the hashes cannot see.
- **Aggregates have no record**: `manifest.json`, `composites.json`, `data/cardbacks.json`
  and `data/scene.json` are compared with the exact text a build would write.
- **`npm run assets` = `node scripts/assets.mjs`**: all nine steps in order in one process
  (one hash cache — a full check is ~3.5s over ~480MB, ~1s of it hashing), and a check marks
  anything built from a stale derivative "upstream stale", so it lists what a build will
  write, not just the first link. Each step still runs alone (`node scripts/make-og.mjs --check`).
- `--check` is the same code path as a real run, so the check can never disagree with the
  build; a run over a current tree writes **nothing** (not even a sidecar). Records are written
  after the derivative, atomically, so a crash in between leaves it stale — the safe side.
- **Never hand-edit a `sources.json`.** `--adopt` (records existing derivatives that have no
  record as current, never overriding one that disagrees) exists only to bootstrap; it was
  used once, after a `--force` rebuild in a scratch clone reproduced every committed PNG and
  WebP byte for byte. HANDOFF §36 has the working.

Run `make-square` **before** `make-thumbs` — thumbs are made from whatever crops exist, which
`npm run assets` already sequences.

### Two art files per creature

Every creature ends up with **two** pieces of art, not one:

| file | shape | used by |
| --- | --- | --- |
| `assets/daglings/<id>_blue.png` | 3:4 portrait | full-art finishes (holo, red, gold) |
| `assets/daglings/square/<id>_blue.png` | **1:1, composited** (or natively generated, for a species with no cutout) | the windowed finish (plain blue) |

`assets/daglings/sq/` holds **crops** of the portrait — a stopgap so windowed cards render
before the generated square exists. The card prefers `square/` and falls back to `sq/`,
decided from the manifest rather than by trying a URL and catching the 404.

**Crops are temporary.** As each generated square lands in `square/`, that creature stops
using its crop automatically — no code or data change — and `make-square` stops writing it,
because a crop beside a real square is one no card can request. Today that leaves one crop:
Gravern, the species with no cutout. `crop_y` only ever affects the fallback, so don't bother
tuning it for a creature whose square already exists.

- `sq/` is the fallback crop. Crop window = full image width, anchored near the top. Nudge a
  single species with `"crop_y"` in `data/daglings.json`: `0` = flush top, `0.5` = centred,
  default `0.1`. No new art needed.
- **A card's srcset is two WebPs and nothing else:** `thumbs/` (400px, ~40 KB) and `w800/`
  (800px, ~100–160 KB), both written by `make-thumbs.mjs`. `sizes`, set per slot to its measured
  width, picks between them — 400 on a 1x screen, 800 on a 2–3x phone. **The full PNG
  (1.4–2.7 MB) is never a candidate**: it is parked on the img's `data-full` and fetched only
  when the card is opened in the showcase (`upgradeArt()` in `js/card.js`), decoded off-screen
  and then swapped in. When it was a 1086w candidate, any slot wider than 400 device pixels took
  it — Daglabs was 64 MB scrolled. This holds for every card, the home hero and the battle play
  card included; `eager` only means "fetch this first". HANDOFF §35 has the numbers.
- `manifest.json` maps each art path to a short **content** hash, which `card.js` appends as
  `?v=`. Content hash, not mtime — mtime changes on every clone and checkout, which would bust
  every viewer's cache for files that never changed.

### Adding a creature

1. Drop the **cutout** in `assets/Daglings_NoBackground/` as `<id>_blue.png` (and
   `<id>_red.png` when a red render exists — until it does, the red card is auto-red).
   The compositor writes the card art; see "Card art is COMPOSITED" above. Only a
   species with no cutout still takes finished art directly in `assets/daglings/`.
2. Add a species entry to `data/daglings.json` (a bare array of species):

```json
{ "id": "pinchill", "name": "Pinchill", "type": "Coolant", "classes": ["Insect"],
  "band": { "min": 1, "max": 2 }, "art": "pinchill_blue.png", "flavor": "..." }
```

`art` is the **blue variant's filename**. Other finishes come from swapping the variant token,
so `carapip_blue.png` implies `carapip_red.png` — only one filename is ever stored. An object
form (`"art": { "blue": "...", "red": "..." }`) names each variant outright.

**Keep art filenames lowercase.** Windows is case-insensitive but a real web server is not, so
a capitalised file that works locally 404s in production. Case-only renames also need a
two-step through a temp name, or Git and the filesystem disagree about what changed.

3. Run `npm run assets` and commit what it writes (the cutout included).

So: **cutout + JSON entry + `npm run assets`.** Skipping step 3 means the card has no
composite to show and the grid falls back to whatever art was there.

Optional: `"ability"` (printed instead of flavor), `"evolves_from"` / `"evolves_to"` (species
ids), `"art_scale"` / `"art_offset"` / `"window_scale"` / `"window_offset"` /
`"red_scale"` / `"red_offset"` (composite placement corrections, set by eye), `"crop_y"` (sq/ fallback-crop framing). The footer's collection number comes from the entry's
position in the file.

Flavor follows the LOCKED template in `DAGLINGS_LORE.md` §5: discovery/lore line + width-band
line + species character — with the type shown as **temperament, never named** (the type pill
already names it). If the flavor states the band, keep it in step with the `band` field.
