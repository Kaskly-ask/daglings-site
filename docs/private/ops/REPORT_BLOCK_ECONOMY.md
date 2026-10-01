# The block economy: four candidate fixes, measured

Branch `exp/block-economy`, cut from `main` at `7a67828`. Experiment only: **the
default game is unchanged** (proved by fingerprint, below) and nothing here is
switched on for players. This answers the "Open decisions / The block economy
never reaches the top of a deck" item in `docs/DAGLINGS_RULES.md`.

## Recommendation, in one paragraph

**Adopt candidate b, the 2/2/3/3/4 ramp (`blockRamp: [2,2,3,3,4]`), alone.** It
is the single largest move on every depth measure: on the real roster p90
played level goes **5 to 8**, the share of plays at level 10+ goes **0.83% to
7.84%** (the decks hold 12.4%), and the share of games in which any 10+ card is
played goes **21% to 88%**. It also makes games *shorter*, not longer (roster
mean **44.1 to 34.8** game turns, p90 **68 to 51**) and cuts deck-out draws, and
its first two turns are today's game by construction. What it costs: **the AI
ladder compresses** (Hard 66.4% to 61.6% v Medium; **Ultra 71.0% to 60.0%, now
no better than Hard**), Ultra's decisions get about twice as expensive (82 to
162 ms mean on this loaded machine), and first-player advantage is flat to
about +3 points (within noise at these sample sizes). Ultra has to be retuned
for the ramp before it ships. **Do not adopt c** (too weak on the real roster,
which deals few evolution lines into a game) and **do not adopt d as an economy
fix**: it is a large *strength* upgrade (+25 points for Medium head to head)
rather than a depth fix, and switched on for every seat it flattens the tier
ladder. It is worth keeping as a lever for Hard and Ultra only.

## What each flag is, precisely

All four live behind inputs that default to today's rule. The three rules are
per-game (`newGame({ rules })`, stored in `s.rules` only when they differ from
`CONFIG`); banking is an AI option (`AI.next(s, p, { banking: true })`).

| | flag | today | candidate | meaning |
| --- | --- | --- | --- | --- |
| a | `rules.blocksPerTurn` | `2` | `3` | blocks banked with each draw |
| b | `rules.blockRamp` | `null` | `[2,2,3,3,4]` | income on a player's 1st, 2nd, ... **own** turn; the last entry holds (4 from the 5th own turn on). By own turn, not game turn, so both seats get the same schedule. Overrides `blocksPerTurn`. |
| c | `rules.evolveDivisor` | `2` | `3` | an evolution costs `ceil(level / D)`. Today is `ceil(level/2)` ("half, rounded up", RULES section 7). **"Steeper" means a larger divisor**: D=3 pays a third, rounded up (a level-13 Thermaw over Cindercub: 7 becomes 5). Rush still adds the full level on top, unchanged. |
| d | `AI.next(..., { banking: true })` | off | on | `js/ai-bank.js`: if a card in hand is unaffordable now, reachable within **2** of my own turns by holding (using the game's own income schedule), and at least **3 levels** above the best card I can afford now, the AI keeps a **reserve** = cost minus the income still to come. Plays that would dip below the reserve are removed from every tier's options; the target itself, and plays that keep the reserve, stay legal. No saving at life 15 or below, or with an empty board facing a rival board. |

**Banking keeps the AI's three rules.** It reads the *redacted* view (own hand,
bank, board, life; the public income schedule; the rival's board size and
modes). No `Math.random`, no clock; its work is one pass over the hand times 2
income steps, bounded structurally. It is a filter on each tier's own options,
so each tier still decides. `scripts/battle-economy.test.mjs` runs the tamper
test with banking on (36 positions, 11 with a live plan). **Verified to bite**:
with the plan fed the real state and a rule that reads the rival's hand, it
fails with `easy+banking changed its move when hidden cards were altered`.

### Why the flags travel with the game, and what that did to the match log

A rule that changes play has to be an **input**, or a replay plays a different
game and calls it the same one. So:

