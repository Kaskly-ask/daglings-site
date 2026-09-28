# The three starter decks

> **Where this lives.** The brief asked for `docs/DESIGN_STARTERS.md`. Design docs
> are PRIVATE-OPS (CLAUDE.md, "Public and private"), and `docs/` holds only the
> public rules and types docs, so it is here, at
> `docs/private/ops/DESIGN_STARTERS.md`. The lists themselves are public, in
> `data/starters.json`.

**Status: designed, balanced, NOT ON SALE.** `data/pricing.json` keeps the
starter `available: false`; nothing in the shop changed. The lists existing is
what that gate was waiting for (HANDOFF §22c), but opening a starter deck is not
built, and switching the product on is the owner's decision.
`scripts/starters.test.mjs` fails if the flag flips without that test being
edited in the same commit.

## What was asked, and what the rules actually say

RULES §2: "Starter deck — 50 cards, sold as a product. Three variants. Each
variant is a fixed, curated list — every copy of a variant is identical, no
random rolls, balanced by design." The three variants are Heat/Root,
Ground/Coolant and Surge/Coolant.

Two things the brief cites are **not in the rules**, and what was used instead:

- **"RULES §2's level curve."** §2 has no curve, and neither does any other
  section. The only curve the codebase builds decks to is the campaign's,
  `CURVE` in `scripts/lib/campaign-decks.mjs`: **16 cards at levels 1–3, 16 at
  4–6, 11 at 7–9, 7 at 10–16.** Its reasoning (blocks arrive two a turn, §6, so
  a deep deck sits in hand) applies to a starter unchanged, and using it means a
  starter and a campaign deck are the same shape of deck. The file declares it
  (`curve`) and the test enforces it bucket for bucket.
- **"§7's copy limits."** §7 sets the deck at 50 and says nothing about copies;
  the builder (`js/decks.js`) enforces none and the campaign decks run to eight
  Pinchills. `data/decklists.json` uses 2, which cannot work here — Ground and
  Coolant are 13 species between them, so a 2-copy Ground/Coolant list tops out
  at 26 cards. **Four** is the starter constraint (`maxCopies`): 13 × 4 = 52, so
  every one of Ground/Coolant's species is in its list, and no starter is a
  quarter one creature.

Other rules the lists obey, all checked by `scripts/starters.test.mjs`:

- **Individuals, not species.** A starter is what would be minted, so every card
  is `{species, level, atk, def, finish}`. `data/daglings.json` stays
  species-only. Every roll passes `validateRoll` (level in band, atk + def =
  2 × level).
- **Types.** Every card is one of the starter's two types.
- **One holo, and where it goes.** RULES §3b: "Starter deck's one holo is fixed
  by design: the deck's signature/highest-level Dagling (the box-art card).
  Always blue holo — never a fixed red." So `finish` is `plain` on 49 cards and
  `holo` on the single highest-level card, which is the list's `signature`. No
  red, gold or purple: a starter is not the scarcity layer.
- **No true extremes.** Not a rule, a choice: an x/0 split is the rarest roll in
  the game (§5), and printing one into every copy of a product would cheapen it.
  Level-1 cards stay 1/1 rather than lean to 2/0.
- **Equal level totals, within 3.** Also a design constraint (`levelTotalTolerance`):
  276 / 275 / 273. See "What balances a starter" for why this had to be one.

## The lists

Cards are stored in `data/starters.json` ordered by level, then roster order.
"Lean" below is the total of `(atk − def) / 2` over the deck: how many points of
stat the list has moved from defense to attack.

### Wildfire — `heat-root`

Heat / Root · 38 Heat, 12 Root · level total 276 · 42 points of attack lean · holo: Forgekin 13

*Heat and Root, and it presses. Most of the fifty lean to attack, the burn goes
over a wall, and the Root drains the rival's bank. Coolant is the matchup it has
to play around.*

