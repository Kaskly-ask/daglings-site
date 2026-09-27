# Report — overnight item 4: trap cards

Branch `feat/trap-cards` · preview <https://feat-trap-cards.daglings.pages.dev/battle.html>
(the UI stub is dev-server only, `battle.html?traps=1`) · 7 commits on `main`
7a67828 · `sw.js` `v51-traps` · 2026-09-28

The design note — rules text for all eight traps, trigger timing, the
hidden-information argument, the AI approach, open questions and every
measurement (§9) — is `docs/private/ops/DESIGN_TRAPS.md` (in `docs/private/ops/`
rather than `docs/`, per the private-docs rule).

## What shipped

- **Engine, behind `CONFIG.traps: false`** (`trapCost` 1, `maxTraps` 4,
  `trapsPerTurn` 1, `trapHand` 2). A game has traps only via
  `newGame({ traps: true })`, and the flag is stored in the game state, so
  changing `CONFIG` never alters a game already dealt.
- **Where traps come from:** each player gets a fixed starter set — all eight
  once — as a separate shuffled trap pile, **not part of the 50-card deck**, so
  deck validity is unchanged for everyone.
- **Placement:** two traps in hand, refilled on each draw; `setTrap` is a
  main-phase action costing 1 block, one per turn, into one of four face-down
  slots. The log says only "X set a trap."
- **Triggers** (opponent's actions only): attack on a Dagling, direct attack,
  play (not an evolution), evolve. The first matching trap in slot order fires;
  traps never chain.
- **The eight:** Backdraft (Heat, on attack, Burn 3) · Cinder Wake (Heat, on
  direct attack, Burn 5) · Taproot (Root, on play, steal up to 2 blocks, else
  gain 1) · Bedrock Brace (Ground, on attack, defender +3 this turn and Guard) ·
  Tripwire (Surge, on attack, first attacker flipped to defense) · Static Snap
  (Surge, on play, flip the played card) · Rime Lock (Coolant, on attack, freeze
  the attackers) · Cold Snap (Coolant, on evolve, freeze the evolved form).
- **Hidden information:** `js/ai-view.js` turns every trap the viewer cannot see
  into one identical placeholder (`trap: null`) that never fires; trap ids are
  assigned after the shuffle; a rival's set trap renders as a bare "Set" cell
  with no id, data attribute or title.
- **AI:** Easy ignores traps; Medium sets one only with 4+ blocks banked; Hard
  and Ultra consider setting one only with 4+ banked (`TRAP_SURPLUS`), value set
  traps, and weigh each action by the risk of springing an opponent trap using
  only public facts (how many are set, which have fired) — never a trap's
  identity.
- **Replay:** a match log records `traps: true` only when traps were on, and
  replay honours it.
- **UI stub:** four slots a side, the trap hand as buttons through the one
  delegated click handler (`data-act="set-trap"`), sprung traps named in the
  log; dev server only; Story duels never get traps.

## Flag off is unchanged, byte for byte

Every action and the final state of 28 AI-vs-AI games (all four tiers, both
pools) hash identically on `main` and on the branch; `npm run sim` without the
flag prints the same numbers; no existing test was modified. The new checks were
shown able to fail: the hidden-information test fails with the trap redaction
disabled, and the click flow fails when the rival's cell is made to leak the
trap's key.

## Sim numbers

| 1000-game sim (placeholder pool) | traps off | traps on |
| --- | --- | --- |
| first / second / draw | 545 / 446 / 9 | 550 / 440 / 10 |
| median turns / p90 | 34 / 67 | 34 / 70 |
| real roster, 250 games (first/second/draw) | 135 / 112 / 3 | 141 / 107 / 2 |
| traps set / sprung per game | — | 3.53 / 1.48 |

Springs per 100 games (placeholder / roster): Taproot 40/42, Static Snap
39/42, Backdraft 15/18, Bedrock Brace 14/18, Tripwire 14/18, Rime Lock 12/20,
Cold Snap 11/7, Cinder Wake 4/8.

| arena, each tier vs Medium | traps off | traps on |
| --- | --- | --- |
| Easy (300 games) | 44.4% | 46.3% |
| Hard (300 games) | 67.0% | 69.3% |
| Ultra (200 games) | 71.0% | 75.0% |

The tiers keep their order; no illegal actions; games stay deterministic.

**Main finding: at 1 block, a trap costs about what it returns.** Medium
against a Medium that never sets traps (300 games each):

| Medium's trap rule | cost 1 | cost 0 |
| --- | --- | --- |
| set with any spare block | 42.6% | 78.3% |
| only with 3+ banked | 48.3% | — |
| only with 4+ banked | 52.5% | 55.5% |

The effects are strong but a block is worth more under a two-blocks-a-turn
economy; Hard with no gate set ~7 traps a game and fell to 57–59%, with the
4-block gate it won 71.5%. Because both AIs now set traps only from a surplus,
game length and first-player advantage barely move. **Next pass:** try
`trapCost: 0`, or cost 1 with roughly doubled effects — and it interacts with
item 3 (the block economy): more blocks per turn makes traps affordable.

## Tests

Full `npm test` with a pre-warmed dev server (`DAGLINGS_PORT`): exit 0, 24/24
click flows (23 plus the new `battle-traps`). Plain `npm test` failed twice on
pack-reveal, story-staging, story-reward and shop-agegate **and `main`'s commit
fails the same flows in the same conditions**: with the CPU saturated by the
other agents, a freshly started dev server was slow to answer `/__assets.json`,
which those flows wait on. Against a warmed server all four pass.

## Open items

1. **The AI's view carries the game seed and the live RNG state.**
   `redact()` is a `structuredClone` of the state, which holds `seed` and `rng`;
   anything that re-ran the deal from them could learn every hidden card and
   trap. The shipped AI does not, so this is a gap in the guarantee, not a live
   leak — but CLAUDE.md's "the AI reads only what its player can see" is
   enforced for cards and traps and not for the seed. It exists on `main` today
   (DESIGN_TRAPS §3), and it matters more with item 2's finding that the deal
   seed is 32 bits.
2. At merge, add a one-line pointer to DESIGN_TRAPS.md under HANDOFF §6 "Known
   gaps" (the agent did not touch HANDOFF, CLAUDE.md or the rules doc, which
   other branches share).
3. Trap cost/effect tuning (above).

## Note on how this report was written

The subagent's harness blocked it from writing this file; the lead wrote it from
the subagent's report.
