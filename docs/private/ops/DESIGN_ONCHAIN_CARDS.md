# A Dagling on Kaspa L1: the card as a covenant UTXO

**Status: design, no code.** Written 2026-09-27 from
`docs/private/ops/RESEARCH_KASPA_2026-09.md` (the Kaspa report), the game's own
code, and the sources at the end. Where a number is measured it says by whom and
where; where it is my estimate it says so. **Every estimate here is the first
thing the testnet-10 prototype (§10) measures.**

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
the marketplaces read it. §11 is the honest comparison and the recommendation.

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
the preimage in script (confirm the opcode in §10 step 4). The accepted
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
| **total** | **~151** | plus the covenant script itself |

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
| 2 — sealed pack | the pack's locked KAS (§9) | a **sealed-pack covenant UTXO** owned by the buyer |
| 3 — change | | |

Payload: `{"app":"dgl","v":1,"product":"booster","quote":"<id>","commit":"<C>"}`.
The server checks, at acceptance, that outputs 0 and 1 match the quote within
`serverTolerance` (`0.01`, already in `pricing.json`).

### 5b. The sealed pack, and opening it

The site already has sealed packs as a thing you hold and open later
(`js/mint.js`: `takePack`, `packsOf`). On-chain that is a gift:

- **The purchase creates ONE sealed-pack UTXO**, not ten cards. One output
  keeps the purchase small (§9: ten card outputs in one transaction is where
  storage mass bites).
- **Opening** spends the sealed pack. The covenant requires: the buyer's
  signature; the server's `serverSeed` whose hash is the committed `C`; and
  that the outputs are exactly the ten cards the rule produces — or, since the
  rule does not run in script (§3c), that each card's genes carry this pack's
  `packSeed` and indices 0–9, once each. The server signs the reveal; a
  **timeout path** lets the buyer reclaim the pack's locked KAS if no reveal
  arrives, which is what makes the commitment binding.
- Ten card outputs may not fit one transaction's mass budget (§9), so opening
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

## 8. What a wallet needs to display one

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

## 9. Numbers

### 9a. Measured — third-party, testnet-10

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
covenants, not ours; §10 step 1 measures ours.

### 9b. Estimated — storage mass (KIP-9), my reading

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
a card is ever burned. **Estimate, flagged**: this is the first number §10
measures, because it sets the per-card cost.

### 9c. The cost of a pack, both ways

| | covenant cards (this design) | KRC-721 (report §4, §(a)) |
| --- | --- | --- |
| one-time | collection genesis: a few covenant actions, < 0.1 KAS | **1,000 KAS deploy** |
| per card | ~1 KAS locked (recoverable) + ~0.01 KAS fees | **~10 KAS security budget** (inferred by the report from a worked example) + a small network fee |
| per 10-card pack | ~10 KAS locked + ~0.05 KAS fees | ~100 KAS |

At the report's ~$0.035/KAS a KRC-721 pack costs about $3.50 in mint budget
against a $4.00 booster (`data/pricing.json`) — most of the price. The covenant
pack's cost is locked value that stays with the cards.

## 10. The testnet-10 prototype

**Tools:** SilverScript for the covenants — authored and compiled in
**SilverScript Studio** (Kaspero Labs), SilverScript v1.0.0 per the round-8
suite (the report, a week older, still calls it pre-1.0; one repo says compiled
scripts target testnet-12 — **check which testnet Studio's output is valid on
before step 2**). The **Python SDK** (kaspa.org/build: "in beta and nearly
complete") for building, signing and measuring transactions, and for the
adversarial suite. Our own rusty-kaspa v2.1.0 node on testnet-10 with
`--utxoindex`.

| step | build | exit criterion |
| --- | --- | --- |
| 1 | **Measure.** A plain P2PK output at 0.1, 0.5, 1 and 2 KAS; then a minimal covenant UTXO of ~151 bytes of state at the same values. Record storage mass, compute mass and fee at the floor. | §9b replaced with measured numbers |
| 2 | **The card covenant**: state layout (§4a), owner-only transfer carrying state forward | a transfer works; every field-changing spend is rejected |
| 3 | **Collection genesis + KCC-23-style metadata** instance with the art hashes | a reader verifies an image against the declared hash |
| 4 | **Commit–reveal covenant** for `serverSeed`, with the timeout refund | a wrong preimage is rejected; the timeout pays back |
| 5 | **Purchase + sealed pack**: two-output burn split, payload, sealed-pack UTXO | outputs match a quote; the burn output lands at the burn address |
| 6 | **Open a pack** into ten cards (two transactions) whose genes recompute with `openPack` from the mirror | a Python check and the JS rule agree card for card |
| 7 | **Atomic trade** of two cards, and a card-for-KAS swap | a trade with one field altered after the first signature is rejected |
| 8 | **Reward mint** from a replayed match log, and the (wallet, duelist) registry | the second mint for a pair fails in consensus |
| 9 | **A reader** that lists a key's cards and renders them — the prototype of `js/wallet.js` going real | cards found without our server |
| 10 | **Adversarial suite**, in the round-8 style: thousands of illegal spends (forged genes, swapped owner, duplicated index, replayed reveal) | 100% rejected |

Budget: testnet coins only. Nothing touches mainnet until an audit (the report:
Kron's audit noted "no static analysis or fuzzing tools existed for the language
at the time").

## 11. Honestly, against KRC-721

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
ownership, and ~$3.50 of every $4.00 pack to the mint budget at today's rate.

**Recommendation.** The report's own verdict — launch on KRC-721 for reach,
design for migration — is the conservative one, and the reach argument is real.
But this design changes one input to it: **KRC-721's per-card cost is most of a
booster's price**, and the ownership model is the one that just failed in
public. So:

- **Build this design on testnet-10 now** (§10). It needs nothing that is not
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

## 12. Open questions

1. **Kii's pet pattern** — a link, so §3–§6 can be checked against it.
2. **Locked value per card** — §10 step 1. It is also a design question: is ≈1
   KAS inside a card acceptable to explain to players ("your card holds 1 KAS")?
3. **Which testnet SilverScript Studio targets** (§10 tools).
4. **Rule versioning in practice** — where the frozen `roll.js` for each version
   lives (the public mirror, tagged per season, is the obvious home).
5. **Reward picks** — the pick is a server decision in the payload; is that
   enough, or should the reward options be committed before the duel?
6. **Legal** — unchanged from AUDIT_2026-09: random packs have loot-box
   implications, and the regulatory checklist gates paid packs regardless of
   the token standard.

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
- SilverScript: <https://github.com/michaelsutton/silverscript>.
- In this repo: `js/roll.js` (`rollFor`, `openPack`, `hashSeed`),
  `js/match-log.js`, `js/trade.js`, `js/mint.js`, `data/pricing.json`,
  `data/chain.json`, HANDOFF §18, §20, §22e, §35, §37, CLAUDE.md.
