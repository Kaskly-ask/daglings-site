/**
 * DAGLINGS — roll generator.
 *
 * A species says what a creature IS. A roll is one individual of it.
 * Species carry no stats; every level/atk/def on a card comes from here.
 *
 * This is the same logic boosters will use, so it stays pure, seedable and
 * free of any DOM, fetch or rendering concern. Same seed in, same roll out —
 * which is what lets the site show a stable example individual per species
 * without storing one.
 *
 * Shape follows docs/DAGLINGS_RULES.md §3b and §5. The tuning constants below
 * are the parts those sections still mark OPEN; they are the knobs to turn in
 * playtest, and turning them changes nothing else.
 */

/* --------------------------------------------------------------- tuning --
   RULES §3b: level weighted low, mirroring real chain width — high widths
   are rare for the same reason the chain rarely runs 16 wide. */
const LEVEL_BIAS = 2.4; // >1 biases toward the band's floor

/* RULES §5: the point budget is 2 x level, split between attack and defense,
   weighted to the middle. Higher = tighter around an even split. */
const SPLIT_SAMPLES = 3;

/* RULES §3b: "Extreme should be its own fixed-rate roll (independent of
   level) so golds are uniformly findable across 10-16." So true extremes
   (x/0, 0/x) come only from this branch, never from the bell — the bell is
   clamped away from the ends to keep this rate exact.

   KNOWN TENSION, flagged rather than silently resolved. §3b also says true
   extremes should be the RAREST split. A rate that does not move with level
   cannot stay under the bell's tail at every budget: the bell thins as the
   budget grows, so at high levels a fixed rate will always overtake the
   near-extreme splits next to it. The two requirements genuinely conflict,
   and §5 marks the distribution shape OPEN.
   Resolved toward the fixed rate, because uniform gold findability across
   10-16 is the requirement with a stated purpose. Set low enough that true
   extremes stay the rarest outcome through the low and mid range; above
   roughly level 10 a 1/x split becomes rarer than x/0.
   Scale this with budget instead if "rarest at every level" wins. */
const EXTREME_RATE = 1 / 200;

/* ------------------------------------------------------------------ rng --
   Seeding is by value, so a string id and a number both work. */

/** FNV-1a over a string, to a uint32. */
function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** @param {string|number} seed @returns {number} uint32 */
export function hashSeed(seed) {
  return typeof seed === "number"
    ? Math.abs(Math.trunc(seed)) >>> 0
    : hashString(String(seed));
}

/**
 * mulberry32 — small, fast, good enough for card rolls, and deterministic
 * across engines (all arithmetic is explicit 32-bit).
 * @param {string|number} seed
 * @returns {() => number} uniform in [0, 1)
 */
