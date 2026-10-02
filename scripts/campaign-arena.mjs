/**
 * DAGLINGS — the campaign ladder, measured: each duelist's designed deck at its
 * own tier, against Medium playing the generated pool deck and each of the three
 * starters.
 *
 *   node scripts/campaign-arena.mjs [games per pairing, default 60] [--economy flat2|ramp-short]
 *       [--only pell,halloran] [--json out.json]
 *
 * WHAT A RUNG IS JUDGED AGAINST. A duelist plays at a tier, and the tier has a
 * win rate against Medium when both sides deal the generated pool deck — the
 * number `npm run arena` measures. The rung is that tier's rate, with the deck
 * the only change; a duelist more than ~10 points off it is a ladder spike or a
 * dip (DESIGN_CAMPAIGN_DECKS.md, build notes). The reference rates are below,
 * measured 2026-10-02 at 200 games a pairing, and re-measured whenever the AI,
 * the roster or the economy changes. Medium's own is 50 by symmetry.
 *
 * Seats alternate, so the first seat's edge cancels. Story duels deal no gear,
 * so neither does this.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as E from "../js/battle-engine.js";
import * as AI from "../js/battle-ai.js";
import { registerRoster } from "../js/battle-pool.js";
import { economyFlags } from "./economy-stats.mjs";

const ARGS = process.argv.slice(2);
const GAMES = Number(ARGS.find((a) => /^\d+$/.test(a)) ?? 60);
const flag = (n) => { const i = ARGS.indexOf(`--${n}`); return i >= 0 ? ARGS[i + 1] : null; };
const ECON = economyFlags(ARGS);
const ONLY = flag("only")?.split(",") ?? null;
const JSON_OUT = flag("json");

/** Each tier's win rate against Medium, pool deck v pool deck (npm run arena, 200 games). */
const EXPECTED = {
  baseline: { easy: 44.9, medium: 50, hard: 74.0, ultra: 71.0 },
  "economy=flat2": { easy: 44.9, medium: 50, hard: 74.0, ultra: 71.0 },
  "economy=ramp-short": { easy: 44.5, medium: 50, hard: 65.0, ultra: 62.5 },
};
const expected = EXPECTED[ECON.label];
if (!expected) throw new Error(`no reference rates for ${ECON.label}; measure them with npm run arena first`);

const read = (p) => JSON.parse(readFileSync(fileURLToPath(new URL(p, import.meta.url)), "utf8"));
const pool = registerRoster(read("../data/daglings.json"));
const campaign = read("../data/campaign.json");
const starters = read("../data/starters.json").starters;

/** One game; the duelist sits in `seat`. Returns 1 for a duelist win, 0 a loss, 0.5 a draw. */
function game(duelist, oppDeck, seed, seat) {
  const decks = seat === 1 ? [oppDeck, duelist.deck.cards] : [duelist.deck.cards, oppDeck];
  let s = E.newGame({ seed, names: ["A", "B"], decks, rules: ECON.rules });
  let guard = 0;
  while (!s.over && guard++ < 20000) {
    const p = s.discardDue != null ? s.discardDue : s.active;
    const r = E.dispatch(s, AI.next(s, p, { tier: p === seat ? duelist.tier : "medium" }));
    s = r.error ? E.dispatch(s, { type: "endTurn", player: s.active }).state : r.state;
  }
  return s.draw ? 0.5 : s.winner === seat ? 1 : 0;
}

const rows = [];
for (const d of campaign.duelists) {
  if (ONLY && !ONLY.includes(d.id)) continue;
  const opps = [
    { id: "pool", deck: (seed) => pool.deckFor(seed ^ 0x9e3779b9) },
    ...starters.map((st) => ({ id: st.id, deck: () => st.cards })),
  ];
  const per = {};
  let total = 0;
  for (const o of opps) {
    let w = 0;
    for (let g = 0; g < GAMES; g++) {
      const seed = 700001 + d.order * 7919 + g * 31;
      w += game(d, o.deck(seed), seed, g % 2);
    }
    per[o.id] = +(100 * w / GAMES).toFixed(1);
    total += w;
  }
  const all = +(100 * total / (GAMES * opps.length)).toFixed(1);
  const off = +(all - expected[d.tier]).toFixed(1);
  rows.push({ rung: d.order, duelist: d.id, tier: d.tier, expected: expected[d.tier], ...per, all, off, flag: Math.abs(off) > 10 ? "OFF" : "" });
  console.error(`  ${d.id} done`);
}

console.log(`campaign-arena: ${ECON.label}, ${GAMES} games per pairing (x4 opponents), duelist at its own tier v Medium`);
console.table(rows);
const flagged = rows.filter((r) => r.flag);
console.log(flagged.length ? `more than 10 points off its tier: ${flagged.map((r) => `${r.duelist} (${r.off > 0 ? "+" : ""}${r.off})`).join(", ")}` : "every rung within 10 points of its tier");
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify({ label: ECON.label, games: GAMES, expected, rows }, null, 2));
