/**
 * DAGLINGS — the searching tiers of the opponent AI.
 *
 * Hard is a one-ply search: enumerate every legal action, play each one out on
 * a clone, score the result, take the best. Ultra plans the whole turn with a
 * beam over action sequences and then asks what the rival's best reply would
 * do to that plan.
 *
 * EVERYTHING HERE RUNS ON A REDACTED STATE. js/ai-view.js replaces every card
 * the AI cannot see with one identical prior before any of this starts, so a
 * simulated attack into a face-down card resolves against the MODEL and never
 * against the truth. That is what makes a search legal in a hidden-information
 * game; see the long note in that file.
 *
 * DETERMINISM IS A HARD REQUIREMENT, not a nicety — the whole engine has to
 * stay replayable from (seed, actions) for the server later. So there is no
 * Math.random anywhere below, every enumeration is in a fixed order, and every
 * tie is broken by a stable key rather than by whichever candidate the engine
 * happened to produce first.
 */

import * as E from "./battle-engine.js";

/* ======================================================================
   Scoring
   ====================================================================== */

/** A card on the board is worth more facing the way it is useful. */
const MODE_WEIGHT = { attack: 1.0, defense: 0.85 };

/**
 * How good is this state for `p`?
 *
 * The terms, in the order they matter:
 *
 *   LIFE DIFFERENCE dominates, because it is the win condition. A won game is
 *   worth more than any board, and a lost one less than any board, so those
 *   are clamped to the ends rather than left to fall out of the arithmetic.
 *
 *   BOARD VALUE is the sum of level x a mode weight. Level rather than atk/def
 *   because level is what the card cost and what it will still be worth next
 *   turn; the mode weight is slightly under 1 for defence because a wall wins
 *   nothing on its own.
 *
 *   HAND and BANK are options not yet taken. Both are worth real but small
 *   amounts — enough that the AI will not dump a card for nothing, not enough
 *   that it hoards.
 *
 *   EXPOSURE is the penalty the brief asks for: an attack-mode card of mine
 *   that something on the VISIBLE rival board can kill next turn. Visible is
 *   the operative word — a face-down rival card is the prior, and the prior
 *   threatens whatever the prior threatens, no more.
 */
export function score(s, p) {
  if (s.winner === p) return 1e6;
  if (s.winner === 1 - p) return -1e6;

  const me = s.players[p];
  const opp = s.players[1 - p];
  const C = (id) => s.cards[id];

  const life = (me.life - opp.life) * 3;

  const boardOf = (pl) =>
    pl.board.reduce((n, id) => {
      const c = C(id);
      return n + c.level * (MODE_WEIGHT[c.mode] ?? 1);
    }, 0);
  const board = (boardOf(me) - boardOf(opp)) * 2.2;

  const hand = (me.hand.length - opp.hand.length) * 0.8;
  const bank = (me.bank - opp.bank) * 0.5;

  /* What can the rival kill on my next turn, if I leave it in attack mode?
     Only cards they could actually swing with — a defending card of theirs is
     not a threat until it turns, which costs them a turn. */
  const threats = opp.board
    .map(C)
    .filter((c) => c.mode === "attack")
    .map((c) => E.effAtk(c));
  const biggest = threats.length ? Math.max(...threats) : 0;
  let exposure = 0;
  for (const id of me.board) {
    const c = C(id);
    if (c.mode !== "attack") continue;
    // A card whose defence would have survived is a card I chose to expose.
    if (E.effDef(c) > biggest) continue;
    if (biggest > E.effAtk(c)) exposure += c.level * 1.4;
  }

  return life + board + hand + bank - exposure;
}

/* ======================================================================
   Enumeration

   Every legal action available to `p` right now, in a FIXED order. The order
   is part of the contract: ties are broken by first-seen, so a wobble in
   enumeration order is a wobble in play.
   ====================================================================== */

/** Legality, by the engine's own rules — never a second opinion. */
function legal(s, a) {
  switch (a.type) {
    case "play": return !E.checkPlay(s, a);
    case "attack": return !E.checkAttack(s, a);
    case "changeMode": return !E.checkChangeMode(s, a);
    case "flip": return !E.checkFlip(s, a);
    case "discard": return !E.checkDiscard(s, a);
    default: return true;
  }
}

/**
 * @param {object} s  a REDACTED state
 * @param {number} p
 * @returns {object[]} legal actions, deterministically ordered
 */
