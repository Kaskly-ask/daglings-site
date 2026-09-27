/**
 * DAGLINGS — the starter-deck arena.
 *
 *   node scripts/starter-arena.mjs [pairs] [--tiers easy,medium,hard,ultra]
 *        [--opponents starters|campaign|all] [--file data/starters.json]
 *        [--workers 6] [--json out.json] [--offset 0]
 *
 * Plays every starter in data/starters.json against the other starters and
 * (with --opponents campaign|all) against every campaign duelist's deck, at
 * each AI tier, and prints a win-rate matrix with a 95% Wilson interval.
 *
 * HOW A CELL IS PLAYED. Both seats are the SAME tier — the question is which
 * deck wins, so the pilots are identical. Each cell is `pairs` seeds, and every
 * seed is played TWICE with the decks' seats swapped. Player 0 always acts
 * first (js/battle-engine.js newGame), so the swap is what cancels the
 * first-player edge (~54.5%, HANDOFF §6): each deck goes first in exactly half
 * of its games, on the same seeds. `games = 2 × pairs`.
 *
 * A DRAW COUNTS HALF to each side in the reported rate (and in the interval's
 * success count), and the draw count is printed beside it.
 *
 * SEEDS ARE FIXED — `seed = k * 7919 + 101`, the same series ai-arena.mjs uses —
 * so a run is comparable with the one before it and a changed number means a
 * changed deck, not a new deal. `--offset N` starts k at N instead of 0: the
 * lists were tuned on k = 0..99, so a confirming run on k = 1000.. is played on
 * deals the tuning never saw.
 *
 * Ultra's search is capped in evaluated states (js/ai-search.js STATE_BUDGET),
 * never in time, so running this on several worker threads, or on a loaded
 * machine, cannot change a single result.
 *
 * This is a design tool for docs/private/ops/DESIGN_STARTERS.md; nothing on the
 * site imports it.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import * as E from "../js/battle-engine.js";
import * as AI from "../js/battle-ai.js";
import { registerRoster } from "../js/battle-pool.js";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const roster = JSON.parse(readFileSync(here("../data/daglings.json"), "utf8"));
registerRoster(roster);

const TIERS_ALL = ["easy", "medium", "hard", "ultra"];
const seedOf = (k) => k * 7919 + 101;

/** One game. `decks[0]` sits in seat 0 and acts first. Returns 0, 1 or null. */
function play(decks, tier, seed) {
  let s = E.newGame({ seed, names: ["A", "B"], decks });
  let guard = 0;
  while (!s.over && guard++ < 20000) {
    const p = s.discardDue != null ? s.discardDue : s.active;
    const r = E.dispatch(s, AI.next(s, p, { tier }));
    if (r.error) throw new Error(`illegal action proposed by ${tier}: ${r.error}`);
    s = r.state;
  }
  return { winner: s.draw || !s.over ? null : s.winner, turns: s.turn };
}

/** One cell: deck `a` against deck `b` at `tier`, over seeds [from, to). */
function runCell({ a, b, tier, from, to }) {
  let w = 0, l = 0, d = 0, firstWins = 0, turns = 0;
  for (let k = from; k < to; k++) {
    const seed = seedOf(k);
    for (const aSeat of [0, 1]) {
      const decks = aSeat === 0 ? [a, b] : [b, a];
      const r = play(decks, tier, seed);
      turns += r.turns;
      if (r.winner == null) d++;
      else {
        if (r.winner === 0) firstWins++;
        if (r.winner === aSeat) w++;
        else l++;
      }
    }
  }
  return { w, l, d, firstWins, turns };
}

if (!isMainThread) {
  parentPort.on("message", (job) => {
    parentPort.postMessage({ id: job.id, ...runCell(job) });
  });
} else {
  await main();
}

/** Wilson score interval, 95%. */
export function wilson(successes, n) {
  if (!n) return [0, 1];
  const z = 1.96;
  const p = successes / n;
  const den = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / den;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den;
  return [centre - half, centre + half];
}

