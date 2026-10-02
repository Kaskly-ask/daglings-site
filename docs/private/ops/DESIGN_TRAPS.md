# Trap cards — design note (experiment, flag OFF)

Branch `feat/trap-cards`. The owner asked for this at `docs/DESIGN_TRAPS.md`; it
lives here instead because design docs are PRIVATE-OPS and `docs/` holds only
the public rules and types docs (CLAUDE.md, "Public and private").

**Status: an experiment behind `CONFIG.traps` in `js/battle-engine.js`, which
ships `false`.** With the flag off the game is byte-for-byte what it was — see
"Off is off" below. Nothing here is a rule of the game yet; `docs/DAGLINGS_RULES.md`
still says the trap slots are empty, and for every player they are.

Sim and arena numbers are in §9.

---

## 1. The shape, and why

The rules already have a trap mechanic: the **on-reveal** ability (RULES §8–9),
"the trap mechanic, without chains". That shape — fires by itself, no decision
at trigger time, no chains, no interrupts — is kept exactly. A trap card is the
same idea moved off the Dagling and into its own slot, so it can answer events
other than "this card was attacked".

| | decision | why |
| --- | --- | --- |
| **What a trap is** | Not a Dagling. No level, no stats, no roll, no species. Its own zones: trap pile → trap hand → a trap slot → spent. | A Dagling's level is its cost and its width band is lore (RULES §5). A trap has neither, so making it a Dagling would mean inventing both. Separate zones also keep every count over deck/hand/board/grave — the 100-card invariant in the sim, the 7-card hand limit, the graveyard UI — untouched. |
| **Where traps come from** | When the flag is on, each player gets the **fixed starter set** — all eight traps, one of each — as a separate trap pile, shuffled by the game's seeded rng. Not in the 50-card deck. | RULES §7's 50-card deck and `js/decks.js` validity stay exactly as they are, for every player and every saved deck. A fixed symmetric set also makes the experiment about the *mechanic*, not about deckbuilding. Traps as collectible, deck-slot cards is an open question (§7). |
| **Trap hand** | 2 traps ready at the start; the trap hand refills to 2 on each draw (`CONFIG.trapHand`). | A choice between two is a real choice without making the pile a toolbox; eight all at once would make every trap always available and the opponent's set trap nearly deducible. |
| **Setting** | Main phase, your own turn, **1 block** (`trapCost`), **one per turn** (`trapsPerTurn`), into any empty slot of four (`maxTraps`, the four RULES §7 already draws). Face-down. The log says "X set a trap." and never which. | The bank is 2 a turn and the median card played is level 2 (RULES, "The block economy never reaches the top of a deck"). One block is half a turn — a real cost against a Dagling — and one a turn keeps a player from dumping the pile on turn 3. The cost is paid when set, never when fired: a set trap is armed, unlike an on-reveal ability that can fail to pay (RULES §8). |
| **Triggers** | Four, all on the **opponent's** action: `attack` (an attack declared against one of your Daglings), `direct` (an attack declared against you), `play` (a Dagling played that is not an evolution), `evolve` (a Dagling played by sacrificing its previous form). | The pairs are disjoint, so one event is one trigger. A trap never fires on its owner's action — the same reason RULES §8 says turning your own card face-up is not a reveal: otherwise a trap is sprung on demand, which is not a trap. |
| **One per event, no chains** | When an event happens, the defender's set traps are checked in slot order and the **first** whose trigger matches fires. Only one. A trap's effect never triggers another trap. | RULES §7 "No mid-turn interrupts", §9 "two triggers only, no interrupts". Slot order is public, so which one fires is decided by where the owner put it — a small placement decision, and no stack. |
| **After firing** | The trap is named in the log, goes to its owner's **spent** pile (public), and frees its slot. | Same as a revealed card: once it has acted, it is public. |
| **Timing inside an attack** | Declared → attackers turn face-up (as now) → **trap** → face-down target revealed and its on-reveal ability → combat. A trap that stops the attack (Tripwire) means the face-down target is **never revealed**. | The trap answers the declaration, not the contact. |
| **Timing inside a play** | The play resolves fully (sacrifice, card on board, its own on-play ability) → **trap**. | A trap cannot pre-empt what it is answering. |

## 2. The eight traps

Every effect is a primitive RULES §9 already has, at a small **flat** number —
§9's core rule, nothing scales off a stat. Each type's traps use that type's
signature (Heat → Burn, Root → Blocks, Ground → Guard, Surge → Flip,
Coolant → Freeze), with a shared Shift on the Ground one. Numbers are
**provisional**, the same status as every ability magnitude in §9.

