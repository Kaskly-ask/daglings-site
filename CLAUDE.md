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

Litmus test: if a sentence could be read as an instruction to go run a miner, rewrite it.

## Brand

- **Background:** dark void `#0a0e16`
- **Accent:** Kaspa teal — a seafoam mint-teal, used as glowing squares
- **Fonts:** Chakra Petch (display/headings), IBM Plex Sans (body)

### Type colors

| Type    | Hex       |
| ------- | --------- |
| Heat    | `#ff6a3d` |
| Root    | `#6fe06a` |
| Ground  | `#d9a441` |
| Surge   | `#ffd23f` |
| Coolant | `#3fd9ff` |

## Project layout

- `assets/daglings/` — creature art, named `creature_finish.png`
- `assets/cards/` — card assets
- `assets/brand/` — brand assets
- `docs/` — game docs

## Working rule

**Read the game docs in `docs/` before designing anything.**

`docs/DAGLINGS_TYPES_AND_CLASSES.md` carries the current 12 classes and overrides anything
older in RULES/LORE. **Width bands are a live design decision, not a doc lookup** — they are
set in `data/daglings.json` and the docs lag them (Carapip is band **1–5**; the BASE_ROSTER
header still says every base species is 1–4). Take the data file as current.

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

## Card system

- `index.html` + `css/site.css` + `js/home.js` — the front page (hero, the Tangling, roster,
  finishes, DAGnight strip, footer). Every card on it is the live component.
- `gallery.html` — one card per species in `data/daglings.json`. `?finish=` deep-links a
  finish (`plain` · `holo` · `red` · `gold`).
- `js/card.js` — `createCard(species, roll, { finish, season, number, eager })`. It renders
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
Plain `http.server` sends no `Cache-Control`, so browsers apply heuristic freshness and can
keep serving an **old image after the file on disk has changed** — a normal refresh reloads
the HTML but not necessarily the art. That presents as "my art update didn't work" when disk,
server and page are all correct. If you ever do hit a stale asset, hard-reload (Ctrl+F5).

This is a dev convenience only. Real cache-busting for a CDN wants content-hashed filenames
or a generated manifest — the component cannot know a file's mtime at runtime, so there is no
no-build way to version art URLs per file.

### Adding a creature

Two steps, no code:

1. Drop the art in `assets/daglings/` as `<id>_blue.png` (and `<id>_red.png` when the red
   variant exists — red/gold fall back to the blue art until it does).
2. Add a species entry to `data/daglings.json` (a bare array of species):

```json
{ "id": "pinchill", "name": "Pinchill", "type": "Coolant", "class": "Insect",
  "band": { "min": 1, "max": 4 }, "art": "pinchill_blue.png", "flavor": "..." }
```

`art` is the **blue variant's filename**. Other finishes come from swapping the variant token,
so `carapip_blue.png` implies `carapip_red.png` — only one filename is ever stored. An object
form (`"art": { "blue": "...", "red": "..." }`) names each variant outright.

**Keep art filenames lowercase.** Windows is case-insensitive but a real web server is not, so
a capitalised file that works locally 404s in production. Case-only renames also need a
two-step through a temp name, or Git and the filesystem disagree about what changed.

Optional: `"ability"` (printed instead of flavor), `"evolves_from"` / `"evolves_to"` (species
ids). The footer's collection number comes from the entry's position in the file.

Flavor follows the LOCKED template in `DAGLINGS_LORE.md` §5: discovery/lore line + width-band
line + species character — with the type shown as **temperament, never named** (the type pill
already names it). If the flavor states the band, keep it in step with the `band` field.