- `newGame({ rules })` validates (an unknown key **throws**, so a typo cannot
  silently play the default game) and stores only keys that differ from
  `CONFIG`. **A default game carries no `rules` key at all**, which is what
  keeps it byte-for-byte what it was.
- Because the rules are in the state, `redact()` copies them, so Hard's and
  Ultra's searches simulate the right economy with no extra wiring.
- `js/match-log.js`: `newLog({ rules, banking })` records `rules` and
  `ai.banking`. A log carrying either is **v2**; a log carrying neither is
  written as v1 exactly as before, so nothing the site records today changes.
  `replay` / `replayWithAI` start from the recorded rules and re-ask the AI with
  the recorded banking flag, and **refuse an unknown version** rather than
  replay it wrong (a v1-only reader ignoring `rules` would replay the wrong game).
- Banking goes in the log beside the tier for the same reason the tier does: it
  changes what the AI plays.

## Default unchanged: how that is proved

`scripts/battle-economy.test.mjs` (in `npm test`) hashes whole games played
**before any flag existed** (fingerprints taken at `7a67828` with the code
untouched): a fresh state; 12 Medium-v-Medium and 3 Hard-v-Easy placeholder
games; a Medium/Hard and an Ultra/Medium game on the real roster, every final
state and every action. All four match. It also asserts `rules: {}` and rules
equal to the defaults give a `deepEqual` state, and `banking: false` plays the
default game. `battle-rules.test.mjs` (including the hidden-information and
`replayWithAI` blocks) and `campaign-decks.test.mjs` pass **untouched**.

It also proves each flag does what it says against the default in the same
position: the draw banks 3; the ramp gives 2,2,3,3,4,4,4,4 to *both* seats; an
evolution at 5 blocks is refused today and allowed at D=3; the banking AI
declines the level-2 play that delays the level-8 card, still makes the level-1
play that does not, spends under pressure, and ignores targets past the horizon.
And a match under the flags replays from its JSON log, AI included, while the
same log with `rules` stripped does *not* replay the same game.

## Method

- **Sim** (`scripts/battle-sim.mjs`): Medium v Medium. 1000 games on the
  engine's placeholder pool (seeds `g*7919+1`) and 250 on the real roster
  (seeds `g*104729+3`), the sim's own fixed seeds.
- **Arena** (`scripts/ai-arena.mjs`): each tier v Medium on the real roster,
  sides swapped every game, seeds `g*7919+101`. Easy and Hard 500 games, Ultra
  200 (budget 400 states). With `--banking` **every seat banks, Medium
  included**; `medium+bank` / `hard+bank` bank on that seat only.
- **Played level** = the printed level of every card in an accepted `play`
  action (evolutions included). **Game length** = `s.turn` at the end, which
  counts both seats' turns. **First-player win %** is over decided games.
- **Noise.** First-player % is +/-1.6 points (1 SE) at n=1000 and +/-3.2 at
  n=250; a tier's win % is +/-2.2 at n=500 and +/-3.5 at n=200. Differences under
  about 2 SE are not findings.
- Every run is deterministic: rerunning a command reproduces its numbers
  exactly. The baseline reproduces HANDOFF section 6 (545 / 446 / 9, median 34,
  p90 67) and sections 29/31a (Easy 44.4, Hard 66.4, Ultra 71.0).

### What the decks allow: the ceiling on "median played level"

| deck | median level | p90 level | 10+ share |
| --- | --- | --- | --- |
| placeholder (`buildDeck`, 200 decks) | 2 | 10 | 11.4% |
| real roster (`deckFor`, 200 decks) | 3 | 10 | 12.4% |

**The median played level cannot move much, because the median card in the deck
is level 2-3.** The doc's "median 2" is mostly the deck, not the economy. The
real signal is the **top of the curve**: p90 against the deck's 10, and the 10+
share against the deck's ~12%. That is what the recommendation is judged on.

## Results

