/**
 * DAGLINGS — the match record.
 *
 * A duel written down as `{ seed, decks, actions[] }`, which is everything
 * needed to play it again from nothing. The engine is a pure function of those
 * three: `newGame` takes the seed and the decks, `dispatch` takes an action and
 * returns a new state, and there is no other input — no clock, no Math.random
 * outside the seeded rng, and (since js/ai-search.js started counting evaluated
 * states rather than milliseconds) no dependence on how fast the machine is.
 *
 * WHY THIS EXISTS BEFORE THE SERVER DOES. The campaign hands out a card for a
 * first win, which means a win is worth lying about. The client cannot be the
 * thing that decides a match was won — it will say whatever the person holding
 * it wants it to say. The server has to be able to take this record and get the
 * same result the player claims, and the only way that is true is if replay is
 * exact, so the format and the replay check are built now, while the rules are
 * still small enough to get right. See HANDOFF for the server's half.
 *
 * WHAT IS NOT IN HERE, DELIBERATELY: any state. A record is the inputs only.
 * Writing down a board at the end and checking it matched would be a weaker
 * check that passes when the replay diverges and happens to converge again.
 */

import * as E from "./battle-engine.js";

/** The format version, so a stored record can outlive a rule change. */
export const LOG_VERSION = 1;

/**
 * Version 2 is version 1 plus the block-economy experiment's two inputs:
 * `rules` (the per-game rules newGame was given — js/battle-engine.js
 * RULE_KEYS) and `ai.banking` (whether the AI saved blocks, js/ai-bank.js).
 *
 * A log that carries neither is written as v1, byte for byte what it always
 * was, so nothing the site records today changes. A log that carries either is
 * v2, and a reader that only knows v1 must refuse it rather than replay it:
 * ignoring `rules` would replay a different game and call it the same one.
 */
export const LOG_VERSION_RULES = 2;

/**
 * Start a record.
 *
 * @param {object} o
 * @param {number} o.seed      the seed `newGame` was given. For a campaign duel
 *                             this comes FROM THE SERVER, not from the client —
 *                             a player who picks their own seed picks their own
 *                             opening hand.
 * @param {Array[]} o.decks    both decklists, as the card specs newGame takes
 * @param {string[]} [o.names]
 * @param {number} [o.aiPlayer]  which seat the AI held
 * @param {string} [o.tier]      which brain it held it with
 * @param {boolean} [o.traps]    the game was dealt with trap cards (an
 *                               experiment; CONFIG.traps in the engine). It is an
 *                               INPUT like the seed — the same actions replay to a
 *                               different game without it — so it is recorded,
 *                               and only when true, so a trap-less record is the
 *                               record it always was.

 * @param {Array} [o.rig]        the rig gear newGame was dealt with (one list for
 *                               both sides, or [mine, theirs]); implies traps
 * @param {object} [o.rules]     the per-game rules newGame was given, if any
 * @param {boolean} [o.banking]  whether the AI banked (js/ai-bank.js)
 */
export function newLog({ seed, decks, names, aiPlayer = 1, tier = null, rules = null, banking = false, traps = false, rig = null }) {
  const r = E.normaliseRules(rules);
  const log = {
    v: r || banking ? LOG_VERSION_RULES : LOG_VERSION,
    // A 256-bit deal seed is recorded whole; a number seed as it always was.
    seed: E.isSeed256(seed) ? seed : seed >>> 0,
    names: names ? [...names] : undefined,
    decks: decks ? decks.map((d) => d.map((spec) => ({ ...spec }))) : undefined,
    ...(traps || rig ? { traps: true } : {}),
    // The rig gear each side was dealt from — an input like the seed.
    ...(rig ? { rig: JSON.parse(JSON.stringify(rig)) } : {}),
    ai: { player: aiPlayer, tier },
    actions: [],
  };
  if (r) log.rules = r;
  if (banking) log.ai.banking = true;
  return log;
}

