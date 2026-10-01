/**
 * DAGLINGS — the battle page's turn-time model: wall-clock minutes for a
 * HUMAN-vs-AI duel, estimated from the game's action list.
 *
 *   node scripts/lib/turn-time.mjs      prints every constant and where it came from
 *
 * WHAT IS MODELLED. The page's real pacing, which is serial: nothing on
 * battle.html overlaps a human decision with an AI one, so a game's length is
 * the sum of what each accepted action holds the page for.
 *
 *   human action   DECISION_S[type] (the one assumption; see below)
 *                  + the play sheet's open animation on a play
 *                  + the hit hold if the action produced hits
 *   AI action      AI_DELAY (the page waits this before asking the AI)
 *                  + the AI's own think time, MEASURED per decision in the run
 *                  + the hit hold if the action produced hits
 *
 * "The hit hold" is `finish()` in js/battle-page.js: an action with hits sets
 * `busy` and defers the re-render (and therefore the next AI move and every
 * human tap) by 900ms, or 1250ms if something died. Everything else the page
 * animates — the lunge, the splat, the shake, the die flight, the message
 * fade, a defense rotation — runs INSIDE that hold or alongside a decision the
 * player is making anyway, so it adds nothing to the clock and is listed in
 * `NON_BLOCKING` only so the report can say it was looked at.
 *
 * REDUCED MOTION IS ASSUMED OFF (real players). With it on the page skips the
 * hit hold entirely (`if (!hits.length || reduced) return apply()`), and CSS
 * turns every animation off; `reducedMotion: true` models that.
 *
 * EVERY PAGE NUMBER IS READ FROM THE SOURCE at import, with its file:line, so
 * this model cannot drift from the page: change AI_DELAY and the next run
 * uses the new one. A pattern that stops matching throws rather than falling
 * back to a remembered number.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/* ---------------------------------------------------------------------------
   THE ASSUMPTION — the only number here not read from the code.

   Seconds a human spends on one action of each kind, tap to tap. The OWNER'S
   VALUE is 6 s for every action (2026-09-28), to be replaced with numbers
   measured from real duels. The keys are separate so a measured draw or
   end-turn can differ from a measured play without touching the model, but
   they are all 6 by default: there is no code-grounded reason to split them
   (the page asks for one tap to draw and one to end the turn, and several for
   a play or an attack, but how long a person looks before tapping is not in
   the code).
   --------------------------------------------------------------------------- */
export const DECISION_S = {
  draw: 6,        // tap the deck at the start of the turn
  play: 6,        // tap a hand card, read the play sheet, pick a mode (and a target)
  attack: 6,      // select an attacker (and a partner), choose a target
  changeMode: 6,  // tap a board card, Defense/Attack
  flip: 6,        // tap a board card, Flip
  discard: 6,     // over 7: pick a card, confirm
  endTurn: 6,     // End turn
};

/** Model switches. `aiThinkScale` multiplies the measured think time (e.g. 4 for a mid phone). */
export const OPTIONS = { reducedMotion: false, aiThinkScale: 1 };

/* ---------------------------------------------------------------------------
   The page's numbers, parsed.
   --------------------------------------------------------------------------- */
const root = new URL("../../", import.meta.url);
const src = (rel) => readFileSync(fileURLToPath(new URL(rel, root)), "utf8");
const lineOf = (text, index) => text.slice(0, index).split("\n").length;

function grab(rel, re, name) {
  const text = src(rel);
  const m = new RegExp(re.source, re.flags.includes("d") ? re.flags : re.flags + "d").exec(text);
  if (!m) throw new Error(`turn-time: ${name} not found in ${rel} — the page changed; update the pattern, do not retype the number`);
  // The line of the NUMBER (the first capture), not of the rule it sits in.
  const at = m.indices && m.indices[1] ? m.indices[1][0] : m.index;
  return { m, where: `${rel}:${lineOf(text, at)}` };
}
const sec = (v, unit) => (unit === "ms" ? Number(v) / 1000 : Number(v));

