/**
 * DAGLINGS — the searching tiers of the opponent AI.
 *
 * Hard is a one-ply search: enumerate every legal action, play each one out on
 * a clone, score the result, take the best. Ultra takes Hard's best few first
 * moves, rolls each one out to the end of the turn with Hard's own policy, and
 * then asks what the rival's best reply would do to that finished turn.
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
 *
 * AND THE SEARCH IS CAPPED IN WORK, NOT IN TIME. Ultra used to stop at a
 * 150ms wall clock, which is the ordinary way to bound a search and is wrong
 * for this one. A clock makes the AI's move a function of the machine: the
 * same state and the same seed on a slower phone searches less and can choose
 * differently, so a match logged on one device would not replay on the server
 * that has to validate it. The budget below is a COUNT OF EVALUATED STATES —
 * the same number everywhere, so the same position always produces the same
 * move, and "how long does that take" becomes a property of the device rather
 * than of the game. Sized in STATE_BUDGET's note.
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

  const base = life + board + hand + bank - exposure;
  // Absent unless the game was dealt with traps: a trap-less score is the old score, exactly.
  return s.trapCards ? base + trapTerm(s, p) : base;
}

/* ======================================================================
   Traps — what Hard and Ultra know about them, and what they do not

   THEY NEVER KNOW WHICH TRAP AN OPPOSING SLOT HOLDS. js/ai-view.js has turned
   every hidden trap into `trap: null` before any of this runs, and in the
   engine a null trap never fires — so a simulated attack sails through an
   opposing trap as if it were not there. Left alone, that would make the search
   blind to traps rather than merely ignorant of them.

   So two terms put back what IS public:

   - A SET TRAP IS WORTH SOMETHING to whoever set it (`TRAP_WORTH` per trap, both
     sides). That is what makes Hard spend a spare block on one of its own, and
     what makes an opposing trap count against a position.
   - AN ACTION INTO SET TRAPS CARRIES A RISK: the chance that at least one of
     the k face-down traps answers that action's trigger, times what a trap of
     that kind typically costs. The chance is counted from the opponent's trap
     pile as a player could count it — the starter set is public, and so is
     every trap they have already sprung — and from k, the number of set slots,
     which the board shows. Neither reads a hidden trap. Rewriting every hidden
     trap cannot move this number, and scripts/battle-rules.test.mjs checks that.
   ====================================================================== */

/** Score units per set trap. A block is worth 0.5 and a trap costs one. */
let TRAP_WORTH = 2;

/**
 * Blocks banked before a trap is even considered as a move.
 *
 * A one-ply score cannot see what a banked block buys NEXT turn, so any trap
 * worth more than the block it costs gets set every turn — and measured, that
 * loses: Hard setting ~7 traps a game won 57–59% against Medium, against 67%
 * with traps off. The same surplus rule that was the best of four for Medium
 * (docs/private/ops/DESIGN_TRAPS.md §9) is applied here as a gate on enumeration.
 */
let TRAP_SURPLUS = 4;

/** Tuning hooks for scripts/ai-arena.mjs (`--trap-worth`, `--trap-surplus`). Not used by the site. */
export function setTrapWorth(w) {
  TRAP_WORTH = Math.max(0, Number(w));
}
export function setTrapSurplus(n) {
  TRAP_SURPLUS = Math.max(0, Number(n));
}

/** What a sprung trap of each trigger typically costs its victim, in score units. */
const TRAP_COST = { attack: 6, direct: 15, play: 4, evolve: 6 };

const setCount = (pl) => pl.trapSlots.reduce((n, x) => n + (x ? 1 : 0), 0);

function trapTerm(s, p) {
  return (setCount(s.players[p]) - setCount(s.players[1 - p])) * TRAP_WORTH;
}

/** Which trigger an action would spring, if any. */
function triggerOf(a) {
  if (a.type === "attack") return a.target === "player" ? "direct" : "attack";
  if (a.type === "play") return a.sacrifice ? "evolve" : "play";
  return null;
}

/**
 * The expected cost of `a` from traps `p` cannot see.
 *
 * Reads the opponent's SPENT traps (public) and the NUMBER of set slots
 * (public). The unknown traps are treated as a draw from what is left of the
 * rig (or the experiment's starter set), every one alike — the same "one identical prior" the view uses,
 * as a probability instead of a card.
 */
