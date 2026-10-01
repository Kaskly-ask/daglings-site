/**
 * DAGLINGS — what the AI is allowed to know.
 *
 * THE RULE, AND IT IS THE ONE RULE HERE:
 *
 *   The AI reads only what its player can see.
 *
 * That is not politeness. The same code runs against a human, and an opponent
 * that plays around a face-down card it has secretly read is not a hard
 * opponent, it is a cheating one — and nobody can tell the difference from the
 * outside, which is exactly why it has to be structural rather than a promise.
 *
 * THE STRUCTURE IS REDACTION, NOT DISCIPLINE. Every tier above the heuristic
 * searches by running `dispatch` on cloned states, and dispatch resolves combat
 * with the REAL numbers — so simulating an attack into a face-down card would
 * hand the AI the answer it is not allowed to have. So the search never sees
 * the real state at all: it sees `redact(state, me)`, in which every card the
 * viewer cannot see has been replaced by ONE identical prior.
 *
 * Identical is the whole trick. If every hidden card is the same card, then
 * changing a hidden card's real level, stats, type or ability cannot change
 * any decision, because the decision never touched them.
 * `scripts/battle-rules.test.mjs` asserts exactly that by mutating the hidden
 * fields and checking the chosen action does not move.
 *
 * WHAT IS HIDDEN is the same rule the battle page draws with — `hiddenFromMe`
 * in js/battle-page.js: the opponent's hand, the opponent's deck, and the
 * opponent's face-down board cards. Everything else is on the table.
 *
 * WHAT IS NOT HIDDEN, and it matters that these stay readable: a face-down
 * card's POSITION, its MODE (the slot is rotated, so everyone can see it is
 * defending), whether it is frozen (the board prints a flag), and any shifts
 * applied to it (they were applied in public). The AI is entitled to all of
 * those and plays better for them.
 */

import * as E from "./battle-engine.js";

/** The rule, in one place. Mirrors `hiddenFromMe` in js/battle-page.js. */
export function isHidden(card, viewer) {
  if (!card || card.owner === viewer) return false;
  return (
    card.zone === "hand" ||
    card.zone === "deck" ||
    (card.zone === "board" && card.faceDown)
  );
}

/* ------------------------------------------------------------- the prior --
   ONE card, standing in for every card the viewer cannot see.

   LEVEL is the median of the registered species' band midpoints — "a typical
   card out of that deck", which is the honest summary of what you know about a
   card you have not seen. ATK and DEF are half of 2 x level each, because the
   engine's invariant is atk + def = 2 x level and an even split is the
   expectation over an unknown roll.

   TYPE IS null, DELIBERATELY. Every type beats exactly one other and loses to
   exactly one, so there is no type that is neutral against all five — but a
   null type is, because `modAtk` returns a zero bonus for an unknown target
   type and `typeMult` matches nothing in either direction. An unknown card
   gives no type read, which is precisely the situation.

   ABILITY IS null for the same reason: an unrevealed card's ability is
   unknown, and guessing one would be guessing in a direction.

   SPECIES stays a REAL registered key, because the engine dereferences
   `SPECIES[c.species]` for evolution lines and a made-up key would throw the
   moment a simulated reply played a redacted card from hand. It is the same
   key for every hidden card, so it says nothing about any of them.

   The prior is recomputed when the species pool changes — js/battle-pool.js
   registers the real roster over the placeholder pool at boot, which moves the
   median. */
let priorCache = null;
let priorFor = null;

function speciesFingerprint() {
  // Cheap and total: the key list decides the prior, so it decides the cache.
  return Object.keys(E.SPECIES).join(",");
}

function buildPrior() {
  const keys = Object.keys(E.SPECIES);
  if (!keys.length) {
    return { species: null, level: 3, atk: 3, def: 3 };
  }
  const mid = (k) => {
    const b = E.SPECIES[k].band;
    const [lo, hi] = Array.isArray(b) ? b : [b?.min ?? 1, b?.max ?? 1];
    return (lo + hi) / 2;
  };
  const sorted = keys.slice().sort((a, b) => mid(a) - mid(b) || a.localeCompare(b));
  const median = sorted[Math.floor(sorted.length / 2)];
  const level = Math.max(1, Math.round(mid(median)));
  // atk + def = 2 x level, split evenly; the odd block goes to attack, which is
  // the more dangerous read to be wrong about.
  const atk = Math.ceil(level);
  const def = 2 * level - atk;
  return { species: median, level, atk, def };
}