| trap | type | trigger | rules text |
| --- | --- | --- | --- |
| **Backdraft** | Heat | on attack | When a Dagling of yours is attacked: the attacking player takes 3 damage. The attack still resolves. |
| **Cinder Wake** | Heat | on direct attack | When you are attacked directly: the attacking player takes 5 damage first. (If that ends the duel, the hit never lands.) |
| **Taproot** | Root | on play | When your opponent plays a Dagling (not an evolution): steal up to 2 of their banked blocks; if they have none, gain 1. |
| **Bedrock Brace** | Ground | on attack | When a Dagling of yours is attacked: it gets +3 to the number it fights with (ATK in attack mode, DEF in defense mode) this turn, and it has Guard for this attack — a second attacker is pushed out and keeps its attack. |
| **Tripwire** | Surge | on attack | When a Dagling of yours is attacked: flip the first attacker into defense mode. It has still spent its attack. If no attacker is left, the attack fizzles and nothing is revealed. |
| **Static Snap** | Surge | on play | When your opponent plays a Dagling (not an evolution): flip it — a face-down card turns face-up in attack mode, a face-up card switches mode. (A Rushed Dagling snapped to defense cannot attack.) |
| **Rime Lock** | Coolant | on attack | When a Dagling of yours is attacked: freeze every attacker. This attack resolves; each skips its next one and cannot change mode (RULES §8's "Freeze hits the NEXT attack"). |
| **Cold Snap** | Coolant | on evolve | When your opponent evolves a Dagling: freeze the evolved form through its owner's next turn. |

Coverage: Heat 2, Root 1, Ground 1, Surge 2, Coolant 2. Triggers: attack 4,
direct 1, play 2, evolve 1. Tripwire is the one "negate" — RULES §8 refused to
let an on-reveal Freeze stop the attack in progress because it would make a
Dagling "a free negate"; a trap is not free (a block, a slot, a turn's one
set), and it negates only the *first* attacker.

Code: `TRAPS` / `TRAP_SET` / `fireTrap` / `checkSetTrap` in `js/battle-engine.js`.

## 3. Hidden information — the argument

A set trap is a face-down card, and it gets the face-down card's treatment in
full.

1. **The AI never sees one.** `redact()` in `js/ai-view.js` replaces every trap
   the viewer cannot see — the opponent's trap pile, trap hand and set traps —
   with ONE identical prior: `trap: null`. A spent trap has fired in public and
   stays readable.
2. **The prior is inert.** `fireTrap` matches a trap by its trigger and `null`
   has none, so in the AI's model an opposing trap never fires. A simulated
   attack into it cannot find out what it does, because in the model it does
   nothing. That is what keeps Hard and Ultra's `dispatch`-on-clones search
   legal with traps on — the same reasoning as §29's for cards.
3. **What stays public is what the board shows everyone:** how many traps are
   set and in which slots, how many are in the trap hand and pile, and every
   spent trap by name. The starter set is fixed and public, so "what is left"
   is public too.
4. **Ids carry nothing.** Trap ids are handed out *after* the pile is shuffled
   (`dealTraps`), so an id says where a trap sat in the pile, never which trap
   it is. The test asserts `x00` is not the same trap across ten seeds.
5. **The DOM carries nothing.** A rival's set trap is a `div.dg-trap.is-set`
   with the text "Set", an `aria-label` of "A face-down trap", and nothing
   else — no id, no `data-*`, no title, no class that differs by trap. Same
   rule as `createCardBack()`. The click flow asserts the attribute list and
   greps the whole rival row for every trap's name and key.
6. **The log carries nothing** about a set trap ("Rival set a trap.").

**The test.** `scripts/battle-rules.test.mjs`, "hidden information, traps
included": ten probe positions from seven seeds, each with the rival holding a
set trap and a Dagling to attack in a live main phase. At each, every hidden
card AND every hidden trap is rewritten, and all four tiers must choose the
same move. It also asserts the tamper touched every hidden trap and no visible
one, that the trap risk the searching tiers use is non-zero there and unmoved
by the tamper. **Verified against a real leak**: with the trap line of
`redact()` disabled it fails with `hard changed its move when hidden cards and
traps were altered`.

**One known limit, inherited, not new:** the state the AI is handed still
carries `seed` and `rng`, and the engine is deterministic, so a hostile AI
*could* re-run the deal and learn every hidden card and trap. Nothing in the
code does, and the tamper test would catch a tier that did (the tamper leaves
`rng` alone but changes the cards, so a tier reading the rng would still pass —
that is the gap). This is the same for cards today; the fix is the server
issuing the seed as a commitment and the client never holding it (HANDOFF §20's
duel contract). Recorded, not solved here.

## 4. The AI

| tier | traps |
| --- | --- |
| **Easy** | Ignores them completely: never sets one, never plays around one. |
| **Medium** | One simple rule: *with 4 or more blocks banked when it would end its turn, it sets a trap* — the first trap in its trap hand, first empty slot. Attacks as if opposing traps were not there. Measured (§9): setting with any leftover block was a net loss for Medium (42.6% against a Medium that never sets one); 4+ banked was the best of four rules tried (52.5%), so that is the rule. |
| **Hard** | Enumerates `setTrap` as a move like any other — but only with **4+ blocks banked** (`TRAP_SURPLUS`). Scores a position with `TRAP_WORTH` (2 score units; a block is 0.5) per set trap, both sides. Prices every action with `trapRisk`: the chance that at least one of the opponent's k set traps answers that action's trigger, times `TRAP_COST` for that trigger. The gate is measured: a one-ply score cannot see what a banked block buys next turn, so ungated it set ~7 traps a game and fell from 67% to 59% against Medium; gated, 71.5%. |
| **Ultra** | Hard's scoring and risk, with the risk of every move in a rolled-out plan charged, not only the first. Its own traps are real in its model, so the rival's simulated reply walks into them. |

**`trapRisk` reads only public facts:** k, the number of set opposing slots, and
the opponent's spent traps. The unknown traps are treated as draws from what is
left of the starter set, every one alike — the "one identical prior" as a
probability instead of a card: `(1 − (1 − f)^k) × cost`, where f is the share
of the remaining set with that trigger. It never reads a set trap. The test
rewrites every hidden trap and asserts the number does not move.

Determinism is untouched: no randomness was added to any decision path, and
the search is still capped by `STATE_BUDGET` in evaluated states.

## 5. Replay

A game's trap flag is an **input**, like the seed: `newGame({ traps: true })`
stores trap state in the game (`s.trapCards`), and dispatch reads the state,
never `CONFIG` — so flipping the flag cannot change a game in progress.
`newLog({ …, traps: true })` records `traps: true` (only when true, so a
trap-less record is the record it always was), and `replay` / `replayWithAI`
pass it back explicitly. `same()` compares `slot` too.

Tested at every tier with the flag on, through a JSON round-trip, and the same
actions **without** the flag are asserted to fail to replay (they contain
`setTrap`, which a trap-less game refuses).

## 6. Off is off

- `CONFIG.traps` is `false`; the test asserts it.
- A trap-less game has no `trapCards` key and its players have exactly the old
  seven fields; `newGame({seed})` deep-equals `newGame({seed, traps:false})`.
- `setTrap` in a trap-less game is `'Unknown action.'` — the error it got before
  traps existed.
- Every trap branch in the engine, `score`, `hard`, `ultra`, `actions`, `key`,
  the heuristic and `redact` is guarded on `s.trapCards`, and returns the old
  expression, not the old expression plus zero.
- **Measured:** a SHA-256 over every action and final state of 28 AI-vs-AI
  games (all four tiers, placeholder and roster pools) is identical before and
  after the change, and `npm run sim` without `--traps` prints the same numbers
  it printed before.
- With traps on, the Dagling deal is identical to the trap-less deal: the trap
  piles are built after both decks.

## 7. UI (stub)

**Superseded (2026-10): the "Rig gear (beta)" switch in Quick Duel settings replaced `?traps=1`, and deals the 20-gear set's starter rig — see `DESIGN_TRAP_CARDS.md` §7.** What follows is the experiment as it was.

`battle.html?traps=1` **on the dev server only** (`isDevServer()`, the same gate
as every dev affordance) deals quick duels with traps. Story duels never have
them — a campaign win mints a card, and its rules are not an experiment.

- The four slots a side render: "Empty", or a set trap (a neutral teal hatch
  and the word "Set"; your own also prints its name, and its title carries the
  rules text).
- Your trap hand renders beside your trap row as buttons (`data-act="set-trap"`,
  through the page's ONE delegated handler — no new listener, no
  `stopPropagation`). A trap that cannot be set is disabled with the engine's
  reason as its title. The rival's side shows only counts.
- Sprung traps are named in the battle log.
- `scripts/clicks/battle-traps.mjs` covers it: off by default, set a trap (bank,
  slot, name, log, one-a-turn), a rival's set trap carries nothing, a sprung
  trap is logged. Seen failing against a page rewritten in the browser to put
  the trap's key on the rival's cell.

## 8. Open questions

1. **Are traps worth a block?** The Medium measurement says a trap set with a
   leftover block costs more than it returns (§9). Either the
   effects are too small for the price, or any block not spent on a Dagling is
   too dear in an economy where the median play is level 2. Try `trapCost: 0`
   with one a turn, or bigger effects, before deciding.
2. **Collectible or fixed?** The experiment gives everyone the same eight. Real
   trap *cards* would need a deck rule (e.g. 50 Daglings + up to N traps, or
   traps inside the 50), a place in `js/decks.js` validity, packs, and art.
3. **Should a trap fire on its owner's turn?** Today never. A "when your
   Dagling is destroyed" trap would want to.
4. **Choice at trigger time?** Today the first matching slot fires
   automatically. Letting the owner decline (to save a Backdraft for a bigger
   attack) is an interrupt, which the rules do not have.
5. **Clearing traps.** Nothing removes a set trap except its firing. A Reveal or
   Destroy that targets a trap slot is the obvious counterplay primitive.
6. **The seed in the AI's view** (§3). Shared with cards; a server issue.
7. **Numbers.** Every magnitude (3, 5, 2, +3) is a first guess.

## 9. Measurements (2026-09-28)

`npm run sim` / `npm run sim -- --traps`; `npm run arena -- N --tiers T [--traps]`.
Fixed seeds, so every row is comparable with its neighbour.

### Off is off

A SHA-256 over every action and final state of 28 AI-vs-AI games (all four
tiers, both pools), computed on `main` and on this branch: identical. `npm run
sim` without `--traps` prints what `main` printed, number for number.

### 1000-game sim (Medium mirror, placeholder pool) and 250 on the real roster

| | traps off | traps on |
| --- | --- | --- |
| first / second / draw (placeholder, 1000) | 545 / 446 / 9 | 550 / 440 / 10 |
| first player's share of decided games | 55.0% | 55.6% |
| median turns / p90 | 34 / 67 | 34 / 70 |
| roster first / second / draw (250) | 135 / 112 / 3 | 141 / 107 / 2 |
| roster median / p90 | 37 / 68 | 36 / 68 |
| illegal actions / deterministic | none / true | none / true |
| traps set per game, both players | — | 3.53 (roster 3.92) |
| traps sprung per game | — | 1.48 (roster 1.74) |

How often each trap springs, per 100 games, both players:

| trap | trigger | placeholder | roster |
| --- | --- | --- | --- |
| Taproot | play | 40.3 | 42.0 |
| Static Snap | play | 38.8 | 42.0 |
| Backdraft | attack | 14.7 | 18.4 |
| Bedrock Brace | attack | 13.8 | 18.0 |
| Tripwire | attack | 13.7 | 18.0 |
| Rime Lock | attack | 11.5 | 20.4 |
| Cold Snap | evolve | 11.2 | 6.8 |
| Cinder Wake | direct | 3.7 | 8.0 |

On-play traps fire about three times as often as on-attack ones (a play happens
most turns; an attack into a set trap does not). Direct and evolve are rare
because their events are.

### Arena, each tier against Medium, sides swapped, real roster

| tier | traps off | traps on | on: set / game (tier v Medium) | on: sprung / game |
| --- | --- | --- | --- | --- |
| Easy (300) | 44.4% (131–164–5) | 46.3% (136–158–6) | 0.00 v 2.34 | 0.00 v 1.04 |
| Hard (300) | 67.0% (201–99–0) | 69.3% (208–92–0) | 3.36 v 1.58 | 1.67 v 0.65 |
| Ultra (200) | 71.0% (142–58–0) | 75.0% (150–50–0) | 2.66 v 1.25 | 1.23 v 0.51 |

Mean turns: Easy 47.1 → 49.0, Hard 33.5 → 34.7, Ultra 32.1 → 31.8. The
ladder keeps its order with traps on; no illegal action at any tier.

### A block is worth more than a trap

Medium with a trap rule against a Medium that never sets one, traps on, roster
pool, 300 games, sides swapped (scratch harness, not committed):

| Medium's rule | trapCost 1 | trapCost 0 |
| --- | --- | --- |
| set whenever a block is left at end of turn | 42.6% | **78.3%** |
| set only with 3+ banked | 48.3% | — |
| set only with 4+ banked | **52.5%** | 55.5% |
| set only when not saving for a card within 2 blocks | 46.3% | — |

Hard, traps on, 200 games against Medium: ungated with TRAP_WORTH 1 / 1.5 / 2 it
set ~7 traps a game and won 57.5 / 59.0 / 59.3%; TRAP_WORTH 0.5 set none and won
73.0%; gated on 3 / 4 / 6 banked it won 65.0 / 71.5 / 71.0%.

**The traps are strong; the price is what is wrong.** Free, a Medium that sets
one every turn wins 78%. At one block, setting with any spare block is a clear
loss and the best rule found is only break-even — the two-blocks-a-turn economy
(RULES, "The block economy never reaches the top of a deck") makes a block not
spent on a Dagling dear. Both Medium and the searching tiers therefore set
traps only out of a 4-block surplus, which is also why traps barely move game
length or first-player advantage. **Next pass:** `trapCost: 0` with one a turn,
or cost 1 with roughly doubled effects; re-measure with the rows above.
