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
 *
 * ==========================================================================
 * THE MINT CONTRACT — `rollFor(species, seed)` IS PURE. DO NOT BREAK IT.
 * ==========================================================================
 *
 * Same species and same seed produce the same individual, on any engine, for
 * ever. There is no `Math.random()` anywhere inside `rollFor` and none may be
 * added — not "just for a default", not in a helper it calls.
 *
 * This is not tidiness. **The mint server will call `rollFor` with a seed
 * derived from the purchase transaction hash**, so a buyer can recompute their
 * own card from data already on the chain and check that what they were handed
 * is what the roll actually produced. One unseeded call anywhere beneath
 * `rollFor` turns that from something a buyer can verify into something they
 * have to take on trust, and it would do so silently: the cards would still
 * look right.
 *
 * The arithmetic is explicit 32-bit (`Math.imul`, `>>> 0`) for the same
 * reason — the server and the browser have to agree exactly, not approximately.
 *
 * THE ONE `Math.random()` IN THIS FILE is `openPack`'s default seed
 * (`Date.now()-Math.random()`), which exists so a local demo pack is not
 * reproducible. It sits in an argument default, outside `rollFor`, and the
 * mint path passes its own seed instead of using it. Keep it there.
 *
 * SINGLE SOURCE OF TRUTH. This module is the only place card rolls are
 * defined. `js/battle-engine.js` imports `rollFor`/`rollFinish` from here for
 * its fallback decks rather than keeping its own copies — it used to, and the
 * two drifted (a 1/30 extreme rate against this file's 1/200, and a gold gate
 * with no upper bound that mislabelled purples). `scripts/battle-rules.test.mjs`
 * asserts the two agree, so they cannot drift again quietly.
 */

/* --------------------------------------------------------------- tuning --
   RULES §3b: level weighted low, mirroring real chain width — high widths
   are rare for the same reason the chain rarely runs 16 wide. */
export const LEVEL_BIAS = 2.4; // >1 biases toward the band's floor

/* RULES §5: the point budget is 2 x level, split between attack and defense,
   weighted to the middle. Higher = tighter around an even split. */
export const SPLIT_SAMPLES = 3;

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
/* Exported so `scripts/battle-rules.test.mjs` can assert the battle engine has
   no second copy of it. That is the constant the two implementations differed
   on most: the engine had 1/30, six and a half times more often. */
export const EXTREME_RATE = 1 / 200;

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

   Holo and red are flat per-card rates, straight from RULES §3b:
   blue holo 1/20, red 1/100.

   GOLD AND PURPLE ARE NOT FINISHES AND HAVE NO RATES. RULES §3b and §3c:

     "Gold — a red card, level 10 to 15, with a true extreme roll (x/0 or
      0/x). Emergent from red x extreme x level gate, not assigned. A red
      extreme below level 10 is still red, not gold; a red extreme at level
      16 is purple, which is where gold's ceiling comes from."   (§3b)

     "Purple — a red card, at level 16 exactly, with a true extreme roll.
      Instead of gold, not above it."                            (§3c)

   So both are STATES OF A RED, decided by three rolls that already exist —
   the finish roll, the level roll and the split roll. There is nothing here
   to tune: gold's frequency is 1/100 x P(10 <= level <= 15) x EXTREME_RATE,
   purple's is 1/100 x P(level = 16) x EXTREME_RATE, and they move only if
   one of those moves. That makes a natural gold astronomically rare, which
   is the point — and purple rarer still.

   PURPLE IS LIVE AS OF THE FIRST BAND-16 SPECIES. It was unpullable by
   construction for a long time — no species band reached 16, so P(level = 16)
   was zero and no pack could produce one. Forgekin (10-16) and Overvolt
   (10-16) ended that; the finish had existed, rendered and been legal the
   whole time, waiting for exactly this.

   Nothing here changed to allow it and nothing should: purple's rate is still
   1/100 x P(level = 16) x EXTREME_RATE, and it moved off zero because a band
   moved, which is the only lever it was ever meant to have. Measured on the
   two Titan-band species: P(level = 16) is about 6.2%, so a purple is roughly
   1 in 320,000 pulls OF THOSE SPECIES. Every other species still cannot
   produce one, and that remains correct.

   THERE IS NO PACK GUARANTEE. Finishes roll purely at their own rates, so a
   pack with no foil in it is a normal outcome and happens often at ten cards.
