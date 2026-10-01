/**
 * DAGLINGS — opponent AI.
 *
 * Returns ONE legal action at a time, so the caller can pace it, animate it,
 * and later swap it for a network transport without the engine noticing: the
 * remote player's signed actions go through the same dispatch().
 *
 * FOUR TIERS, one entry point:
 *
 *   easy    the heuristic, making deliberate mistakes
 *   medium  the heuristic
 *   hard    one-ply search over every legal action
 *   ultra   Hard's best few first moves, each rolled out to the end of the
 *           turn and scored after the rival's best reply
 *
 * IT READS ONLY WHAT ITS PLAYER CAN SEE, at every tier, and that is enforced
 * rather than promised: `next()` hands every tier a REDACTED state in which
 * each card the AI cannot see has been replaced by one identical prior
 * (js/ai-view.js). Changing a hidden card's real level, stats, type or ability
 * cannot change a decision, because no decision ever touches them.
 *
 * That also quietly fixed two real leaks in the heuristic below. `pickTarget`
 * sorted ability targets by `level` in two places without checking `faceDown`
 * first, so it was reading the level of cards it had not seen. Redaction ends
 * it structurally: every hidden card now has the same level, so sorting by it
 * carries no information and falls through to board order, which is public.
 *
 * REDACTION CANNOT MAKE THE AI PROPOSE AN ILLEGAL ACTION, which is the
 * property that makes this safe to do. Every legality check that could differ
 * between the model and the truth turns out not to: `checkPlay` reads only the
 * AI's own cards and bank, ability targets are board positions, and the one
 * rule that depends on a target's ability — Guard blocking a double-team —
 * already applies to FACE-UP targets only (battle-engine.js:395). The engine
 * drew the same line first.
 *
 * DETERMINISM. No Math.random anywhere in the decision path. Easy's mistakes
 * are drawn from a generator seeded off the game state, so the same game
 * replays identically — the engine has to stay replayable from (seed, actions)
 * for the server later.
 */

import * as E from "./battle-engine.js";
import { redact } from "./ai-view.js";
import { bankPlan, keeps } from "./ai-bank.js";
import {
  hard,
  ultra,
  actions as legalActions,
  STATE_BUDGET,
} from "./ai-search.js";

/** The tiers, in order, with the copy the battle page prints. */
export const TIERS = [
  {
    id: "easy",
    label: "Easy",
    blurb: "Misplays on purpose. Never double-teams, never rushes.",
  },
  {
    id: "medium",
    label: "Medium",
    blurb: "Plays to a solid set of habits. The default.",
  },
  {
    id: "hard",
    label: "Hard",
    blurb: "Weighs every legal move each time before it commits.",
  },
  {
    id: "ultra",
    label: "Ultra",
    blurb: "Plans the whole turn and checks what you would do about it.",
  },
];

export const DEFAULT_TIER = "medium";
export const isTier = (t) => TIERS.some((x) => x.id === t);

/**
 * The per-decision cap, counted in EVALUATED STATES rather than in
 * milliseconds. See the note at the top of js/ai-search.js: a clock makes the
 * move a function of the machine, and this game has to replay identically on a
 * server that never saw the phone it was played on.
 */
export const BUDGET = STATE_BUDGET;

/* Easy's handicaps, as switches the heuristic reads rather than a second copy
   of the heuristic. A separate easy AI would drift from the medium one the
   first time either was touched. */
/* TRAPS (only in a game dealt with them — CONFIG.traps). Easy ignores them
   entirely: it never sets one and never plays around one. Medium follows one
   simple rule — set a trap only out of a real SURPLUS, `trapBank` (4) or more
   blocks banked when it would otherwise end its turn — and, like Easy, attacks
   as if opposing traps were not there. Only Hard and Ultra weigh them
   (js/ai-search.js, trapRisk), and only by count.

   The 4 is measured, not chosen (300 games each, Medium with a rule against
   Medium that never sets one, traps on, roster pool): setting a trap with ANY
   leftover block won 42.6%; with 3+ banked 48.3%; with 4+ banked 52.5%. A
   block not spent on a Dagling is dear — docs/private/ops/DESIGN_TRAPS.md §9. */
const EASY = { doubleTeam: false, rush: false, probe: () => 0, mistakeRate: 0.3, traps: false };
const MEDIUM = {
  traps: true,
  trapBank: 4,
  doubleTeam: true,
  rush: true,
  // The medium probe: only swing at a face-down card with something big
  // enough that the likely answer is a kill rather than a gift.
  probe: (s, boardFull, faceUpCount) =>
    boardFull ? 1 : s.turn > 20 ? 4 : faceUpCount ? 9 : 6,
  mistakeRate: 0,
};