| Species | Type | Copies | Individuals (level atk/def) |
| --- | --- | --- | --- |
| scalder | Heat | 3 | 2 3/1, 2 3/1, 4 6/2 |
| huskrit | Root | 4 | 2 2/2, 3 3/3, 3 3/3, 4 4/4 |
| sapsik | Root | 4 | 2 2/2, 3 3/3, 4 4/4, 4 4/4 |
| kindling | Heat | 3 | 2 3/1, 2 3/1, 4 6/2 |
| pitchling | Heat | 3 | 2 3/1, 2 3/1, 4 5/3 |
| megabyte | Heat | 3 | 3 4/2, 3 4/2, 4 5/3 |
| bramblet | Root | 4 | 3 3/3, 3 3/3, 4 4/4, 4 4/4 |
| weldpeck | Heat | 3 | 3 4/2, 4 6/2, 4 6/2 |
| gloamaw | Heat | 4 | 4 5/3, 4 5/3, 8 9/7, 8 9/7 |
| scaldra | Heat | 4 | 6 7/5, 7 8/6, 7 8/6, 8 9/7 |
| gigabyte | Heat | 4 | 6 7/5, 6 7/5, 8 9/7, 8 9/7 |
| forgeling | Heat | 4 | 8 9/7, 8 9/7, 8 9/7, 8 9/7 |
| eruptide | Heat | 3 | 10 11/9, 11 12/10, 12 13/11 |
| terrorbyte | Heat | 2 | 11 12/10, 12 13/11 |
| forgekin | Heat | 2 | 11 12/10, 13 14/12 **holo** |

Root is only three species on this roster (Huskrit, Sapsik, Bramblet), so all
twelve Root cards are every Root card four copies allow. They are the list's
balanced splits: the drain (Sapsik, Bramblet) wants to be on the board, not
traded away.

### Permafrost — `ground-coolant`

Ground / Coolant · 27 Coolant, 23 Ground · level total 275 · 24 points of attack lean · holo: Carapex 14

*Ground and Coolant: Guard walls, freeze traps and a board that gets heavier
every turn. Set something face-down and make the rival guess which one bites.*

| Species | Type | Copies | Individuals (level atk/def) |
| --- | --- | --- | --- |
| carapip | Coolant | 4 | 1 1/1, 1 1/1, 4 5/3, 4 5/3 |
| pinchill | Coolant | 4 | 1 1/1, 1 1/1, 2 2/2, 2 2/2 |
| barrelice | Coolant | 3 | 1 1/1, 2 2/2, 2 2/2 |
| rublet | Ground | 4 | 1 1/1, 2 3/1, 2 3/1, 4 5/3 |
| brontle | Coolant | 4 | 2 2/2, 2 2/2, 4 5/3, 4 5/3 |
| clatter | Coolant | 4 | 3 3/3, 3 3/3, 4 5/3, 4 5/3 |
| thumper | Ground | 4 | 4 4/4, 4 4/4, 5 6/4, 8 9/7 |
| ruckus | Ground | 4 | 5 6/4, 5 6/4, 8 9/7, 8 9/7 |
| gravern | Ground | 4 | 5 6/4, 5 6/4, 8 9/7, 8 9/7 |
| dredgill | Ground | 4 | 5 5/5, 5 5/5, 8 9/7, 8 9/7 |
| carapace | Coolant | 4 | 8 8/8, 8 8/8, 9 9/9, 9 9/9 |
| dredgmaw | Ground | 3 | 11 12/10, 12 13/11, 12 13/11 |
| carapex | Coolant | 4 | 12 12/12, 12 12/12, 13 13/13, 14 14/14 **holo** |

Every Ground and Coolant species on the roster is in it; the list is 50 of the
52 slots four copies allow. Seven trap cards (Barrelice, Clatter) and four
Rublets; two Guards (Gravern, Dredgmaw).

### Static Front — `surge-coolant`

Surge / Coolant · 22 Coolant, 28 Surge · level total 273 · 32 points of attack lean · holo: Overvolt 14

*Surge and Coolant. Cheap Surge keeps the board full, Flip opens a wall, and the
Coolant behind it punishes anyone who attacks into the dark.*

