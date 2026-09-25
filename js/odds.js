/**
 * DAGLINGS — the published pack odds.
 *
 * ==========================================================================
 * NO RATE IS TYPED IN THIS FILE. EVERY NUMBER IS DERIVED FROM js/roll.js.
 * ==========================================================================
 *
 * This module exists so that the odds panel on the shop, the full table on
 * rules.html and the finish note in Daglabs are all THE SAME ARITHMETIC over
 * the engine's own constants — not three prose sentences that were true when
 * somebody wrote them.
 *
 * That is not a tidiness preference. Apple's guideline 3.1.1 and Google Play's
 * policy both require the odds to be disclosed before purchase, China and South
 * Korea require it in law, and the Korea Fair Trade Commission fined Nexon
 * about US$8.9M in January 2024 for disclosing *incorrect* probabilities. A
 * hand-typed rate is a rate that can drift from the engine while the page keeps
 * claiming it, and the page claiming it is the part that is illegal. So:
 *
 *   * `PULL_RATES`, `EXTREME_RATE`, `LEVEL_BIAS`, `GOLD_LEVEL`, `PURPLE_LEVEL`
 *     and `PACK_SIZE` are imported, never restated.
 *   * The level distribution is computed from `rollLevel`'s own formula, in
 *     closed form, so it cannot be a sampled approximation of it either.
 *   * `scripts/odds.test.mjs` checks the closed form against the engine by
 *     actually rolling packs, and fails if either side moves. That is the drift
 *     test, and it fails whichever side drifted.
 *
 * Pure, DOM-free and node-importable, for the same reason `js/roll.js` is.
 *
 * ==========================================================================
 * WHAT GOLD AND PURPLE ARE, BECAUSE IT DECIDES THE WHOLE SHAPE OF THIS FILE
 * ==========================================================================
 *
 * They have no rates of their own (RULES §3b, §3c). A gold is what a RED is
 * called when the individual underneath it happens to sit at level 10-15 with a
 * true extreme split; a purple is the same thing at level 16 exactly. So their
 * probabilities are products of three rolls that already exist, and they cannot
 * be tuned — they move only when a rate, a bias or a species BAND moves.
 *
 * Which means the roster is an input. `openPack` picks a species uniformly at
 * random, so P(level = 16) is the average over species of P(level = 16 | that
 * species' band) — and it is zero for every species whose band stops short of
 * 16. Adding one band-16 species changes the published purple rate, with no
 * code change anywhere. That is correct and it is why this takes the species
 * list as an argument rather than importing it.
 */

import {
  EXTREME_RATE,
  GOLD_LEVEL,
  LEVEL_BIAS,
  PACK_SIZE,
  PULL_RATES,
  PURPLE_LEVEL,
} from "./roll.js";

/* ------------------------------------------------------------- the levels --
   `rollLevel` is:

     level = min + min(span - 1, floor(u ** LEVEL_BIAS * span))

   for u uniform in [0, 1). So the k-th level of the band is drawn exactly when

     k <= u ** b * span < k + 1        i.e.   (k/span) ** (1/b) <= u < ((k+1)/span) ** (1/b)

   which gives a closed form for each level's probability. The `min(span - 1, …)`
   clamp only ever catches u = 1, which a half-open uniform never returns, so it
   changes nothing here — but it is why the top level is not a special case.

   CLOSED FORM, NOT SAMPLING, on purpose: a published probability that is itself
   an estimate is a probability nobody can check against the engine, and the
   engine's is exact. */

/**
 * P(level = L) for one species' band, as a Map.
 * @param {{min: number, max: number}} band
 * @returns {Map<number, number>}
 */
export function levelDistribution(band) {
  const min = Math.min(band.min, band.max);
  const max = Math.max(band.min, band.max);
  const span = max - min + 1;
  const out = new Map();
  const edge = (k) => (k / span) ** (1 / LEVEL_BIAS);
  for (let k = 0; k < span; k++) out.set(min + k, edge(k + 1) - edge(k));
  return out;
}

/**
 * P(level satisfies `pred`) averaged over the roster, weighting every species
 * equally — because `openPack` picks one uniformly.
 *
 * @param {Array<{band: {min: number, max: number}}>} species
 * @param {(level: number) => boolean} pred
 */