*/
export const PULL_RATES = { red: 1 / 100, holo: 1 / 20 };

/** The level floor of the gold gate (RULES §3b). */
export const GOLD_LEVEL = 10;
/** PURPLE — the apex. A red extreme at exactly the maximum level. */
export const PURPLE_LEVEL = 16;

/** A true extreme roll: all the points on one side (x/0 or 0/x). */
const isExtreme = (roll) => roll.atk === 0 || roll.def === 0;

/**
 * Purple: a red, at level 16 exactly, with a true extreme split.
 *
 * It is not a rarer gold, it is INSTEAD of gold — which is why gold's own
 * gate now has a ceiling. Both are emergent states of a red, decided by the
 * individual underneath, and neither has a rate of its own.
 */
export function isPurpleRoll(roll) {
  return roll.level === PURPLE_LEVEL && isExtreme(roll);
}

/**
 * Gold: a red extreme from level 10 up to but NOT including 16 — 16 is
 * purple's.
 *
 * Exported alongside isPurpleRoll because these two are the definition of a
 * legal gold and a legal purple, and more than one place needs them: the roll
 * engine to produce them, and the ledger to check that none of the impossible
 * ones are sitting in a deck.
 */
export function isGoldRoll(roll) {
  return roll.level >= GOLD_LEVEL && roll.level < PURPLE_LEVEL && isExtreme(roll);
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
  // One roll decides red. Gold and purple are simply what a red is CALLED
  // when the individual underneath it clears their gates — purple first,
  // because it takes the top of gold's range away from it.
  if (r < PULL_RATES.red) {
    if (isPurpleRoll(roll)) return "purple";
    if (isGoldRoll(roll)) return "gold";
    return "red";
  }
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
    /* PURPLE BELONGS IN THIS TABLE. Without it `rank[c.finish]` is undefined
       for a purple card, every comparison against it is false, and the one
       finish above gold could never be chosen as the pack's best card. */
    const rank = { plain: 0, holo: 1, red: 2, gold: 3, purple: 4 };
    const best = cards.reduce(
      (b, c, i) => (rank[c.finish] > rank[cards[b].finish] ? i : b),
      0
    );
    if (opts.force === "gold" || opts.force === "purple") {
      /* A forced gold or purple has to be a LEGAL one, not a label stuck on
         whatever was there. Stamping the finish alone mints a card the rules
         say cannot exist, and then the ledger is holding an impossible card.
         So the individual is rebuilt to satisfy the gate: a species whose
         band can actually reach the level, at that level, extreme split. */
      const purple = opts.force === "purple";
      const want = purple ? PURPLE_LEVEL : GOLD_LEVEL;
      const eligible = species.filter(
        (s) => s.band.max >= want && (purple || s.band.min < PURPLE_LEVEL)
      );
      if (!eligible.length) {
        /* SAY SO rather than fabricate. No species band reaches 16 yet, so a
           legal purple cannot exist — that is intentional, not a bug: purple
           debuts with the first Titan-band species. Forcing it must leave the
           pack alone rather than mint a card the rules forbid. */
        console.warn(
          `[roll] ?force=${opts.force}: no species has a band reaching level ` +
            `${want}, so a legal ${opts.force} cannot be fabricated. ` +
            (purple
              ? "Purple is unpullable until a band-16 species ships."
              : "") +
            " The pack was left as rolled."
        );
      } else {
        const sp = eligible[Math.floor(rng() * eligible.length)];
        const level = purple
          ? PURPLE_LEVEL
          : Math.min(PURPLE_LEVEL - 1, Math.max(GOLD_LEVEL, sp.band.min));
        cards[best] = {
          speciesId: sp.id,
          roll: { level, atk: 2 * level, def: 0 },
          finish: opts.force,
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