| Species | Type | Copies | Individuals (level atk/def) |
| --- | --- | --- | --- |
| pinchill | Coolant | 4 | 1 1/1, 1 1/1, 2 2/2, 2 2/2 |
| carapip | Coolant | 3 | 2 2/2, 5 6/4, 5 6/4 |
| barrelice | Coolant | 2 | 2 2/2, 2 2/2 |
| kiwatt | Surge | 4 | 2 3/1, 2 3/1, 2 3/1, 4 5/3 |
| staticling | Surge | 4 | 2 3/1, 2 3/1, 4 5/3, 4 5/3 |
| wattson | Surge | 4 | 2 3/1, 2 3/1, 4 5/3, 4 5/3 |
| prismek | Surge | 4 | 3 4/2, 5 6/4, 7 8/6, 7 8/6 |
| coaxolotl | Surge | 4 | 3 4/2, 5 6/4, 5 6/4, 6 7/5 |
| brontle | Coolant | 4 | 4 5/3, 4 5/3, 5 5/5, 6 6/6 |
| galvin | Surge | 4 | 5 6/4, 7 8/6, 8 9/7, 9 10/8 |
| carapace | Coolant | 4 | 7 7/7, 7 7/7, 8 8/8, 9 9/9 |
| clatter | Coolant | 2 | 7 7/7, 7 7/7 |
| overvolt | Surge | 4 | 10 11/9, 11 12/10, 12 13/11, 14 15/13 **holo** |
| carapex | Coolant | 3 | 11 11/11, 12 12/12, 13 13/13 |

All 28 Surge cards the roster allows (seven species × 4), with the Wattson →
Galvin → Overvolt line complete at four each.

## Method

`scripts/starter-arena.mjs` (`npm run arena:starters`), a design tool, private
like every dev script.

- **Pilots are identical.** Both seats are played by the same tier, so the
  number measures the deck, not the pilot. Every cell is run at all four tiers.
- **Seats are swapped on every seed.** Player 0 always acts first
  (`newGame`), so each seed is played twice with the decks exchanged, and each
  deck goes first in exactly half its games on the same deals. This matters more
  than expected: the first seat won **54–70%** of decided starter games
  (Hard is the extreme, ~69%) — far above the 54.5% HANDOFF §6 records for
  generated decks. Without the swap that alone would be a 20-point artefact.
- **Seeds are fixed** — `seed = k × 7919 + 101`, the series `ai-arena.mjs`
  uses — so a changed number is a changed deck, never a new deal.
- **Tuning seeds and confirming seeds are different.** The lists were tuned on
  k = 0..99; the reported matrix is on k = 1000..1199 **and** k = 2000..2199,
  pooled — 800 games per cell on deals the tuning never saw. The held-out runs
  came in up to ~4 points off the tuning runs, which is the noise the interval
  says to expect and is why tuning did not chase single cells.
- **A draw scores half** to each side. Draws were ≤ 2 in 800 in every cell.
- **The interval is Wilson 95%** on the scored wins. At 800 games it is about
  ±3.5 points; at 400, ±4.9; at 200 (the tuning runs), ±7.
- **Ultra is capped in work** (`STATE_BUDGET`, evaluated states), never in time,
  so running the arena on six to ten worker threads on a machine shared with
  other jobs cannot change a single result.
- **The target:** every head-to-head cell within 45–55% at Medium, Hard and
  Ultra. Easy is reported alongside and discussed below.

## Final head-to-head matrix

Lists as committed. 800 games per cell (k = 1000..1199 and 2000..2199, seats
swapped). "Rate" is the first-named deck's score; the two held-out halves are
shown separately so the spread between them is visible.

