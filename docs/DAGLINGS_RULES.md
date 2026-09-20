# DAGLINGS — Running Rules Doc

Everything locked so far. **OPEN** = not yet decided.

---

## 1. World & Lore

- **DAGnight** — the name given to the unknown digital realm the creatures come from. Nobody knows what it actually is or how the DAG tapped into it. The mystery is permanent and intentional.
- **Daglings** — the creatures.
- **Creation myth** — the Kaspa chain, blazing along, rips through some digital dimension and engulfs random creatures. They get *tangled in the chain*. Miners dig them out, and the Kaspa world gets to see what they are.
- **Level / power** — surface-level lore only: a Dagling mined from a bigger block width is a stronger creature. Cards are **not** linked to specific real blocks.
- **Species width bands** — every species has a block-width range it can surface from (e.g. Triblidag: widths 1–5). An individual's level rolls within its species band. This is the evolution hook: the same lineage surfacing from deeper widths can be a future evolved form.
- **Vocabulary** — the verb is **mined** (also "pulled from the tangle", "freed"). Never "dug", never "bought".
- **Specialty cards** (option, not locked) — a small set could be tied to real chain events: Crescendo (May 5, 2025, 1→10 BPS), TPS record days (e.g. Oct 2, 2025), Genesis (Nov 7, 2021).
- **Red / Blue** — based on real GHOSTDAG block coloring. Blue = consensus/canonical. Red = the outliers the chain almost didn't keep.

## 2. Product & Economy

- **Collectibility / scarcity is the main draw. Gameplay utility is the flywheel.**
- **Starter deck** — 50 cards, sold as a product. **Three variants.** Each variant is a **fixed, curated list** — every copy of a variant is identical, no random rolls, balanced by design. Still minted on-chain, but not the scarcity layer.
- **Booster pack** — 20 cards, **random.** This is where the inverse stat roll, red variants, and rarity live. Pool size **OPEN**.
- **Seasons** — each season has its own card style. Early seasons are only held by early purchasers, so early cards (even commons) hold value.
- **On-chain** — card ownership lives on Kaspa (KRC-721 or equivalent). Wallet connects to site; site reads holdings from the chain.
- **Gameplay** — runs off-chain on our server until vProgs is live. Keep logic deterministic for later migration.
- **Trading** — on-chain transfers; Silverscript covenants possible later for trustless swaps.

## 3. Card Visuals

- **Full-art cards** — the generated art (creature + void, 3:4) fills the entire card face; all UI floats over it as translucent chips. Full spec: `DAGLINGS_CARD_SPEC.md` + the "Daglings Card Frame" canvas.
- **Background** — digital block-void space, baked into the generated art. **Blue** for normal cards, **red** for red-block variants. This is where chain status lives.
- **Dagling** — each species has its own unique palette (not all blue). Focal point in the upper two-thirds (bottom ~30% is card-UI territory).
- **Red variant** — the Dagling's colors are the inverse of the blue variant. **Not a fixed rule** — hand-tuned/bent wherever pure inversion looks bad.
- **Gold** — no unique art: red-variant art + programmatic gold color grade + gold frame.

## 3b. Rarity & Finishes

Rarity is **emergent**, not hand-assigned. Every booster card gets three independent rolls; its rarity is the product:

1. **Level** (1–16) — weighted low, mirrors real chain width. High levels rare.
2. **Stat split** — weighted to the middle. Extremes rare; true extremes (x/0, 0/x) rarest.
3. **Finish:**
   - **Blue, plain** — default.
   - **Blue holo** — any blue card can roll holo, regardless of level. ~1 in 15–20 cards (≈1 per booster). Tune.
   - **Red** — separate, much rarer roll (~1 in 100+, tune). **All red cards are holo.** Reversed wheel.
   - **Gold** — a **red card, level 10 or higher, with a true extreme roll (x/0 or 0/x)**. Gold holo effect. Rarest thing in the game. Emergent from red × extreme × level gate, not assigned. A red extreme below level 10 is still red, not gold.
   - **Foil law (locked)** — one universal rainbow foil on blue holos and reds; golds wear an exclusive gold foil (the rarest finish is the only one with its own foil). Exact recipes in `DAGLINGS_CARD_SPEC.md`.
   - **Card display (locked)** — reds and golds print the OPPOSITE type directly (see §4) plus a HOLOGRAPHIC badge; blue holos are tagged in the footer only.
   - Rates: blue holo **1/20**, red **1/100**. Gold = 1/100 × P(extreme) × P(level ≥ 10). Extreme should be its own fixed-rate roll (independent of level) so golds are uniformly findable across 10–16.

- **Starter deck's one holo** is fixed by design: the deck's signature/highest-level Dagling (the box-art card). Always blue holo — never a fixed red.
- Display tiers for the UI (Common / Rare / etc.) are bands on the underlying math, not separate decisions.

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

1. Draw a card.
2. Gain 2 blocks (added to bank).
3. Play cards (pay level cost from bank), in Attack or Defense mode.
4. Flip any face-down card to Attack mode if desired.
5. Attack with Attack-mode Daglings.
6. Pass.

- **A Dagling cannot attack the turn it is played.** Exception (**Rush**): when playing a Dagling in Attack mode, you may pay its **level again** (double its cost total) to let it attack this turn. Declared at summon. Attack mode only.
- **Starting life total: 50.**
- **Play deck: 50 cards. Starting hand: 5.**
- Win: reduce opponent's life total to zero.

## 8. Battle (Yu-Gi-Oh battle position)

Cards are in **Attack mode** or **Defense mode**.

**Attacking an Attack-mode Dagling** — compare attacker's (type-modified) attack vs defender's attack:
- Higher wins. Loser dies. **Difference is dealt as damage to the loser's owner.**
- Equal → **both die.**

**Attacking a Defense-mode Dagling** — compare attacker's (type-modified) attack vs defender's **defense**:
- Attacker higher → defender dies. **No damage to the owner** (defense mode is a full shield).
- Defender's defense higher → **the attacker dies.**
- Equal → **nothing happens**, both survive.

**Face-down** — Defense-mode cards can be played face-down (stats, type, and roll hidden). Revealed when attacked; stays face-up afterward. Type bonus is only computed on reveal.

**Defense-mode cards cannot attack the player.** No bleed in either direction.

**Must attack defenders.** While the opponent has any Dagling on the board, you must attack a Dagling. Direct attacks on the player only when their board is empty.

**Double-team.** Two of your Attack-mode Daglings may attack a single opposing Dagling together. Their attacks (each with its own type bonus applied vs the target) are **summed** and compared against the target's number (attack if in Attack mode, defense if in Defense mode). This is the core answer to giants and walls (32/0, 0/32) — no special ability required.
- **Max two attackers.**
- Succeeds → target dies. Vs an Attack-mode target, bleed to its owner = combined attack − target's attack. Vs a Defense-mode target, no bleed.
- Fails (combined < target's number) → **both attackers die.**
- Equal → nothing happens.
- Both attackers use their attack for the turn.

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

## Open Items (summary)

- Rounding rule for .5
- Stat-roll distribution shape
- Pool size behind the 50-card base deck
- Ability magnitudes and activation costs
- Specialty-card / real-event cards (yes/no, which)