/** Every constant the model uses, with its source. */
export const SOURCES = [];
function constant(name, seconds, where, note, blocking = true) {
  SOURCES.push({ name, seconds, where, note, blocking });
  return seconds;
}

const page = "js/battle-page.js";
const bcss = "css/battle.css";

const aiDelay = grab(page, /const AI_DELAY = (\d+);/, "AI_DELAY");
const aiUse = grab(page, /\}, AI_DELAY\);/, "AI_DELAY use");
export const AI_DELAY_S = constant("AI_DELAY", sec(aiDelay.m[1], "ms"), aiDelay.where,
  `wait before every AI decision, draw and endTurn included (scheduleAI, ${aiUse.where})`);

const hold = grab(page, /setTimeout\(apply, hits\.some\(\(h\) => h\.killed\) \? (\d+) : (\d+)\)/, "hit hold");
export const KILL_HOLD_S = constant("hit hold, a card died", sec(hold.m[1], "ms"), hold.where,
  "finish(): busy, re-render deferred; any action whose dispatch returned a killed hit");
export const HIT_HOLD_S = constant("hit hold, no kill", sec(hold.m[2], "ms"), hold.where,
  "finish(): same, for hits with no kill (life damage, a survived attack)");
const skip = grab(page, /if \(!hits\.length \|\| reduced\) return apply\(\);/, "reduced-motion skip");
SOURCES.push({ name: "reduced motion skips the hold", seconds: 0, where: skip.where, note: "assumed OFF (real players)", blocking: false });

const sheetIn = grab(bcss, /\.dg-sheet-back \{[^}]*?animation: dg-in ([\d.]+)(m?s)/s, "sheet open");
export const SHEET_IN_S = constant("play sheet opens", sec(sheetIn.m[1], sheetIn.m[2]), sheetIn.where,
  ".dg-sheet-back dg-in, once per human play (the sheet renders on tapping a hand card)");
const sheetOut = grab(page, /case "(close-sheet)":/, "close-sheet");
SOURCES.push({ name: "play sheet closes", seconds: 0, where: `${sheetOut.where} (and act() → resetSel(); render())`,
  note: "no exit transition: the sheet is removed by the re-render", blocking: false });