### Sim: placeholder pool (Medium v Medium, 1000 games)

| config | flags | plays | median lv | p90 lv | mean lv | 10+ plays % | games w/ 10+ % | evolutions | mean turns | median turns | p90 turns | first-player win % | draws | illegal |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| baseline | none | 30485 | 2 | 6 | 2.5 | 2.35 | 54.4 | 3645 | 41.7 | 34 | 67 | 55.0 | 9 | 0 |
| a | `--blocks 3` | 30829 | 2 | 7 | 3.15 | 6.27 | 84.9 | 4047 | 33.8 | 29 | 53 | 57.8 | 3 | 0 |
| b | `--ramp 2,2,3,3,4` | 32694 | 3 | 9 | 3.54 | 9.16 | 93.3 | 4449 | 34.2 | 30 | 50 | 54.6 | 3 | 0 |
| c | `--evolve-div 3` | 29269 | 2 | 6 | 2.76 | 4.53 | 77.4 | 4841 | 37.2 | 30 | 63 | 55.2 | 5 | 0 |
| d | `--banking` | 25384 | 2 | 7 | 3.04 | 4.19 | 66.1 | 2911 | 45.1 | 32 | 71 | 54.5 | 27 | 0 |
| a+d | `--blocks 3 --banking` | 25286 | 3 | 10 | 3.79 | 10.58 | 92.5 | 2770 | 35.4 | 28 | 56 | 55.3 | 10 | 0 |
| b+d | `--ramp 2,2,3,3,4 --banking` | 26527 | 3 | 10 | 4.11 | 13.47 | 97.5 | 3162 | 34.6 | 28 | 55 | 54.2 | 9 | 0 |
| c+d | `--evolve-div 3 --banking` | 24705 | 2 | 7 | 3.18 | 5.62 | 75.7 | 3633 | 38.5 | 30 | 68 | 56.9 | 10 | 0 |
| a+c | `--blocks 3 --evolve-div 3` | 29493 | 2 | 9 | 3.34 | 7.77 | 88.4 | 4506 | 30.5 | 27 | 50 | 55.1 | 0 | 0 |
| b+c | `--ramp 2,2,3,3,4 --evolve-div 3` | 30888 | 3 | 10 | 3.74 | 10.68 | 95.7 | 4832 | 32.0 | 28 | 48 | 55.3 | 3 | 0 |

### Sim: real roster (Medium v Medium, 250 games)

| config | plays | median lv | p90 lv | mean lv | 10+ plays % | games w/ 10+ % | evolutions | mean turns | median turns | p90 turns | first-player win % | draws | illegal |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| baseline | 7334 | 2 | 5 | 2.6 | 0.83 | 21.2 | 328 | 44.1 | 37 | 68 | 54.7 | 3 | 0 |
| a | 7537 | 2 | 6 | 3.16 | 3.75 | 66.4 | 385 | 34.0 | 32 | 56 | 51.6 | 0 | 0 |
| b | 7627 | 3 | 8 | 3.69 | 7.84 | 87.6 | 342 | 34.8 | 31 | 51 | 57.8 | 1 | 0 |
| c | 7024 | 2 | 5 | 2.65 | 1.44 | 33.2 | 437 | 39.6 | 34 | 65 | 59.4 | 1 | 0 |
| d | 5262 | 3 | 6 | 3.33 | 2.74 | 38.4 | 181 | 42.3 | 31 | 63 | 63.9 | 6 | 0 |
| a+d | 5477 | 3 | 10 | 4.15 | 11.37 | 87.6 | 170 | 33.6 | 27 | 56 | 55.4 | 1 | 0 |
| b+d | 5661 | 4 | 11 | 4.71 | 16.15 | 96.8 | 174 | 33.2 | 29 | 50 | 58.2 | 1 | 0 |
| c+d | 5329 | 3 | 6 | 3.34 | 3.08 | 44.8 | 241 | 40.6 | 31 | 64 | 62.6 | 4 | 0 |
| a+c | 7278 | 2 | 6 | 3.26 | 4.51 | 68.4 | 436 | 32.7 | 30 | 52 | 59.2 | 0 | 0 |
| b+c | 7404 | 3 | 8 | 3.73 | 8.17 | 84.8 | 405 | 32.5 | 30 | 50 | 62.8 | 0 | 0 |

