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
