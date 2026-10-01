# DAGLINGS — Running Rules Doc

Everything locked so far. **OPEN** = not yet decided.

---

## 1. World & Lore

- **DAGnight** — the name given to the unknown digital realm the creatures come from. Nobody knows what it actually is or how the DAG tapped into it. The mystery is permanent and intentional.
- **Daglings** — the creatures.
- **Creation myth** — the Kaspa chain, blazing along, rips through some digital dimension and engulfs random creatures. They get *tangled in the chain*. Miners dig them out, and the Kaspa world gets to see what they are.
- **Level / power** — surface-level lore only: a Dagling mined from a bigger block width is a stronger creature. Cards are **not** linked to specific real blocks.
- **Species width bands** — every species has a block-width range it can surface from (e.g. Carapip: widths 1–5). An individual's level rolls within its species band. This is the evolution hook: the same lineage surfacing from deeper widths can be a future evolved form.
- **Vocabulary** — the verb is **mined** (also "pulled from the tangle", "freed"). Never "dug", never "bought".
- **Specialty cards** (option, not locked) — a small set could be tied to real chain events: Crescendo (May 5, 2025, 1→10 BPS), TPS record days (e.g. Oct 2, 2025), Genesis (Nov 7, 2021).
- **Red / Blue** — based on real GHOSTDAG block coloring. Blue = consensus/canonical. Red = the outliers the chain almost didn't keep.

## 2. Product & Economy

- **Collectibility / scarcity is the main draw. Gameplay utility is the flywheel.**
- **Starter deck** — 50 cards, sold as a product. **Three variants.** Each variant is a **fixed, curated list** — every copy of a variant is identical, no random rolls, balanced by design. Still minted on-chain, but not the scarcity layer.
- **Booster pack** — **10 cards**, **random.** This is where the inverse stat roll, red variants, and rarity live. Pool size **OPEN**.
  > **Changed from 20 to 10.** 10 is the product decision and always was the
  > built one: `PACK_SIZE` in `js/roll.js` is 10, the pack art prints
  > "10 CARDS", and the shop has never sold anything else. This line was the
  > only place that still said 20, and it was stale rather than disputed.
- **Seasons** — each season has its own card style. Early seasons are only held by early purchasers, so early cards (even commons) hold value.
- **On-chain** — card ownership lives on Kaspa (KRC-721 or equivalent). Wallet connects to site; site reads holdings from the chain.
- **Gameplay** — runs off-chain on our server until vProgs is live. Keep logic deterministic for later migration.
- **Trading** — on-chain transfers; Silverscript covenants possible later for trustless swaps.

## 3. Card Visuals

- **Full-art cards** — the generated art (creature + void, 3:4) fills the entire card face; all UI floats over it as translucent chips. Full spec: `DAGLINGS_CARD_SPEC.md` + the "Daglings Card Frame" canvas.
- **Background** — digital block-void space, baked into the generated art. **Blue** for normal cards, **red** for red-block variants. This is where chain status lives.
- **Dagling** — each species has its own unique palette (not all blue). Focal point in the upper two-thirds (bottom ~30% is card-UI territory).
- **Red variant** — the same Dagling freed from a red block. It comes up different from its blue-block form (its own colours, sometimes its own markings), not necessarily red and never inverted by rule; the red card background is what marks it.
- **Gold** — no unique art: red-variant art + programmatic gold color grade + gold frame.

## 3b. Rarity & Finishes

Rarity is **emergent**, not hand-assigned. Every booster card gets three independent rolls; its rarity is the product:

1. **Level** (1–16) — weighted low, mirrors real chain width. High levels rare.
2. **Stat split** — weighted to the middle. Extremes rare; true extremes (x/0, 0/x) rarest.
3. **Finish:**
   - **Blue, plain** — default.
   - **Blue holo** — any blue card can roll holo, regardless of level. ~1 in 15–20 cards. Tune.
     > This bullet used to end "(≈1 per booster)", which was true of a 20-card
     > booster. **At 10 cards it is about one holo every other pack**, and
     > there is no guarantee: finishes roll at their own rates, so a pack with
     > no foil in it at all is a normal and frequent outcome. The shop says so
     > in as many words rather than implying a floor that does not exist.
   - **Red** — separate, much rarer roll (~1 in 100+, tune). **All red cards are holo.** Reversed wheel.
   - **Gold** — a **red card, level 10 to 15, with a true extreme roll (x/0 or 0/x)**. Gold holo effect. Emergent from red × extreme × level gate, not assigned. A red extreme below level 10 is still red, not gold; a red extreme at level **16** is **purple** (§3c), which is where gold's ceiling comes from.
   - **Foil law (locked)** — one universal rainbow foil on blue holos and reds; golds wear an exclusive gold foil (the rarest finish is the only one with its own foil). Exact recipes in `DAGLINGS_CARD_SPEC.md`.
   - **Card display (locked)** — reds and golds print the OPPOSITE type directly (see §4) plus a HOLOGRAPHIC badge; blue holos are tagged in the footer only.
   - Rates: blue holo **1/20**, red **1/100**. Gold = 1/100 × P(extreme) × P(10 ≤ level ≤ 15). Extreme is its own fixed-rate roll (independent of level) so golds are uniformly findable across 10–15.

> **IMPLEMENTED (`js/roll.js`).** The extreme roll is a fixed **1/200**,
> independent of level, as this section asks. It is `EXTREME_RATE` in
> `js/roll.js`, and that file is the single source of truth for every card roll
> on the site, boosters and battle alike.
>
> There is a known tension, resolved deliberately rather than silently: §5 also
> says true extremes are the *rarest* split, and a rate that does not move with
> level cannot stay under the bell's tail at every budget — the bell thins as
> the budget grows, so above roughly level 10 a 1/x split becomes rarer than
> x/0. §5 marks the distribution shape OPEN, so this resolved toward the fixed
> rate, because uniform gold findability across 10–15 is the requirement here
> with a stated purpose. Scale it with budget instead if "rarest at every level"
> wins.

- **Starter deck's one holo** is fixed by design: the deck's signature/highest-level Dagling (the box-art card). Always blue holo — never a fixed red.
- Display tiers for the UI (Common / Rare / etc.) are bands on the underlying math, not separate decisions.

## 3c. Purple — the apex

**A red card, at level 16 exactly, with a true extreme roll (x/0 or 0/x).**

Purple is **instead of** gold, not above it. It is the same gate as gold with
the level pinned to the maximum, which is why gold's range stops at 15 — the
two do not overlap and a card is never both. Like gold, it is **emergent**: it
is not a finish that can be rolled or assigned, it is what a red is *called*
once the individual underneath it clears the gate.

- **Rate.** It has none of its own. Purple's frequency is
  `P(red) × P(level = 16) × P(extreme)` = `1/100 × P(level = 16) × 1/200`, and
  it moves only when one of those three moves.
- **Reachability is a BAND decision, not a rate one.** Purple was unpullable by
  construction for a long time because no species' width band reached 16. It
  became live when Forgekin and Overvolt shipped at band 10–16, and it is still
  only reachable on those two. Every other species in the game tops out at
  gold. Giving a species a band that reaches 16 is the only lever purple has.
- **Display.** Prints the OPPOSITE type and a HOLOGRAPHIC badge, exactly as red
  and gold do (§4), and is tagged `PURPLE` in the footer.
- **Foil — OPEN, and the only open thing here.** Purple is the second finish
  with an exclusive foil of its own, so the foil law in §3b reads: rainbow on
  blue holos and reds, gold's own on golds, purple's own on purples. The
  violet recipe currently shipping in `css/card.css` reuses the locked band
  geometry (135°, 236px stops, 1180px cycle — those numbers each encode a fixed
  bug and are not a per-finish choice) and swaps only the stop colours. **The
  spectrum itself has not been specified**; treat what is in the stylesheet as a
  placeholder until it is, and specify it in `DAGLINGS_CARD_SPEC.md` beside
  gold's.

