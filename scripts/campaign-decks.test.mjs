/**
 * The campaign's placeholder decks are decks you can actually play.
 *
 *   node scripts/campaign-decks.test.mjs
 *
 * WHY THIS IS SEPARATE FROM THE DRIFT CHECK. `build-campaign.mjs --check` proves
 * data/campaign.json still matches the docs. It cannot prove the decks it
 * generated are playable, because "playable" is not a property of the JSON — it
 * is a property of what the engine does when it is dealt fifty of these cards.
 * A deck that is fifty level-14 cards parses perfectly and loses every game
 * without putting anything on the board.
 *
 * So each duelist plays a real game, at their own tier, against the generated
 * pool deck the battle page would otherwise deal. What is asserted is not that
 * they WIN — they are meant to be beatable, that is the whole ladder — but that
 * the deck functions: it deals, it gets played out of, it reaches the top of its
 * own curve, and it never proposes something the engine refuses.
 *
 * THE SIGNATURE IS CHECKED HARDEST, because it is load-bearing for the dialogue
 * rather than for the game: `signature` is a during-trigger in the dialogue doc,
 * and a signature card that is not in the deck is a written line that can never
 * be heard.
 */

import assert from "node:assert";
import { readFileSync } from "node:fs";
import * as E from "../js/battle-engine.js";
import * as AI from "../js/battle-ai.js";
import { registerRoster } from "../js/battle-pool.js";
import { isGoldRoll } from "../js/roll.js";

const root = new URL("..", import.meta.url);
const roster = JSON.parse(readFileSync(new URL("data/daglings.json", root), "utf8"));
const campaign = JSON.parse(readFileSync(new URL("data/campaign.json", root), "utf8"));
const pool = registerRoster(roster);
const byId = new Map(roster.map((sp) => [sp.id, sp]));

assert.equal(campaign.duelists.length, 10, "the ladder should have ten duelists");