export function actions(s, p) {
  if (s.over) return [];
  if (s.discardDue === p) {
    return s.players[p].hand
      .map((cardId) => ({ type: "discard", player: p, cardId }))
      .filter((a) => legal(s, a));
  }
  if (s.phase === "draw") return [{ type: "draw", player: p }];

  const out = [];
  const me = s.players[p];
  const C = (id) => s.cards[id];

  // ---- plays ------------------------------------------------------------
  for (const cardId of me.hand) {
    const c = C(cardId);
    const sacs = [null, ...E.evoCandidates(s, p, c)];
    const abilities = [];
    if (c.ability && c.ability.trigger === "play") {
      if (E.needsTarget(c.ability)) {
        for (const t of E.playTargets(s, p, c.ability)) abilities.push({ useAbility: true, target: t });
      } else {
        abilities.push({ useAbility: true, target: null });
      }
    }
    const abilityOpts = [{ useAbility: false, target: null }, ...abilities];

    for (const sacrifice of sacs) {
      for (const mode of ["attack", "defense"]) {
        for (const faceDown of [false, true]) {
          for (const rush of mode === "attack" ? [false, true] : [false]) {
            for (const ab of abilityOpts) {
              /* A face-down card does not fire an on-play ability
                 (CONFIG.faceDownTriggersOnPlay), so that pairing is not a
                 different move, it is the same move with a wasted cost. */
              if (faceDown && ab.useAbility) continue;
              const a = { type: "play", player: p, cardId, mode, faceDown, rush, sacrifice, ...ab };
              if (legal(s, a)) out.push(a);
            }
          }
        }
      }
    }
  }

  // ---- attacks ----------------------------------------------------------
  const ready = me.board.filter((id) => !E.attackReason(s, C(id)));
  const targets = [...s.players[1 - p].board, "player"];
  for (const id of ready) {
    for (const target of targets) {
      const a = { type: "attack", player: p, attackers: [id], target };
      if (legal(s, a)) out.push(a);
    }
  }
  for (let i = 0; i < ready.length; i++) {
    for (let j = i + 1; j < ready.length; j++) {
      for (const target of targets) {
        const a = { type: "attack", player: p, attackers: [ready[i], ready[j]], target };
        if (legal(s, a)) out.push(a);
      }
    }
  }

  // ---- board upkeep -----------------------------------------------------
  for (const cardId of me.board) {
    for (const type of ["changeMode", "flip"]) {
      const a = { type, player: p, cardId };
      if (legal(s, a)) out.push(a);
    }
  }

  out.push({ type: "endTurn", player: p });
  return out;
}

/** A stable string for an action, so ties break the same way every run. */
export function key(a) {
  return [
    a.type,
    a.cardId ?? "",
    (a.attackers ?? []).join("+"),
    a.target ?? "",
    a.mode ?? "",
    a.faceDown ? "fd" : "",
    a.rush ? "rush" : "",
    a.useAbility ? "ab" : "",
    a.sacrifice ?? "",
  ].join("|");
}

/* ======================================================================
   Hard — one ply
   ====================================================================== */

/**
 * Apply an action to a state, or null if the engine refuses it.
 * The engine clones internally, so `s` is never touched.
 */
function step(s, a) {
  const r = E.dispatch(s, a);
  return r.error ? null : r.state;
}

/**
 * The best single action, scored one move deep.
 *
 * ENDING THE TURN IS SCORED LIKE ANY OTHER MOVE and that is the point of doing
 * it this way: the AI stops attacking when stopping scores better than the
 * attack it has left, instead of running down a list of heuristics until one
 * of them says no.
 */
export function hard(s, p) {
  const list = actions(s, p);
  if (!list.length) return { type: "endTurn", player: p };
  if (list.length === 1) return list[0];

  let best = null;
  let bestScore = -Infinity;
  let bestKey = "";
  for (const a of list) {
    const next = step(s, a);
    if (!next) continue;
    const v = score(next, p);
    const k = key(a);
    if (v > bestScore || (v === bestScore && k < bestKey)) {
      best = a;
      bestScore = v;
      bestKey = k;
    }
  }
  return best ?? { type: "endTurn", player: p };
}

/* ======================================================================
   Ultra — plan the turn, then hear the reply
   ====================================================================== */

/** How many of Hard's top candidates get a full turn rolled out for them. */
const BEAM = 6;
/** Ply cap on a rollout. A turn is rarely this long; it is a guard, not a fit. */
const MAX_PLIES = 10;

/**
 * How much of a plan's value is "what the rival does about it".
 *
 * NOT 1, and it is the least load-bearing number here. Measured over 60 games
 * against Medium: 0.6 and 0.35 both won 73.3%, pure reply scoring 71.7%. It
 * sits at 0.6 because `score` already charges an exposure penalty for leaving
 * killable attackers, so weighting the reply at 1 counts the same caution
 * twice — which showed clearly on the earlier beam version, where it produced
 * 45-turn games instead of 32.
 *
 * `npm run arena -- --reply 0.35` re-measures it.
 */
let REPLY_WEIGHT = 0.6;

