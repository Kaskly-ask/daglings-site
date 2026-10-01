/**
 * DAGLINGS — the block-economy experiment's shared CLI flags and statistics,
 * for scripts/battle-sim.mjs and scripts/ai-arena.mjs.
 *
 * FLAGS (every one defaults to today's game; with none given, the sim and the
 * arena play exactly the games they always did):
 *
 *   --blocks N          N blocks a turn instead of 2           (candidate a)
 *   --ramp 2,2,3,3,4    income by own turn, last entry holds   (candidate b)
 *   --evolve-div D      evolution costs ceil(level / D); 2 today (candidate c)
 *   --banking           every AI seat saves for deeper plays   (candidate d)
 *   --economy NAME      a named preset (ECONOMIES below): flat2 | ramp-short |
 *                       ramp-4x3. `--ramp` given too overrides the preset's ramp.
 *
 * The first three are RULES and go to newGame as `rules`, so they are carried
 * in the game's state and in its match log. Banking is AI behaviour and goes
 * to `AI.next` as an option, which the match log records beside the tier.
 *
 * STATISTICS: the level of every card PLAYED (accepted play actions only;
 * evolutions counted too, at the evolved card's level), game length in game
 * turns (both seats' turns counted, as `s.turn` does), and who won.
 */

import { TurnTimer } from "./lib/turn-time.mjs";

/**
 * The named economies (round 2). `flat2` is today's game and carries no rules
 * at all, so `--economy flat2` plays exactly the default games. A ramp is
 * income on a player's 1st, 2nd, ... OWN turn with the last entry holding
 * (js/battle-engine.js incomeAt), so ramp-4x3 is 2x4, 3x4, then 4 for ever.
 */
export const ECONOMIES = {
  "flat2": null,
  "ramp-short": { blockRamp: [2, 2, 3, 3, 4] },
  "ramp-4x3": { blockRamp: [2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4] },
};

export function economyFlags(args) {
  const val = (name) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 && args[i + 1] != null && !args[i + 1].startsWith("--") ? args[i + 1] : null;
  };
  const preset = val("economy");
  if (preset != null && !(preset in ECONOMIES)) throw new Error(`unknown --economy ${preset}; one of ${Object.keys(ECONOMIES).join(", ")}`);
  const rules = { ...(preset ? ECONOMIES[preset] ?? {} : {}) };
  const blocks = val("blocks");
  if (blocks != null) rules.blocksPerTurn = Number(blocks);
  const ramp = val("ramp");
  if (ramp != null) rules.blockRamp = ramp.split(",").map(Number);
  const div = val("evolve-div");
  if (div != null) rules.evolveDivisor = Number(div);
  const banking = args.includes("--banking");
  const label = [
    preset != null ? `economy=${preset}` : null,
    blocks != null ? `blocks=${blocks}` : null,
    ramp != null ? `ramp=${ramp}` : null,
    div != null ? `evolve-div=${div}` : null,
    banking ? "banking" : null,
  ].filter(Boolean).join(" ") || "baseline";
  return { rules: Object.keys(rules).length ? rules : undefined, banking, label };
}

const pct = (xs, q) => (xs.length ? xs[Math.min(xs.length - 1, Math.floor(xs.length * q))] : null);

export class EconomyStats {
  constructor() {
    this.timer = new TurnTimer(); // wall-clock minutes, human-vs-AI (scripts/lib/turn-time.mjs)
    this.deckOuts = 0;     // games that ended in a draw: under deckOut 'skip' that is a deck-out stalemate
    this.emptied = 0;      // games in which some player tried to draw from an empty deck
    this.levels = [];      // every played card's level
    this.evolved = 0;      // plays that were evolutions
    this.turns = [];       // game length per game
    this.deep = 0;         // games in which a level 10+ card was played at all
    this.wins = [0, 0, 0]; // first, second, draw
    this._deepThisGame = false;
  }
  /** Which seat the human sits in for the time model (default 0, as on the page). */
  onGameStart(humanSeat = 0) { this.timer.start(humanSeat); }
  /**
   * Call with the state BEFORE an accepted action and the action; `r` is the
   * dispatch result (for its hits) and `thinkMs` the AI's time on the decision.
   */
  onAction(s, a, r = null, thinkMs = 0) {
    const player = a.player;
    this.timer.on(a, r ? r.hits : [], player, thinkMs);
    if (a.type === "draw" && !s.players[player].deck.length) this._emptied = true;
    if (a.type !== "play") return;
    const lv = s.cards[a.cardId].level;
    this.levels.push(lv);
    if (a.sacrifice) this.evolved++;
    if (lv >= 10) this._deepThisGame = true;
  }
  onGameEnd(s) {
    this.timer.end();
    if (s.draw) this.deckOuts++;
    if (this._emptied) this.emptied++;
    this._emptied = false;
    this.turns.push(s.turn);
    this.wins[s.draw ? 2 : s.winner]++;
    if (this._deepThisGame) this.deep++;
    this._deepThisGame = false;
  }
  summary() {
    const L = this.levels.slice().sort((a, b) => a - b);
    const T = this.turns.slice().sort((a, b) => a - b);
    const games = T.length;
    const decided = this.wins[0] + this.wins[1];
    return {
      games,
      plays: L.length,
      "median lv": pct(L, 0.5),
      "p90 lv": pct(L, 0.9),
      "mean lv": L.length ? +(L.reduce((a, b) => a + b, 0) / L.length).toFixed(2) : null,
      "10+ plays %": L.length ? +((100 * L.filter((x) => x >= 10).length) / L.length).toFixed(2) : null,
      "games w/ 10+ %": games ? +((100 * this.deep) / games).toFixed(1) : null,
      "evolutions": this.evolved,
      "mean turns": games ? +(T.reduce((a, b) => a + b, 0) / games).toFixed(1) : null,
      "median turns": pct(T, 0.5),
      "p90 turns": pct(T, 0.9),
      "first win %": decided ? +((100 * this.wins[0]) / decided).toFixed(1) : null,
      draws: this.wins[2],
      "deck-out %": games ? +((100 * this.deckOuts) / games).toFixed(1) : null,
      "deck emptied %": games ? +((100 * this.emptied) / games).toFixed(1) : null,
      ...this.timer.summary(),
    };
  }
}