async function main() {
  const args = process.argv.slice(2);
  const flag = (name, fallback) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
  };
  const num = args.find((x) => /^\d+$/.test(x));
  const PAIRS = num ? Number(num) : 100;
  const TIERS = flag("tiers", TIERS_ALL.join(",")).split(",").filter(Boolean);
  const OPP = flag("opponents", "starters");
  const FILE = flag("file", here("../data/starters.json"));
  const WORKERS = Number(flag("workers", "6"));
  const OUT = flag("json", null);
  const CHUNK = Number(flag("chunk", "25"));
  const OFFSET = Number(flag("offset", "0"));

  const starters = JSON.parse(readFileSync(FILE, "utf8")).starters;
  const campaign = JSON.parse(readFileSync(here("../data/campaign.json"), "utf8")).duelists;

  const opponents = [];
  if (OPP === "starters" || OPP === "all") {
    for (const s of starters) opponents.push({ id: s.id, cards: s.cards, kind: "starter" });
  }
  if (OPP === "campaign" || OPP === "all") {
    for (const d of campaign) opponents.push({ id: d.id, cards: d.deck.cards, kind: "campaign" });
  }

  /* Starter vs starter is played once per unordered pair; the other side of
     the matrix is its complement. */
  const cells = [];
  for (const tier of TIERS) {
    starters.forEach((s, i) => {
      for (const o of opponents) {
        if (o.kind === "starter") {
          const j = starters.findIndex((x) => x.id === o.id);
          if (j <= i) continue;
        }
        cells.push({ key: `${tier}|${s.id}|${o.id}`, tier, a: s.id, b: o.id, aCards: s.cards, bCards: o.cards });
      }
    });
  }

  const jobs = [];
  for (const c of cells) {
    for (let from = 0; from < PAIRS; from += CHUNK) {
      jobs.push({ id: jobs.length, key: c.key, a: c.aCards, b: c.bCards, tier: c.tier, from: OFFSET + from, to: OFFSET + Math.min(PAIRS, from + CHUNK) });
    }
  }
  /* Ultra first: its jobs are the long ones, so starting them first keeps the
     tail of the run from being one worker grinding alone. */
  const cost = { ultra: 3, hard: 2, medium: 1, easy: 1 };
  const queue = [...jobs].sort((x, y) => cost[y.tier] - cost[x.tier]);

  const acc = new Map(cells.map((c) => [c.key, { ...c, w: 0, l: 0, d: 0, firstWins: 0, turns: 0 }]));
  const t0 = Date.now();
  let done = 0;
  await new Promise((resolve, reject) => {
    let live = 0;
    const n = Math.min(WORKERS, queue.length);
    if (!n) return resolve();
    for (let i = 0; i < n; i++) {
      const wk = new Worker(fileURLToPath(import.meta.url));
      live++;
      const feed = () => {
        const job = queue.shift();
        if (!job) { wk.terminate(); if (--live === 0) resolve(); return; }
        wk.postMessage(job);
      };
      wk.on("message", (r) => {
        const job = jobs[r.id];
        const a = acc.get(job.key);
        a.w += r.w; a.l += r.l; a.d += r.d; a.firstWins += r.firstWins; a.turns += r.turns;
        done++;
        if (done % 20 === 0) process.stderr.write(`  ${done}/${jobs.length} jobs, ${((Date.now() - t0) / 1000).toFixed(0)}s\n`);
        feed();
      });
      wk.on("error", reject);
      feed();
    }
  });

  const games = 2 * PAIRS;
  const results = [];
  for (const c of acc.values()) {
    const score = c.w + c.d / 2;
    const [lo, hi] = wilson(score, games);
    results.push({
      tier: c.tier, a: c.a, b: c.b, games, w: c.w, l: c.l, d: c.d,
      rate: score / games, lo, hi,
      firstRate: c.firstWins / Math.max(1, games - c.d),
      avgTurns: c.turns / games,
    });
  }

  const pct = (x) => (100 * x).toFixed(1);
  console.log(`starter-arena: ${PAIRS} seed pairs per cell (k = ${OFFSET}..${OFFSET + PAIRS - 1}) = ${games} games, seats swapped on every seed; ` +
    `${((Date.now() - t0) / 1000).toFixed(0)}s\n`);
  for (const tier of TIERS) {
    console.log(`== ${tier} ==`);
    for (const r of results.filter((x) => x.tier === tier)) {
      console.log(
        `  ${r.a.padEnd(16)} vs ${r.b.padEnd(16)} ${pct(r.rate).padStart(5)}%  ` +
          `[${pct(r.lo)}–${pct(r.hi)}]  ${r.w}W ${r.l}L ${r.d}D  first-seat ${pct(r.firstRate)}%  ${r.avgTurns.toFixed(1)} turns`
      );
    }
  }
  if (OUT) writeFileSync(OUT, JSON.stringify({ pairs: PAIRS, offset: OFFSET, games, results }, null, 1));
}