### Arena: each tier v Medium, real roster, sides swapped (Easy/Hard 500 games, Ultra 200)

With `d`, every seat banks, Medium included.

| config | Easy win % | Hard win % | Ultra win % | spread (Ultra - Easy) | median lv E/H/U | p90 lv E/H/U | 10+ plays % E/H/U | avg turns E/H/U | Ultra ms/decision | illegal |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| baseline | 44.4 | 66.4 | 71.0 | 26.6 | 2/2/2 | 5/5/5 | 0.91/1.64/1.31 | 46.6/33.8/32.1 | 82 | 0 |
| a | 42.8 | 63.8 | 68.0 | 25.2 | 2/2/2 | 6/6/6 | 3.99/3.44/3.21 | 35.1/28.9/27.6 | 104 | 0 |
| b | 42.2 | 61.6 | 60.0 | 17.8 | 3/3/3 | 8/7/7 | 8.31/6.61/6.22 | 34.0/31.8/29.3 | 162 | 0 |
| c | 42.0 | 65.0 | 74.0 | 32.0 | 2/2/2 | 5/5/5 | 1.87/2.21/2.01 | 45.5/32.3/31.4 | 131 | 0 |
| d | 43.2 | 57.4 | 65.0 | 21.8 | 3/2/2 | 6/6/6 | 3.15/3.15/3.35 | 44.5/33.7/32.6 | 131 | 0 |
| a+d | 43.8 | 54.4 | 56.5 | 12.7 | 3/3/3 | 10/9/9 | 11.63/9.32/9.24 | 35.8/31.1/29.9 | 137 | 0 |
| b+d | 44.4 | 51.6 | 56.0 | 11.6 | 4/3/3 | 11/10/10 | 16.01/13.24/13.58 | 35.5/32.2/31.0 | 138 | 0 |
| c+d | 44.4 | 57.6 | 62.0 | 17.6 | 3/2/2 | 6/6/6 | 3.34/3.43/3.67 | 45.2/33.1/32.4 | 91 | 0 |
| a+c | 43.8 | 62.2 | 66.5 | 22.7 | 2/2/2 | 6/6/6 | 4.64/4.11/4.14 | 34.6/28.8/27.9 | 112 | 0 |
| b+c | 43.9 | 64.1 | 60.0 | 16.1 | 3/3/3 | 9/7/7 | 9.00/6.77/6.63 | 34.2/29.9/28.0 | 100 | 0 |

`ms / decision` was measured on a 12-core machine shared with other jobs (six of
these runs at once), so only its ratio to the baseline means anything.

### Arena W-L-D detail (first-player % is over all games of that pairing)