Implemented in `js/roll.js` as `isPurpleRoll()` / `PURPLE_LEVEL`, and enforced
on write by `entitledFinish()` in `js/stub-ledger.js`, which puts right any
card whose finish the rules cannot describe.

## 4. Types

Five types: **Heat, Root, Ground, Surge, Coolant.**

**Cycle (each beats 1, loses to 1, neutral to the other 2):**

```
Heat → Root → Ground → Surge → Coolant → Heat
```

- Heat burns Root
- Root cracks Ground
- Ground grounds Surge
- Surge shocks Coolant
- Coolant cools Heat

**Root** = plant root (cracks earth, burns) + root access (digital). Creature of growth/takeover.

### Type bonus
- **±33%** of the attacker's **attack stat** (not level), rounded.
- **+33%** attacking a type you beat. **−33%** attacking a type that beats you. Neutral = no change.
- Applied **once, to the attacker**, before the comparison. Mode does not affect it.
- Rounding rule for .5 — **OPEN**.

### Red variants = the opposite type
- A red card **becomes the type its species normally beats**: Heat→Root, Root→Ground, Ground→Surge, Surge→Coolant, Coolant→Heat.
- Same stats, same ability. The card simply prints the opposite type — no special mechanic to teach. (Replaces the earlier "reversed wheel" rule.)
- A red may carry its origin type's signature ability — the tell of what it was.
- Rare (red block). Not stronger — different.

## 5. Stats

- **Level** = block width (lore) = **Cost**.
- **Point budget** = 2 × level, split between **Attack** and **Defense**. The split rolls randomly and inversely.
  - Level 7 → 14 points → 7/7, 10/4, 3/11, 13/1, 14/0, etc.
- **True extremes** (e.g. 14/0, 0/14) **are possible** and are the rarest rolls. Extreme rolls are rarer than balanced ones (exact distribution shape **OPEN**).
- **No HP / no persistent damage.** Defense is a threshold. A Dagling is alive or dead.
- Every roll is playable: high-attack = strike/attack-mode card, high-defense = wall/defense-mode card.
- **Max level = 16.** Lore-accurate: Kaspa's max block parents is 16 (raised from 10 at Crescendo). Point budget tops at 32 (max extreme roll 32/0 or 0/32). High levels are rare for the same reason the real chain rarely runs 16 wide.

## 6. Resources

- **2 blocks per turn.**
- **Unspent blocks bank indefinitely.** No cap. No tax (the opponent building while you save is the tax).

## 7. Turn Structure (Hearthstone-style)

No mid-turn interrupts. One player takes their whole turn, then the other.

1. **Draw phase.** Draw a card and gain 2 blocks. This is a **manual step** — the
   turn opens in the draw phase and the player takes the draw themselves (taps
   their deck). **Nothing else is legal until they have.** The draw and the 2
   blocks arrive together; there is no way to take one without the other.
2. Play a card from your hand (pay level cost from bank), in Attack or Defense mode, face-up or
   face-down.
3. Turn any of your own face-down cards face-up if desired. This is **not** a
   reveal — see §8.
4. Change the mode of Daglings already on the board, within the limits below.
5. Attack with Attack-mode Daglings.
6. Pass.

- **A Dagling cannot attack the turn it is played.** Exception (**Rush**): when playing a Dagling in Attack mode, you may pay its **level again** (double its cost total) to let it attack this turn. Declared at summon. Attack mode only. **Rush cannot be played face-down** — it attacks this turn, so it cannot stay hidden.
- **Starting life total: 50.**
- **Play deck: 50 cards. Starting hand: 5.**
- Win: reduce opponent's life total to zero.

### Hand limit — 7