export function levelChance(species, pred) {
  if (!species?.length) return 0;
  let acc = 0;
  for (const sp of species) {
    for (const [level, p] of levelDistribution(sp.band)) {
      if (pred(level)) acc += p;
    }
  }
  return acc / species.length;
}

/* -------------------------------------------------------------- the finish --
   `rollFinish` takes ONE rng draw and reads it against cumulative thresholds:

     r < red                 -> red, or gold/purple if the individual qualifies
     r < red + holo          -> holo
     otherwise               -> plain

   The individual is rolled BEFORE the finish and the two draws are independent,
   so P(gold) really is the plain product P(red) x P(10 <= L <= 15) x P(extreme).
   No conditioning, no correlation to model. */

/**
 * Everything the site is allowed to say about a pack, derived.
 *
 * @param {Array<{band: {min: number, max: number}}>} species  the roster
 * @returns {object} per-card and per-pack probabilities, plus the constants
 *   they came from so a caller can print the gate as well as the number.
 */
export function packOdds(species) {
  const red = PULL_RATES.red;
  const holo = PULL_RATES.holo;

  /* Gold's level window is [GOLD_LEVEL, PURPLE_LEVEL), half-open: a red extreme
     at 16 is a purple INSTEAD of a gold, which is where gold's ceiling comes
     from. Written as the engine writes it (isGoldRoll / isPurpleRoll) rather
     than as "10 to 15", so moving PURPLE_LEVEL moves both. */
  const pGoldLevel = levelChance(species, (L) => L >= GOLD_LEVEL && L < PURPLE_LEVEL);
  const pPurpleLevel = levelChance(species, (L) => L === PURPLE_LEVEL);

  const gold = red * pGoldLevel * EXTREME_RATE;
  const purple = red * pPurpleLevel * EXTREME_RATE;
  /* A red that is neither. Subtracted rather than computed, so the four red
     outcomes sum to P(red) by construction and cannot drift apart. */
  const redPlain = red - gold - purple;
  const plain = 1 - red - holo;

  const perCard = { plain, holo, red: redPlain, gold, purple };

  /* PER PACK, and the ten cards are independent — `openPack` rolls each one
     from the same rng with no memory and no guarantee, which is exactly why
     "some packs have none" is true and has to stay sayable. */
  const atLeastOne = (p) => 1 - (1 - p) ** PACK_SIZE;
  const perPack = {
    holo: atLeastOne(holo),
    redOrBetter: atLeastOne(red),
    gold: atLeastOne(gold),
    purple: atLeastOne(purple),
    /* The honest one, and the reason there is no guarantee to claim: P(not one
       single foil in ten cards). It is the largest number in this whole object
       and it belongs on the purchase screen beside the rest. */
    noFoil: (1 - holo - red) ** PACK_SIZE,
  };

  return {
    perCard,
    perPack,
    packSize: PACK_SIZE,
    /* The gates, so a caller can explain a number instead of only printing it. */
    gates: {
      extremeRate: EXTREME_RATE,
      goldLevels: [GOLD_LEVEL, PURPLE_LEVEL - 1],
      purpleLevel: PURPLE_LEVEL,
      levelBias: LEVEL_BIAS,
      pGoldLevel,
      pPurpleLevel,
      /* How many species can produce a purple at all. Zero of them for most of
         this project's life, and the number the rules page's note is about. */
      purpleSpecies: species.filter((s) => s.band.max >= PURPLE_LEVEL).length,
      speciesCount: species.length,
    },
  };
}

/* ------------------------------------------------------------- the wording --
   Newall, Walasek & Ludvig (Addiction, 2020) found 66.5% of people read a
   "house edge" statement correctly against 45.6% for "return-to-player" — the
   concrete framing wins. So every number gets a "1 in N" sentence AND its
   percentage: the sentence is what is understood, the percentage is what is
   auditable. Neither is a substitute for the other. */

/**
 * Above this, "1 in N" stops being a sentence anybody reads.
 *
 * Blue is 93% of cards, and "about 1 in 1.1 cards is a blue" is technically
 * true and completely useless — a majority outcome is described by its share,
 * not by a reciprocal. Rows above this threshold print their percentage and no
 * phrase, and `oneInPhrase` returns null for them so a caller cannot
 * accidentally print one.
 */
export const COMMON_ABOVE = 0.5;