/** The stand-in card, as a plain object. Exported so the tests can assert on it. */
export function prior() {
  const fp = speciesFingerprint();
  if (priorCache !== fp) {
    priorCache = fp;
    priorFor = buildPrior();
  }
  return priorFor;
}

/** Overwrite one card in place with the prior. */
function redactCard(c) {
  const p = prior();
  c.species = p.species;
  c.name = "Unknown";
  c.origin = null;
  c.type = null;
  c.level = p.level;
  c.atk = p.atk;
  c.def = p.def;
  c.finish = "plain";
  c.ability = null;
}

/* ---------------------------------------------------------------- traps --
   TRAPS ARE HIDDEN INFORMATION TOO, and get the same treatment: one identical
   prior for every trap the viewer cannot see. The opponent's trap pile, its
   trap hand and its SET traps are hidden; a spent trap has fired in public.

   The prior is `trap: null` — no trap at all. The engine's `fireTrap` matches a
   trap by its trigger, and null has none, so in the AI's model an opposing trap
   is inert: a simulated attack into a set trap cannot learn what it does,
   because in the model it does nothing. What stays readable is what the board
   shows everyone: HOW MANY traps are set, in which slots, and how many are in
   the pile and the hand. The searching tiers reason about exactly that
   (js/ai-search.js, `trapRisk`) and never about which trap it is. */

/** Mirrors the rule the battle page draws a trap slot with. */
export function isTrapHidden(t, viewer) {
  return !!t && t.owner !== viewer && t.zone !== "trapSpent";
}

/** Every trap id the viewer may not read. Empty when the game has no traps. */
export function hiddenTrapIds(state, viewer) {
  return Object.keys(state.trapCards ?? {}).filter((id) => isTrapHidden(state.trapCards[id], viewer));
}

/**
 * The state as `viewer` is entitled to see it.
 *
 * `log` and `events` are emptied rather than copied. They are narration, no
 * search reads them, and by the fortieth turn they are the largest thing in
 * the state — cloning them once per candidate action was most of the cost of a
 * one-ply search. They stay as arrays because the engine pushes to them.
 *
 * @param {object} state
 * @param {number} viewer  the player whose eyes these are
 */
export function redact(state, viewer) {
  const s = structuredClone(state);
  s.log = [];
  s.events = [];
  for (const id in s.cards) {
    if (isHidden(s.cards[id], viewer)) redactCard(s.cards[id]);
  }
  // Absent unless the game was dealt with traps, so a trap-less state is untouched.
  if (s.trapCards) {
    for (const id in s.trapCards) {
      if (isTrapHidden(s.trapCards[id], viewer)) s.trapCards[id].trap = null;
    }
  }
  /* THE SEED AND THE GENERATOR STATE ARE HIDDEN INFORMATION TOO. Re-running
     the deal from either reveals every card above, so the view holds neither:
     no seed, and a FIXED public generator state of the same shape, so a search
     that dispatches a random effect still runs — on a stream that says nothing
     about the real one. scripts/battle-rules.test.mjs rewrites both and asserts
     every tier decides the same. */
  delete s.seed;
  s.rng = Array.isArray(s.rng) ? [...PUBLIC_RNG] : PUBLIC_RNG[0];
  return s;
}

/** The generator state the AI's view carries instead of the real one. */
const PUBLIC_RNG = Object.freeze([0x9e3779b9, 0x243f6a88, 0xb7e15162, 0x6a09e667]);

/**
 * Every card id the viewer may not read, for the test and for assertions.
 * @returns {string[]}
 */
export function hiddenIds(state, viewer) {
  return Object.keys(state.cards).filter((id) => isHidden(state.cards[id], viewer));
}