/* Non-blocking: read and cited so the report can show they were considered. */
const nb = [
  [bcss, /\.dc-card\.is-lunge \{ animation: dg-lunge ([\d.]+)(m?s)/, "attack lunge", "runs inside the hit hold"],
  [bcss, /animation: dg-splat ([\d.]+)(m?s)/, "hitsplat", "shown 160ms into the hold, inside it"],
  [bcss, /\.dc-card\.is-hit \{ animation: dg-shake ([\d.]+)(m?s)/, "hit shake", "inside the hold"],
  [bcss, /\.dg-cell\.is-dead \{ animation: dg-die ([\d.]+)(m?s) ease-in ([\d.]+)(m?s)/, "kill flight (+delay)", "0.3s delay + 0.65s = 0.95s, inside the 1.25s kill hold"],
  [bcss, /\.dg-msg\.is-new \{ animation: dg-in ([\d.]+)(m?s)/, "message fade-in", "overlaps the next decision"],
  [bcss, /\.dg-slot \{[^}]*?transition: transform ([\d.]+)(m?s)/s, "defense rotation", "overlaps the next decision"],
  [page, /setTimeout\(\(\) => showSplats\(hits\), (\d+)\)/, "splat start offset", "inside the hold", "ms"],
];
for (const [rel, re, name, note, unit] of nb) {
  const { m, where } = grab(rel, re, name);
  const s = unit === "ms" ? sec(m[1], "ms") : sec(m[1], m[2]) + (m[3] ? sec(m[3], m[4]) : 0);
  SOURCES.push({ name, seconds: s, where, note, blocking: false });
}
const flip = grab("css/card.css", /\.dc-card--flippable \.dc-card__flip \{\s*transition: transform (\d+)ms/, "card flip");
SOURCES.push({ name: "card flip (flippable)", seconds: sec(flip.m[1], "ms"), where: flip.where,
  note: "not used on the battle board (only home.js / open.js add --flippable)", blocking: false });

/* ---------------------------------------------------------------------------
   The model.
   --------------------------------------------------------------------------- */

/** Seconds the page is held AFTER an action by its hits. */
export function holdFor(hits, opts = OPTIONS) {
  if (!hits || !hits.length || opts.reducedMotion) return 0;
  return hits.some((h) => h.killed) ? KILL_HOLD_S : HIT_HOLD_S;
}

/**
 * Seconds one accepted action costs.
 * @param {object} a       the action
 * @param {object[]} hits  dispatch's `hits`
 * @param {boolean} human  was it the human seat's action
 * @param {number} thinkMs the AI's measured think time for this decision (AI actions)
 */
export function actionSeconds(a, hits, human, thinkMs = 0, decision = DECISION_S, opts = OPTIONS) {
  const h = holdFor(hits, opts);
  if (human) {
    const d = decision[a.type] ?? decision.play;
    const sheet = a.type === "play" && !opts.reducedMotion ? SHEET_IN_S : 0;
    return { human: d, sheet, hold: h, pacing: 0, think: 0 };
  }
  return { human: 0, sheet: 0, hold: h, pacing: AI_DELAY_S, think: (thinkMs * opts.aiThinkScale) / 1000 };
}

/** Accumulates one game at a time; `humanSeat` is the seat the person sits in. */
export class TurnTimer {
  constructor(decision = DECISION_S, opts = OPTIONS) {
    this.decision = decision;
    this.opts = opts;
    this.games = [];     // total seconds per game
    this.parts = { human: 0, sheet: 0, hold: 0, pacing: 0, think: 0 };
    this.humanActions = 0;
    this._cur = null;
  }
  start(humanSeat = 0) { this._cur = { humanSeat, t: 0 }; }
  /** a: the action, hits: dispatch's hits, player: who acted, thinkMs: AI decision time. */
  on(a, hits, player, thinkMs = 0) {
    if (!this._cur) this.start(0);
    const human = player === this._cur.humanSeat;
    const x = actionSeconds(a, hits, human, thinkMs, this.decision, this.opts);
    for (const k in x) { this.parts[k] += x[k]; this._cur.t += x[k]; }
    if (human) this.humanActions++;
  }
  end() { if (this._cur) this.games.push(this._cur.t); this._cur = null; }
  summary() {
    const g = this.games.slice().sort((a, b) => a - b);
    const n = g.length;
    const q = (p) => (n ? g[Math.min(n - 1, Math.floor(n * p))] / 60 : null);
    const per = (x) => +(x / n / 60).toFixed(2);
    return {
      "mean min": n ? +(g.reduce((a, b) => a + b, 0) / n / 60).toFixed(2) : null,
      "median min": n ? +q(0.5).toFixed(2) : null,
      "p90 min": n ? +q(0.9).toFixed(2) : null,
      "human actions / game": n ? +(this.humanActions / n).toFixed(1) : null,
      // Where the minutes go, per game on average.
      "min: human decisions": per(this.parts.human),
      "min: sheets": per(this.parts.sheet),
      "min: hit holds": per(this.parts.hold),
      "min: AI pacing": per(this.parts.pacing),
      "min: AI think": per(this.parts.think),
    };
  }
}

/* `node scripts/lib/turn-time.mjs` — the constants table. */
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  console.log("Decision constants (s):", DECISION_S, "options:", OPTIONS);
  console.table(SOURCES.map((x) => ({ constant: x.name, seconds: x.seconds, blocking: x.blocking, source: x.where, note: x.note })));
}