/**
 * One action for player `p`.
 *
 * @param {object} s  the REAL state; this function redacts it
 * @param {number} p
 * @param {object} [opts]
 * @param {string} [opts.tier]    easy | medium | hard | ultra
 * @param {number} [opts.budget]  Ultra's cap in evaluated states; ignored by
 *                                the others. Changing it changes what the AI
 *                                plays, so a replay has to use the same one.
 * @param {boolean} [opts.banking] EXPERIMENT, off by default: save blocks for
 *                                a deeper play (js/ai-bank.js). It changes
 *                                what the AI plays, so a match log records it
 *                                beside the tier and a replay passes it back.
 */
export function next(s, p, opts = {}) {
  const tier = isTier(opts.tier) ? opts.tier : DEFAULT_TIER;
  const view = redact(s, p);
  /* With banking off, `plan` is null and every tier is called exactly as it
     always was — the argument is not even passed. */
  const plan = opts.banking ? bankPlan(view, p) : null;
  if (!plan) {
    switch (tier) {
      case "easy": return easy(view, p);
      case "hard": return hard(view, p);
      case "ultra": return ultra(view, p, opts.budget ?? BUDGET);
      default: return heuristic(view, p, MEDIUM);
    }
  }
  const allow = (st, a) => keeps(plan, st, a);
  switch (tier) {
    case "easy": return easy(view, p, allow);
    case "hard": return hard(view, p, undefined, allow);
    case "ultra": return ultra(view, p, opts.budget ?? BUDGET, allow);
    default: return heuristic(view, p, MEDIUM, allow);
  }
}

/* ======================================================================
   Easy — the heuristic, wrong on purpose
   ====================================================================== */

/**
 * A seed for this decision, from the state alone.
 *
 * It has to vary between decisions inside one turn — otherwise every misplay
 * in a turn is the same misplay — and it has to be the same on every replay of
 * the same game. The bank, the hand and the boards all move as actions are
 * taken, so folding them in gives both.
 */
function decisionSeed(s, p) {
  /* PUBLIC STATE ONLY. This used to start from `s.seed`, which the AI's view no
     longer holds (js/ai-view.js) — a seed is the whole deal. What follows is all
     on the board: the turn, the next card id, both players' life, bank and pile
     sizes. Two different games still reach different seeds, because their
     public histories differ. */
  let h = 0x9e3779b9 >>> 0;
  h = Math.imul(h ^ s.turn, 0x85ebca6b);
  h = Math.imul(h ^ p, 0xc2b2ae35);
  h = Math.imul(h ^ s.nextId, 0x27d4eb2f);
  for (const pl of s.players) {
    const f = pl.life + pl.bank * 131 + pl.hand.length * 17 + pl.board.length * 7 + pl.grave.length * 3;
    h = Math.imul(h ^ f, 0x165667b1);
  }
  return h >>> 0;
}

function easy(s, p, allow = null) {
  const a = heuristic(s, p, EASY, allow);
  /* THE MISTAKE IS A SUBSTITUTION, not noise everywhere. Easy plays the wrong
     CARD three times in ten; it does not attack at random, because an
     opponent that throws its board away is not easy, it is broken, and a
     player learns nothing from it. */
  if (a.type !== "play") return a;
  const rng = E.makeRng(decisionSeed(s, p));
  if (rng() >= EASY.mistakeRate) return a;

  // Every legal play it could have made instead — enumerated by the same code
  // the searching tiers use, minus Rush, which Easy never takes.
  const alts = legalActions(s, p, allow).filter((x) => x.type === "play" && !x.rush);
  if (alts.length < 2) return a;
  return alts[Math.floor(rng() * alts.length)];
}

/* ======================================================================
   The heuristic — Medium, and Easy with the switches off
   ====================================================================== */