/**
 * "1 in 20", rounded to something a person can hold.
 *
 * THE ROUNDING IS ALWAYS **DOWN**, never to nearest: `Math.floor` of 1/p, so a
 * printed N is never larger than the true 1/p and the outcome is never
 * advertised as commoner than the engine makes it. That is the one direction a
 * disclosure must not err in, and it is asserted in scripts/odds.test.mjs.
 *
 * (Rounding to nearest broke exactly this on the first attempt: blue's true
 * 1-in-1.075 printed as "1 in 1.1", which claims blue is rarer than it is —
 * harmless on blue and the same bug that would have understated a gold.)
 */
export function oneIn(p) {
  if (!(p > 0)) return null;
  const n = 1 / p;
  if (n < 10) return Math.floor(n * 10) / 10;
  if (n < 1000) return Math.floor(n);
  // Two significant figures above a thousand: "1 in 320,000" reads; "1 in
  // 322,581" reads as a measurement, which it is not — it is a model's output.
  const mag = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.floor(n / mag) * mag;
}

const FMT = new Intl.NumberFormat("en-US");

/**
 * "about 1 in 20".
 *
 * Null when the outcome is impossible (nothing to say) and null when it is a
 * majority (see COMMON_ABOVE — a reciprocal is the wrong shape for it).
 */
export function oneInPhrase(p) {
  if (!(p > 0) || p > COMMON_ABOVE) return null;
  const n = oneIn(p);
  return n == null ? null : `about 1 in ${FMT.format(n)}`;
}

/**
 * A percentage with enough figures to be worth printing.
 *
 * Two significant figures, never "0.00%": a rate that rounds to zero at two
 * decimals is exactly the rate a buyer most needs stated, so it gets as many
 * places as it takes.
 */
export function showPercent(p) {
  if (!(p > 0)) return "0%";
  if (p >= 0.1) return `${(p * 100).toFixed(1)}%`;
  if (p >= 0.001) return `${(p * 100).toFixed(2)}%`;
  const places = Math.min(10, Math.ceil(-Math.log10(p * 100)) + 1);
  return `${(p * 100).toFixed(places)}%`;
}

/** The finishes, in the order every surface on the site lists them. */
export const FINISH_ORDER = ["plain", "holo", "red", "gold", "purple"];

export const FINISH_LABEL = {
  plain: "Blue",
  holo: "Blue holo",
  red: "Red",
  gold: "Gold",
  purple: "Purple",
};

/**
 * The rows the shop panel and the rules table both print.
 *
 * ONE LIST, TWO SURFACES. The panel shows the whole thing and the table adds
 * the gate column; neither has its own copy of the numbers, so the summary on
 * the purchase screen cannot say something different from the full disclosure
 * it links to. That mismatch is the specific failure the Nexon fine was for.
 *
 * @param {object} odds  from packOdds()
 */
export function oddsRows(odds) {
  return FINISH_ORDER.map((finish) => {
    const p = odds.perCard[finish];
    return {
      finish,
      label: FINISH_LABEL[finish],
      perCard: p,
      /* Null on a majority outcome and on an impossible one. A row always has a
         percentage; only some rows have a sentence. */
      phrase: oneInPhrase(p),
      percent: showPercent(p),
      common: p > COMMON_ABOVE,
      /* An outcome no species can currently produce. Purple was this for most
         of the project — the finish existed, rendered and was legal, and no
         band reached 16 — and a table that printed "0%" beside it with no
         explanation would read as a bug rather than as the truth. */
      impossible: !(p > 0),
    };
  });
}

/**
 * The one-line summary, for the panel's head.
 *
 * It leads with the holo rate because that is the outcome a buyer will actually
 * meet, and it ends on the foilless pack because that is the outcome they will
 * meet most often. Leading with gold would be showing them the top result,
 * which Cordes, Dertwinkel-Kalt & Werner (JEBO, 2024) measured as raising
 * willingness to pay by about 45% on its own — the same distortion as hiding
 * the odds outright. The rare rows are all still in the table below; they are
 * just not the headline.
 */
export function summaryLine(odds) {
  const holo = oneInPhrase(odds.perCard.holo);
  const noFoil = Math.round(odds.perPack.noFoil * 100);
  return (
    `${cap(holo)} cards is a holo and ${oneInPhrase(odds.perCard.red)} is a red. ` +
    `${noFoil}% of packs contain no foil at all.`
  );
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