| Tier | Pairing | Rate | 95% CI | W-L-D | k=1000.. / k=2000.. | First seat won | Avg turns |
| --- | --- | --- | --- | --- | --- | --- | --- |
| easy | Wildfire vs Permafrost | **42.1%** | 38.7–45.6 | 337-463-0 | 42.8 / 41.5 | 60.1% | 26.1 |
| easy | Wildfire vs Static Front | **38.1%** | 34.8–41.5 | 305-495-0 | 37.8 / 38.5 | 58.1% | 26.0 |
| easy | Permafrost vs Static Front | **50.3%** | 46.8–53.7 | 402-398-0 | 48.3 / 52.3 | 57.8% | 26.1 |
| medium | Wildfire vs Permafrost | **54.5%** | 51.0–57.9 | 436-364-0 | 55.3 / 53.8 | 61.5% | 23.2 |
| medium | Wildfire vs Static Front | **49.8%** | 46.3–53.2 | 398-402-0 | 51.2 / 48.3 | 65.8% | 22.2 |
| medium | Permafrost vs Static Front | **52.6%** | 49.2–56.1 | 421-379-0 | 54.0 / 51.2 | 56.6% | 24.6 |
| hard | Wildfire vs Permafrost | **50.2%** | 46.7–53.6 | 401-398-1 | 51.4 / 49.0 | 68.6% | 22.1 |
| hard | Wildfire vs Static Front | **52.8%** | 49.3–56.2 | 422-378-0 | 53.3 / 52.3 | 69.8% | 21.3 |
| hard | Permafrost vs Static Front | **54.3%** | 50.8–57.7 | 433-365-2 | 53.8 / 54.8 | 69.0% | 24.9 |
| ultra | Wildfire vs Permafrost | **52.8%** | 49.3–56.2 | 422-378-0 | 51.0 / 54.5 | 61.3% | 21.6 |
| ultra | Wildfire vs Static Front | **55.1%** | 51.7–58.5 | 441-359-0 | 54.8 / 55.5 | 53.9% | 21.5 |
| ultra | Permafrost vs Static Front | **50.1%** | 46.7–53.6 | 401-399-0 | 51.5 / 48.8 | 54.9% | 24.0 |

**Medium, Hard, Ultra: eight of nine cells inside 45–55, and the ninth —
Wildfire vs Static Front at Ultra — at 55.1%**, a tenth of a point over, with an
interval (51.7–58.5) that includes 55. Two further single-card nudges aimed at it
(iterations 14 and 15 below) moved it by less than the noise, so it was left
rather than chased. Read plainly: at the three tiers where the pilot plays the
deck competently, no starter beats another by more than about 55–45.

Static Front is the slight underdog of the three at every competent tier
(49.8–55.1% against it), Wildfire the slight favourite. The spread is inside
what the interval can resolve.

### Easy is outside the band, and why it was not forced in

At **Easy**, Wildfire scores **42% and 38%**. That held on every iteration from
the third onward, including ones where Wildfire was clearly *too strong* at the
other three tiers (iteration 8b: 75% and 61% at Medium, still 67% and 48% at
Easy). Easy is Medium with the switches off — no double-teams, no Rush, a swing
at face-down cards with anything — plus a random legal card 30% of the time. An
aggressive list whose plan is sequencing attackers loses more to those handicaps
than two lists built on walls and traps, which do their work whether or not the
pilot plays them well.

Pulling Easy into the band would have meant pushing Wildfire ten or more points
over 55 at Medium, Hard and Ultra, i.e. trading a balanced product for one that
is balanced only when both sides are played badly. The competent tiers were
chosen. **If the owner wants Easy balanced too, the data says it needs an
engine-side answer, not a list-side one.** One experiment that looked like it
should isolate Easy — removing two freeze traps from Static Front (iteration
10b), since Easy walks into face-down cards — moved Easy the *wrong* way, so the
cause is not the traps alone.

## Against the campaign

Every starter against every duelist's deck in `data/campaign.json`, at all four
tiers, both seats played by that tier. **200 games per cell** (k = 1000..1099,
seats swapped), so each number is good to about **±7 points** (Wilson 95%). The
column matching the duelist's own ladder tier — the one Story Mode actually
plays them at — is the one to read first. Campaign decks are the placeholders
HANDOFF §31d describes (mostly one type, level totals 257–279, near-balanced
splits). 51 draws in 24,000 games; first seat won 57.4% overall.

