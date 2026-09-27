/**
 * DAGLINGS — battle simulator.
 *
 *   node scripts/battle-sim.mjs
 *
 * 1000 AI-vs-AI games. It is not a balance oracle; it is an invariant check
 * that a hand-written test cannot be: every game runs to a real conclusion,
 * the bank never goes negative, and the hundred cards in play stay a hundred
 * cards however many are drawn, played, sacrificed, killed and discarded.
 *
 * Expect `errs: {}` — a populated errs means the AI is proposing illegal
 * actions, which the UI would paper over and this will not. Expect
 * `deterministic true`, because the whole engine has to stay replayable from
 * (seed, actions) for the server and for vProgs later. Draws sit near 1% and
 * are deck-outs: CONFIG.deckOut is 'skip', which is still an open decision.
 *
 *   node scripts/battle-sim.mjs --traps
 *
 * The same run with every game dealt with trap cards (CONFIG.traps, an
 * experiment; docs/private/ops/DESIGN_TRAPS.md), plus how often each trap was
 * set and sprang. Without the flag the output is exactly what it always was.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as E from "../js/battle-engine.js";
import * as AI from "../js/battle-ai.js";
import { registerRoster } from "../js/battle-pool.js";

const GAMES = 1000;
const TRAPS = process.argv.includes('--traps');
/* Trap tallies, per trap: how many games it sprang in, over both players. */
const trapFired = Object.fromEntries(E.TRAP_SET.map((k) => [k, 0]));
let trapSets = 0;
function tallyTraps(s) {
  if (!s.trapCards) return;
  for (const pl of s.players) {
    for (const id of pl.trapSpent) trapFired[s.trapCards[id].trap]++;
    trapSets += pl.trapSpent.length + pl.trapSlots.filter(Boolean).length;
  }
}
const errs = {};
const turns = [];
const wins = [0, 0, 0]; // p0, p1, draw
// `purple` included, and it matters: the tally is `fin[finish]++`, so a finish
// missing from this object increments `undefined` and lands as NaN rather than
// throwing — the numbers would just quietly stop meaning anything. That is the
// third finish table in this repo found missing purple (see roll.js's force
// rank and battle-engine's opposite-type list).
const fin = { plain: 0, holo: 0, red: 0, gold: 0, purple: 0 };
let actions = 0;

for (let g = 0; g < GAMES; g++) {
  let s = E.newGame({ seed: g * 7919 + 1, ...(TRAPS ? { traps: true } : {}) });
  if (g < 200) for (const id in s.cards) fin[s.cards[id].finish]++;

  let guard = 0;
  while (!s.over && guard++ < 20000) {
    const a = AI.next(s, s.active);
    const r = E.dispatch(s, a);
    if (r.error) {
      // Strip the "Cardname: " prefix so the same refusal counts as one entry.
      const key = r.error.replace(/^[A-Z][a-z]+: /, '');
      errs[key] = (errs[key] || 0) + 1;
      s = E.dispatch(s, { type: 'endTurn', player: s.active }).state;
    } else {
      s = r.state;
      actions++;
    }

    for (const pl of s.players) if (pl.bank < 0) throw new Error('negative bank');
    const n = s.players.reduce((x, pl) => x + pl.deck.length + pl.hand.length + pl.board.length + pl.grave.length, 0);
    if (n !== 100) throw new Error(`card count drifted to ${n}`);
  }

  turns.push(s.turn);
  wins[s.draw ? 2 : s.winner]++;
  tallyTraps(s);
}

turns.sort((a, b) => a - b);
console.log({
  errs,
  wins: { first: wins[0], second: wins[1], draw: wins[2] },
  actions,
  medianTurns: turns[Math.floor(GAMES / 2)],
  p90: turns[Math.floor(GAMES * 0.9)],
  max: turns[GAMES - 1],
  fin,
});

// Determinism: the same seed must produce the same game, every time.
const run = (seed) => {
  let s = E.newGame({ seed, ...(TRAPS ? { traps: true } : {}) });
  while (!s.over) s = E.dispatch(s, AI.next(s, s.active)).state;
  return JSON.stringify(s.players.map((p) => p.life)) + s.turn;
};
console.log('deterministic', run(42) === run(42));
if (TRAPS) {
  console.log('traps (placeholder pool):', {
    setPerGame: +(trapSets / GAMES).toFixed(2),
    sprungPerGame: +(Object.values(trapFired).reduce((a, b) => a + b, 0) / GAMES).toFixed(2),
    sprungPer100Games: Object.fromEntries(Object.entries(trapFired).map(([k, n]) => [k, +(n / GAMES * 100).toFixed(1)])),
  });
  for (const k in trapFired) trapFired[k] = 0;
  trapSets = 0;
}

/* ---------------------------------------------------------------------------
   The same run against the REAL roster.

   Everything above plays the engine's own ten-species pool, which is fixed and
   therefore says nothing about the deck the site actually deals. This block is
   the one that would catch an ability the engine cannot apply, a species the
   deck names but nobody registered, or an evolution line that reads backwards
   once it comes from data/daglings.json. It is the integration, simulated.
   --------------------------------------------------------------------------- */
{
  const roster = JSON.parse(
    readFileSync(fileURLToPath(new URL("../data/daglings.json", import.meta.url)), "utf8")
  );
  const pool = registerRoster(roster);
  const ROSTER_GAMES = 250;
  const rErrs = {};
  const rTurns = [];
  const rWins = [0, 0, 0];
  const cardsInPlay = pool.deckFor(0).length * 2;

  for (let g = 0; g < ROSTER_GAMES; g++) {
    const seed = g * 104729 + 3;
    let s = E.newGame({
      seed,
      names: ['You', 'Rival'],
      decks: [pool.deckFor(seed ^ 0x51ed270b), pool.deckFor(seed ^ 0x9e3779b9)],
      ...(TRAPS ? { traps: true } : {}),
    });
    let guard = 0;
    while (!s.over && guard++ < 20000) {
      const a = AI.next(s, s.active);
      const r = E.dispatch(s, a);
      if (r.error) {
        const key = r.error.replace(/^[A-Z][a-z]+: /, '');
        rErrs[key] = (rErrs[key] || 0) + 1;
        s = E.dispatch(s, { type: 'endTurn', player: s.active }).state;
      } else {
        s = r.state;
      }
      for (const pl of s.players) if (pl.bank < 0) throw new Error('negative bank (roster)');
      const n = s.players.reduce((x, pl) => x + pl.deck.length + pl.hand.length + pl.board.length + pl.grave.length, 0);
      if (n !== cardsInPlay) throw new Error(`roster card count drifted to ${n}`);
    }
    rTurns.push(s.turn);
    rWins[s.draw ? 2 : s.winner]++;
    tallyTraps(s);
  }

  rTurns.sort((a, b) => a - b);
  console.log('roster pool:', {
    errs: rErrs,
    games: ROSTER_GAMES,
    wins: { first: rWins[0], second: rWins[1], draw: rWins[2] },
    medianTurns: rTurns[Math.floor(ROSTER_GAMES / 2)],
    p90: rTurns[Math.floor(ROSTER_GAMES * 0.9)],
  });
  if (TRAPS) {
    console.log('traps (roster pool):', {
      setPerGame: +(trapSets / ROSTER_GAMES).toFixed(2),
      sprungPerGame: +(Object.values(trapFired).reduce((a, b) => a + b, 0) / ROSTER_GAMES).toFixed(2),
      sprungPer100Games: Object.fromEntries(Object.entries(trapFired).map(([k, n]) => [k, +(n / ROSTER_GAMES * 100).toFixed(1)])),
    });
  }
}
