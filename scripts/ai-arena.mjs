/**
 * DAGLINGS — AI tier arena.
 *
 *   node scripts/ai-arena.mjs [games] [--tiers easy,hard,ultra] [--budget 400] [--traps | --rig starter]
 *       [--economy flat2|ramp-short|ramp-4x3] [--blocks N] [--ramp 2,2,3,3,4]
 *       [--evolve-div D] [--banking] [--json out.json]
 *
 * `--traps` deals every game with trap cards (CONFIG.traps, an experiment;
 * docs/private/ops/DESIGN_TRAPS.md) and adds, per pairing, how many traps each
 * side set and sprang. Without it the run is exactly what it always was.
 *
 * Minutes (scripts/lib/turn-time.mjs): the MEDIUM seat is modelled as the
 * human and the tier's seat as the AI, with the tier's own measured think time.
 *
 * The economy flags are the block-economy experiment (scripts/economy-stats.mjs):
 * the three rules apply to every game, `--banking` turns banking on for EVERY
 * seat, Medium included. A tier written `hard+bank` banks on that seat alone,
 * which is how banking is measured head to head (`--tiers medium+bank`).
 *
 * `--budget` is a count of EVALUATED STATES, not milliseconds — see the note on
 * STATE_BUDGET in js/ai-search.js for why the search is capped in work.
 *
 * Plays each tier against MEDIUM and reports the win rate. Medium is the
 * yardstick because it is the default and the one every other tier is defined
 * relative to: Easy is it with mistakes, Hard and Ultra are what it should
 * lose to.
 *
 * SIDES ARE SWAPPED EVERY OTHER GAME. The engine's own sim has first player
 * winning 54.5% (HANDOFF §6), so a tier that always went first would look
 * about five points better than it is. Each pairing plays an even number of
 * games, half on each side, and the reported rate is over all of them.
 *
 * SEEDS ARE FIXED, so a run is comparable with the run before it. Two tiers
 * meeting on seed 41 play the same deal every time; what changes between runs
 * is only the code being measured.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as E from "../js/battle-engine.js";
import * as AI from "../js/battle-ai.js";
import { setReplyWeight, setTrapWorth, setTrapSurplus } from "../js/ai-search.js";
import { registerRoster } from "../js/battle-pool.js";
import { economyFlags, EconomyStats } from "./economy-stats.mjs";
import { writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const num = args.find((a) => /^\d+$/.test(a));
const GAMES = num ? Number(num) : 500;
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const TIERS = flag("tiers", "easy,hard,ultra").split(",").filter(Boolean);
const BUDGET = Number(flag("budget", String(AI.BUDGET)));
const BASE = "medium";
/* `--rig starter` deals the beta's STARTER_RIG to both seats (rig gear, the
   switch on the battle page); `--traps` the experiment's fixed eight. */
const RIG = flag("rig", null) === "starter" ? E.STARTER_RIG : null;
const TRAPS = args.includes("--traps") || !!RIG;
const ECON = economyFlags(args);
const JSON_OUT = flag("json", null);
/** "hard+bank" -> tier hard, banking on for that seat. */
const seat = (name) => {
  const [tier, extra] = name.split("+");
  return { tier, banking: ECON.banking || extra === "bank" };
};

/* `--reply 0.35` re-weights how much of an Ultra plan's value comes from the
   rival's answer to it. It exists so the weight was chosen by measurement
   rather than by taste; the shipped default lives in js/ai-search.js. */
const replyArg = flag("reply", null);
if (replyArg != null) setReplyWeight(replyArg);
/* `--trap-worth 1` re-weights what Hard and Ultra think a set trap is worth
   (traps games only). Same reason: measured, not chosen. */
const worthArg = flag("trap-worth", null);
if (worthArg != null) setTrapWorth(worthArg);
const surplusArg = flag("trap-surplus", null);
if (surplusArg != null) setTrapSurplus(surplusArg);

/* The real roster, so the numbers describe the deck the site deals rather
   than the engine's ten-species placeholder pool. */
const roster = JSON.parse(
  readFileSync(fileURLToPath(new URL("../data/daglings.json", import.meta.url)), "utf8")
);
const pool = registerRoster(roster);