| config | tier | W | L | D | win % | avg turns | first-player win % |
| --- | --- | --- | --- | --- | --- | --- | --- |
| baseline | easy | 219 | 274 | 7 | 44.4 | 46.6 | 54.8 |
| baseline | hard | 332 | 168 | 0 | 66.4 | 33.8 | 54.4 |
| baseline | ultra | 142 | 58 | 0 | 71.0 | 32.1 | 59.0 |
| a | easy | 214 | 286 | 0 | 42.8 | 35.1 | 54.8 |
| a | hard | 319 | 181 | 0 | 63.8 | 28.9 | 56.2 |
| a | ultra | 136 | 64 | 0 | 68.0 | 27.6 | 56.0 |
| b | easy | 211 | 289 | 0 | 42.2 | 34.0 | 53.4 |
| b | hard | 307 | 191 | 2 | 61.6 | 31.8 | 58.4 |
| b | ultra | 120 | 80 | 0 | 60.0 | 29.3 | 60.0 |
| c | easy | 207 | 286 | 7 | 42.0 | 45.5 | 54.2 |
| c | hard | 325 | 175 | 0 | 65.0 | 32.3 | 55.4 |
| c | ultra | 148 | 52 | 0 | 74.0 | 31.4 | 58.0 |
| d | easy | 212 | 279 | 9 | 43.2 | 44.5 | 56.6 |
| d | hard | 287 | 213 | 0 | 57.4 | 33.7 | 56.2 |
| d | ultra | 130 | 70 | 0 | 65.0 | 32.6 | 57.0 |
| a+d | easy | 217 | 278 | 5 | 43.8 | 35.8 | 56.2 |
| a+d | hard | 272 | 228 | 0 | 54.4 | 31.1 | 56.8 |
| a+d | ultra | 113 | 87 | 0 | 56.5 | 29.9 | 56.5 |
| b+d | easy | 220 | 275 | 5 | 44.4 | 35.5 | 51.5 |
| b+d | hard | 258 | 242 | 0 | 51.6 | 32.2 | 57.6 |
| b+d | ultra | 112 | 88 | 0 | 56.0 | 31.0 | 55.0 |
| c+d | easy | 216 | 270 | 14 | 44.4 | 45.2 | 56.2 |
| c+d | hard | 288 | 212 | 0 | 57.6 | 33.1 | 56.0 |
| c+d | ultra | 124 | 76 | 0 | 62.0 | 32.4 | 53.0 |
| a+c | easy | 218 | 280 | 2 | 43.8 | 34.6 | 52.8 |
| a+c | hard | 311 | 189 | 0 | 62.2 | 28.8 | 54.2 |
| a+c | ultra | 133 | 67 | 0 | 66.5 | 27.9 | 52.5 |
| b+c | easy | 219 | 280 | 1 | 43.9 | 34.2 | 53.1 |
| b+c | hard | 320 | 179 | 1 | 64.1 | 29.9 | 59.5 |
| b+c | ultra | 120 | 80 | 0 | 60.0 | 28.0 | 63.0 |

### Banking head to head: the banking seat v plain Medium, 500 games, sides swapped

| economy | tier | W | L | D | win % | median lv | p90 lv | avg turns |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| today | medium+bank | 372 | 121 | 7 | **75.5** | 2 | 6 | 40.8 |
| today | hard+bank | 383 | 117 | 0 | **76.6** | 2 | 5 | 30.9 |
| ramp (b) | medium+bank | 334 | 163 | 3 | 67.2 | 3 | 10 | 32.4 |
| ramp (b) | hard+bank | 364 | 136 | 0 | 72.8 | 3 | 8 | 27.6 |