export function heuristic(s, p, T = MEDIUM, allow = null) {
  const me = s.players[p], opp = s.players[1 - p];
  const C = (id) => s.cards[id];
  const mine = me.board.map(C), theirs = opp.board.map(C);
  const faceUpEnemies = theirs.filter((t) => !t.faceDown);
  if (s.phase === 'draw' && s.discardDue == null) return { type: 'draw', player: p };
  if (s.discardDue === p) {
    // Toss the card furthest from being playable; ties → lowest level.
    const hand = me.hand.map(C).sort((x, y) => (y.level - me.bank) - (x.level - me.bank));
    const far = hand[0].level - me.bank > 4 ? hand[0] : hand[hand.length - 1];
    return { type: 'discard', player: p, cardId: far.id };
  }
  const ok = (a) => (a.type === 'play' ? !E.checkPlay(s, a) && (!allow || allow(s, a)) : a.type === 'attack' ? !E.checkAttack(s, a) : !E.checkChangeMode(s, a));

  const boardFull = mine.length >= E.CONFIG.maxBoard;
  const bigInHand = me.hand.map(C).some((h) => h.level <= me.bank && h.level > Math.min(...mine.map((c) => c.level)));
  // Board clogged with weak cards while a better one waits: wake the weakest and throw it away.
  if (boardFull && bigInHand) {
    const weakest = mine.slice().sort((x, y) => x.level - y.level)[0];
    if (weakest.mode === 'defense') {
      const a = { type: 'changeMode', player: p, cardId: weakest.id };
      if (ok(a)) return a;
    }
  }
  // 1. Wake up defenders that are really attackers.
  for (const c of mine) {
    if (c.mode === 'defense' && E.effAtk(c) >= E.effDef(c) + 2) {
      const a = { type: 'changeMode', player: p, cardId: c.id };
      if (ok(a)) return a;
    }
  }

  // 2. Play a card.
  const play = choosePlay(s, p, mine, theirs, faceUpEnemies, ok, T);
  if (play) return play;

  // 3. Attack.
  const attackers = mine.filter((c) => !E.attackReason(s, c));
  if (attackers.length) {
    if (!theirs.length) {
      const c = attackers.sort((x, y) => E.effAtk(y) - E.effAtk(x))[0];
      return { type: 'attack', player: p, attackers: [c.id], target: 'player' };
    }
    const tNum = (t) => (t.mode === 'attack' ? E.effAtk(t) : E.effDef(t));
    const byValue = faceUpEnemies.slice().sort((x, y) => y.level - x.level);
    const weakFirst = attackers.slice().sort((x, y) => E.effAtk(x) - E.effAtk(y));
    // Clean single kills (attacker survives).
    for (const t of byValue) for (const c of weakFirst) {
      if (E.modAtk(c, t.type).val > tNum(t)) return { type: 'attack', player: p, attackers: [c.id], target: t.id };
    }
    // Even trades against bigger attack-mode cards.
    for (const t of byValue) if (t.mode === 'attack') for (const c of weakFirst) {
      if (E.modAtk(c, t.type).val === tNum(t) && t.level >= c.level) return { type: 'attack', player: p, attackers: [c.id], target: t.id };
    }
    // Double-teams. Easy never takes one — two cards on one target is the
    // first thing a new player does not think of.
    if (T.doubleTeam && attackers.length >= 2) for (const t of byValue) {
      if (E.hasGuard(t)) continue;
      let best = null;
      for (let i = 0; i < attackers.length; i++) for (let j = i + 1; j < attackers.length; j++) {
        const sum = E.modAtk(attackers[i], t.type).val + E.modAtk(attackers[j], t.type).val;
        if (sum > tNum(t) && (!best || sum < best.sum)) best = { sum, ids: [attackers[i].id, attackers[j].id] };
      }
      if (best) return { type: 'attack', player: p, attackers: best.ids, target: t.id };
    }
    /* Probe face-down cards. Medium wants a hitter big enough that the likely
       answer is a kill; EASY SWINGS AT THEM WITH ANYTHING, because walking
       into a set wall is the classic way to lose a card and the classic thing
       an easy opponent does. */
    const hidden = theirs.filter((t) => t.faceDown);
    if (hidden.length) {
      const big = attackers.slice().sort((x, y) => E.effAtk(y) - E.effAtk(x))[0];
      const threshold = T.probe(s, boardFull, faceUpEnemies.length);
      if (E.effAtk(big) >= threshold) return { type: 'attack', player: p, attackers: [big.id], target: hidden[0].id };
    }
    // Clogged board: throw the weakest attacker at the softest target to free a slot either way.
    if (boardFull && bigInHand) {
      const c = attackers.slice().sort((x, y) => x.level - y.level)[0];
      const soft = theirs.slice().sort((x, y) => (x.faceDown ? 99 : tNum(x)) - (y.faceDown ? 99 : tNum(y)))[0];
      return { type: 'attack', player: p, attackers: [c.id], target: soft.id };
    }
  }

  // 4. Pull threatened attackers back into defense.
  const threat = Math.max(0, ...faceUpEnemies.filter((t) => t.mode === 'attack').map(E.effAtk));
  for (const c of mine) {
    if (c.mode === 'attack' && E.effAtk(c) < threat && E.effDef(c) > E.effAtk(c)) {
      const a = { type: 'changeMode', player: p, cardId: c.id };
      if (ok(a)) return a;
    }
  }
  // 5. Traps: a surplus left over at the end of the turn becomes a set trap.
  if (T.traps && s.trapCards && me.bank >= T.trapBank) {
    for (const cardId of me.trapHand) {
      const a = { type: 'setTrap', player: p, cardId };
      if (!E.checkSetTrap(s, a)) return a;
    }
  }
  return { type: 'endTurn', player: p };
}