/** Tuning hook for scripts/ai-arena.mjs. Not used by the site. */
export function setReplyWeight(w) {
  REPLY_WEIGHT = Math.min(1, Math.max(0, Number(w)));
}

/**
 * Every action the rival could take in reply, scored from OUR side.
 *
 * This is one ply for them, not a whole turn — a full reply search doubles the
 * cost for a much smaller correction, and their turn is played from OUR
 * redacted view anyway, so the extra depth would be depth into a model.
 */
function replyValue(s, p, budget) {
  const them = 1 - p;
  if (s.over) return score(s, p);
  if (s.active !== them) return score(s, p);

  // Their draw is forced; take it so the reply is scored from a real turn.
  let base = s;
  if (base.phase === "draw") {
    const drawn = step(base, { type: "draw", player: them });
    if (drawn) base = drawn;
  }
  const list = actions(base, them);
  let worst = Infinity; // worst for us = best for them
  for (const a of list) {
    if (Date.now() > budget) break;
    const next = step(base, a);
    if (!next) continue;
    const v = score(next, p);
    if (v < worst) worst = v;
  }
  return worst === Infinity ? score(base, p) : worst;
}

/**
 * Play the turn out from each candidate first move, then hear the reply.
 *
 * WHY THIS AND NOT A PLAIN BEAM. The first version was a beam over action
 * sequences, pruned each ply by the score of the part-finished turn. It lost
 * to Hard — 57% against Medium where Hard managed 66% — and the reason is
 * structural, not a tuning miss: a turn's good sequences are exactly the ones
 * that DIP before they rise (spend the blocks, then swing with what they
 * bought), and ranking half-finished turns by their current score is a filter
 * that throws those away first. The beam was pruning the plans it existed to
 * find.
 *
 * So the shape changed. Take the candidates Hard would consider, keep the best
 * few, and for each one ROLL THE REST OF THE TURN OUT with Hard's own greedy
 * policy. Now every candidate is judged on a whole finished turn, and the
 * sequence problem disappears because nothing is ever ranked mid-turn.
 *
 * THAT MAKES IT AT LEAST AS GOOD AS HARD BY CONSTRUCTION. The shortlist is
 * ordered by exactly the number Hard maximises, so Hard's own choice is always
 * in it; Ultra only moves off it when a full turn plus the rival's answer says
 * something better. `BEAM` is the width of that shortlist.
 *
 * ONLY THE FIRST ACTION IS RETURNED and the rollout is thrown away. The caller
 * asks again once the engine has applied it, so a plan can never be followed
 * off a cliff after the board moved under it.
 *
 * @param {object} s         redacted state
 * @param {number} p
 * @param {number} budgetMs  wall-clock cap for this decision
 */
export function ultra(s, p, budgetMs = 150) {
  const deadline = Date.now() + budgetMs;
  const first = actions(s, p);
  if (!first.length) return { type: "endTurn", player: p };
  if (first.length === 1) return first[0];

  // Rank the candidates the way Hard would, so the shortlist contains its pick.
  const scored = [];
  for (const a of first) {
    const next = step(s, a);
    if (!next) continue;
    scored.push({ a, next, k: key(a), immediate: score(next, p) });
  }
  if (!scored.length) return { type: "endTurn", player: p };
  scored.sort((x, y) => y.immediate - x.immediate || (x.k < y.k ? -1 : 1));

  let best = null;
  let bestValue = -Infinity;
  let bestKey = "";
  for (const cand of scored.slice(0, BEAM)) {
    const end = rollout(cand.next, p, deadline);
    const own = score(end, p);
    const v =
      Date.now() < deadline
        ? own * (1 - REPLY_WEIGHT) + replyValue(end, p, deadline) * REPLY_WEIGHT
        : own;
    if (v > bestValue || (v === bestValue && cand.k < bestKey)) {
      best = cand.a;
      bestValue = v;
      bestKey = cand.k;
    }
  }
  return best ?? scored[0].a;
}

/**
 * Finish the turn greedily from here, using Hard's policy.
 *
 * Stops at end of turn, at a handover, or at the ply cap — a cap rather than a
 * trust, because a policy that somehow never ends its own turn would otherwise
 * hang the page rather than play badly.
 */
function rollout(s, p, deadline) {
  let cur = s;
  for (let i = 0; i < MAX_PLIES; i++) {
    if (cur.over || cur.active !== p || cur.discardDue === 1 - p) break;
    if (Date.now() > deadline) break;
    const a = hard(cur, p);
    if (a.type === "endTurn") {
      const done = step(cur, a);
      return done ?? cur;
    }
    const next = step(cur, a);
    if (!next) break;
    cur = next;
  }
  // Ran out of plies or clock: end the turn so the reply is asked of a real
  // position rather than of a half-played one.
  return step(cur, { type: "endTurn", player: p }) ?? cur;
}
