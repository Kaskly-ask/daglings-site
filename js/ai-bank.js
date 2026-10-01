/**
 * DAGLINGS — the AI's banking plan (RULES "Open decisions", candidate d).
 *
 * OFF BY DEFAULT. `next(s, p, { banking: true })` turns it on; with it off no
 * tier calls anything in this file and every decision is exactly what it was.
 *
 * THE QUESTION IT ANSWERS: is there a card in my hand, too wide to afford now,
 * that I could afford within HORIZON of my own turns if I stopped spending —
 * and is it enough better than anything I can play today to be worth the
 * wait? If so, it returns a RESERVE: the blocks I must still hold after any
 * play this turn so that the saving is not undone. A cheap play that leaves
 * the reserve standing is still allowed; only a play that would DELAY the
 * target is refused. The target card itself is always allowed.
 *
 * It is a constraint on the tiers, not a tier. Each tier still chooses its own
 * move; the plan only removes the plays that would spend the savings.
 *
 * THE RULES THIS FILE KEEPS, the same three every AI file keeps:
 *
 *   - IT READS ONLY WHAT ITS PLAYER CAN SEE. It is handed the REDACTED view
 *     (js/ai-view.js) and reads: my own hand, bank, board and life; the game's
 *     income schedule (public rules); the rival's life, board size and the
 *     modes of their board cards (all public). It never reads a card of theirs
 *     beyond what the board draws.
 *   - NO Math.random, NO clock. A pure function of the view.
 *   - CAPPED IN WORK. One pass over my hand (at most maxHand + 1 cards) times
 *     HORIZON income steps. There is no search in it, so there is nothing for
 *     a budget to cut; the bound is structural.
 */

import * as E from "./battle-engine.js";

/** How many of my own turns ahead a target may be. */
export const HORIZON = 2;
/** The target must be at least this many levels above the best play available now. */
export const GAIN = 3;
/** At or below this life, a body now beats a big card later. */
export const LOW_LIFE = 15;

/**
 * The cheapest way to put `c` on the board right now: evolved, if the form
 * before it is on my board, else at its level. Mirrors the heuristic's own
 * `baseCost`, and reads only my cards.
 */
function costNow(s, p, c) {
  return E.evoCandidates(s, p, c).length ? E.evolveCost(s, c.level) : c.level;
}

/**
 * @param {object} s  a REDACTED state (the caller redacts)
 * @param {number} p
 * @returns {null | { target: string, reserve: number, cost: number, turns: number }}
 */
export function bankPlan(s, p) {
  if (s.over || s.phase !== "main" || s.discardDue != null || s.active !== p) return null;
  const me = s.players[p];
  const opp = s.players[1 - p];

  // Pressure: saving up is a luxury. Low on life, or nothing on my board to
  // stand in front of a rival board — spend.
  if (me.life <= LOW_LIFE) return null;
  if (!me.board.length && opp.board.length) return null;

  const hand = me.hand.map((id) => s.cards[id]);
  if (!hand.length) return null;

  const now = ownIncomes(s);
  const bestNow = Math.max(0, ...hand.filter((c) => costNow(s, p, c) <= me.bank).map((c) => c.level));
  const slotFree = me.board.length < E.CONFIG.maxBoard;

  let pick = null;
  for (const c of hand) {
    const cost = costNow(s, p, c);
    if (cost <= me.bank) continue;                         // affordable now: not a saving
    if (c.level < bestNow + GAIN) continue;                // not worth the wait
    if (!slotFree && !E.evoCandidates(s, p, c).length) continue; // nowhere to put it
    let reach = me.bank;
    let turns = 0;
    while (turns < HORIZON && reach < cost) reach += now[turns++];
    if (reach < cost) continue;                            // beyond the horizon
    // Keep enough now that, with the income still to come, it lands on time.
    const incoming = now.slice(0, turns).reduce((a, n) => a + n, 0);
    const reserve = Math.max(0, cost - incoming);
    const better =
      !pick ||
      c.level > pick.level ||
      (c.level === pick.level && (cost < pick.cost || (cost === pick.cost && c.id < pick.target)));
    if (better) pick = { target: c.id, level: c.level, cost, turns, reserve };
  }
  if (!pick) return null;
  return { target: pick.target, reserve: pick.reserve, cost: pick.cost, turns: pick.turns };
}

/** My next HORIZON turns' income, from the game's own schedule. */
function ownIncomes(s) {
  const n = E.ownTurn(s.turn);
  const out = [];
  for (let k = 1; k <= HORIZON; k++) out.push(E.incomeAt(s, n + k));
  return out;
}

/**
 * Does `a` keep the plan? Non-plays always do; the target always does; any
 * other play must leave at least `reserve` in the bank. Once the target has
 * left the hand the plan is spent and everything is allowed.
 */
export function keeps(plan, s, a) {
  if (!plan || a.type !== "play") return true;
  if (a.cardId === plan.target) return true;
  const t = s.cards[plan.target];
  if (!t || t.zone !== "hand") return true;
  const c = s.cards[a.cardId];
  return s.players[a.player].bank - E.playCost(c, a, s) >= plan.reserve;
}
