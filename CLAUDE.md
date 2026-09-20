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

`docs/DAGLINGS_BASE_ROSTER.md`'s header and `docs/DAGLINGS_TYPES_AND_CLASSES.md` carry the
current 12 classes and override anything older in RULES/LORE (e.g. Triblidag's width band is
**1–4**, not the 1–5 those two still print).

## Card system

- `index.html` + `css/site.css` + `js/home.js` — the front page (hero, the Tangling, roster,
  finishes, DAGnight strip, footer). Every card on it is the live component.
- `gallery.html` — renders one card per entry in `data/daglings.json`. `?finish=` deep-links a
  finish (`plain` · `holo` · `red` · `gold`).
- `js/card.js` — `createCard(dagling, { finish, season })`, the one card component.
- `css/card.css` — the frame, plus the **locked** holo foil from `DAGLINGS_CARD_SPEC.md` §3.
  The 135° band angle, the `P=1180px` / `1668.77px` geometry and the fully-off-card glare
  endpoints each encode a fixed bug. Do not "tidy" those numbers.

ES modules and `fetch` need a server — `python -m http.server` from the project root, not
`file://`.

### Adding a creature

Two steps, no code:

1. Drop the art in `assets/daglings/` as `<slug>_blue.png` (and `<slug>_red.png` when the red
   variant exists — red/gold fall back to the blue art until it does).
2. Add an entry to `data/daglings.json`:

```json
{ "number": 2, "slug": "pinchill", "name": "Pinchill", "class": "Insect",
  "type": "Coolant", "level": 2, "atk": 3, "def": 1, "band": [1, 4],
  "flavor": "..." }
```

Optional: `"ability"` (printed instead of flavor), `"art": { "blue": "...", "red": "..." }` to
override the filename convention, `"finish"` to pin one card's finish.

Flavor follows the LOCKED template in `DAGLINGS_LORE.md` §5: discovery/lore line + width-band
line + species character — with the type shown as **temperament, never named** (the type pill
already names it).
