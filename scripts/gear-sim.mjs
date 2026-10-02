/**
 * DAGLINGS — rig gear simulator: what each of the twenty gear does to a duel.
 *
 *   node scripts/gear-sim.mjs [--games 1000] [--economy flat2|ramp-short] [--tier medium] [--json out.json]
 *
 * Two runs, both Medium against Medium (or `--tier`) on the real roster:
 *
 *   starter  both sides play the beta's STARTER_RIG — what a player with the
 *            switch on actually meets. Reports sets, springs, game length and
 *            the first seat's win rate against the same seeds with no gear.
 *   random   each side is dealt a RANDOM LEGAL RIG of six from all twenty (at
 *            most two of any one, drawn from the seed), so every gear is in
 *            roughly 3 rigs in 10 and each can be measured. Per gear:
 *              in rig    seat-games it was in that seat's rig
 *              set/rig   how often it was set, per seat-game it was in
 *              fired/rig how often it sprang, per seat-game it was in
 *              Δwin rig  that seat's win rate with it in the rig, minus that
 *                        seat's win rate overall (so the first-seat edge cancels)
 *              Δwin fired the same, in the seat-games where it sprang
 *
 * Δwin when fired is not "how strong the gear is": a gear that only springs in
 * games already being won (Sapwell, on a direct hit) reads low because it
 * fires for the losing side. Read it beside fired/rig. Numbers, not a verdict
 * (DESIGN_TRAP_CARDS.md §4, §7).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as E from "../js/battle-engine.js";
import * as AI from "../js/battle-ai.js";
import { registerRoster } from "../js/battle-pool.js";
import { economyFlags } from "./economy-stats.mjs";

const ARGS = process.argv.slice(2);
const flag = (n, d) => { const i = ARGS.indexOf(`--${n}`); return i >= 0 ? ARGS[i + 1] : d; };
const GAMES = Number(flag("games", 1000));
const TIER = flag("tier", "medium");
const JSON_OUT = flag("json", null);
const ECON = economyFlags(ARGS);
const pool = registerRoster(JSON.parse(readFileSync(fileURLToPath(new URL("../data/daglings.json", import.meta.url)), "utf8")));
const KEYS = Object.keys(E.TRAPS);

/** A legal random rig of six, from a 32-bit seed: at most two of any one. */
function randomRig(seed) {
  let x = seed >>> 0 || 1;
  const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 2 ** 32; };
  const rig = [];
  while (rig.length < E.RIG_MAX) {
    const k = KEYS[Math.floor(rnd() * KEYS.length)];
    if (rig.filter((y) => y === k).length < E.RIG_COPIES) rig.push(k);
  }
  return rig;
}

function play(seed, rig) {
  let s = E.newGame({
    seed, names: ["A", "B"],
    decks: [pool.deckFor(seed ^ 0x51ed270b), pool.deckFor(seed ^ 0x9e3779b9)],
    rules: ECON.rules, ...(rig ? { rig } : {}),
  });
  let guard = 0, illegal = 0;
  while (!s.over && guard++ < 20000) {
    const p = s.discardDue != null ? s.discardDue : s.active;
    const r = E.dispatch(s, AI.next(s, p, { tier: TIER }));
    if (r.error) { illegal++; s = E.dispatch(s, { type: "endTurn", player: s.active }).state; } else s = r.state;
  }
  return { s, illegal };
}

const seedOf = (g) => g * 104729 + 11;
const pct = (n, d) => (d ? +(100 * n / d).toFixed(1) : null);

// ---- no gear, the same seeds: the baseline ---------------------------------------
let base = { wins: [0, 0, 0], turns: [] };
for (let g = 0; g < GAMES; g++) {
  const { s } = play(seedOf(g));
  base.wins[s.draw ? 2 : s.winner]++; base.turns.push(s.turn);
}