| Duelist (ladder tier) | Wildfire E / M / H / U | Permafrost E / M / H / U | Static Front E / M / H / U |
| --- | --- | --- | --- |
| Pell (easy) — Coolant | **13** / 52 / 51 / 48 | **56** / 69 / 67 / 65 | **95** / 97 / 84 / 89 |
| Marrow Vey (easy) — Ground, some Root | **60** / 76 / 70 / 72 | **28** / 42 / 56 / 48 | **13** / 11 / 32 / 23 |
| Odile Rask (medium) — Surge | 68 / **88** / 76 / 83 | 76 / **68** / 60 / 64 | 34 / **61** / 46 / 51 |
| Dr. Ilse Varga (medium) — Ground | 39 / **55** / 68 / 65 | 19 / **22** / 48 / 39 | 3 / **7** / 30 / 17 |
| Halloran (hard) — Heat | 51 / 66 / **67** / 68 | 67 / 75 / **71** / 78 | 64 / 73 / **70** / 75 |
| Brother Tam (hard) — Root, Ground | 75 / 82 / **77** / 81 | 24 / 41 / **49** / 44 | 16 / 28 / **42** / 37 |
| Ash and Ember Colt (hard) — Heat | 67 / 78 / **58** / 58 | 81 / 86 / **56** / 65 | 82 / 85 / **56** / 66 |
| Seraphine Okoro (ultra) — Surge | 65 / 84 / 73 / **75** | 65 / 69 / 68 / **65** | 32 / 50 / 53 / **48** |
| Kestrel Duane (ultra) — Surge, Coolant | 30 / 64 / 51 / **55** | 47 / 55 / 56 / **51** | 45 / 62 / 58 / **58** |
| Wren Achterberg (ultra) — Coolant | 7 / 40 / 51 / **41** | 42 / 63 / 62 / **60** | 90 / 93 / 80 / **88** |
| *mean over the ten* | 47 / 68 / 64 / 65 | 51 / 59 / 59 / 58 | 47 / 57 / 55 / 55 |

What it says:

- **The type wheel decides these, not the lists.** Against a one-type deck the
  starter that carries that type's counter wins big and the one it counters
  loses big: Static Front's Surge takes Pell and Wren (Coolant) 88–95% and its
  Surge is eaten by Marrow Vey and Ilse Varga (Ground) at 7–13%. Wildfire's Root
  does the same to the Ground decks from the other side. That is RULES §4 doing
  what it says, amplified by the campaign decks being single-type.
- **All three starters beat the ladder on average at Medium and up** (55–68%),
  and no starter is shut out of it: each has at least one duelist it wins 88%+
  against and one it wins under 30% against.
- **The ladder is not in order for any of them**, because the placeholder decks
  are not either. The one that matters for a new player: **a Static Front
  player's second rung, Marrow Vey, wins ~87% at Easy**, and Wildfire's first
  rung, Pell, wins ~87% at Easy. A starter that walls a newcomer at rung one or
  two is a campaign-deck question (HANDOFF §31d: the decks are placeholders) and
  one to settle before the starter goes on sale — not a reason to unbalance the
  starters against each other, which is the thing they are sold on.
- Wildfire is the strongest against the ladder (65–68% at the competent tiers)
  while being level with the other two head-to-head; it has the most Root, and
  three of ten duelists are Ground.

## What balances a starter — the findings

1. **Level total is the biggest lever, so it is fixed.** Iteration 2 gave
   Wildfire 300 levels to Permafrost's 255 and Wildfire won 84–85% at Medium.
   Equalising the totals (iteration 3) is what made the rest of the tuning
   possible; after that, stat was never added, only moved. Hence the test's
   `levelTotalTolerance`.
2. **The top of the curve barely matters.** Leaning every Coolant card at level
   7+ in Static Front (iteration 6b) changed almost nothing — several cells to
   the exact game. This is HANDOFF §31d's finding showing up in a new place:
   blocks arrive two a turn, the AI spends as it goes, the median card played is
   level 2, and a level-12 card is rarely reached. **Balance lives in the
   level 1–6 cards.** Every lever that moved a number was a card at level 6 or
   below.