function choosePlay(s, p, mine, theirs, faceUpEnemies, ok, T) {
  const me = s.players[p];
  const hand = me.hand.map((id) => s.cards[id]);
  const sacFor = (c) => { const ids = E.evoCandidates(s, p, c); return ids.length ? ids.map((id) => s.cards[id]).sort((x, y) => x.level - y.level)[0].id : null; };
  const baseCost = (c) => (sacFor(c) ? E.evolveCost(s, c.level) : c.level);
  const affordable = hand.filter((c) => baseCost(c) <= me.bank).sort((a, b) => b.level - a.level);
  if (!affordable.length) return null;
  // Bank for a big card that becomes affordable next turn.
  const maxL = Math.max(...hand.map((c) => c.level));
  if (maxL > me.bank && maxL <= me.bank + E.incomeAt(s, E.ownTurn(s.turn) + 1) && maxL - affordable[0].level >= 4 && !hand.some((c) => c.level === maxL && sacFor(c))) return null;

  for (const c of affordable) {
    const ab = c.ability;
    const trap = ab && ab.trigger === 'reveal';
    const mode = !trap && E.effAtk(c) >= E.effDef(c) ? 'attack' : 'defense';
    // Defense goes face-down to hide the wall; big attackers go face-down to hide the threat.
    const a = { type: 'play', player: p, cardId: c.id, mode, faceDown: mode === 'defense' || c.level >= 6, rush: false, useAbility: false, target: null, sacrifice: sacFor(c) };
    if (ab && ab.trigger === 'play') {
      const target = pickTarget(s, p, c, ab, faceUpEnemies, theirs);
      const worth = ab.prim === 'blocks' && ab.mode !== 'gain' ? s.players[1 - p].bank > 0 : true;
      if (worth && target !== undefined) {
        const withAb = { ...a, faceDown: false, useAbility: true, target };
        if (ok(withAb)) Object.assign(a, withAb);
      }
    }
    // Rush costs the level twice. Easy never pays it.
    if (T.rush && mode === 'attack') {
      const r = { ...a, rush: true, faceDown: false };
      const hits = !theirs.length || faceUpEnemies.some((t) => E.modAtk(c, t.type).val > (t.mode === 'attack' ? E.effAtk(t) : E.effDef(t)));
      if (hits && ok(r)) return r;
    }
    if (ok(a)) return a;
  }
  return null;
}

// Returns a target id, null (no target needed), or undefined (don't use).
function pickTarget(s, p, c, ab, faceUpEnemies, theirs) {
  if (!E.needsTarget(ab)) return null;
  const ts = E.playTargets(s, p, ab).map((id) => s.cards[id]);
  if (!ts.length) return undefined;
  const attackersUp = ts.filter((t) => !t.faceDown && t.mode === 'attack').sort((x, y) => E.effAtk(y) - E.effAtk(x));
  switch (ab.prim) {
    case 'flip': case 'freeze':
      if (attackersUp.length) return attackersUp[0].id;
      return ab.prim === 'flip' ? (ts.find((t) => t.faceDown) || ts[0]).id : undefined;
    case 'reveal': return ts[0].id;
    /* These two sort on `level` across targets that may be face-down. That
       used to read a hidden card's real level; on a redacted state every
       hidden card carries the same one, so the sort carries no information and
       settles into board order, which is public. Left as it was rather than
       rewritten: the fix belongs in the view, not in twenty call sites. */
    case 'shift': {
      const sorted = ts.slice().sort((x, y) => y.level - x.level);
      const pick = ab.n > 0 ? sorted.find((t) => t.owner === p) : sorted.find((t) => t.owner !== p);
      return pick ? pick.id : undefined;
    }
    default: return ts.slice().sort((x, y) => (x.faceDown ? 0 : y.level) - (y.faceDown ? 0 : x.level))[0].id;
  }
}
