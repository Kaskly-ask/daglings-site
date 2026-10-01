# Report — overnight item 2: on-chain card design, v2

Branch `design/onchain-cards-v2` · preview <https://design-onchain-cards-v2.daglings.pages.dev>
· design only, no code · 2026-09-28

## What was asked

Extend `docs/private/ops/DESIGN_ONCHAIN_CARDS.md` (a Dagling as a covenant UTXO on
Kaspa L1) with evolution as a covenant transition that consumes the previous
form, and wager escrow with a signed verdict and a timeout; re-check the "Kaspa
Kii pet pattern"; refresh the numbers; carry both into the prototype plan and
the KRC-721 comparison.

## What changed in the design

The doc was extended, not rewritten. The old §8–12 are now §10–14.

- **§8 Evolution.** In-duel evolution (sacrifice, `ceil(level/2)` blocks) stays
  a battle mechanic and never touches the chain. "Evolve this card" in the
  collection is defined as a serverless covenant transition: a card evolves
  only at its band's ceiling into the next form at that form's floor (all 12
  lines in the data have contiguous bands, so this is exact); the split scales
  as `atk' = floor((2·atk·L' + L) / (2L))`, `def' = 2L' − atk'` in integers,
  checked exhaustively so a true extreme stays extreme and nothing else becomes
  one; holo/plain/red carry over, gold and purple are recomputed; the card keeps
  its ID and a `stage` byte records lineage. A KAS fee, a second card of the
  line (close to the "complete gacha" shape Japan banned), randomness and a
  waiting period were each considered and rejected, with reasons.
  **Needs an owner decision (O-1):** it would make CLAUDE.md's "evolves_from is
  lineage metadata, not a rule" untrue for this one transition.
  **Recommendation: not at launch.**
- **§9 Wager escrow.** Leads with the legal warning — the audit's regulatory
  checklist does not cover wagers at all. KAS stakes only, never cards;
  player-vs-player only, never against the house AI; no rake. One covenant,
  three exits: a referee-signed verdict over the escrow outpoint, H(match log)
  and the outcome (a draw refunds both); both players' signatures; a 14-day
  timeout refund. The match log needs four additions for PvP: per-action
  signatures, decks read from the chain, a forfeit/clock action (the engine has
  none) and the pinned rules config. The deal seed is committed in the escrow
  before stakes lock. The Q4 2026 → H1 2027 (RISC Zero) → 2027+ ZK path is
  kept.
- **Kii pet pattern:** still not found — kaspa-kii.org, the Portrait site,
  KaspaKii's three GitHub repos and Portrait's full tree (806 paths, 35
  patterns) were searched. The doc cites Portrait's `ArbiterEscrow`, `Htlc` and
  `EvidenceLineage` as the nearest patterns.
- **§11d newer numbers, sourced:** KIP-9 constants confirmed; a third-party
  testnet-10 measurement of a 0.5 KAS output at 20,000 grams of storage mass —
  exactly the v1 estimate; fee latency under congestion; a trap (paying a large
  fee from small coins raises storage mass); rusty-kaspa v2.1.0 still current;
  `getUtxosByCovenantId` (#1128) still open; the Python SDK's SilverScript
  bindings are build-from-source and reject a single `byte` constructor field,
  so one-byte fields should be `byte[1]`.
- Prototype steps 11–14 (evolve, wager escrow, adversarial suites for both, an
  optional ZK proof), three new KRC-721 comparison rows, open questions 7–11.

## Findings that matter beyond the doc

1. **The battle's deal seed is 32 bits (§9e).** `newGame` keeps `seed >>> 0`
   and the generator has 32 bits of state. A player who has seen their opening
   hand could search all 2³² deals offline and recover the opponent's hand and
   both draw orders — estimated ~20 minutes on one core, **not measured**
   (prototype step 12 measures it). That rules out wagers until it is fixed and
   weakens the campaign's reward duel today. Fix: a rules-version change to a
   deal generator with ≥128 bits of state and an untruncated seed.
2. **KRC-721 now costs more than the pack:** at KuCoin's $0.04846/KAS
   (26 Sep 2026), ~100 KAS of mint budget per pack is ~$4.85 against a $4.00
   booster.
3. **Evolution's effect on the economy:** ~3.3% of pack cards could evolve
   (about one per three packs); it adds ~6% to gold supply over a set's life
   through level-9 red extremes, and can never reach purple.

## Tests

The agent's first `npm test` (3 flows at a time) timed out three click flows
(pack buy, story staging, story reward) while five other agents were loading
the machine; the commit changes no code. The seven pack and story flows passed
run alone, and a full `DAGLINGS_JOBS=1 npm test` passed 23/23 plus every unit
check. This report adds a document only.

## Note on how this report was written

The subagent's harness blocked it from writing this file, so its report came
back as a message and the lead wrote it here.
