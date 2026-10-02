# Trap cards — the set

Builds on the engine experiment in `DESIGN_TRAPS.md` (flag off, eight placeholders, triggers on the opponent's attack / direct attack / play / evolve, one fires per event, no chains). This doc decides what a trap is in the world, how players get them, and the first set.

---

## 1. What a trap is in the world

A trap is **rig gear**: the equipment miners rig around a block to control what comes out of it. Daglings are what the chain gives you; rig gear is what the miners built. That split keeps the lore clean: creatures are mysteries, gear is engineering.

So a trap card has no creature on it. The art is an object in the void: a coil of cable, a pressure gauge, a cooling fin, a splice of tangle. The frame is the same card chrome in a darker tone, with a "RIG" label where a Dagling's type sits, and the type colour of the gear.

Catalogue voice applies: the flavor text describes what the gear does on a rig, not what it does in a duel.

## 2. How you get them

- **Rig gear is minted like cards**, one of one, same roll of finish (blue/holo/red/gold), but no level and no stats. The roll affects the art finish only.
- **Boosters contain gear at a fixed rate**: one gear card per pack in slot 10, so every pack has exactly one. Odds panel updated accordingly.
- **The Field Guide loaner deck** carries four basic gear so wallet-less players learn the mechanic.
- **Deck rule**: a deck is 50 Daglings plus **up to 6 rig gear** in a separate "rig" pile (engine already keeps traps out of the 50). Max 2 copies of any one gear. The rig pile is shuffled with the game seed; 2 in hand at start, refill to 2 on each draw (engine's `trapHand`).
- Campaign duelists carry gear that fits them (Varga's walls: Bedrock Brace; Rask's speed: Tripwire; Halloran: Backdraft and Cinder Wake).

## 3. The set — 20 gear, 4 per type

Costs follow the engine: 1 block to set, one per turn, four slots. Effects use only existing primitives at flat numbers (RULES §9). "Common" gear is in the Field Guide and prints often; "rare" gear prints at a lower rate within the gear slot.

Trigger key: **ATK** = opponent declares an attack on one of your Daglings · **DIRECT** = opponent attacks you directly · **PLAY** = opponent plays a Dagling (not an evolution) · **EVOLVE** = opponent evolves.

### Heat — gear that burns

| Name | Trigger | Effect | Rarity | Flavor |
|---|---|---|---|---|
| **Backdraft** | ATK | Burn 3 to the attacker. | common | A vent that opens the wrong way on purpose. The rig gets hot. So does whatever is near it. |
| **Cinder Wake** | DIRECT | Burn 5 to the opponent. | common | The trail a red block leaves when it is dragged out. Walk through it once. |
| **Slag Dam** | PLAY | Burn 2 to the played Dagling. | rare | Cooled slag poured across the mouth of a block. It does not stop anything. It makes arriving expensive. |
| **Flashover** | EVOLVE | Burn 4 to the evolved form. | rare | The spark that jumps when a Dagling changes width. Rigs that are not earthed for it do not stay rigs. |

### Root — gear that takes

| Name | Trigger | Effect | Rarity | Flavor |
|---|---|---|---|---|
| **Taproot** | PLAY | Steal up to 2 blocks from the opponent; if they have none, gain 1. | common | A root driven into the rig's bank. Whatever is drawn, it drinks first. |
| **Burrline** | ATK | Steal 1 block; the attacker gets Guard removed if it had it. | common | A line of burrs across the approach. Nothing crosses it with its coat intact. |
| **Sapwell** | DIRECT | Gain 2 blocks. | rare | A well sunk under the rig floor. A direct hit is what fills it. |
| **Canopy Lock** | EVOLVE | Opponent loses 2 blocks. | rare | Branches that close over a block as it widens. Growing costs more under a canopy. |

### Ground — gear that holds

| Name | Trigger | Effect | Rarity | Flavor |
|---|---|---|---|---|
| **Bedrock Brace** | ATK | Defender +3 DEF this turn and gains Guard. | common | A brace cut from the floor of the block itself. The one thing in the rig that was there first. |
| **Shale Wall** | DIRECT | Gain Guard on your highest-DEF Dagling; the attack is redirected to it. | common | A wall that is not where it was. Attacks arrive where the wall decided. |
| **Gravel Bed** | PLAY | The played Dagling enters in defense mode, face-up. | rare | Loose ground under a new arrival. Nothing stands up straight on gravel. |
| **Keystone** | EVOLVE | Your Daglings all gain +1 DEF this turn. | rare | The one stone that holds the arch. Pull it and everything leans on everything else. |

### Surge — gear that flips

| Name | Trigger | Effect | Rarity | Flavor |
|---|---|---|---|---|
| **Tripwire** | ATK | First attacker is flipped to defense mode. | common | A wire across the rig floor, live. Step on it and you are no longer attacking anything. |
| **Static Snap** | PLAY | The played Dagling is flipped (attack↔defense). | common | A crackle at the mouth of the block. Whatever comes out, comes out the other way round. |
| **Overload** | DIRECT | Shift: the opponent's attacking Dagling swaps ATK and DEF this turn. | rare | Too much current through too small a wire. The numbers swap before the lights come back. |
| **Short Circuit** | EVOLVE | The evolved form is flipped to defense and cannot attack this turn. | rare | The rig's own breaker. It does not care what tripped it. |

### Coolant — gear that freezes

| Name | Trigger | Effect | Rarity | Flavor |
|---|---|---|---|---|
| **Rime Lock** | ATK | Freeze every declared attacker. | common | Frost laid across the cable. Everything on it stops where it is. |
| **Cold Snap** | EVOLVE | Freeze the evolved form. | common | The temperature drop when a block widens. The new form arrives before it has warmed up. |
| **Brine Trap** | PLAY | Freeze the played Dagling. | rare | A pool of coolant where the block opens. Nothing is awake when it climbs out. |
| **Hoarfront** | DIRECT | Freeze the attacker and the attack resolves at half damage. | rare | The front that moves through the rig before a wide run. Cold enough to slow a hit. |

## 4. Balance notes for the sim

- Keep every number flat; nothing scales off a stat (RULES §9).
- The engine found a set trap returns about what it costs at 1 block, so the AIs only set with 4+ banked. Under the 2/2/3/3/4 ramp that threshold arrives earlier; re-sim with the ramp on.
- Rare gear should not be strictly better, only more situational. Overload and Hoarfront are the two to watch.
- Max 2 copies and a 6-card rig pile mean a deck can lean one type or spread; the arena should test both.

## 5. Art direction

One prompt per card in the locked style, object-only, no creature:

```
[STYLE HEADER as DAGLINGS_ART_PROMPT.md, flat solid background for cutting]
Subject: a piece of mining rig equipment floating alone — <object>, built from
dark industrial metal with <type colour> glowing seams, bolts and cable, worn
and functional, slightly oversized, drawn like a trading-card item illustration.
No creature, no hands, no text.
```

Objects: Backdraft = a hinged vent flap glowing at the edges · Cinder Wake = a drag-trail of cooling slag · Slag Dam = a poured black dam · Flashover = an arcing junction box · Taproot = a cable-root sunk into a steel floor · Burrline = a tripline of hooked burrs · Sapwell = a capped well head · Canopy Lock = interlaced branch-cables · Bedrock Brace = a cut-stone brace · Shale Wall = a layered stone slab · Gravel Bed = a spill of crushed rock · Keystone = a wedge stone with a glowing seam · Tripwire = a taut live wire with insulators · Static Snap = a sparking relay · Overload = a swollen transformer · Short Circuit = a tripped breaker · Rime Lock = a frosted cable clamp · Cold Snap = a cracked coolant line · Brine Trap = a frozen pool in a steel pan · Hoarfront = a wall of frost on a rig frame.

## 6. What to decide

1. Gear in packs (1 per pack, slot 10) vs a separate gear pack. One per pack is simpler and makes every booster carry the mechanic.
2. Rig pile size (6) and copy limit (2).
3. Whether gear mints as NFTs at all, or stays a game-side item. If cards are covenant UTXOs, gear would be too; there's no reason it can't carry the same provenance.
4. Whether the campaign's duelists get signature gear with their own lines (a bark when it fires is a cheap, good moment).

---

## 7. The beta, as built, and what it measured (2026-10-02)

**Shipped on main behind a switch.** "Rig gear (beta)" in Quick Duel settings, off by default
and remembered, deals both sides the same **starter rig**: Backdraft, Taproot, Bedrock Brace,
Tripwire (commons) and Hoarfront, Canopy Lock (rares) — every type, every trigger. Gear renders
as text-only cards marked BETA. Story duels, wallets and packs are untouched: nothing is minted,
nothing is in a pack. A feedback link under the switch opens a prefilled message naming the rig,
the gear you set and every gear that sprang (the address is still to be decided — `FEEDBACK_TO`
in `js/battle-page.js` is empty, so the reader picks the recipient).

**All twenty are in the engine** (`TRAPS`, `js/battle-engine.js`), with the rig pile rule
(`rigProblems`: 6 at most, 2 of any one) in `newGame` and in `validateDeck`. Three readings
differ from §3's wording because the wording could not be built as written:

- **Slag Dam / Flashover** burn the PLAYER who played or evolved (2 / 4). Burn is damage to a
  player in RULES §9; Backdraft's "burn 3 to the attacker" was already read that way.
- **Shale Wall** cannot redirect: a direct attack is only legal into an empty board, so there
  is never a Dagling to send it to. It makes the attacker fight at −3 ATK this turn instead.
  **Decide whether that is the card you want.**
- **Overload** swaps the attacker's ATK and DEF for the turn — the one effect that reads a stat.

The AI: Medium sets gear out of a 4-block surplus as before; Hard and Ultra price an action by
the chance that a set opposing gear answers it, drawn from the opponent's rig — whose
composition is public while both sides play the same starter rig. When rigs become a
player's own, that composition is hidden information and must be redacted.

### Arena — each tier against Medium, 200 games a pairing, roster decks

| | Easy | Hard | Ultra |
|---|---|---|---|
| flat 2, no gear | 44.9% | 74.0% | 71.0% |
| flat 2, starter rig | 48.5% | 75.0% | 74.5% |
| ramp 2/2/3/3/4, no gear | 44.5% | 65.0% | 62.5% |
| ramp 2/2/3/3/4, starter rig | 46.2% | 71.5% | 72.5% |

Easy never sets gear and is within noise either way (±3.5 points at 200 games). Under the
ramp, gear gives the searching tiers back most of the edge the ramp took from them: the ramp
banks more blocks, Medium sets more gear, and Hard/Ultra are the ones that play around it.

### Sim — Medium against Medium, 1000 games, `npm run gear-sim`

Set and sprang counts are per 100 games, **both sides together** (one copy each, so 200 is
every copy). Δwin compares a seat with the gear to that seat's overall rate, so the first
seat's edge cancels; at ~530 seat-games per gear one standard error is about 2.2 points.

| | no gear | starter rig, flat 2 | no gear | starter rig, ramp 2/2/3/3/4 |
|---|---|---|---|---|
| first seat wins | 53.3% | 55% | 56.4% | 57.1% |
| median turns | 34 | 36 | 29 | 33 |
| draws /1000 | 7 | 5 | 4 | 5 |
| gear set / sprung per game | — | 5.72 / 3.28 | — | 8.66 / 5.63 |

| starter gear | set /100 games, flat | sprang /100, flat | set /100, ramp | sprang /100, ramp |
|---|---|---|---|---|
| Backdraft | 97.9 | 63.4 | 145.5 | 113.7 |
| Taproot | 94.1 | 81.6 | 142.3 | 130 |
| Bedrock Brace | 93.8 | 62.8 | 144.5 | 116.9 |
| Tripwire | 96 | 61.9 | 143 | 114.7 |
| Hoarfront | 95.5 | 39.9 | 144.2 | 53.1 |
| Canopy Lock | 95.1 | 18.8 | 146.2 | 34.2 |

| gear | type · trigger · rarity | in rig (flat/ramp) | fired per rig, flat | Δwin in rig, flat | Δwin when fired, flat | fired per rig, ramp | Δwin in rig, ramp | Δwin when fired, ramp |
|---|---|---|---|---|---|---|---|---|
| Backdraft | Heat · attack · common | 534/534 | 0.33 | -0.1 | -12.3 | 0.64 | +2.5 | -4.3 |
| Cinder Wake | Heat · direct · common | 505/505 | 0.18 | -1 | -43.1 | 0.29 | -1.8 | -35.9 |
| Slag Dam | Heat · play · rare | 520/520 | 0.46 | +0.1 | +12.2 | 0.7 | -1.7 | +4.9 |
| Flashover | Heat · evolve · rare | 543/543 | 0.07 | 0 | -9.7 | 0.13 | -1.9 | -7.7 |
| Taproot | Root · play · common | 561/561 | 0.45 | -2.5 | +9.1 | 0.72 | +2.1 | +9.9 |
| Burrline | Root · attack · common | 515/515 | 0.36 | +1.5 | -5.2 | 0.64 | +2.5 | -2.4 |
| Sapwell | Root · direct · rare | 535/535 | 0.21 | +1.7 | -30.1 | 0.28 | -2.8 | -38.7 |
| Canopy Lock | Root · evolve · rare | 525/525 | 0.07 | -1.6 | -22.7 | 0.14 | -2.1 | -8.3 |
| Bedrock Brace | Ground · attack · common | 534/534 | 0.32 | +2.7 | -0.4 | 0.61 | +1 | -0.8 |
| Shale Wall | Ground · direct · common | 532/532 | 0.21 | -0.7 | -38.1 | 0.28 | -0.7 | -40.1 |
| Gravel Bed | Ground · play · rare | 544/544 | 0.43 | -1 | +12.4 | 0.7 | +0.1 | +9.2 |
| Keystone | Ground · evolve · rare | 547/547 | 0.06 | -1.5 | -25.5 | 0.14 | +0.3 | +1.4 |
| Tripwire | Surge · attack · common | 525/525 | 0.29 | +1.1 | -8.3 | 0.57 | +2.1 | -5.6 |
| Static Snap | Surge · play · common | 542/542 | 0.43 | +2.5 | +14.7 | 0.74 | +2.3 | +9.7 |
| Overload | Surge · direct · rare | 533/533 | 0.27 | -2.7 | -38.2 | 0.27 | +2.4 | -39.3 |
| Short Circuit | Surge · evolve · rare | 536/536 | 0.09 | +3 | +8.9 | 0.12 | +0.6 | -3.9 |
| Rime Lock | Coolant · attack · common | 550/550 | 0.32 | -2.7 | -15.4 | 0.64 | +0.1 | -3.9 |
| Cold Snap | Coolant · evolve · common | 539/539 | 0.09 | +1.8 | -21.2 | 0.12 | +0.1 | -3.2 |
| Brine Trap | Coolant · play · rare | 522/522 | 0.46 | +2.5 | +14.3 | 0.68 | -1.7 | +3.1 |
| Hoarfront | Coolant · direct · rare | 569/569 | 0.21 | +0.9 | -40.1 | 0.27 | -0.7 | -38.4 |

### What the numbers say

1. **No gear is dominant.** With a gear in the rig, the win rate moves within ±3 points of the
   bar for all twenty, under both economies — inside two standard errors. Overload and
   Hoarfront, the two §4 asked to watch, are not strictly better: −2.7/+2.4 and +0.9/−0.7.
2. **Direct-attack gear fires for the side that is losing.** It only springs into an empty
   board, so "Δwin when fired" sits at −30 to −43 for all five. It is a comeback tool that
   rarely comes back. If the direct slot should matter, it needs a bigger answer than −3 ATK
   or +2 blocks — or a different trigger.
3. **Evolve gear is mostly a dead slot.** It fires 0.06–0.14 times per rig per game, because
   evolutions are rare (the ramp doubles it). Six evolve gear in a rig of six would be a
   rig that does nothing; the starter carries one.
4. **Play gear fires most and travels with winning** (+9 to +15 when fired, flat): Static
   Snap, Gravel Bed, Brine Trap, Slag Dam, Taproot. They answer the early board, where a
   swing compounds.
5. **Gear lengthens a duel** by about 2 turns flat and 4 under the ramp, and does not move
   the first seat's edge outside noise. No illegal action was proposed in any run.

Open: the feedback address; whether Shale Wall's reading is the card; whether direct and
evolve gear need bigger effects; and every number in §3, still a first guess.