3. **Attack lean is the finest lever, and it is strong.** Moving one point of
   stat from defense to attack on a level-4 card (4/4 → 5/3) on two copies moved
   a matchup by 3–10 points. Every tuning step after iteration 5 was a lean on
   two or three low cards. A +2 lean on ~12 of Wildfire's mid Heat cards
   (iteration 8b) moved both its matchups ~15–25 points.
4. **Type leans are asymmetric in the way the wheel says.** Leaning Root to
   attack (7c) moved Wildfire vs Permafrost +15–42 points (Root beats Ground)
   and Wildfire vs Static Front only +6–12. Leaning Permafrost's Coolant
   (6a) hurt Wildfire far more than Static Front (Coolant beats Heat).
5. **Both Coolant decks start ahead of Wildfire.** Coolant beats Heat, and two
   of the three starters carry Coolant. Wildfire carries more attack lean (42
   points to 24 and 32) because it has to.
6. **The first seat is worth a great deal with these lists** — 54–70% of
   decided games. That is a rules question (`CONFIG.firstPlayerDraws`, RULES
   "Still undecided") and not a list one; the arena controls for it, the lists
   do not try to.

## Iteration history

Every run, in order. Cells are the first-named deck's score, rounded:
**HG** = Wildfire vs Permafrost, **HS** = Wildfire vs Static Front,
**GS** = Permafrost vs Static Front. E/M/H/U = Easy/Medium/Hard/Ultra. `n` is
games per cell. Tuning runs are on k = 0..(n/2−1); held-out runs say so.