After any draw that leaves a hand above **7 cards**, that player must discard
down to 7 **before any other action**. Any card may be discarded, including the
one just drawn. Discards go to that player's graveyard.

### Board — 4 monster slots per player

Each player has **4 monster slots**. A fifth Dagling cannot be played; the board
must be cleared first. Each player also has **4 trap slots**, which are drawn on
the table but empty — trap cards are not in the game yet.

Evolution (below) sacrifices the previous form as part of the same play, so it
frees its slot and therefore works on a full board.

### Mode changes

Once per card per turn, and **not**:

- on the turn the card was played,
- after it has attacked this turn,
- while it is frozen.

A mode change turns a face-down card face-up. That is not a reveal (§8).

### Graveyards

Each player has **their own** graveyard. Defeated, discarded and sacrificed
cards all go there. **Both graveyards are public** — either player may look
through either one at any time.

### Evolution

A species may name the form **directly before it** in its line. With that form
on your board, you may **sacrifice it to play the evolved form for half its
level, rounded up**.

- **Only the direct previous stage counts.** Stages cannot be skipped: a
  third-stage form can only be evolved from the second, never from the first.
- Rush still adds the **full** level on top, not the halved cost.
- The sacrifice frees its slot, so this works on a full board.
- Summoning sickness still applies — an evolved form cannot attack the turn it
  arrives unless it is Rushed.
- The sacrificed card goes to its owner's graveyard.