// ---- the starter rig -----------------------------------------------------------
const starter = { wins: [0, 0, 0], turns: [], set: 0, fired: 0, illegal: 0, byGear: Object.fromEntries(E.STARTER_RIG.map((k) => [k, { set: 0, fired: 0 }])) };
for (let g = 0; g < GAMES; g++) {
  const { s, illegal } = play(seedOf(g), E.STARTER_RIG);
  starter.illegal += illegal;
  starter.wins[s.draw ? 2 : s.winner]++; starter.turns.push(s.turn);
  for (const pl of s.players) {
    for (const id of pl.trapSpent) { starter.fired++; starter.byGear[s.trapCards[id].trap].fired++; }
    for (const id of [...pl.trapSpent, ...pl.trapSlots.filter(Boolean)]) { starter.set++; starter.byGear[s.trapCards[id].trap].set++; }
  }
}

// ---- random rigs: every gear -----------------------------------------------------
const per = Object.fromEntries(KEYS.map((k) => [k, { inRig: 0, set: 0, fired: 0, winIn: 0, firedGames: 0, winFired: 0 }]));
const seatWins = [0, 0], random = { turns: [], illegal: 0, draws: 0 };
for (let g = 0; g < GAMES; g++) {
  const seed = seedOf(g);
  const rigs = [randomRig(seed ^ 0xa5a5a5a5), randomRig(seed ^ 0x5a5a5a5a)];
  const { s, illegal } = play(seed, rigs);
  random.illegal += illegal; random.turns.push(s.turn);
  if (s.draw) random.draws++; else seatWins[s.winner]++;
  for (let p = 0; p < 2; p++) {
    const won = !s.draw && s.winner === p;
    const pl = s.players[p];
    const setKeys = [...pl.trapSpent, ...pl.trapSlots.filter(Boolean)].map((id) => s.trapCards[id].trap);
    const firedKeys = pl.trapSpent.map((id) => s.trapCards[id].trap);
    for (const k of new Set(rigs[p])) {
      per[k].inRig++; if (won) per[k].winIn++;
      per[k].set += setKeys.filter((x) => x === k).length;
      const f = firedKeys.filter((x) => x === k).length;
      per[k].fired += f;
      if (f) { per[k].firedGames++; if (won) per[k].winFired++; }
    }
  }
}
// The seat-adjusted baseline: a gear is in both seats' rigs about equally, so
// half a win per seat-game is the bar.
const seatRate = (seatWins[0] + seatWins[1]) / (2 * GAMES);

const median = (xs) => xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const out = {
  label: `${ECON.label}, ${TIER} v ${TIER}, ${GAMES} games`,
  baseline: { firstSeatWin: pct(base.wins[0], GAMES), draws: base.wins[2], medianTurns: median(base.turns) },
  starter: {
    firstSeatWin: pct(starter.wins[0], GAMES), draws: starter.wins[2], medianTurns: median(starter.turns),
    setPerGame: +(starter.set / GAMES).toFixed(2), firedPerGame: +(starter.fired / GAMES).toFixed(2), illegal: starter.illegal,
    byGear: Object.fromEntries(Object.entries(starter.byGear).map(([k, v]) => [E.TRAPS[k].name, { setPer100: pct(v.set, GAMES), firedPer100: pct(v.fired, GAMES) }])),
  },
  random: {
    medianTurns: median(random.turns), draws: random.draws, illegal: random.illegal, seatWinRate: pct(seatWins[0] + seatWins[1], 2 * GAMES),
    byGear: KEYS.map((k) => {
      const v = per[k], T = E.TRAPS[k];
      return {
        gear: T.name, type: T.type, trigger: T.trigger, rarity: T.rarity, inRig: v.inRig,
        setPerRig: +(v.set / v.inRig).toFixed(2), firedPerRig: +(v.fired / v.inRig).toFixed(2),
        dWinInRig: +(100 * (v.winIn / v.inRig - seatRate)).toFixed(1),
        dWinWhenFired: v.firedGames ? +(100 * (v.winFired / v.firedGames - seatRate)).toFixed(1) : null,
      };
    }),
  },
};

console.log(`gear-sim: ${out.label}`);
console.log("no gear:", out.baseline);
console.log("starter rig:", { ...out.starter, byGear: undefined });
console.table(out.starter.byGear);
console.log("random rigs:", { ...out.random, byGear: undefined });
console.table(out.random.byGear);
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify(out, null, 2));