export function makeRng(seed) {
  let a = hashSeed(seed) || 1;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------------------------------------------------------- rolls -- */

/**
 * Level within the species' band, weighted toward the floor.
 * The band is the ONLY gate on level — which is also what makes evolution
 * work with no extra code: a final form can't roll low because its floor is
 * high, and a base form can't roll high because its ceiling is low.
 *
 * @param {() => number} rng
 * @param {{min: number, max: number}} band
 * @returns {number}
 */
export function rollLevel(rng, band) {
  const min = Math.min(band.min, band.max);
  const max = Math.max(band.min, band.max);
  const span = max - min + 1;
  const biased = Math.pow(rng(), LEVEL_BIAS);
  return min + Math.min(span - 1, Math.floor(biased * span));
}

/**
 * Split 2 x level between attack and defense.
 * Middle-weighted, with true extremes on their own fixed rate.
 *
 * @param {() => number} rng
 * @param {number} level
 * @returns {{atk: number, def: number}}
 */
export function rollSplit(rng, level) {
  const budget = 2 * level;
  if (budget <= 0) return { atk: 0, def: 0 };

  // Fixed-rate true extreme, independent of level.
  if (rng() < EXTREME_RATE) {
    return rng() < 0.5
      ? { atk: budget, def: 0 }
      : { atk: 0, def: budget };
  }

  // Mean of N uniforms approximates a bell centred on an even split.
  let acc = 0;
  for (let i = 0; i < SPLIT_SAMPLES; i++) acc += rng();
  const mean = acc / SPLIT_SAMPLES;

  // Clamped off both ends so the bell never produces a true extreme; that
  // keeps EXTREME_RATE the actual rate rather than a floor on it.
  const atk = Math.min(budget - 1, Math.max(1, Math.round(mean * budget)));
  return { atk, def: budget - atk };
}

/**
 * One individual of a species.
 * @param {{id: string, band: {min: number, max: number}}} species
 * @param {string|number} [seed]  defaults to the species id, giving the
 *   stable example individual the site renders
 * @returns {{level: number, atk: number, def: number}}
 */
export function rollFor(species, seed) {
  const rng = makeRng(seed ?? species.id);
  const level = rollLevel(rng, species.band);
  const { atk, def } = rollSplit(rng, level);
  return { level, atk, def };
}

/* ---------------------------------------------------------------- packs ----
   PULL RATES ARE A LIVE DESIGN DECISION, NOT A DOC LOOKUP. The rules docs do
   not state any, so these are set here and this is the one place to change
   them.

   Holo and red are flat per-card rates, straight from RULES §3c:
   blue holo 1/20, red 1/100.

   GOLD IS NOT A FINISH AND HAS NO RATE. RULES §3c, locked:

     "Gold — a red card, level 10 or higher, with a true extreme roll
      (x/0 or 0/x). Emergent from red x extreme x level gate, not assigned.
      A red extreme below level 10 is still red, not gold."

   So gold is the rarest STATE OF A RED, decided by three independent rolls
   that already exist — the finish roll, the level roll and the split roll.
   There is nothing here to tune: its frequency is
   1/100 x P(level >= 10) x EXTREME_RATE, and it moves only if one of those
   three moves. That makes a natural gold astronomically rare, which is the
   point — gold is the mythic tier and ?force=gold covers demos.

   THERE IS NO PACK GUARANTEE. Finishes roll purely at their own rates, so a
   pack with no foil in it is a normal outcome and happens often at ten cards.
*/
export const PULL_RATES = { red: 1 / 100, holo: 1 / 20 };

/** The level half of the gold gate (RULES §3c). */
export const GOLD_LEVEL = 10;

/**
 * Does this individual satisfy the two roll-side halves of the gold gate?
 *
 * Exported because it is the definition of a legal gold, and more than one
 * place needs it — the roll engine to produce them and the ledger to check
 * that none of the impossible ones are still sitting in a deck.
 */
export function isGoldRoll(roll) {
  return roll.level >= GOLD_LEVEL && (roll.atk === 0 || roll.def === 0);
}

/** Cards in a sealed pack. */
export const PACK_SIZE = 10;

/**
 * @param {() => number} rng
 * @param {{level: number, atk: number, def: number}} roll  gold is a property
 *   of the individual, so the finish cannot be rolled before it exists.
 * @returns {"plain"|"holo"|"red"|"gold"}
 */
export function rollFinish(rng, roll) {
  const r = rng();
  // One roll decides red; gold is then simply what a red is called when the
  // individual underneath it happens to be level 10+ and a true extreme.
  if (r < PULL_RATES.red) return isGoldRoll(roll) ? "gold" : "red";
  if (r < PULL_RATES.red + PULL_RATES.holo) return "holo";
  return "plain";
}

/**
 * Roll a whole pack.
 *
 * Unseeded by default — a real pack is not reproducible. Pass a seed only for
 * tests; `force` upgrades the best card in the pack, for walking the rare
 * moments without opening a hundred packs.
 *
 * @param {Array} species  the roster
 * @param {{seed?: string|number, force?: "holo"|"red"|"gold"}} [opts]
 * @returns {Array<{speciesId: string, roll: object, finish: string}>}
 */
export function openPack(species, opts = {}) {
  const rng = makeRng(opts.seed ?? `${Date.now()}-${Math.random()}`);
  const cards = [];
  for (let i = 0; i < PACK_SIZE; i++) {
    const sp = species[Math.floor(rng() * species.length)];
    const roll = rollFor(sp, `${sp.id}-${rng()}`);
    cards.push({ speciesId: sp.id, roll, finish: rollFinish(rng, roll) });
  }

  if (opts.force) {
    const rank = { plain: 0, holo: 1, red: 2, gold: 3 };
    const best = cards.reduce(
      (b, c, i) => (rank[c.finish] > rank[cards[b].finish] ? i : b),
      0
    );
    if (opts.force === "gold") {
      /* A forced gold has to be a LEGAL gold, not a gold label stuck on
         whatever was there. Stamping the finish alone mints a card the rules
         say cannot exist — level under 10, or a split that is not a true
         extreme — and then the ledger is holding an impossible card. So the
         individual is rebuilt to satisfy the gate: a species whose band can
         actually reach level 10, at that level, with a true extreme split. */
      const eligible = species.filter((s) => s.band.max >= GOLD_LEVEL);
      if (eligible.length) {
        const sp = eligible[Math.floor(rng() * eligible.length)];
        const level = Math.max(GOLD_LEVEL, sp.band.min);
        cards[best] = {
          speciesId: sp.id,
          roll: { level, atk: 2 * level, def: 0 },
          finish: "gold",
        };
      }
    } else {
      cards[best].finish = opts.force;
    }
  }
  return cards;
}

/**
 * The invariants a roll must satisfy. The card component renders whatever it
 * is handed, so this is for callers, tests and future booster code.
 * @returns {string[]} empty when the roll is legal
 */
export function validateRoll(species, roll) {
  const errors = [];
  const { min, max } = species.band;
  if (!Number.isInteger(roll.level) || roll.level < min || roll.level > max) {
    errors.push(
      `level ${roll.level} outside ${species.id} band ${min}-${max}`
    );
  }
  if (!Number.isInteger(roll.atk) || !Number.isInteger(roll.def) ||
      roll.atk < 0 || roll.def < 0) {
    errors.push(`atk/def must be non-negative integers`);
  }
  if (roll.atk + roll.def !== 2 * roll.level) {
    errors.push(
      `atk ${roll.atk} + def ${roll.def} must equal 2 x level (${2 * roll.level})`
    );
  }
  return errors;
}