Width bands already gate lineage (a final form's band floor is high, a base
form's ceiling is low), so evolution changes *how a card is paid for*, never
what it can roll.

## 8. Battle (Yu-Gi-Oh battle position)

Cards are in **Attack mode** or **Defense mode**.

**Attacking an Attack-mode Dagling** — compare attacker's (type-modified) attack vs defender's attack:
- Higher wins. Loser dies. **Difference is dealt as damage to the loser's owner.**
- Equal → **both die.**

**Attacking a Defense-mode Dagling** — compare attacker's (type-modified) attack vs defender's **defense**:
- Attacker higher → defender dies. **No damage to the owner** (defense mode is a full shield).
- Defender's defense higher → **the attacker dies.**
- Equal → **nothing happens**, both survive.

**Face-down — either mode.** A card can be set face-down in **Attack or Defense
mode** (stats, type and roll hidden either way). It was defense-only in an
earlier draft; it is not any more.

- A face-down **defender** is revealed when it is attacked, and stays face-up.
- A face-down **attacker** turns face-up when it **declares an attack**.
- Type bonus is only computed once the card is face-up.
- **Face-down cards do not fire on-play abilities.** The ability is simply not
  used; the cost is not paid.
- **Rush cannot be face-down** (§7).

**What counts as a reveal.** Only **being attacked** triggers an on-reveal
ability. Turning your own card face-up — the explicit flip in §7 step 3, or a
mode change — does **not**. Otherwise a trap could be sprung by its own owner
on demand, which is not a trap.

**On-reveal Freeze hits the NEXT attack.** The attack that revealed the card
**still resolves** in full; the attacker is frozen through its owner's next
turn. Other on-reveal effects — a +DEF Shift, say — resolve **before** the
comparison, so they do change the fight that revealed them. (Freeze is the
exception because freezing an attack already declared would make the card a
free "negate", which is a different mechanic.)

**Defense-mode cards cannot attack the player.** No bleed in either direction.

**Must attack defenders.** While the opponent has any Dagling on the board, you must attack a Dagling. Direct attacks on the player only when their board is empty.

**A direct attack gets NO type bonus.** It deals the attacker's attack stat
straight off the opponent's life total. The ±33% in §4 is a comparison between
two types, and a player does not have one — there is nothing to be strong or
weak against. Implemented in `doAttack`'s `target === 'player'` branch in
`js/battle-engine.js`, which deals plain `effAtk`.

**An on-reveal ability the defender cannot pay for does not fire.** §9's costs
are paid from the bank at the moment the card is flipped, so a trap is only
armed while its owner has the blocks for it. The attack then resolves as if the
card had no ability. Nothing is part-paid and nothing is owed.

**Double-team.** Two of your Attack-mode Daglings may attack a single opposing Dagling together. Their attacks (each with its own type bonus applied vs the target) are **summed** and compared against the target's number (attack if in Attack mode, defense if in Defense mode). This is the core answer to giants and walls (32/0, 0/32) — no special ability required.
- **Max two attackers.**
- Succeeds → target dies. Vs an Attack-mode target, bleed to its owner = combined attack − target's attack. Vs a Defense-mode target, no bleed.
- Fails (combined < target's number) → **both attackers die.** This holds against an Attack-mode target too: both attackers die and **their owner takes no damage**. A failed double-team costs two Daglings, not two Daglings and a life hit.
- Equal → nothing happens.
- Both attackers use their attack for the turn.

**Guard on a face-down card.** Guard is only known once the card is face-up, so
a double-team against a face-down Guard is legal to declare. On reveal, the
**second attacker is pushed out** of the double-team and **keeps its attack for
the turn** — it has not attacked. The first attacker's attack resolves alone
against the now-revealed Guard.

(Against a face-up Guard the double-team is simply refused before anything
happens, and neither attacker spends its turn.)

## 9. Abilities

**Core rule: stats are the roll, abilities are flat.** No ability ever scales off attack, defense, or level. Every ability is a small fixed printed number (or has no magnitude at all). This prevents god cards — a 32/0 with Burn 3 is strong because it's a 32, not because of the burn.

- Most cards are **vanilla** (stats only). Abilities on roughly a third.
- **Abilities cost blocks to activate** (small cost printed on the card). Level = cost stays pure; using an ability is a resource decision.
- Built from a **small fixed vocabulary** — cards are composed from primitives, not freeform rules text. Keeps the engine finite and deterministic.
- There is no HP, so no "damage a Dagling." Abilities act on: mode, face-down status, stats, blocks, cards, life total, board position.

**Triggers (two only, no interrupts):**
- **On play** — fires when summoned. One-shot.
- **On reveal** — fires when a face-down card is flipped by an attack. The trap mechanic, without chains.

**Primitives (~10):**
1. **Reveal** — flip a face-down card face-up, no battle
2. **Flip** — force a target to switch mode
3. **Freeze** — target skips its next attack / can't change mode
4. **Shift** — fixed +/− to attack or defense, temporary or permanent
5. **Burn** — fixed direct damage to the opponent's life (bypasses the board)
6. **Draw / Discard**
7. **Blocks** — fixed gain / steal / drain
8. **Destroy** — remove target, no battle. Rare, high level only.
9. **Bounce** — return target to hand
10. **Guard** — can't be double-teamed

**Signature per type** (each type owns one primitive that only appears on its cards; the rest are shared):
- **Heat → Burn.** The only way through a full wall besides double-team.
- **Root → Blocks.** Drain/steal the opponent's bank.
- **Ground → Guard.** The wall type.
- **Surge → Flip.** The wall-breaker.
- **Coolant → Freeze.** Lockdown.

Magnitudes (Burn 2–5, Shift ±1–3, etc.) and activation costs — **OPEN**, tune in playtest.

---

## Open decisions

### The block economy never reaches the top of a deck

**Finding.** Under the current resource rule (§6: 2 blocks a turn, banked with
no cap), the median card played is **level 2** and the 90th percentile is
**level 6**. The top of every deck — the level 10–16 cards that the width bands,
the finishes and the lore all build towards — is rarely reached before a duel
ends. The economy caps what gets played well below what the collection is about.

**Candidate fixes**, not yet chosen; each is one or two constants in `CONFIG` at
the top of `js/battle-engine.js`, so each can be tried with `npm run arena`:

- **3 blocks a turn** instead of 2. The simplest lever; everything arrives a
  third sooner, the cheap end included.
- **A ramp.** Blocks per turn climb (for example 2, then 3, then 4) so the early
  game is unchanged and the late game can afford the wide cards.
- **Evolution discounts.** Playing an evolved form over its base form costs
  less, which rewards building a line and pulls the high end into reach along
  a path the lore already has.
- **AI banking.** The AI spends as it goes, so duels end before either side
  saves up. Teaching the tiers to bank for a big play tests whether the ceiling
  is an economy problem or a behaviour problem before the economy is changed.

Measure before and after on the same numbers: median, p90, and how often a
level 10+ card is played at all.

**Measured (branch `exp/block-economy`), default unchanged.** All four are now
switches that default to today's game: `rules.blocksPerTurn`, `rules.blockRamp`
and `rules.evolveDivisor` passed to `newGame` (carried in the game state and the
match log, so a duel under them still replays), and `banking` passed to the AI.
`npm run sim -- --ramp 2,2,3,3,4` and `npm run arena -- --ramp 2,2,3,3,4` (also
`--blocks N`, `--evolve-div D`, `--banking`) measure any of them. The decks
themselves have a median level of 2-3, so the median played level barely moves
under any fix; the top of the curve does. On the real roster the **2/2/3/3/4
ramp** took p90 played level from 5 to 8 and plays at level 10+ from 0.8% to
7.8%, with shorter games; it is the recommended candidate, pending a retune of
the Ultra AI, which stops beating Hard under it. Not yet decided.

## Open Items (summary)

- ~~Rounding rule for .5~~ — **closed, moot.** 0.33 × n never lands on .5 for
  any n ≤ 49, and 49 is above the highest attack the game can produce (a 16
  extreme is 32). The rule is set to half-up and can never be reached. Proved
  by exhaustion in `scripts/battle-rules.test.mjs`.
- Stat-roll distribution shape
- Pool size behind the 50-card base deck
- Ability magnitudes and activation costs
- Specialty-card / real-event cards (yes/no, which)

### Still undecided, currently a coded default

Each of these is a live setting in `CONFIG` at the top of `js/battle-engine.js`,
flagged there, so changing the decision is changing one number rather than
hunting through the rules engine.

| Question | Current answer | Why it is still open |
| --- | --- | --- |
| Evolution cost rounding | `ceil(level / 2)` | Rounding direction never decided; ceil favours the defender. |
| **Deck-out** | `'skip'` — no draw, no penalty | The real open item. Causes ~1% of simulated games to end as draws. Needs a decision: **lose**, **fatigue damage**, or **reshuffle**. |
| Does the first player draw on turn 1? | Yes | Standard TCGs usually say no. First player currently wins 54.5% of 1000 simulated games; this is the obvious lever. |
| Extreme-roll rate | **1/200** | §3b asks for a fixed rate independent of level, which this is, but the number itself is untuned. It is `EXTREME_RATE` in `js/roll.js` and nowhere else — this row said 1/30 for a while, which was the second copy the battle engine used to carry before the two were merged. Measured output on the placeholder pool: ~5.05% holo, ~1.15% red, gold 0 in 20,000 (correct — gold needs red × extreme × level 10–15, and that pool's bands sit low). |
| Turn limit | 300 turns → draw | A safety valve, not a rule. It should never be reached; it was reached once in 1000 games. |
| Board size | 4 | Decided at 4. Recorded here because it was `Infinity` in the first build, and 6 produced ~8% stalemates. |

### Abilities on the real roster

`data/daglings.json` carries **printed prose** in its `ability` field, not a
rules object, so the engine abilities for the real species are assigned in
`js/battle-pool.js`. That table follows the signature-per-type law in §9 and
covers roughly a third of species, as §9 asks — but **the magnitudes and costs
in it are provisional**, and are part of the "ability magnitudes and activation
costs" open item above. It is one table in one file, meant to be edited.