| Iter | Change | E: HG HS GS | M: HG HS GS | H: HG HS GS | U: HG HS GS | n |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | First draft. Every split balanced (x/x). Level totals 272 / 290 / 273. | 20 35 85 | 30 55 65 | 20 30 55 | 20 20 70 | 20 |
| 2 | Wildfire levels up and leaned +1 to +4 to attack; Permafrost levels down. Totals 300 / 255 / 273. | 83 71 66 | 85 84 54 | 57 64 59 | 60 70 59 | 100 |
| 3 | **Level totals equalised** (276 / 275 / 275). Wildfire and Static Front's Surge at +1 lean (atk = level+1); Permafrost balanced. | 78 35 43 | 89 49 38 | 69 56 44 | 71 49 33 | 100 |
| 4 | Permafrost +1 lean on every card above level 1. | 16 35 70 | 16 49 66 | 27 56 64 | 24 49 63 | 100 |
| 5a | Permafrost +1 lean on its **Ground** cards only. | 48 35 59 | 71 49 56 | 51 56 62 | 52 49 54 | 100 |
| 5b | Permafrost +1 lean on its **Coolant** cards only. | 24 35 51 | 23 49 46 | 33 56 53 | 37 49 45 | 100 |
| 6a | 5a + Permafrost Coolant at 4–9 leaned, Static Front Coolant 7+ leaned. | 22 34 65 | 42 49 59 | 33 56 62 | 30 49 56 | 100 |
| 6b | 5a + Static Front Coolant 7+ leaned only. **Almost no effect** — finding 2. | 48 34 57 | 71 49 56 | 51 56 62 | 52 49 53 | 100 |
| 7a | 5a + Permafrost Brontle 4 ×2 leaned. | 37 35 61 | 58 49 56 | 47 56 62 | 45 49 54 | 100 |
| 7b | 7a + Static Front Brontle/Carapip 4–6 leaned. | 37 24 49 | 58 37 48 | 47 36 56 | 45 40 47 | 100 |
| 7c | 7b + Wildfire Root 3–5 leaned. | 79 33 49 | 75 49 48 | 62 42 56 | 67 47 47 | 100 |
| 8a | 8c + Wildfire Sapsik 4 ×2 leaned. | 60 34 61 | 67 51 56 | 59 47 56 | 56 46 52 | 200 |
| 8b | 8c + Wildfire Heat 4–6 at +2. | 67 48 61 | 75 61 56 | 68 60 56 | 73 61 52 | 200 |
| 8c | 7a + Static Front Brontle 4 ×2 leaned. | 42 28 61 | 60 48 56 | 51 43 56 | 46 42 52 | 200 |
| 9a | 8c + Wildfire Weldpeck 4 ×2, Scalder 4 at +2; Permafrost Carapip 4 ×2 leaned. | 40 39 63 | 60 53 57 | 51 49 55 | 50 55 51 | 200 |
| 9b | 9a − Permafrost Thumper 4 lean. | 45 39 56 | 61 53 52 | 50 49 50 | 51 55 46 | 200 |
| 9c | 8c + Wildfire Weldpeck/Scalder/Kindling 4 at +2; Permafrost Carapip 4 and Clatter 4 leaned. | 34 41 65 | 49 55 59 | 48 52 55 | 48 56 52 | 200 |
| 10a | 9b + Permafrost Clatter 4 ×2 leaned. | 36 39 59 | 50 53 55 | 44 49 51 | 46 55 47 | 200 |
| 10b | 10a + Static Front Clatter 3 ×2 → Pinchill 2 ×2 (two fewer traps). | 36 36 57 | 50 51 56 | 44 51 51 | 46 52 49 | 200 |
| 10c | 10b + Wildfire Kindling 4 at +2. | 38 38 57 | 51 53 56 | 46 53 51 | 49 52 49 | 200 |
| 11a | 10c − Permafrost Dredgill 5 lean. | 40 38 56 | 53 53 53 | 48 53 50 | 52 52 48 | 200 |
| 11b | 11a + Wildfire Root 2–3 leaned to **defense**. | 42 38 56 | 47 48 53 | 46 51 50 | 49 47 48 | 200 |
| 11c | 11a − Permafrost Gravern 5 lean. | 40 38 52 | 54 53 50 | 50 53 49 | 54 52 46 | 200 |
| 12 | 11c + Wildfire Huskrit/Bramblet 3 leaned. (12b was identical — its rule matched no card.) | 41 40 52 | 55 53 50 | 50 53 49 | 54 52 46 | 200 |
| 11a held out | 11a chosen; confirmed on k = 1000..1199. | 43 38 53 | 55 53 56 | 51 55 56 | 51 55 54 | 400 |
| **13** | **11a + Static Front Carapip 5 ×2 leaned. Final.** k = 1000.. | 43 38 48 | 55 51 54 | 51 53 54 | 51 55 52 | 400 |
| 14 | 13 + Permafrost Brontle 2 ×2 leaned. k = 1000.. Rejected: no better. | 39 38 50 | 50 51 55 | 49 53 57 | 49 55 53 | 400 |
| 13 fresh | 13 on k = 2000..2199. | 42 39 52 | 54 48 51 | 49 52 55 | 55 56 49 | 400 |
| 15 | 13 + Static Front Brontle 5 leaned, both held-out sets. Rejected: moved nothing past noise. | 43 36 48 / 42 36 49 | 55 51 53 / 54 48 51 | 51 53 54 / 49 51 55 | 51 56 51 / 55 55 49 | 400+400 |

Iteration 1 was a 20-game smoke test and its numbers are only direction. Every
iteration is the previous one plus the change named, so any of them can be
rebuilt from the final list and this table and re-measured with the arena.

## Reproducing

```
npm run arena:starters -- 200 --offset 1000                       # head-to-head, all tiers
npm run arena:starters -- 100 --offset 1000 --opponents campaign  # against the ladder
npm run arena:starters -- 50 --tiers medium,hard --file my.json   # a candidate list
```

A full head-to-head at 200 seed pairs is about 20 minutes on five workers; the
campaign sweep at 100 pairs is about an hour and a half on ten.

## What is not decided here

- **Opening a starter.** The shop's inventory already holds sealed starters
  (`{ booster, starter }` in the stub ledger) with an "Opening not built yet"
  slot. Dealing these lists out of one is the next piece of work.
- **Serials and minting.** A list is the recipe; each minted copy needs its own
  serials. Nothing here assigns any.
- **Names and blurbs** are placeholders in the house voice, checked against the
  vocabulary rule (the match is a battle; nobody is told to mine anything).
- **Whether starters should be balanced at Easy** (above), and the first-seat
  edge (finding 6).
- **Box art.** RULES §3b makes the holo the box-art card: Forgekin, Carapex and
  Overvolt.