export function trapRisk(s, p, a) {
  if (!s.trapCards) return 0;
  const T = triggerOf(a);
  if (!T) return 0;
  const opp = s.players[1 - p];
  const k = setCount(opp);
  if (!k) return 0;
  /* The pool the unknown gear is drawn from: the opponent's rig, whose
     COMPOSITION is public while both sides play the beta's starter rig, or the
     experiment's fixed eight. Never which gear sits in which slot. */
  const left = (opp.rig ?? E.TRAP_SET).slice();
  for (const id of opp.trapSpent) {
    const i = left.indexOf(s.trapCards[id].trap);
    if (i >= 0) left.splice(i, 1);
  }
  if (!left.length) return 0;
  const f = left.filter((key) => E.TRAPS[key].trigger === T).length / left.length;
  return (1 - (1 - f) ** k) * TRAP_COST[T];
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
    case "setTrap": return !E.checkSetTrap(s, a);
    default: return true;
  }
}

/**
 * @param {object} s  a REDACTED state
 * @param {number} p
 * @param {Function} [allow]  optional (s, a) => bool the AI's own plan puts on
 *                            its plays (js/ai-bank.js). Never passed for the
 *                            rival's reply, and null by default.
 * @returns {object[]} legal actions, deterministically ordered
 */
export function actions(s, p, allow = null) {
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
              if (legal(s, a) && (!allow || allow(s, a))) out.push(a);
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

  // ---- traps (only in a game dealt with them) ---------------------------
  if (s.trapCards && me.bank >= TRAP_SURPLUS) {
    for (const cardId of me.trapHand) {
      const a = { type: "setTrap", player: p, cardId };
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
    // Only a trap action carries a slot; absent, the key is the old key exactly.
    ...(a.slot != null ? [`slot${a.slot}`] : []),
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

/* ======================================================================
   The work budget

   One evaluated state = one dispatch plus the score of what came out. That is
   where essentially all the cost is, so counting it is close enough to
   counting milliseconds to be worth swapping the clock for — with the one
   difference that matters: the count is the same on every machine.
   ====================================================================== */

/** @param {number} n states this decision may evaluate */
function budget(n) {
  return {
    left: n,
    /** Spend one. False means the search must stop where it is. */
    take() {
      if (this.left <= 0) return false;
      this.left--;
      return true;
    },
  };
}

/**
 * The cap on any one decision, and where the number comes from.
 *
 * MEASURED, NOT GUESSED. Over 40 games each on this machine, with the cap
 * lifted so the numbers describe the natural search:
 *
 *   | tier  | states p50 | p99 | max | ms p50 | p99 |
 *   | Hard  |          7 |  44 |  65 |   3.15 |  21 |
 *   | Ultra |         52 | 324 | 484 |  18.34 | 145 |
 *
 * So a state costs about 0.4ms here — almost all of it `structuredClone`
 * inside `dispatch` — and 400 states is a shade under 170ms at the very top.
 * A mid phone runs this kind of work roughly 3-5x slower, which puts the
 * MEDIAN Ultra decision at 55-90ms there, comfortably inside the 150ms the
 * brief asked for, and leaves this cap doing what a cap is for: bounding the
 * tail. It bites on well under 1% of positions and never on Hard, whose whole
 * search is six times smaller than the budget.
 *
 * AND WHEN IT DOES BITE IT BITES EVERYWHERE THE SAME, which is the entire
 * reason for counting states instead of milliseconds. The old 150ms deadline
 * had exactly the failure this table exposes: Ultra's p99 was already 145ms on
 * a desktop, so on a phone the clock was cutting the search short constantly
 * and silently — the AI played measurably worse there and nothing said so, and
 * no match played on a phone would have replayed on a server.
 */
export const STATE_BUDGET = 400;

/**
 * The best single action, scored one move deep.
 *
 * ENDING THE TURN IS SCORED LIKE ANY OTHER MOVE and that is the point of doing
 * it this way: the AI stops attacking when stopping scores better than the
 * attack it has left, instead of running down a list of heuristics until one
 * of them says no.
 *
 * @param {object} s
 * @param {number} p
 * @param {object} [b] a shared budget. Ultra passes its own so that a rollout
 *                     spends from the same allowance as the search around it.
 */
export function hard(s, p, b = budget(STATE_BUDGET), allow = null) {
  const list = actions(s, p, allow);
  if (!list.length) return { type: "endTurn", player: p };
  if (list.length === 1) return list[0];

  let best = null;
  let bestScore = -Infinity;
  let bestKey = "";
  for (const a of list) {
    /* Out of budget stops the loop rather than skipping the candidate, so
       what got considered is always a PREFIX of the fixed enumeration order —
       which is what keeps an exhausted search as deterministic as a complete
       one. */
    if (!b.take()) break;
    const next = step(s, a);
    if (!next) continue;
    const v = s.trapCards ? score(next, p) - trapRisk(s, p, a) : score(next, p);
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
 *
 * Returns `null` if the budget ran out before every reply was examined. The
 * caller needs to know that rather than get a partial minimum, because a
 * partial minimum is a DIFFERENT SCALE from a complete one — a candidate that
 * only got half its answers looks better than one that heard all of them, and
 * the shortlist would be ranking on which candidate got interrupted.
 */
function replyValue(s, p, b) {
  const them = 1 - p;
  if (s.over) return score(s, p);
  if (s.active !== them) return score(s, p);

  // Their draw is forced; take it so the reply is scored from a real turn.
  let base = s;
  if (base.phase === "draw") {
    if (!b.take()) return null;
    const drawn = step(base, { type: "draw", player: them });
    if (drawn) base = drawn;
  }
  const list = actions(base, them);
  let worst = Infinity; // worst for us = best for them
  for (const a of list) {
    if (!b.take()) return null;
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
 * THE REPLY IS ALL-OR-NOTHING ACROSS THE SHORTLIST. Either every candidate is
 * judged on its own finished turn plus the rival's answer, or every candidate
 * is judged on its finished turn alone. Mixing the two was a real bug in the
 * first version of this — candidates that never paid for the answer outscored
 * candidates that did — and a budget that runs out partway through the reply
 * pass would reintroduce it, so a budget that runs out throws the whole pass
 * away instead.
 *
 * @param {object} s        redacted state
 * @param {number} p
 * @param {number} states   how many states this decision may evaluate
 */
export function ultra(s, p, states = STATE_BUDGET, allow = null) {
  const b = budget(states);
  const first = actions(s, p, allow);
  if (!first.length) return { type: "endTurn", player: p };
  if (first.length === 1) return first[0];

  // Rank the candidates the way Hard would, so the shortlist contains its pick.
  const scored = [];
  for (const a of first) {
    if (!b.take()) break;
    const next = step(s, a);
    if (!next) continue;
    const risk = s.trapCards ? trapRisk(s, p, a) : 0;
    scored.push({ a, next, k: key(a), risk, immediate: s.trapCards ? score(next, p) - risk : score(next, p) });
  }
  if (!scored.length) return { type: "endTurn", player: p };
  scored.sort((x, y) => y.immediate - x.immediate || (x.k < y.k ? -1 : 1));

  // ---- every candidate's turn, played out ---------------------------------
  const plans = [];
  for (const cand of scored.slice(0, BEAM)) {
    if (s.trapCards) {
      // The risk of every move in the plan, not only the first.
      const { end, risk } = rollout(cand.next, p, b, true, allow);
      plans.push({ ...cand, end, own: score(end, p) - cand.risk - risk });
      continue;
    }
    const end = rollout(cand.next, p, b, false, allow);
    plans.push({ ...cand, end, own: score(end, p) });
  }

  // ---- and then, if it is affordable for all of them, the answer -----------
  const replies = [];
  for (const pl of plans) {
    const r = replyValue(pl.end, p, b);
    if (r === null) { replies.length = 0; break; }
    replies.push(r);
  }
  const heard = replies.length === plans.length;

  let best = null;
  let bestValue = -Infinity;
  let bestKey = "";
  plans.forEach((pl, i) => {
    const v = heard ? pl.own * (1 - REPLY_WEIGHT) + replies[i] * REPLY_WEIGHT : pl.own;
    if (v > bestValue || (v === bestValue && pl.k < bestKey)) {
      best = pl.a;
      bestValue = v;
      bestKey = pl.k;
    }
  });
  return best ?? scored[0].a;
}

/**
 * Finish the turn greedily from here, using Hard's policy.
 *
 * Stops at end of turn, at a handover, or at the ply cap — a cap rather than a
 * trust, because a policy that somehow never ends its own turn would otherwise
 * hang the page rather than play badly.
 */
function rollout(s, p, b, withRisk = false, allow = null) {
  let cur = s;
  let risk = 0;
  const out = (end) => (withRisk ? { end, risk } : end);
  for (let i = 0; i < MAX_PLIES; i++) {
    if (cur.over || cur.active !== p || cur.discardDue === 1 - p) break;
    if (b.left <= 0) break;
    const a = hard(cur, p, b, allow);
    if (a.type === "endTurn") {
      const done = step(cur, a);
      return out(done ?? cur);
    }
    const next = step(cur, a);
    if (!next) break;
    if (withRisk) risk += trapRisk(cur, p, a);
    cur = next;
  }
  // Ran out of plies or budget: end the turn so the reply is asked of a real
  // position rather than of a half-played one.
  return out(step(cur, { type: "endTurn", player: p }) ?? cur);
}