/** One game. `tiers[0]` is player 0. Returns 0, 1, or null for a draw. */
function play(tiers, seed, stats, humanSeat) {
  const seats = tiers.map(seat);
  stats.onGameStart(humanSeat);
  let s = E.newGame({
    seed,
    names: [tiers[0], tiers[1]],
    decks: [pool.deckFor(seed ^ 0x51ed270b), pool.deckFor(seed ^ 0x9e3779b9)],
    ...(RIG ? { rig: RIG } : TRAPS ? { traps: true } : {}),
    rules: ECON.rules,
  });
  let guard = 0;
  let decisions = 0;
  let ms = 0;
  while (!s.over && guard++ < 20000) {
    const p = s.discardDue != null ? s.discardDue : s.active;
    const t0 = performance.now();
    const a = AI.next(s, p, seats[p].banking
      ? { tier: seats[p].tier, budget: BUDGET, banking: true }
      : { tier: seats[p].tier, budget: BUDGET });
    const dt = performance.now() - t0;
    ms += dt;
    decisions++;
    const r = E.dispatch(s, a);
    if (r.error) {
      // An illegal proposal is a bug, not a loss. Surface it loudly.
      illegal[`${tiers[p]}: ${r.error.replace(/^[A-Z][a-z]+: /, "")}`] =
        (illegal[`${tiers[p]}: ${r.error.replace(/^[A-Z][a-z]+: /, "")}`] || 0) + 1;
      s = E.dispatch(s, { type: "endTurn", player: s.active }).state;
    } else {
      stats.onAction(s, a, r, dt);
      s = r.state;
    }
  }
  const traps = s.trapCards
    ? s.players.map((pl) => ({
        set: pl.trapSpent.length + pl.trapSlots.filter(Boolean).length,
        sprung: pl.trapSpent.length,
      }))
    : null;
  stats.onGameEnd(s);
  return { winner: s.draw ? null : s.winner, turns: s.turn, decisions, ms, traps };
}

const illegal = {};

console.log(
  `ai-arena: ${GAMES} games per pairing against ${BASE}, sides swapped, ` +
    `ultra budget ${BUDGET} evaluated states, economy: ${ECON.label}\n`
);

const rows = [];
for (const tier of TIERS) {
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let turns = 0;
  let decisions = 0;
  let ms = 0;
  let firstWins = 0;
  const tset = { mine: 0, theirs: 0 };
  const tsprung = { mine: 0, theirs: 0 };
  const stats = new EconomyStats();

  for (let g = 0; g < GAMES; g++) {
    // Even games: the tier goes first. Odd: medium does.
    const asFirst = g % 2 === 0;
    const line = asFirst ? [tier, BASE] : [BASE, tier];
    const seed = g * 7919 + 101;
    const r = play(line, seed, stats, asFirst ? 1 : 0);
    turns += r.turns;
    decisions += r.decisions;
    ms += r.ms;
    const mySeat = asFirst ? 0 : 1;
    if (r.winner === 0) firstWins++;
    if (r.traps) {
      tset.mine += r.traps[mySeat].set; tset.theirs += r.traps[1 - mySeat].set;
      tsprung.mine += r.traps[mySeat].sprung; tsprung.theirs += r.traps[1 - mySeat].sprung;
    }
    if (r.winner == null) draws++;
    else if (r.winner === mySeat) wins++;
    else losses++;
  }

  const decided = wins + losses;
  rows.push({
    tier,
    "win %": decided ? ((wins / decided) * 100).toFixed(1) : "—",
    wins,
    losses,
    draws,
    "avg turns": (turns / GAMES).toFixed(1),
    "ms / decision": (ms / decisions).toFixed(2),
    // Only with --traps, so the table without it is the table it always was.
    ...(TRAPS
      ? {
          "first seat %": ((firstWins / GAMES) * 100).toFixed(1),
          "traps set/game": `${(tset.mine / GAMES).toFixed(2)} v ${(tset.theirs / GAMES).toFixed(2)}`,
          "sprung/game": `${(tsprung.mine / GAMES).toFixed(2)} v ${(tsprung.theirs / GAMES).toFixed(2)}`,
        }
      : {}),
    economy: stats.summary(),
  });
  console.log(
    `${tier.padEnd(7)} vs ${BASE}: ${String(wins).padStart(4)}W ${String(losses).padStart(4)}L ` +
      `${String(draws).padStart(3)}D  ` +
      `win ${decided ? ((wins / decided) * 100).toFixed(1) : "—"}%  ` +
      `${(ms / decisions).toFixed(2)}ms/decision`
  );
}

console.log("");
console.table(rows.map(({ economy, ...r }) => ({ ...r, "median lv": economy["median lv"], "p90 lv": economy["p90 lv"], "10+ %": economy["10+ plays %"] })));
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify({ config: ECON.label, rules: ECON.rules ?? null, banking: ECON.banking, games: GAMES, budget: BUDGET, rows, illegal }, null, 2));

if (Object.keys(illegal).length) {
  console.log("\nILLEGAL ACTIONS PROPOSED — this is a bug, not a result:");
  console.table(illegal);
  process.exit(1);
}
console.log("\nno illegal actions proposed");