/** The game a record starts from. Refuses a version it does not know. */
function startOf(log) {
  if (log.v != null && log.v !== LOG_VERSION && log.v !== LOG_VERSION_RULES) {
    throw new Error(`match log version ${log.v} is not one this replayer knows`);
  }
  return E.newGame(gameOf(log));
}

/** The newGame options a record describes. */
const gameOf = (log) => ({
  seed: log.seed,
  names: log.names,
  decks: log.decks,
  rules: log.rules,
  // Explicit either way, so a record never inherits whatever CONFIG.traps says today.
  traps: !!log.traps,
  rig: log.rig ?? null,
});

/**
 * Write down an action that the engine ACCEPTED.
 *
 * Rejected actions are left out on purpose: a record of what was refused is a
 * record of what someone tried, which is interesting for anti-cheat and is not
 * what this is. This is the sequence that reproduces the game.
 */
export function record(log, action) {
  if (!log) return;
  log.actions.push({ ...action });
}

/** The record as a plain object, ready for JSON or for a request body. */
export function toJSON(log) {
  return JSON.parse(JSON.stringify(log));
}

/**
 * Play the record back through the engine.
 *
 * @returns {{ state: object, ok: boolean, error: string|null, at: number }}
 *   `at` is the index of the action that failed, or the length if none did.
 */
export function replay(log) {
  let s = startOf(log);
  for (let i = 0; i < log.actions.length; i++) {
    const r = E.dispatch(s, log.actions[i]);
    if (r.error) return { state: s, ok: false, error: r.error, at: i };
    s = r.state;
  }
  return { state: s, ok: true, error: null, at: log.actions.length };
}

/**
 * Replay, and re-ask the AI every move that was its own.
 *
 * This is the check that the determinism claim is actually true rather than
 * merely intended. A replay that only re-dispatches proves the ENGINE is a
 * function of its inputs; it says nothing about the opponent, which is the half
 * that searches, and searching is where a wall clock or a Math.random would
 * hide. So at every action the AI was recorded as taking, ask the AI again from
 * the replayed position and check it says the same thing.
 *
 * `ai` is passed in rather than imported so that this module does not drag the
 * search into anything that only wants to verify an engine sequence — a server
 * checking a human's moves does not need the opponent's brain loaded.
 *
 * @param {object} log
 * @param {{ next: Function }} ai  js/battle-ai.js
 * @returns {{ ok: boolean, error: string|null, at: number, checked: number }}
 */
export function replayWithAI(log, ai) {
  let s = startOf(log);
  let checked = 0;
  for (let i = 0; i < log.actions.length; i++) {
    const want = log.actions[i];
    if (log.ai && want.player === log.ai.player) {
      const got = ai.next(s, log.ai.player, log.ai.banking
        ? { tier: log.ai.tier, banking: true }
        : { tier: log.ai.tier });
      if (!same(got, want)) {
        return {
          ok: false,
          at: i,
          checked,
          error:
            `the AI chose differently on replay at action ${i}:\n` +
            `  recorded ${JSON.stringify(want)}\n  replayed ${JSON.stringify(got)}`,
        };
      }
      checked++;
    }
    const r = E.dispatch(s, want);
    if (r.error) return { ok: false, at: i, checked, error: r.error };
    s = r.state;
  }
  return { ok: true, error: null, at: log.actions.length, checked };
}

/* Two actions are the same move. Compared field by field rather than by
   JSON.stringify, because key order is not part of what an action means and a
   reordered object is the kind of false failure that gets a check deleted. */
function same(a, b) {
  if (!a || !b || a.type !== b.type || a.player !== b.player) return false;
  const arr = (x) => (x ?? []).join("+");
  return (
    (a.cardId ?? null) === (b.cardId ?? null) &&
    arr(a.attackers) === arr(b.attackers) &&
    (a.target ?? null) === (b.target ?? null) &&
    (a.mode ?? null) === (b.mode ?? null) &&
    !!a.faceDown === !!b.faceDown &&
    !!a.rush === !!b.rush &&
    !!a.useAbility === !!b.useAbility &&
    (a.sacrifice ?? null) === (b.sacrifice ?? null) &&
    (a.slot ?? null) === (b.slot ?? null)
  );
}