(Level columns here are over both seats' plays in the pairing.)

**No illegal action was proposed in any run**, and every sim reported
`errs: {}` and `deterministic true`.

## Reading the tables

**a: 3 a turn.** Helps everywhere, a little: roster p90 5 to 6, 10+ share 0.83%
to 3.75%, games shorter (44 to 34). The ladder holds (Hard 63.8, Ultra 68.0).
Its cost is the one the doc predicted: the cheap end arrives a third sooner too,
so the game speeds up more than it deepens.

**b: the 2/2/3/3/4 ramp.** The best single lever by a wide margin, on both
pools. Roster p90 8, 10+ share 7.84%, 88% of games see a 10+ card; shorter than
today, fewer draws. First-player: 57.8% roster (n=250, +3.1, about 1 SE), 54.6%
placeholder (n=1000, flat), arena pairings 53-60% against a baseline of 54-59%.
**The ladder compresses**: Hard 61.6, Ultra **60.0**, so Ultra's edge over Hard
disappears, and Ultra's mean decision cost doubles.

**c: evolution at a third.** Real on the placeholder pool (evolutions 3645 to
4841, 10+ share 2.35% to 4.53%) but small on the real roster (10+ 0.83% to 1.44%,
p90 unchanged at 5): the roster deals few evolution lines into a game (328
evolutions in 250 games). It keeps the ladder intact (Ultra 74.0, the best Ultra
result measured). Roster first-player 59.4% at n=250 is +4.7 (about 1.5 SE), not
a finding on its own. Not an economy fix for this roster.

**d: AI banking.** A strategy improvement more than a depth one.
Medium-with-banking beats plain Medium **75.5%**, a bigger margin than Hard's
66.4%, and Hard-with-banking 76.6%. So the AI was throwing away a lot of value
by spending as it went, and the doc's "behaviour problem" hypothesis is partly
right. Depth rises modestly (roster p90 5 to 6, 10+ 2.74%). With every seat
banking: placeholder deck-out draws triple (9 to 27 per 1000), roster
first-player is 63.9% (n=250, +9.2, about 2.9 SE, the largest first-player shift
measured), and the ladder flattens because Medium itself got much stronger
(Hard 57.4, Ultra 65.0).

**Pairs.** **b+d is the deepest configuration measured**: roster p90 11, 10+
share 16.2% (*more* than the deck's 12.4%; the top end is over-represented
because the cheap cards are held back), 97% of games see a 10+ card. But with
every seat banking its ladder collapses to Hard 51.6 / Ultra 56.0. a+d is
similar and slightly shallower. b+c goes no deeper than b on the roster (p90 8)
and has the worst first-player number of the rules-only pairs (62.8%, about
2.5 SE). a+c and c+d land between their parts.

## Why b, and what it costs

1. **It fixes the thing the doc says is broken.** The top of the deck gets
   played (7.84% of plays against a 12.4% deck share, from 0.83%) and most games
   now see one.
2. **It leaves the early game alone.** The first two own turns are today's 2
   blocks, so openings, Rush maths and turn 1 are unchanged, which was the
   doc's stated intent for a ramp.
3. **Games get shorter and more decisive** (mean 44 to 35 game turns on the
   roster, draws down). A cost if longer games are wanted; a gain if, as HANDOFF
   section 6 suggests, 40+ turn games are a drag.
4. **Its costs are fixable, not structural.** Ultra at or below Hard under the
   ramp is almost certainly calibration, not rules: `score()` prices a block at
   0.5 and a board level at 2.2, so richer turns make every rollout spend, and
   the doubled per-decision cost says the 400-state budget bites far more often
   (a hypothesis, not measured here). Retune Ultra under the ramp
   (`npm run arena -- --ramp 2,2,3,3,4 --tiers ultra --reply <w>` and a budget
   sweep) before shipping, and re-measure first-player advantage at n=1000 on
   the roster before calling it flat.
5. **Banking is not needed for the economy fix; keep it for the ladder.** The
   head-to-heads say banking for **Hard and Ultra only** would widen the tier
   spread (Hard+bank 76.6% v Medium, against plain Hard's 66.4%). That is one
   line in `AI.next` and was not measured as a configuration here.

## What adopting b would touch (not done here)

- Set `CONFIG.blockRamp = [2,2,3,3,4]`, or pass `rules` from the battle page and
  the campaign server. **Changing CONFIG changes every replay of every stored v1
  log**; the cleaner path is to make the new economy the recorded `rules` of new
  games, or to bump `LOG_VERSION` with the change.
- Two strings in `js/battle-page.js` still print `CONFIG.blocksPerTurn` ("+2
  blocks") and "half price" for evolution. They are right for the default and
  were deliberately left alone; switch them to `E.incomeNow(S)` /
  `E.evolveCost(S, level)` when a flag goes live.
- RULES sections 6 and 7 ("2 blocks per turn").
- Re-seed `battle-turn` if its seed-3 position moves (CLAUDE.md), and recheck
  `campaign-decks.test.mjs`'s mid-curve assertion.

## Exact commands

From the repo root; `$OUT` is any directory. Each writes a JSON summary;
`battle-sim` also prints its raw invariant block (errs, wins, determinism).

```
node scripts/battle-sim.mjs --json $OUT/sim-baseline.json
node scripts/ai-arena.mjs 200 --tiers ultra --json $OUT/arena-ultra-baseline.json
node scripts/ai-arena.mjs 500 --tiers easy,hard --json $OUT/arena-eh-baseline.json
node scripts/battle-sim.mjs --blocks 3 --json $OUT/sim-a.json
node scripts/ai-arena.mjs 200 --tiers ultra --blocks 3 --json $OUT/arena-ultra-a.json
node scripts/ai-arena.mjs 500 --tiers easy,hard --blocks 3 --json $OUT/arena-eh-a.json
node scripts/battle-sim.mjs --ramp 2,2,3,3,4 --json $OUT/sim-b.json
node scripts/ai-arena.mjs 200 --tiers ultra --ramp 2,2,3,3,4 --json $OUT/arena-ultra-b.json
node scripts/ai-arena.mjs 500 --tiers easy,hard --ramp 2,2,3,3,4 --json $OUT/arena-eh-b.json
node scripts/battle-sim.mjs --evolve-div 3 --json $OUT/sim-c.json
node scripts/ai-arena.mjs 200 --tiers ultra --evolve-div 3 --json $OUT/arena-ultra-c.json
node scripts/ai-arena.mjs 500 --tiers easy,hard --evolve-div 3 --json $OUT/arena-eh-c.json
node scripts/battle-sim.mjs --banking --json $OUT/sim-d.json
node scripts/ai-arena.mjs 200 --tiers ultra --banking --json $OUT/arena-ultra-d.json
node scripts/ai-arena.mjs 500 --tiers easy,hard --banking --json $OUT/arena-eh-d.json
node scripts/battle-sim.mjs --blocks 3 --banking --json $OUT/sim-ad.json
node scripts/ai-arena.mjs 200 --tiers ultra --blocks 3 --banking --json $OUT/arena-ultra-ad.json
node scripts/ai-arena.mjs 500 --tiers easy,hard --blocks 3 --banking --json $OUT/arena-eh-ad.json
node scripts/battle-sim.mjs --ramp 2,2,3,3,4 --banking --json $OUT/sim-bd.json
node scripts/ai-arena.mjs 200 --tiers ultra --ramp 2,2,3,3,4 --banking --json $OUT/arena-ultra-bd.json
node scripts/ai-arena.mjs 500 --tiers easy,hard --ramp 2,2,3,3,4 --banking --json $OUT/arena-eh-bd.json
node scripts/battle-sim.mjs --evolve-div 3 --banking --json $OUT/sim-cd.json
node scripts/ai-arena.mjs 200 --tiers ultra --evolve-div 3 --banking --json $OUT/arena-ultra-cd.json
node scripts/ai-arena.mjs 500 --tiers easy,hard --evolve-div 3 --banking --json $OUT/arena-eh-cd.json
node scripts/battle-sim.mjs --blocks 3 --evolve-div 3 --json $OUT/sim-ac.json
node scripts/ai-arena.mjs 200 --tiers ultra --blocks 3 --evolve-div 3 --json $OUT/arena-ultra-ac.json
node scripts/ai-arena.mjs 500 --tiers easy,hard --blocks 3 --evolve-div 3 --json $OUT/arena-eh-ac.json
node scripts/battle-sim.mjs --ramp 2,2,3,3,4 --evolve-div 3 --json $OUT/sim-bc.json
node scripts/ai-arena.mjs 200 --tiers ultra --ramp 2,2,3,3,4 --evolve-div 3 --json $OUT/arena-ultra-bc.json
node scripts/ai-arena.mjs 500 --tiers easy,hard --ramp 2,2,3,3,4 --evolve-div 3 --json $OUT/arena-eh-bc.json
node scripts/ai-arena.mjs 500 --tiers medium+bank,hard+bank --json $OUT/h2h-baseline.json
node scripts/ai-arena.mjs 500 --tiers medium+bank,hard+bank --ramp 2,2,3,3,4 --json $OUT/h2h-b.json
```

Run six at a time on a shared 12-core machine, the whole set took about four
hours; Ultra is most of it.

---

## Round 2 — CUT SHORT (2026-09-28)

**This run was stopped by the owner before it finished, and is not to be
restarted until there are real turn timings.** What it produced is kept here
as found; nothing below is a finished measurement, and the round-2 brief's
main runs (the 1000-game sim and the full arena for the three economies,
ramp-4x3 tuning, the Hard/Ultra retune) did **not** complete.

### What was built (uncommitted at the stop, committed with this note)

- `scripts/lib/turn-time.mjs` — a turn-time model: estimated wall-clock
  minutes for a human-vs-AI game from its action list. Page delays and
  animation durations are read from `js/battle-page.js` and `css/battle.css`
  at import, with their file:line. The **human decision constant is the
  owner's value: 6 s for every action** (draw, play, attack, change mode,
  flip, discard, end turn), in one named object (`DECISION_S`) so measured
  numbers can replace it.
- `scripts/economy-stats.mjs`, `scripts/battle-sim.mjs`,
  `scripts/ai-arena.mjs` — minutes and deck-out rate in the stats, and
  `--economy flat2 | ramp-short | ramp-4x3` presets.
- No engine or AI change was made; no retune was started. The default-game
  fingerprint, banking hidden-information and replay tests pass unchanged.

### Partial results

**Scout runs of ramp-4x3-family variants** (Medium vs Medium, real roster,
**200 games each**; the placeholder-pool figures were 10 games each and are
not reported). Minutes use the 6 s constant; **the AI's think time is 0 in
these** (the sim does not time it) — negligible at Medium (~1.5 ms a decision),
not for Ultra.

| ramp (per player's turn, last value holds) | median turns | p90 turns | median min | p90 min | first-player win | deck-out | median / p90 level | 10+ plays | games with a 10+ card |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2×8, 3×4, 4 | 37 | 56 | 8.9 | 12.9 | 60% | 0% | 2 / 7 | 5.5% | 71% |
| 2×6, 3×6, 4 | 37 | 54 | 8.5 | 12.5 | 55% | 0% | 3 / 6 | 5.4% | 73% |
| 2×5, 3×5, 4 | 35 | 50 | 8.3 | 11.9 | 59% | 0% | 3 / 7 | 5.4% | 78.5% |
| 2×6, 3×3, 4×3, 5 | 36 | 55 | 8.8 | 13.0 | 59.6% | 1% | 3 / 9 | 9.7% | 86.5% |
| **2×4, 3×4, 4×4, 5** (ramp-4x3 with a ceiling of 5) | 34 | 51 | 8.2 | 12.0 | 60.3% | 0.5% | 3 / 9 | 9.7% | 87% |

**Arena, Easy vs Medium, 500 games each** (the only arena rows that finished):
ramp-4x3 **44.1%**, ramp-short **42.2%** (round 1's flat-2 baseline: 44.4%).
The Hard and Ultra rows, and every flat-2 row, were still running at the stop.

### What these partial numbers suggest — not a conclusion

- Every variant scouted lands at a **median of 8–9 estimated minutes**, below
  the 10–12 target, with the owner's 6 s constant. Real decision times will move
  this directly: human decisions are ~83% of the modelled time (e.g. 7.6 of 9.1 mean
  minutes), so the target should be judged with measured numbers, as planned.
- **A ceiling of 5 is what makes level-10+ cards common** (86–87% of games,
  9.7% of plays) — the ceiling-4 variants stay at 71–78.5%.
- **First-player advantage is high in every variant (55–60%)** — worth watching
  whichever ramp is picked; round 1 measured 54.7% for flat 2.
- Samples are 200 games: ±~7 points on the win rates.

### To resume

Run the three presets and the ceiling-5 variant through the full 1000-game sim
and the arena (the commands are in the round-1 section, plus
`--economy <preset>`), with the owner's measured turn timings in `DECISION_S`
and the AI's measured think time included; then the retune.
