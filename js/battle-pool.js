/**
 * DAGLINGS — the battle pool, built from the real roster.
 *
 * The engine ships its own ten-species placeholder pool so that the rules
 * tests and the simulator have something fixed to run against. The SITE must
 * not play with that pool: those creatures have no art, no flavor and no
 * entry in data/daglings.json, so the card component would have nothing to
 * print. This module is the seam between the two — it reads the real roster
 * and registers it into the engine's species table, after which the engine
 * can build cards for it exactly as it does for its own.
 *
 * Three things the roster does not carry, and which are decided here:
 *
 *  1. ABILITIES. data/daglings.json's optional `ability` field is printed
 *     PROSE, not a rules object — the engine needs { trigger, prim, n, cost }.
 *     The table below assigns engine abilities following the signature-per-type
 *     law in DAGLINGS_RULES.md §9 (Heat→Burn, Root→Blocks, Ground→Guard,
 *     Surge→Flip, Coolant→Freeze), on roughly a third of species as §9 asks.
 *     Shift is a SHARED primitive, so the one Shift below is not a type
 *     signature and does not have to sit on a particular type.
 *     MAGNITUDES AND COSTS ARE PROVISIONAL — §9 leaves them OPEN.
 *
 *  2. COPIES. The 50-card play deck of RULES §7. Until the wallet supplies a
 *     real deck, one is generated: every species once, and a second copy of
 *     the fifteen cheapest, which is 35 + 15 = 50 exactly. PAST FIFTY SPECIES
 *     "every species once" is no longer a deck — it was 150 cards at a 150
 *     roster — so each deal takes fifty species instead, one from each
 *     fiftieth of the roster ordered by cost (see `spreadKeys`).
 *
 *  3. BANDS as the engine wants them. The roster writes `{ min, max }`; the
 *     engine wants `[lo, hi]`.
 *
 * Evolution lines come straight from the roster's `evolves_from`, so they are
 * the real ones — no invented lineage here.
 */

import { registerSpecies, buildDeck, makeRng } from "./battle-engine.js";

/** RULES §7: the play deck is 50 cards. */
export const DECK_SIZE = 50;

/**
 * Engine abilities per species id. PROVISIONAL — see the header.
 *
 * Every entry is its type's signature primitive, except `rublet`, which
 * carries Shift (shared). On-reveal entries are the trap cards: they fire
 * when an attack flips them, which is why they read best on low-level walls.
 */
const ABILITIES = {
  /* Heat → Burn. The only way through a full wall besides a double-team. */
  pitchling: { trigger: "play", prim: "burn", n: 1, cost: 1 },
  gloamaw: { trigger: "play", prim: "burn", n: 2, cost: 1 },
  forgekin: { trigger: "play", prim: "burn", n: 4, cost: 2 },

  /* Root → Blocks. Drain the opponent's bank. */
  sapsik: { trigger: "play", prim: "blocks", mode: "drain", n: 1, cost: 1 },
  bramblet: { trigger: "play", prim: "blocks", mode: "drain", n: 2, cost: 1 },

  /* Ground → Guard. The wall type; a static primitive with no cost. */
  gravern: { trigger: "static", prim: "guard" },
  dredgmaw: { trigger: "static", prim: "guard" },

  /* Surge → Flip. The wall-breaker. */
  galvin: { trigger: "play", prim: "flip", target: "enemy", cost: 2 },
  overvolt: { trigger: "play", prim: "flip", target: "enemy", cost: 2 },

  /* Coolant → Freeze. Lockdown. The two low ones are traps. */
  barrelice: { trigger: "reveal", prim: "freeze", target: "attacker", cost: 1 },
  clatter: { trigger: "reveal", prim: "freeze", target: "attacker", cost: 1 },
  carapex: { trigger: "play", prim: "freeze", target: "enemy", cost: 2 },

  /* Shift is SHARED, not a signature — a wall that hardens when flipped. */
  rublet: { trigger: "reveal", prim: "shift", stat: "def", n: 2, dur: "perm", target: "self", cost: 1 },
};

/**
 * How many copies of each species the generated deck holds.
 *
 * Every species appears once so the whole roster is reachable, and the
 * cheapest species appear twice so the early turns have something to spend
 * two blocks on. Ties break on roster order, which makes the result stable
 * across loads — a deck that reshuffled its own composition every reload
 * would make a bug report impossible to reproduce.
 */
function assignCopies(roster) {
  const copies = new Map(roster.map((sp) => [sp.id, 1]));
  const extras = DECK_SIZE - roster.length;
  if (extras <= 0) return copies;

  const byCost = roster
    .map((sp, i) => ({ id: sp.id, min: sp.band.min, i }))
    .sort((a, b) => a.min - b.min || a.i - b.i)
    .slice(0, extras);
  for (const { id } of byCost) copies.set(id, copies.get(id) + 1);
  return copies;
}

/**
 * FIFTY SPECIES FOR ONE DEAL, when the roster has more than fifty.
 *
 * Only reached past DECK_SIZE species, so at 35 nothing here runs and every
 * deal is what it always was. The roster is ordered by band floor (ties on
 * roster order) and cut into fifty equal slices; the deal takes one species
 * from each slice, chosen by a generator seeded from the deal's own seed. So
 * the deck keeps the roster's cost curve — a deck of fifty picked uniformly
 * from 150 could come out all deep and sit in hand — and a deal replays from
 * its seed like everything else here.
 *
 * @param {Array} roster
 * @param {number} seed
 * @returns {string[]} DECK_SIZE species ids
 */
function spreadKeys(roster, seed) {
  const byCost = roster
    .map((sp, i) => ({ id: sp.id, min: sp.band.min, i }))
    .sort((a, b) => a.min - b.min || a.i - b.i);
  const rng = makeRng((seed ^ 0x5ca1ab1e) >>> 0);
  const out = [];
  for (let k = 0; k < DECK_SIZE; k++) {
    const lo = Math.floor((k * byCost.length) / DECK_SIZE);
    const hi = Math.floor(((k + 1) * byCost.length) / DECK_SIZE);
    out.push(byCost[lo + Math.floor(rng() * (hi - lo))].id);
  }
  return out;
}

/**
 * Register the roster with the engine and hand back what the page needs.
 *
 * @param {Array} roster  data/daglings.json, as loadRoster() returns it
 * @returns {{ keys: string[], speciesById: Map, deckFor: (seed: number) => object[] }}
 */
export function registerRoster(roster) {
  const copies = assignCopies(roster);
  const keys = [];

  for (const sp of roster) {
    registerSpecies(sp.id, {
      name: sp.name,
      type: sp.type,
      band: [sp.band.min, sp.band.max],
      copies: copies.get(sp.id),
      ability: ABILITIES[sp.id] ?? null,
      // The roster's lineage is the engine's evolution line, unchanged.
      ...(sp.evolves_from ? { evolvesFrom: sp.evolves_from } : {}),
    });
    keys.push(sp.id);
  }

  return {
    keys,
    speciesById: new Map(roster.map((sp) => [sp.id, sp])),
    /* One seeded deck of real species. Both players draw from the same pool
       but with different seeds, exactly as buildDeck's own callers do. */
    // buildDeck(seed, keys) — the old middle `rates` argument is gone; rates
  // live in js/roll.js now. See the note above rollCard in battle-engine.js.
  deckFor: (seed) =>
    buildDeck(seed >>> 0, roster.length > DECK_SIZE ? spreadKeys(roster, seed >>> 0) : keys),
  };
}