let played = 0;
for (const d of campaign.duelists) {
  const deck = d.deck;
  const where = `${d.id}`;

  // ---- the deck is a legal deck ------------------------------------------
  assert.equal(deck.placeholder, true, `${where}: a generated deck must be marked placeholder`);
  assert.equal(deck.cards.length, 50, `${where}: RULES §7 says 50 cards, got ${deck.cards.length}`);
  for (const c of deck.cards) {
    const sp = byId.get(c.species);
    assert(sp, `${where}: ${c.species} is not on the roster`);
    assert(
      c.level >= sp.band.min && c.level <= sp.band.max,
      `${where}: ${c.species} at level ${c.level} is outside its band ${sp.band.min}-${sp.band.max}`
    );
    assert.equal(
      c.atk + c.def,
      2 * c.level,
      `${where}: ${c.species} breaks atk+def = 2xlevel (${c.atk}+${c.def} != ${2 * c.level})`
    );
  }

  // ---- the signature is in it, and is what it claims to be ----------------
  assert(deck.signature, `${where}: no signature card`);
  const sig = deck.cards[deck.signature.index];
  assert(sig, `${where}: signature index ${deck.signature.index} is not in the deck`);
  assert.equal(sig.species, deck.signature.species, `${where}: signature index points at the wrong card`);
  const usesSignature = d.scenes.during.some((t) => t.trigger === "signature");
  if (usesSignature) {
    assert(
      deck.cards.some((c) => c.species === deck.signature.species),
      `${where}: has a "signature" dialogue line but no signature card to fire it`
    );
  }
  /* RULES §3b: gold is what a RED is called once the individual under it is
     level 10-15 with a true extreme split. A card printed gold that is not one
     is a rules bug on the most-looked-at card in the campaign. */
  if (sig.finish === "gold") {
    assert(isGoldRoll(sig), `${where}: the gold signature is not a gold roll (${sig.level}, ${sig.atk}/${sig.def})`);
  }

  // ---- the curve has a top end at all ------------------------------------
  /* A composition check, kept separate from the games below on purpose. What
     the deck CONTAINS is deterministic; what gets drawn and played in any one
     game is not, and an assertion that confuses the two is an assertion that
     fails on a Tuesday. */
  const deep = deck.cards.filter((c) => c.level >= 8).length;
  assert(deep >= 4, `${where}: only ${deep} card(s) at level 8+ — this deck has no top end`);
  const cheap = deck.cards.filter((c) => c.level <= 3).length;
  assert(cheap >= 8, `${where}: only ${cheap} card(s) at level 1-3 — nothing to play early`);

  // ---- and it plays -------------------------------------------------------
  /* THREE GAMES, AND THE BEST OF THEM IS WHAT COUNTS. One game says whether
     this deck drew well; three say whether it can deploy its top end at all,
     which is the question. Easy in particular plays a deliberately bad game —
     it is 30% random by design — so a single sample of it proves very little
     about the fifty cards it was handed. */
  const illegal = [];
  let theirBest = 0;
  let theirPlays = 0;
  let last = null;
  for (const bump of [0, 1, 2]) {
    const seed = 31337 + d.order * 97 + bump;
    let s = E.newGame({
      seed,
      names: ["Challenger", d.name],
      // The duelist is player 1, which is the seat the battle page gives the AI.
      decks: [pool.deckFor(seed ^ 0x9e3779b9), deck.cards],
    });
    let guard = 0;
    let plays = 0;
    while (!s.over && guard++ < 4000) {
      const p = s.discardDue != null ? s.discardDue : s.active;
      const a = AI.next(s, p, { tier: p === 1 ? d.tier : "medium" });
      const r = E.dispatch(s, a);
      if (r.error) {
        illegal.push(`${a.type}: ${r.error}`);
        s = E.dispatch(s, { type: "endTurn", player: s.active }).state;
        continue;
      }
      if (p === 1 && a.type === "play") {
        plays++;
        theirBest = Math.max(theirBest, s.cards[a.cardId]?.level ?? 0);
      }
      s = r.state;
    }
    assert(s.over, `${where}: a game never ended`);
    theirPlays = Math.max(theirPlays, plays);
    last = s;
  }

  assert.deepEqual(illegal, [], `${where}: proposed ${illegal.length} illegal action(s)`);
  assert(theirPlays >= 5, `${where}: played at most ${theirPlays} card(s) in a game — this deck does not function`);
  /* WHY THIS THRESHOLD IS 5 AND NOT 10, WHICH IS WHERE IT STARTED. The deep
     cards in these decks are mostly NOT played, and that is a property of the
     game's block economy rather than of the decks: blocks accrue at 2 a turn,
     every tier of the AI spends them as soon as it has a legal play, so the
     bank rarely reaches ten. Measured on the SITE'S OWN generated deck, Hard
     against Hard over six games: 111 cards played, MEDIAN LEVEL 2, p90 level 6.
     The campaign decks behave the same way because the engine does.

     So what is asserted here is that a duelist's deck can reach the middle of
     its own curve in play, which is real; asserting it reaches the top would be
     asserting something the base game does not do either, and the check would
     be measuring the AI's spending habits under the name of deck quality. The
     top end is asserted as COMPOSITION above, where it is deterministic. See
     HANDOFF — a real decklist should revisit the whole economy. */
  assert(
    theirBest >= 5,
    `${where}: never played anything above level ${theirBest} in three games — this deck stalls at the bottom`
  );
  played++;

  const result = last.draw ? "draw" : last.winner === 1 ? "duelist won" : "challenger won";
  console.log(
    `  ${String(d.order).padStart(2)}. ${d.id.padEnd(16)} ${d.tier.padEnd(6)} ` +
      `${String(theirPlays).padStart(2)} plays, deepest L${String(theirBest).padStart(2)}, ` +
      `${deep} deep / ${cheap} cheap — last game: ${result}`
  );
}

console.log(`campaign decks ok — ${played} playable 50-card decks, no illegal actions`);
