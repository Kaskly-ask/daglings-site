# A Dagling on Kaspa L1: the card as a covenant UTXO

**Status: design, no code.** Written 2026-09-27 from
`docs/private/ops/RESEARCH_KASPA_2026-09.md` (the Kaspa report), the game's own
code, and the sources at the end. Where a number is measured it says by whom and
where; where it is my estimate it says so. **Every estimate here is the first
thing the testnet-10 prototype (§12) measures.**

**v2, same day:** adds evolution as a covenant transition (§8), wager escrow
with a signed verdict and timeout (§9), newer numbers (§11d), prototype steps
11–14, and the comparison rows for both; re-searches the Kii pet pattern
(below). Sections 8–12 of v1 are now 10–14.

**One thing I could not source.** The brief asks for "the pattern Kaspa Kii's pet
uses". I found Kii (kaspa-kii.org, the team behind the first covenant on Kaspa
mainnet) and its open covenant pattern library, Portrait (35 patterns: vaults,
escrows, auctions, registries, token standards, access guards), but **no pet or
creature pattern** in Portrait or anywhere else I could reach. So this document
uses the pattern the report documents for covenant NFTs — the KaspaHUB21
KCC721 proposal: an item is a covenant UTXO, and "ownership is the owner key
committed to the current unspent NFT covenant state" — plus Portrait's registry
pattern where noted. If Kii has published a pet pattern, point me at it and
§3–§5 get checked against it; I expect the shape to be the same.

**Searched again on 2026-09-27 (v2 of this doc), still not found.** What was
checked: kaspa-kii.org (its products are WarpCore, Meridian and KiiWORKS —
payments, institutional assets, industrial records; no pet, creature, NFT or
game); portrait.kaspa-kii.org; every public repository of the `KaspaKii`
GitHub account (three: `Portrait`, `kaspa-pq-zk-bench`,
`optical-mining-kaspa`); the full file tree of `KaspaKii/Portrait` (806
paths), whose library holds 35 named patterns across attestation, custody,
finance, governance, state and vProg — none a pet, creature, collectible or
game; and web searches for a Kii pet, creature or virtual-pet covenant. So the
honest note stands. **What Portrait does have, and this doc now uses:**
`finance/arbiter-escrow` (2-of-3 settlement, compared in §9),
`finance/htlc` (a blake2b hash lock plus a `tx.time` refund — the shape of
§3a's commit–reveal), and `attestation/EvidenceLineage`, whose five
invariants for "a sequence of singleton-covenant UTXOs" (successor carries
the subject unchanged, a monotonic `seq`, exactly one successor, no fork, no
burn) are the invariants a Dagling's transfer (§6) and evolution (§8) need.
If a Kii pet pattern surfaces later, §3–§8 should be checked against it.

---

## 1. The decision in one paragraph

A Dagling can live on Kaspa L1 today as **one covenant UTXO per card**, whose
state holds the owner and the card's **genes** — the public inputs from which
the open `js/roll.js` recomputes species, level, attack/defence split and
finish — and whose art lives off-chain behind a hash pinned at the collection's
genesis. Consensus then enforces who owns a card and how it may move, which is
exactly what KRC-721 cannot do (the report's §4: "the indexer decides what it
means", and the September 20 exploit). **What it costs at launch is reach**:
KRC-721 cards appear in KaspaCom, KasWare and Kasperia today; covenant cards
appear in nothing but our own site until a covenant-NFT convention settles and
the marketplaces read it. §13 is the honest comparison and the recommendation.

Two acts are added in v2 of this doc. **Evolution (§8)** can be a covenant
transition that consumes the previous form — but the recommendation is *not*
to launch it, and if it ever ships, only in a form with no payment, no second
card and no randomness, because each of those three makes it a new paid-chance
or card-matching mechanic. **Wager escrow (§9)** can be built on L1 today with a
server-signed verdict and a timeout, and must not be enabled without legal
advice; it also exposes a flaw in the current engine that a wager makes
exploitable (the 32-bit deal seed, §9e).

## 2. What a Dagling is, precisely

The code already draws the line this design needs (CLAUDE.md, "Species vs.
individuals"):

- **A species** — type, classes, band, art, flavor. No stats. It is the same for
  every card of that species and changes only with a season's data.
- **An individual** — one roll of a species: `{ level, atk, def }` with
  `atk + def = 2 × level`, plus a finish (plain, holo, red, gold, purple). This
  is what a player owns, and the only thing that is worth putting on a chain.

So a card on-chain is **an individual, pointing at a species**. The species
(and its art) is collection-level data, published once.

## 3. The genes, and the rule that reads them

### 3a. Where the randomness comes from

A pack's randomness must be something **no single party can choose**. The buyer
builds the purchase transaction, so a seed of the txid alone can be ground (sign,
look, discard, re-sign); a server seed alone can be chosen by us. The report's
§(b) gives the standard fix, and this design adopts it:

```
packSeed = H( purchaseTxid ‖ serverSeed ‖ acceptingChainBlockHash )
```

- **`purchaseTxid`** — binds the pack to the payment.
- **`serverSeed`** — committed BEFORE the sale as `C = H(serverSeed)` and
  revealed after it. The commitment lives in a **commit–reveal covenant**
  (§5b), so consensus, not a promise, forces the reveal to match `C` — and a
  timeout path refunds the buyer if the server never reveals.
- **`acceptingChainBlockHash`** — the chain block that accepted the purchase
  (`GetVirtualChainFromBlockV2`), known only after the buyer has signed and the
  server has committed. Neither party can know it in advance.

`H` is BLAKE2b-256, Kaspa's own hash, so the commit–reveal covenant can check
the preimage in script (confirmed for v2: SilverScript has
`blake2b(byte[]) → byte[32]`, and Portrait's `Htlc.sil` checks
`blake2b(preimage) == hashlock` in exactly this way; §12 step 4 still proves it
on testnet). The accepted
block is taken only after `minConfirmationCount` (10–100 at 10 BPS, report
§(d)), so a reorg cannot change a card after it is shown.

### 3b. The genes of one card

A pack is ten cards, so each card's genes are the pack's and its place in it:

```
genes = { v: ruleVersion (1 byte), packSeed (32 bytes), index (1 byte), rosterHash (8 bytes) }
```

- **`ruleVersion`** — which version of the public rule minted it. **`js/roll.js`
  is frozen per rule version**: a change to `rollFor`, `rollFinish` or
  `openPack` that would change any output is a new version, and cards already
  minted keep reading theirs. This is the on-chain form of the contract HANDOFF
  §18 already states ("`rollFor(species, seed)` is a pure function of its two
  arguments and must stay one").
- **`rosterHash`** — a short hash of the roster array the pack was rolled
  against. `openPack` picks the species by INDEX into the roster
  (`species[Math.floor(rng() * species.length)]`), so the roster's order is
  part of the rule. Adding a species in Season 2 must not re-roll a Season 1
  card; pinning the roster makes that impossible rather than merely avoided.

### 3c. `rollFor` as the public rule

The rule is the code that already ships and already has tests:

```
card = openPack(rosterFor(rosterHash), { seed: hex(packSeed) })[index]
     → { speciesId, roll: { level, atk, def }, finish }
```

and within it, `rollFor(species, seed)` makes the individual and
`rollFinish(rng, roll)` its finish. Anyone holding the open code (HANDOFF §37's
mirror) and the chain can recompute every card. `scripts/odds.test.mjs` already
proves the published odds ARE this function's odds.

**Two facts about the current rule, so nobody is surprised by them:**

1. **It folds the seed to 32 bits.** `makeRng` runs `hashSeed` (FNV-1a over the
   seed's text) into mulberry32, which keeps 32 bits of state. The 256-bit
   `packSeed` is therefore reduced to 2³² possible packs per roster. That is
   plenty for the rarity model and changes nothing about verifiability; it does
   mean two packs *can* collide (birthday bound ≈ 65,000 packs), which is
   harmless — two identical packs are two sets of distinct cards with equal
   stats. A rule v2 could use a 256-bit PRF; it is not needed to launch.
2. **The covenant does not run the rule.** Rolling in script is possible in
   principle and pointless in practice: the rule is public and recomputable, and
   the chain's job is to make the inputs unforgeable, not to redo arithmetic
   anyone can redo. The mint writes the *results* into the card's state (§4)
   next to the genes, so a wallet can display a card without our JavaScript,
   and anyone can check that the results match the genes.

## 4. What lives in the covenant, and what does not

### 4a. On-chain: the card's state

| field | bytes | why it is on-chain |
| --- | --- | --- |
| `owner` | 32 | the x-only public key allowed to move the card; the covenant's whole point |
| `collection` | 32 | the covenant ID (KIP-20) of the Daglings collection genesis, so a card cannot be forged into the set |
| `genes` | 42 | §3b — the verifiable origin |
| `speciesIndex` | 1 | the result, so a reader needs no rule to know what it is |
| `level`, `atk`, `def` | 3 | the roll (`atk + def = 2 × level`, checkable in script at mint) |
| `finish` | 1 | plain / holo / red / gold / purple |
| `birthBlock` | 32 | the block that CONTAINS the purchase (lore: "the block it was freed from"), distinct from the accepting chain block in the genes |
| `birthDaa` | 8 | the DAA score, for ordering and "minted in block ####" on the card |
| `stage`, `evolvedDaa` | 1 + 8 | **only if evolution (§8) is adopted**: how many times this card has evolved (0 at mint), and the DAA score of the last evolution |
| **total** | **~151** (~160 with §8) | plus the covenant script itself |

Carried by the covenant ID, not stored: the serial (`purchaseTxid:index` is the
canonical card ID, as the report's §(a) recommends for migration). Not stored
at all: nickname and notes (they are the owner's, off-chain, `js/notes.js`),
decklists (a decklist is a plan, not a container — CLAUDE.md), and trade state
(a trade is one transaction, §6).

### 4b. Off-chain: the art, with a pinned hash

The art is ~40 KB–2.7 MB per image (HANDOFF §35) — never on-chain. It is bound
to the collection the way the report's KCC-0021 binds token art ("an image hash
in the genesis payload so the art cannot be swapped after launch") and the way
the **KCC-23** proposal (kaspanet/kccs PR #26, "Metadata JSON") binds JSON
metadata to a covenant ID at genesis, through a dedicated KCC-1 instance that
"keeps the declaration separate from application state and spending logic" and
that "readers can verify from a program preimage obtained on or off chain".

Daglings' collection metadata, declared once per season at genesis:

```json
{
  "name": "Daglings — Season 1",
  "rule": { "version": 1, "code": "<hash of the frozen js/roll.js>" },
  "roster": { "hash": "<rosterHash>", "species": [
    { "i": 0, "id": "carapip", "name": "Carapip", "type": "Surge",
      "art": { "blue": "ipfs://…", "blue_sha256": "…", "red": "ipfs://…", "red_sha256": "…" } }
  ] }
}
```

A reader verifies each image against its `sha256` before showing it, so swapping
the art behind a URL is detectable. Gold and purple need no image of their own:
they are CSS grades over the red art (CLAUDE.md), which a third-party wallet
will not reproduce — it shows the red art and the finish label, which is honest.

**Permanence** (report §4): the card's *current state* sits in the UTXO set,
which every node keeps forever; its *history* (the mint, past owners) is pruned
after ~30 hours and survives only on archival nodes and indexers; the art needs
pinning. Daglings should run its own node with `--retention-period-days` and
record every mint and transfer it cares about (report §(d)).

## 5. The purchase, the pack, and the burn split

### 5a. The purchase transaction

Server-built, buyer-signed (report §(b)), from the quote the mint server already
has a contract for (HANDOFF §20 "the mint server's side of a quote", §22e "the
purchase contract"):

| output | amount | |
| --- | --- | --- |
| 0 — treasury | `(1 − burnShare) × price` | `data/pricing.json` `burnShare` is `0.5` |
| 1 — burn | `burnShare × price` | the public burn address in `data/chain.json`; the report asks that its string be checked against two independent sources before it is hard-coded |
| 2 — sealed pack | the pack's locked KAS (§11) | a **sealed-pack covenant UTXO** owned by the buyer |
| 3 — change | | |

Payload: `{"app":"dgl","v":1,"product":"booster","quote":"<id>","commit":"<C>"}`.
The server checks, at acceptance, that outputs 0 and 1 match the quote within
`serverTolerance` (`0.01`, already in `pricing.json`).

### 5b. The sealed pack, and opening it

The site already has sealed packs as a thing you hold and open later
(`js/mint.js`: `takePack`, `packsOf`). On-chain that is a gift:

- **The purchase creates ONE sealed-pack UTXO**, not ten cards. One output
  keeps the purchase small (§11: ten card outputs in one transaction is where
  storage mass bites).
- **Opening** spends the sealed pack. The covenant requires: the buyer's
  signature; the server's `serverSeed` whose hash is the committed `C`; and
  that the outputs are exactly the ten cards the rule produces — or, since the
  rule does not run in script (§3c), that each card's genes carry this pack's
  `packSeed` and indices 0–9, once each. The server signs the reveal; a
  **timeout path** lets the buyer reclaim the pack's locked KAS if no reveal
  arrives, which is what makes the commitment binding.
- Ten card outputs may not fit one transaction's mass budget (§11), so opening
  may be two transactions of five. The covenant can allow that by tracking which
  indices are out.

## 6. Transfer and trade

- **Transfer**: the owner signs a spend whose single output is the same card
  (every field unchanged except `owner`). The covenant enforces "state carried
  forward, only the owner may change it" — the report's "a UTXO that requires
  its spend to create a valid successor".
- **Trade**: one transaction whose inputs are both sides' cards and whose
  outputs are the same cards with owners swapped, signed by both. This is
  `js/trade.js`'s safety property made physical: **"any change to either side's
  cards voids both signatures"** is simply what a signature over the whole
  transaction means. The trade page's offer/negotiate/sign flow maps onto
  building and partially signing that transaction; `settle()` becomes
  broadcasting it.
- **Sale for KAS**: the same shape with KAS on one side — an atomic swap, no
  escrow and no marketplace custody. (KaspaCom's KRC-721 trades use a "Third
  Party Escrow service", report §4; a covenant swap needs none.)
- **Never**: a transfer that changes genes, results or collection, or merges
  two cards. The covenant rejects them. Burning a card (spending it with no
  successor) is allowed only if the game ever wants it; nothing does today.

## 7. The reward mint from a campaign win

Beating a duelist for the first time mints a card (CLAUDE.md, Story Mode; the
server's side is HANDOFF §20 "the campaign server's side of a duel"). On-chain:

1. **The server issues the match seed** and later receives the match log
   `{ seed, decks, actions[] }`, replays it with `replayWithAI` (already written
   and tested), and only then mints. The client's win is never trusted.
2. **The reward card's genes** follow §3a with the match in place of the
   purchase: `H( H(matchLog) ‖ serverSeed ‖ acceptingChainBlockHash )`, where
   the accepting block is the one that accepts the **mint** transaction's
   commitment. The player's reward *pick* (which species) is a server decision
   recorded in the payload; the roll within the species is the rule's.
3. **The mint wallet pays** the fee and the card's locked KAS (HANDOFF: "a
   reward the player has to pay to receive" is not a reward).
4. **One reward per (wallet, duelist)**: enforced server-side today. On-chain it
   can be a **registry covenant** (Portrait's registry pattern) whose state
   records paid (wallet, duelist) pairs, so a second mint for the same pair
   fails in consensus, not merely in our database.

**The reward card is the same kind of UTXO as a pack card**, with a `source`
byte in the genes (pack / reward) so its provenance is visible. Nothing about a
reward is special once minted; that is the point.

**One weakness this step inherits (v2).** The campaign duel's deal is
`newGame({ seed })` with the seed folded to 32 bits (`seed >>> 0`), so a player
who sees their opening hand can search the 2³² seeds offline for the one that
deals it, and so learn the AI's hand and both draw orders. For a
one-card-per-duelist reward this is a nuisance; for a wager it is decisive —
§9e has the numbers and the fix, which covers this step too.

## 8. Evolution — as a covenant transition, and whether it should exist

### 8a. Two different things share the word

1. **Evolution in a duel** (RULES §7 "Evolution"; `js/battle-engine.js`
   `checkPlay` with `a.sacrifice`, `CONFIG.evolveCost = ceil(level / 2)`). With
   the direct previous form on your board, you sacrifice it and play the evolved
   form for half its level, rounded up. **Both cards are cards you already
   own** and both are in your deck; the sacrificed one goes to the graveyard
   *for that duel* and is back in your collection when the duel ends. It is a
   battle mechanic: it changes how a card is paid for in blocks, never what
   anybody owns. **It is not an on-chain act and must not become one** — a
   duel's graveyard is not a burn, and the match log (`js/match-log.js`) already records it.
2. **Evolution in the collection** — "evolve this card into its next form" —
   which would spend a Carapip and produce a Carapace. That is an ownership
   change, so if it exists it is a covenant transition. It does not exist in
   the game today, and nothing in RULES, the engine or the site asks for it.

The brief asks for (2) as a covenant transition that consumes the previous
form. This section defines it, then argues that **it should not ship at
launch**, and that if the owner wants it later only one shape is safe.

### 8b. The CLAUDE.md rule it would change — a decision for the owner

CLAUDE.md, "Species vs. individuals": *"Evolution needs no code. A final form
can't roll weak because its band's floor is high; a base form can't roll strong
because its ceiling is low. The band is the only gate — `evolves_from` /
`evolves_to` are lineage metadata, not rules."* (`js/roll.js` says the same in
`rollLevel`'s comment.)

That rule is about **rolls**, and a collection-level evolution would not touch
rolls: packs keep rolling every species by band alone. But it would make
`evolves_to` **a consensus rule for the first time** — the covenant would
permit Carapip → Carapace and reject Carapip → Carapex, so lineage stops being
metadata. The cleanest statement for the owner:

> **Decision O-1.** Adopting §8c changes "lineage is metadata, not rules" to
> "lineage is metadata for rolls, and a rule for the one evolve transition".
> CLAUDE.md, `roll.js`'s comment and RULES §7 would each need a sentence.
> Not adopting it leaves the rule exactly true.

And it pins lineage to a rule version: the evolve table (§8c) is frozen into
the card covenant for a season, the way the roster is pinned by `rosterHash`
(§3b). A Season 2 change to a Season 1 line needs a new rule version, and cards
minted under v1 keep evolving under v1's table.

### 8c. The one shape that is safe: evolution by reaching the band's ceiling

Every line in `data/daglings.json` today has **contiguous bands**: each form's
floor is exactly one above the previous form's ceiling (checked for all 12
evolve steps, e.g. Carapip 1–5 → Carapace 6–10 → Carapex 11–15, Scalder 1–4 →
Scaldra 5–9 → Eruptide 10–14, Kindling 1–4 → Forgeling 5–9 → Forgekin 10–16).
RULES §1 already reads this as the hook: *"the same lineage surfacing from
deeper widths can be a future evolved form."* So the rule writes itself:

> **A card may evolve only when its level is its species' band ceiling. It
> becomes the next form at that form's floor — one level higher — and nothing
> else about it is chosen.**

**Inputs:** the card, and the owner's signature. **No KAS beyond the network
fee, no second card, no wait.** (Why each of those is rejected is §8d.)

**The new roll is a pure function of the old one — no randomness:**

```
L  = old level            (must equal band(oldSpecies).max)
L' = band(newSpecies).min (must equal L + 1 — contiguity, asserted by the table)
atk' = floor( (2·atk·L' + L) / (2·L) )     -- proportional, round half up, integers only
def' = 2·L' − atk'
```

- `atk' + def' = 2 × L'` by construction, and `L'` is inside the new band, so
  the result is a legal individual and `validateRoll` passes.
- **Extremes are preserved exactly**: `atk = 0` gives `atk' = 0`, `atk = 2L`
  gives `atk' = 2L'`, and for every non-extreme split `1 ≤ atk' ≤ 2L' − 1`
  (because `1 < L'/L ≤ 2`), so evolution can neither create nor destroy a true
  extreme. That matters for finish, below.
- Integer maths only, so the covenant can check it in script, and a zkVM port
  (§9f) reproduces it trivially.

**Finish.** The finish *roll* (plain / holo / red) is a property of the card
and carries over. **Gold and purple are recomputed**, because `js/roll.js`
defines them as states of a red, not as labels: a red at level 10–15 with a
true extreme IS gold (`isGoldRoll`), and leaving it labelled red would put a
card in the ledger that `rollFinish` says cannot exist. Consequences:

- A red, true-extreme **level-9** Scaldra, Forgeling, Galvin or Dredgill
  evolves into a level-10 **gold**. That is a new route to gold. Computed from
  `roll.js`'s own constants and today's roster: natural gold is about
  **8.6 × 10⁻⁶ per pack card**; evolution adds about **5.1 × 10⁻⁷**, i.e.
  roughly **+6% golds** over the life of the set, if every eligible card is
  evolved. Small, but it moves a published number: the odds panel describes
  packs and stays true, and the rules page's gold paragraph would need one
  sentence.
- **Purple cannot be reached by evolution**: the 16-capable forms (Forgekin,
  Overvolt) are entered at their floor, 10.
- Holo stays holo; plain stays plain.

**How rare it is.** `P(level = band max)` under `LEVEL_BIAS = 2.4` is 11.3%
for a 4-wide band and 8.9% for a 5-wide band. Across today's roster that is
**3.3% of pack cards — about one evolvable card every three packs.** A card
that has evolved lands at its new form's floor, which is never the ceiling
(every band is at least 4 wide), so **a card evolves at most once** unless it
was minted at the ceiling of a middle form. Evolution stays an event, not a
chore, and it cannot empty the base forms out of circulation.

**What the covenant enforces** (an evolve entrypoint on the card covenant,
alongside transfer):

1. `checkSig` by the committed `owner`.
2. **Exactly one successor** carrying the same `collection`, `genes`, `owner`,
   `birthBlock`, `birthDaa` — EvidenceLineage's I-2 and I-5 (subject carried,
   singleton, no fork, no burn).
3. From a constant **evolve table** compiled into the covenant (per species:
   `bandMin`, `bandMax`, `nextIndex` — 3 bytes × 35 = 105 bytes, read with
   `slice`): `old.level == bandMax[old]`, `nextIndex[old] != none`,
   `new.speciesIndex == nextIndex[old]`, `new.level == bandMin[new] == old.level + 1`.
4. `new.atk`, `new.def` equal the formula; `new.finish` equals the carried
   finish with gold/purple recomputed.
5. `new.stage == old.stage + 1` (EvidenceLineage's I-1) and
   `new.evolvedDaa` is the transaction's DAA lock (`require(tx.daa >= …)` binds
   it from below).

**No server signs anything.** Unlike opening a pack (§5b, which needs the
server's revealed seed) evolution has no hidden input, so it is enforced by
consensus alone — the one Daglings act that is. Cost: one covenant action,
~5,200 grams, ≈ 0.005 KAS at the floor (§11a); the card's locked KAS carries
forward, so no storage mass.

**The successor, and lineage.** The evolved card is **the same card,
continued** — same covenant ID (KIP-20 IDs persist across transitions), same
canonical ID (`purchaseTxid:index`), same genes, same birth block. "The
consumed card" is its own previous state; there is nothing else to point at.
Because the rule is deterministic, `stage` is the whole lineage record: a
verifier runs `openPack(genes)[index]` to get the minted form, applies the
evolve rule `stage` times, and must arrive at the stored state. The Carapip is
gone (one fewer in the world), the Carapace exists, and nobody needs archival
history to prove how.

**Site consequences, if adopted** (none built): a decklist that names this
serial now names a Carapace — the deck page should say so rather than change
silently (CLAUDE.md, "A deck can go stale underneath you"); discovery gains
the new species and keeps the old one (the seen record only adds); titles move,
harmlessly, because they are cosmetic and derived.

### 8d. The costs that were considered and rejected

| cost | why not |
| --- | --- |
| **KAS** (a fee to evolve) | Buys power with money outside a pack, and puts a KAS price inside the game loop — RESEARCH_TCG_RETENTION's "don't put the token or KAS price anywhere in the game loop" and "scarcity never equals power". If paired with any randomness, it is a new paid loot box that no odds panel covers. |
| **A second card of the line** (sacrifice a Carapip to evolve a Carapace, or fuse two) | A prize for a combination of items obtained from paid random packs is the shape Japan's CAA prohibited in 2012 (CLAUDE.md, "Completing the catalogue grants a NAME"). Whether two copies of *one* species counts is a question for counsel; a recipe that needs two *different* species of a line is squarely the banned shape. Not worth the risk for a feature nobody has asked for. |
| **Randomness** (re-roll the new form's level inside its band) | A chance outcome of value from an action — a loot box inside the collection. The deterministic rule lets the player see the exact result before signing, so there is no chance at all. |
| **Blocks, read as time** (`this.ageDaa ≥ N`: the card must rest unmoved) | Harmless and lore-friendly ("it needs time in the tangle"), but pointless: the ceiling rule already makes evolution rare, and UTXO age resets on every transfer, so it mostly punishes trading. Available as a knob if wanted. |
| **The duel's own cost** (`ceil(level / 2)` blocks) | Blocks are a duel resource with no meaning outside a match. |

### 8e. Recommendation

**Do not ship collection-level evolution at launch.** It is not in the rules,
it changes a written rule (O-1), it moves the gold rate, and its best
justification — lore — is already served by the duel mechanic. Keep the
transition designed (§8c) and prototyped on testnet (§12 step 11), so that if
the owner wants it later, it arrives as a covenant with no server, no payment,
no second card and no chance. **If it ships, the four "no"s are the feature.**

## 9. Wager escrow — signed verdict, timeout, and a warning first

### 9a. The warning, before any design

**Do not enable wagers without legal advice, per market.** The Kaspa report
(§7): *"wagered duels paid in KAS may count as gambling in many places, even as
skill games … Get legal advice before launching wagers."* The 2026-09 audit's
regulatory checklist is written for paid packs and **does not cover wagers at
all**; its test (consideration + chance + a prize of money's worth) applies more
directly to a staked duel than to a pack — the stake is the consideration, the
deal is chance, the pot is the prize. Its items 1–4 (real age verification,
geo-restriction, server-side limits and self-exclusion, per-market counsel)
would all have to be true of wagers before one is offered, and self-exclusion
from paid packs must extend to wagers. Three further lines this design draws:

- **KAS stakes only — never cards.** Staking cards is *ante*, which Wizards of
  the Coast stopped printing after 1995's Homelands because tournaments played
  for ante risked being classed as gambling; ante cards are banned in every
  sanctioned format. It would also break the trade page's rule that nobody pays
  and nothing is bought or sold (CLAUDE.md, "Settlement is a STUB too").
- **Player versus player only — never against the house AI.** A wager against
  the house makes Daglings the counterparty, which is a casino.
- **No house cut.** The protocol fee is the network fee. A rake makes Daglings
  a party with an interest in the volume of betting.

Also worth knowing: a lost wager is a way to move KAS between two accounts
("chip dumping"), which is an AML question in its own right.

### 9b. The covenant: both stakes in, three exits

Prior art on Kaspa L1: **DAGmate** (P2P wagered chess, live mainnet beta)
uses a 2-of-3 P2SH escrow — player, player, and a server "arbiter"
co-signing key — with a **14-day CLTV timeout** after which each player reclaims
their own stake. Portrait's `ArbiterEscrow` is the same 2-of-3 as a covenant.
Daglings can do one better, because its matches are replayable: the arbiter
signs **a verdict about a specific match log**, not merely a transaction.

**Funding (one transaction).** Both players' stake inputs → one **escrow
covenant UTXO**, signed by both, holding `2 × stake`. State:

| field | bytes | |
| --- | --- | --- |
| `playerA`, `playerB` | 32 + 32 | x-only keys; payouts go to their P2PK |
| `stake` | 8 | sompi per side |
| `referee` | 32 | the Daglings verdict key, committed at funding (rotation = a new escrow, never a field change) |
| `seedCommit` | 32 | `C = blake2b(serverSeed)` for this match (§9d) |
| `ruleVersion` | 1 | engine rules version the verdict is about (§9c) |
| `deadlineDaa` | 8 | the timeout (§9b exit 3) |

**Exit 1 — verdict.** The spender supplies `verdict = (H(matchLog), outcome)`
and a Schnorr `datasig` from `referee` over
`blake2b( "dgl-verdict" ‖ escrowOutpoint ‖ H(matchLog) ‖ outcome )`, checked
with SilverScript's `checkMsgSig(datasig, digest, pubkey)`. Binding the
**escrow outpoint** into the digest means a verdict cannot be replayed onto
another escrow. The covenant then requires:
`outcome = A` → output 0 pays `2·stake − fee` to `playerA`;
`outcome = B` → likewise to B;
`outcome = draw` → outputs 0 and 1 refund `stake − fee/2` to each
(**draws are real**: the engine's 300-turn valve and deck-out `'skip'` end
about 1% of simulated duels drawn, RULES "Still undecided"). Anyone may
broadcast it — usually the winner.

**Exit 2 — mutual agreement.** `checkSig(A) && checkSig(B)`, outputs free.
Covers a friendly abandonment, a replay, or a split the two agree on. The
referee is not needed and cannot block it.

**Exit 3 — timeout.** `require(tx.daa >= deadlineDaa)`; outputs 0 and 1 refund
each stake to its owner. **Long** — DAGmate's 14 days is a sensible default
(≈ 12.1 M DAA at 10 BPS). It exists only for the case where the referee has
vanished; it must never be how a match normally ends (§9d, anti-stalling).

**What this does and does not trust.** Custody is trust-minimised: no key but
the two players' can move the stakes anywhere except to the two players, and
without the referee the money comes back. **Adjudication is trusted**: the
referee decides who won. Two things narrow that trust: the log hash is in the
settling transaction (so the referee has signed a specific, publishable log
that anyone can `replay()`), and a verdict that disagrees with its log's replay
is a signed, public lie. §9f is how the trust goes away.

### 9c. The match-log contract for a wagered duel

`js/match-log.js` records `{ v, seed, names, decks, ai, actions[] }`, and
HANDOFF §20 "the campaign server's side of a duel" is the server's contract.
Both carry over, with four changes a PvP wager needs:

1. **Every action is signed by the player who made it** (a datasig over
   `H(matchId ‖ index ‖ action)`), and the log carries the signatures. The
   campaign log has one human and an AI the server can re-ask; a wager has two
   humans, and without signatures the referee could insert a move for either.
2. **The decks are read from the chain at funding** (HANDOFF §20 item 2) and
   their serial lists are hashed into the log header; a card traded away
   mid-duel does not change the duel.
3. **A clock and a forfeit action.** The engine has no concede or timeout
   action today. A wager needs one (`{type: 'forfeit', player, reason:
   'clock'}`) so a player who stops acting **loses on the clock inside the
   log**, and the verdict path — not the escrow timeout — settles it.
4. **The rule version is pinned.** `LOG_VERSION` versions the format; a wager
   also pins the engine's `CONFIG` (evolveCost rounding, deckOut, type bonus)
   by hash, because those are marked OPEN and will change. A verdict is about
   one ruleset.

Then HANDOFF §20's items apply unchanged: each action validated as it arrives
with the engine's own `check*` functions; the whole log replayed with `replay()`
before a verdict is signed; the client's win never trusted. `replayWithAI` is
not used — there is no AI seat.

### 9d. Server seed issuance and anti-grinding

The deal must be unpredictable to **both players** and not choosable by **the
server**. The pack's scheme (§3a) adapts:

```
matchSeed = H( serverSeed ‖ fundingTxid ‖ acceptingChainBlockHash(funding) )
```

- `C = blake2b(serverSeed)` is **in the escrow's state** (§9b), so it is fixed
  before the stakes are; the server cannot pick a seed after seeing the decks.
- `fundingTxid` is the players'; `acceptingChainBlockHash` is known only after
  both have signed and the server has committed. Neither player can grind the
  deal: `serverSeed` is unknown to them, so any grinding is blind.
- **The server must know the seed during the duel** — it is the dealer of a
  hidden-information game and deals each client only its own cards. So a
  server that colludes with one player could show them the other's hand. This
  is trusted adjudication's residual, and §9f's ZK path does **not** remove it
  (a proof shows the rules were followed, not that nobody peeked). Removing it
  needs a mental-poker deal (each player contributes a secret shuffle) — out of
  scope, flagged.
- `serverSeed` is revealed in the settlement's log, so after the duel anyone
  recomputes `matchSeed` and checks it against `C` and the chain.

**Anti-grinding and anti-stalling, the rest of it:**

- **No rematch-until-you-like-the-deal.** A deal exists only after funding; a
  player who abandons after seeing their hand loses on the clock (§9c.3).
- **The timeout is not a free exit.** Exit 3 is days away; the verdict path is
  available at once and a forfeit is a verdict. Stalling only helps if the
  referee is gone, which is what the timeout is for.
- **No abandon-and-refund race.** Exit 2 needs both signatures, so the loser
  cannot unilaterally unwind.

### 9e. The flaw a wager makes exploitable: the deal seed is 32 bits

`newGame` stores `rng: seed >>> 0` and `js/roll.js`'s mulberry32 keeps 32 bits
of state, so **there are only 2³² possible deals for a given pair of decks.**
Both decks are known to both players (they are read from the chain), so a
player who sees their own opening hand can run the shuffle for every seed
offline and keep the ones that deal that hand — almost always exactly one —
and then knows the opponent's hand and both draw orders for the whole duel.

**Estimate, not measured:** a shuffle of two 50-card decks is ~100 generator
steps; in native code that is on the order of a few hundred nanoseconds per
seed, so 2³² seeds is roughly **20 minutes on one core, about a minute on 16
cores, seconds on a GPU** — well inside a duel. For packs (§3c) the 32-bit fold
is harmless because nothing about a pack is hidden; for any duel with hidden
cards and value on the result, it is fatal.

**Fix (a rule change, so a new rule version):** the engine's deal RNG must
carry ≥ 128 bits of state seeded from the full 256-bit `matchSeed` (e.g. a
counter-mode BLAKE2b or ChaCha stream), and `newLog` must stop truncating the
seed to `>>> 0`. Until then, **no wagered duel**, and the campaign's reward duel
(§7) carries a known softness. Measure the real brute-force time in §12
step 12 before arguing about the constant.

### 9f. The path to trustless adjudication (report §(c))

| when | build | what it removes |
| --- | --- | --- |
| **Q4 2026** | This section on **testnet-10**: covenant escrow, signed verdict over `H(log)`, 14-day timeout, the 128-bit deal RNG, the forfeit action | nothing yet — custody is trustless, the verdict is the referee's word, signed and checkable after the fact |
| **H1 2027** | A **RISC Zero prover for the battle engine**: prove `replay(log) → outcome` for a log whose hash and seed commitment are public inputs; the escrow's verdict exit accepts **either** the referee's signature **or** a valid proof via the KIP-16 precompile (RISC Zero Succinct or Groth16-wrapped). Start with ranked or high-stakes duels. | the referee's discretion over **who won** (not over who saw what, §9d) |
| **2027+** | A **based Daglings lane** (KIP-21) — duels as ordinary L1 transactions in an app lane, settled in batches by proof — or a vProg once `vprogs` is a stable API | per-duel proving cost, by batching |

What the engine needs for the ZK path, all true or cheap today: it is already a
pure function of `{seed, decks, actions}` with no clock (CLAUDE.md, "Cap the
search in WORK"); a Rust port for the guest must reproduce it exactly, so the
float in the type bonus — `roundHalf(base × CONFIG.typeBonus)` with
`typeBonus = 0.33` in `modAtk` — should become integer arithmetic
(`floor((base·33 + 50) / 100)`, identical for every reachable attack because
0.33·n never lands on .5 for n ≤ 49, RULES "Open Items") in the
same rule version as §9e's RNG. Bounded loops and integer maths are the
report's own requirement. The dates are the report's and are press-derived;
they have slipped before.

## 10. What a wallet needs to display one

1. **Find the cards**: all UTXOs whose covenant chains to the Daglings
   collection ID and whose `owner` is the user's key. **This is the weak spot
   today**: a direct RPC for it is an open feature request
   (rusty-kaspa #1128, `getUtxosByCovenantId`); until it lands, a reader scans
   by address with `--utxoindex` and filters, or uses an indexer.
2. **Parse the state** (§4a) — a fixed layout, published with the collection.
3. **Fetch the collection metadata** once (§4b), verify the art hash, and show
   species name, art, level, ATK/DEF and finish.
4. **Optionally re-verify**: rerun the public rule on the genes and check it
   matches the stored results. A wallet that skips this still shows the truth
   the covenant enforced at mint.

**The first wallet is daglings.com itself.** `js/wallet.js` is a stub written
so that going real is a single-file change (CLAUDE.md); its `getHoldings()`
becomes steps 1–3. Third-party wallets need either a Daglings-aware reader or a
settled covenant-NFT convention (KCC-721 is a draft, testnet-10 demos only,
report §2).

**Added in v2, for the two new acts:**

- **An evolved card** (§8): read `stage`; if it is above 0, show "evolved from
  <previous species>" (the previous species is the evolve table read
  backwards) and the DAA of `evolvedDaa`. Re-verification (step 4) becomes
  `openPack(genes)[index]` → apply the evolve rule `stage` times → compare.
  Before the owner signs an evolve, the wallet must show **the exact result**
  — species, level, ATK/DEF, finish (including a red that becomes gold) —
  which it can, because the rule is deterministic. Signing an evolve is
  irreversible and the prompt should say that the previous form stops
  existing.
- **A card is never locked by a wager** (stakes are KAS only, §9a), so a
  wallet shows no "staked" state on cards.
- **An open escrow** (§9): a wallet must be able to find escrow UTXOs naming
  the user's key (same covenant-ID search problem as step 1), and show stake,
  opponent (truncated address), status, and **the timeout date** in local time
  converted from `deadlineDaa`, with a "reclaim" action that appears only after
  it — the one exit the player can always take alone. Signing the funding
  transaction must show that the referee key can pay the pot to either player
  and cannot pay it anywhere else.
- **Covenant-signing support is the blocker for both**, not display: the
  report's caveat that it "varies from wallet to wallet" (§5), and Kastle's
  open issue about unsigned covenant inputs, apply to evolve and escrow spends
  exactly as to transfers. daglings.com builds the transactions; a wallet only
  has to sign them.

## 11. Numbers

### 11a. Measured — third-party, testnet-10

From the STP-KAS "TN10 round 8" suite (26 Sep 2026, SilverScript v1.0.0,
rusty-kaspa v2.1.0), which ran escrow, commit–reveal coin flip, sealed-bid
auction and voting covenants on testnet-10:

- **Per covenant action: ~5,170–5,390 grams** (escrow 5,167–5,234; commit–reveal
  5,346–5,390). An auction's settlement is the outlier at 15,000–22,000.
- **Per instance, at 200 sompi/gram: 0.0104 TKAS (escrow), 0.0188 (coin flip).**
  At the network floor of 100 sompi/gram (report §1, Toccata) those halve.
- **Script sizes 469–858 bytes** for covenants of about this complexity.
- **All 8,927 deliberately illegal spends were rejected.**

**Read for Daglings:** a card transfer or trade is a covenant action of the
escrow/commit–reveal kind, so expect **~5,000–6,000 grams, ≈ 0.005–0.012 KAS**
(well under a US cent at the report's ~$0.035/KAS). These are someone else's
covenants, not ours; §12 step 1 measures ours.

### 11b. Estimated — storage mass (KIP-9), my reading

KIP-9 charges for creating small outputs: storage mass is roughly
`C × (Σ 1/output) − C × |inputs|² / Σ inputs` with `C = 10¹²` and values in
sompi, against a per-transaction limit of 100,000 grams. That matches the
report's own reading that outputs "below about 0.1 KAS can fail on mass"
(one 0.1 KAS output = 10¹² / 10⁷ = 100,000 grams). What it means for cards:

| card's locked value | storage mass of creating it | cards per transaction under 100,000 |
| --- | --- | --- |
| 0.1 KAS | ~100,000 | 1 (at the limit) |
| 0.5 KAS | ~20,000 | ~4 |
| 1 KAS | ~10,000 | ~9 |
| 2 KAS | ~5,000 | ~19 |

**Consequences, if the reading holds:** every card must lock roughly **1 KAS
(≈ $0.035)** to be cheap to create and move; a pack opening of ten cards is two
transactions of five at 1 KAS each (§5b), or one at 2 KAS each; and a transfer
that keeps the value equal adds no storage mass (the inputs repay it). The
locked KAS is **the card's, not ours** — it moves with the card and returns if
a card is ever burned. **Estimate, flagged**: this is the first number §12
measures, because it sets the per-card cost.

### 11c. The cost of a pack, both ways

| | covenant cards (this design) | KRC-721 (report §4, §(a)) |
| --- | --- | --- |
| one-time | collection genesis: a few covenant actions, < 0.1 KAS | **1,000 KAS deploy** |
| per card | ~1 KAS locked (recoverable) + ~0.01 KAS fees | **~10 KAS security budget** (inferred by the report from a worked example) + a small network fee |
| per 10-card pack | ~10 KAS locked + ~0.05 KAS fees | ~100 KAS |

At the report's ~$0.035/KAS a KRC-721 pack costs about $3.50 in mint budget
against a $4.00 booster (`data/pricing.json`) — most of the price. The covenant
pack's cost is locked value that stays with the cards.

**v2, at the newest price found:** KuCoin's news page of 26 Sep 2026 lists KAS
at **$0.04846** (Bybit showed $0.0397 on 24 Sep; the report used ~$0.035). At
$0.048 a KRC-721 pack's 100 KAS is **≈ $4.85 — more than the $4.00 booster it
would be minted for**, before the treasury and burn outputs are paid. The
covenant pack's ~10 KAS locked is ≈ $0.48, recoverable, and its fees ≈ $0.002.
Every KAS-denominated cost here moves with the price; the USD price of a pack
does not (`js/pricing.js` quotes USD and converts at order time), so **the
KRC-721 route gets worse, per pack, every time KAS rises.**

### 11d. Newer numbers (v2, 27 Sep 2026)

| what | number | source | status |
| --- | --- | --- | --- |
| KIP-9 constants | `C = 10¹²`; standard-tx storage-mass limit **100,000** grams; block mass limit **500,000** grams, storage and compute mass tracked separately | KIP-9 text | **confirms §11b's formula and limit** |
| storage mass of a 0.5 KAS output | **20,000** grams, measured (24 payments of 0.5 TKAS on TN10) | STP-KAS `tn10-vprogs-stress-findings`, 25 Sep 2026 | **measured, third-party — matches §11b's 0.5 KAS row exactly** |
| network packing under load | ~3,079 tx/s of minimum 1-in-1-out transfers, but **~250 tx/s when every payment creates a 0.5 KAS output** — storage mass, not bytes, fills blocks | same | measured, third-party, on a stressed testnet |
| fee under congestion | at the 100 sompi/gram floor, probes waited **p50 7 s, max ~105 s**; at 10× the floor, ≤ 3.7 s every time; 100× bought nothing more | same | measured, third-party |
| a fee trap | paying a 150× fee out of **small** coins shrank the change output so far that storage mass rose to ~69,000 grams/tx and the *effective* fee rate fell | same | measured — **pay card fees from a separate, large input, never out of a card's locked value** |
| blocks per timeout | 14 days at 10 BPS ≈ **12.1 M DAA** (§9b exit 3) | arithmetic | exact |
| evolvable cards | **3.3% of pack cards** (≈ 1 per 3 packs); gold via evolution **≈ 5.1 × 10⁻⁷ per pack card** against natural gold ≈ 8.6 × 10⁻⁶ | computed from `js/roll.js` constants and `data/daglings.json` | exact under today's roster and constants |
| an evolve spend | one covenant action, ≈ 5,200 grams ≈ **0.005 KAS** at the floor; no storage mass (value carried) | §11a's round-8 escrow class | estimate |
| a wager, all-in | funding (2 inputs → 1 escrow) + settlement (1 → 1 or 2) ≈ **2 covenant actions ≈ 0.01–0.02 KAS** at the floor; stakes should be ≥ 1 KAS per side so the refund outputs carry no storage-mass penalty | round-8 escrow numbers (0.0104 TKAS per instance at 200 sompi/g) | estimate |
| deal-seed brute force | 2³² deals, **≈ 20 min on one core, ~1 min on 16** (§9e) | my arithmetic, not measured | **estimate — §12 step 12 measures it** |
| rusty-kaspa | **v2.1.0 (22 Sep 2026) is still the newest release** | GitHub releases | checked 27 Sep |
| `getUtxosByCovenantId` | rusty-kaspa #1128 **still open** (last updated 23 Sep 2026) | GitHub | checked 27 Sep |
| KCC-721 | **still draft**; Kron's covenant-NFT marketplace is a testnet-10 demo; SilverScript Studio is on mainnet | KuCoin news, 26 Sep 2026 | secondary press |
| Python SDK + SilverScript | the SDK's SilverScript bindings are **build-from-source, not on PyPI**, and **reject a scalar `byte` constructor parameter** (`byte[N]` is fine); Kii reports their output byte-identical to `silverc` for its covenants | Portrait `python-onramp` README | third-party; affects §4a — use `byte[1]` for `speciesIndex` and `finish` |

**Nothing newer was found for** mainnet fee levels in practice, mainnet TPS,
or an audited reference escrow-with-verdict pattern on Kaspa. DAGmate's
escrow is live mainnet beta but is 2-of-3 P2SH, not a covenant, and states no
audit.

## 12. The testnet-10 prototype

**Tools:** SilverScript for the covenants — authored and compiled in
**SilverScript Studio** (Kaspero Labs), SilverScript v1.0.0 per the round-8
suite (the report, a week older, still calls it pre-1.0; one repo says compiled
scripts target testnet-12 — **check which testnet Studio's output is valid on
before step 2**). The **Python SDK** (kaspa.org/build: "in beta and nearly
complete") for building, signing and measuring transactions, and for the
adversarial suite. Our own rusty-kaspa v2.1.0 node on testnet-10 with
`--utxoindex`.

**v2 notes on the tools.** SilverScript Studio is now on mainnet (KuCoin news,
26 Sep 2026); which testnet its output targets is still open. The Python SDK's
SilverScript bindings are build-from-source (`kaspanet/kaspa-python-sdk`,
maturin) and reject scalar `byte` constructor parameters, so the card's
one-byte fields are `byte[1]` from the start; Kii's `python-onramp` example is
the nearest worked reference for compiling, deriving the P2SH address and
building the spend from Python, and its `Htlc` and `ArbiterEscrow` are the
nearest references for steps 4 and 12. SilverScript primitives the new steps
rely on, all in its tutorial: `blake2b`, `checkMsgSig(datasig, digest,
pubkey)` for the verdict, `tx.daa >= …` / `this.ageDaa` for timeouts, and
`validateOutputState` / `readInputState` for the state transitions.

| step | build | exit criterion |
| --- | --- | --- |
| 1 | **Measure.** A plain P2PK output at 0.1, 0.5, 1 and 2 KAS; then a minimal covenant UTXO of ~151 bytes of state at the same values. Record storage mass, compute mass and fee at the floor. | §11b replaced with measured numbers |
| 2 | **The card covenant**: state layout (§4a), owner-only transfer carrying state forward | a transfer works; every field-changing spend is rejected |
| 3 | **Collection genesis + KCC-23-style metadata** instance with the art hashes | a reader verifies an image against the declared hash |
| 4 | **Commit–reveal covenant** for `serverSeed`, with the timeout refund | a wrong preimage is rejected; the timeout pays back |
| 5 | **Purchase + sealed pack**: two-output burn split, payload, sealed-pack UTXO | outputs match a quote; the burn output lands at the burn address |
| 6 | **Open a pack** into ten cards (two transactions) whose genes recompute with `openPack` from the mirror | a Python check and the JS rule agree card for card |
| 7 | **Atomic trade** of two cards, and a card-for-KAS swap | a trade with one field altered after the first signature is rejected |
| 8 | **Reward mint** from a replayed match log, and the (wallet, duelist) registry | the second mint for a pair fails in consensus |
| 9 | **A reader** that lists a key's cards and renders them — the prototype of `js/wallet.js` going real | cards found without our server |
| 10 | **Adversarial suite**, in the round-8 style: thousands of illegal spends (forged genes, swapped owner, duplicated index, replayed reveal) | 100% rejected |
| 11 | **Evolve entrypoint** on the card covenant (§8c), with the 105-byte evolve table; a Python port of the evolve rule checked against a JS one over every (species, level, atk) the roster allows | a ceiling-level card evolves to exactly the formula's result, gold recomputed; evolving below the ceiling, to the wrong species, a final form, with any other atk/def, or with two successors is rejected; lineage recomputes from `genes` + `stage` |
| 12 | **Wager escrow** (§9b): funding from two inputs, verdict exit with `checkMsgSig` over `escrowOutpoint ‖ H(log) ‖ outcome`, mutual exit, 14-day timeout (shortened on testnet); a PvP match log with per-action signatures and a forfeit action, replayed by the referee before it signs; **and measure §9e** — time a native brute force of the 2³² deal seeds from an opening hand | each exit pays only as specified; a verdict for one escrow is rejected on another; a verdict signed by any other key is rejected; the timeout refunds, and not before `deadlineDaa`; a draw refunds both; the brute-force time is recorded, and the 128-bit deal RNG makes it infeasible |
| 13 | **Adversarial suite for 11–12**: altered outcome, replayed verdict, early timeout, payout to a third key, evolve with a forged table, a second evolve from a floor-level card | 100% rejected |
| 14 | **(H1 2027, optional)** a RISC Zero guest running the battle engine's replay on one recorded log, verified by the KIP-16 precompile in a testnet escrow's alternative exit | a proof for the true outcome settles; a proof for the other outcome cannot be produced; cost and latency recorded |

**Steps 11–13 are design validation, not a launch commitment**: §8e
recommends not shipping evolution, and §9a forbids enabling wagers without
counsel. Building them on testnet is how the owner decides with numbers in
hand.

Budget: testnet coins only. Nothing touches mainnet until an audit (the report:
Kron's audit noted "no static analysis or fuzzing tools existed for the language
at the time").

## 13. Honestly, against KRC-721

| | covenant cards | KRC-721 |
| --- | --- | --- |
| **who decides ownership** | consensus | an off-chain indexer — the September 20 exploit moved tokens the chain never agreed to move |
| **permanence of the current owner** | the UTXO set, on every node | indexers and archival nodes |
| **marketplaces** | **none today.** Kron demoed a covenant NFT marketplace on testnet-10 only | **KaspaCom** (~200 collections), today |
| **wallets that display it** | **our site.** Covenant readers exist for KCC-20 tokens (Kaspire, kascov), not for cards | **KasWare, Kasperia, Kaspire**, today |
| **standard** | KCC-721 is a draft, not in kaspanet/kccs | established |
| **cost per 10-card pack** | ~10 KAS locked + ~0.05 KAS fees (estimate) | ~100 KAS + a 1,000 KAS deploy |
| **the roll's verifiability** | genes in state, rule public | the same, if we publish the rule and seeds — the indexer does not care |
| **our own trade page** | an atomic transaction, as safe as the chain | escrow through a marketplace, or our own |
| **evolution (§8), if ever adopted** | one owner-signed covenant transition, enforced by consensus, no server, ≈ 0.005 KAS; same card ID continues | no transform operation. It would be the old token sent to an unspendable address plus a **new token from the deployer's reserved pre-mint** (public mints are randomised in order, report §4), so our server decides every evolution, each costs another ~10 KAS mint budget, and the supply for every possible evolved card must be reserved at deploy. The "evolved from" link exists only in our database |
| **wager escrow (§9)** | the same KAS covenant either way — stakes are KAS, not cards, so the token standard does not touch it | identical. (Card stakes are ruled out in §9a; under KRC-721 they could not be escrowed by consensus at all) |
| **replayable matches, ZK path (§9f)** | the escrow that verifies a proof and the cards that make up the decks are both L1 state a covenant can read | the escrow can verify a proof; the decks' ownership is indexer state a covenant cannot read |

**What we would give up by launching covenant-native:**

1. **Every third-party marketplace and wallet.** A card could be bought, sold
   and seen only on daglings.com until KCC-721 (or an equivalent) is final AND
   KaspaCom and the wallets read it. The report puts that at "likely 2027".
2. **A liquid secondary market on day one**, which for a collectible is a large
   part of the reason to own the thing.
3. **Maturity.** SilverScript has only just reached 1.0, has no static analysis
   or fuzzing, and wallet covenant-signing support "varies from wallet to wallet"
   (report §5) — Kastle, one of the wallets the report lists, has an open
   issue about leaving covenant inputs unsigned.
4. **An RPC to find a user's cards** (rusty-kaspa #1128 is a request, not a
   feature).

**What we would give up by launching on KRC-721:** consensus-enforced
ownership, and ~$3.50 of every $4.00 pack to the mint budget at the report's
rate — **~$4.85 at the 26 Sep price, more than the pack** (§11c). And, if
evolution is ever wanted, every evolution becomes a server-run burn-and-premint
(row above).

**v2, on the two new acts:** neither changes the recommendation below. Wager
escrow is KAS in a covenant under either standard. Evolution, if adopted, is
where the covenant design is clearly better — but the recommendation is not to
adopt it at launch (§8e), so it should not weigh on the launch decision. The
one v2 finding that *does* weigh on it is the price: KRC-721's per-pack mint
budget now exceeds the pack's price, which turns "most of the price" into "a
loss on every pack" unless the booster is repriced.

**Recommendation.** The report's own verdict — launch on KRC-721 for reach,
design for migration — is the conservative one, and the reach argument is real.
But this design changes one input to it: **KRC-721's per-card cost is most of a
booster's price**, and the ownership model is the one that just failed in
public. So:

- **Build this design on testnet-10 now** (§12). It needs nothing that is not
  live on mainnet.
- **Decide the launch standard with the step-1 and step-9 numbers in hand**: if
  a card locks ≈ 1 KAS and our own site is the marketplace (the trade page
  already exists and maps onto atomic swaps), covenant-native at launch is
  viable and far cheaper; if third-party listing at launch is a hard
  requirement, launch KRC-721 with the card ID and genes exactly as §3 and §4
  define them, so the later "reforge" into covenant cards (report §(a)) is a
  mechanical migration, not a redesign.
- **Either way, §3 is the same**: txid + revealed server seed + accepting chain
  block, read by the frozen public rule. That is the part players verify, and it
  does not depend on which token standard carries the result.

## 14. Open questions

1. **Kii's pet pattern** — a link, so §3–§8 can be checked against it. Searched
   twice (v1 and v2, both 2026-09-27; what was checked is at the top); not
   found.
2. **Locked value per card** — §12 step 1. It is also a design question: is ≈1
   KAS inside a card acceptable to explain to players ("your card holds 1 KAS")?
3. **Which testnet SilverScript Studio targets** (§12 tools).
4. **Rule versioning in practice** — where the frozen `roll.js` for each version
   lives (the public mirror, tagged per season, is the obvious home).
5. **Reward picks** — the pick is a server decision in the payload; is that
   enough, or should the reward options be committed before the duel?
6. **Legal** — unchanged from AUDIT_2026-09: random packs have loot-box
   implications, and the regulatory checklist gates paid packs regardless of
   the token standard.
7. **O-1: collection-level evolution at all?** (§8b, §8e) Recommended no at
   launch. If yes, only the ceiling rule of §8c, and CLAUDE.md's "lineage is
   metadata, not rules" gains an exception.
8. **Wagers: counsel first** (§9a). The regulatory checklist does not cover
   them; it would need a wager section before any build beyond testnet.
9. **The deal RNG** (§9e): a 128-bit-state deal generator and an untruncated
   match seed are a rule-version change to the engine. Needed before any
   wagered duel, and advisable before campaign rewards mint real cards.
10. **The forfeit/clock action** (§9c.3) — a rules addition: how long a turn
    may take in a wagered duel, and whether unwagered PvP gets the same clock.
11. **The referee key** — where it lives (an HSM or at least a separate
    signer from the mint key), and how it is rotated (a new key applies only to
    new escrows).

## Sources

- `docs/private/ops/RESEARCH_KASPA_2026-09.md` — protocol state, fee policy,
  KRC-721 costs, KCC-0021, KCC721 proposal, the seeding scheme, the verdict.
- Kii: <https://kaspa-kii.org/> and Portrait, the covenant pattern library:
  <https://portrait.kaspa-kii.org/> (no pet pattern found).
- KCC-23 "Metadata JSON": <https://github.com/kaspanet/kccs/pull/26>; KCC-0021:
  <https://github.com/kaspanet/kccs/pull/6>.
- Testnet-10 measurements: <https://github.com/STP-KAS/tn10-vprogs-round8-covenants>.
- `getUtxosByCovenantId` request: <https://github.com/kaspanet/rusty-kaspa/issues/1128>.
- Kastle covenant-signing issue: <https://github.com/forbole/kastle/issues/353>.
- SilverScript: <https://github.com/michaelsutton/silverscript>; the language
  tutorial (blake2b, `checkMsgSig`, `tx.daa`, `this.ageDaa`, state-transition
  builtins): <https://github.com/kaspanet/silverscript/blob/master/docs/TUTORIAL.md>.

**Added in v2 (all read 2026-09-27):**

- Kii's repositories: <https://github.com/KaspaKii> (Portrait,
  kaspa-pq-zk-bench, optical-mining-kaspa). Portrait patterns used here:
  `portrait/library/finance/arbiter-escrow`, `finance/htlc`,
  `attestation/EvidenceLineage`, and
  `compliance-patterns/examples/python-onramp` in
  <https://github.com/KaspaKii/Portrait>.
- DAGmate, P2P wagered chess on Kaspa L1 (2-of-3 P2SH escrow, arbiter
  co-sign, 14-day CLTV reclaim): <https://github.com/ItsGoonBoyCrypto/DAGmate>.
- TN10 stress test, 25–26 Sep 2026 (0.5 TKAS outputs at storage mass 20,000;
  fee-tier latency; the small-coin fee trap):
  <https://github.com/STP-KAS/tn10-vprogs-stress-findings>.
- KIP-9, storage mass (`C = 10¹²`, 100,000-gram standard limit, 500,000-gram
  block limit): <https://github.com/kaspanet/kips/blob/master/kip-0009.md>.
- KAS $0.04846, SilverScript Studio on mainnet, KCC-721 still draft, Kron's
  testnet-10 covenant-NFT marketplace (secondary press, 26 Sep 2026):
  <https://www.kucoin.com/news/trends/KAS/6ab8580d74fd460007c597a2>.
- rusty-kaspa releases (v2.1.0, 22 Sep 2026, newest):
  <https://github.com/kaspanet/rusty-kaspa/releases>.
- Magic: The Gathering's ante, dropped after 1995 over gambling-law concerns:
  <https://mtg.fandom.com/wiki/Ante>;
  <https://www.cbr.com/mtg-worst-mechanic-gambling-ante/>.
- In this repo, for §8–§9: `docs/DAGLINGS_RULES.md` §1 and §7 "Evolution",
  "Still undecided"; `js/battle-engine.js` (`CONFIG.evolveCost`,
  `typeBonus`, `modAtk`, `newGame`'s `seed >>> 0`); `data/daglings.json`
  (`evolves_from` / `evolves_to`, bands); `js/roll.js` (`LEVEL_BIAS`,
  `isGoldRoll`, `rollFinish`); `docs/private/ops/AUDIT_2026-09.md`
  (regulatory checklist); `docs/private/ops/RESEARCH_TCG_RETENTION.md`.
- In this repo: `js/roll.js` (`rollFor`, `openPack`, `hashSeed`),
  `js/match-log.js`, `js/trade.js`, `js/mint.js`, `data/pricing.json`,
  `data/chain.json`, HANDOFF §18, §20, §22e, §35, §37, CLAUDE.md.
