/**
 * THE DRIFT TEST FOR THE PUBLISHED ODDS.
 *
 * The shop prints a probability above its Buy button. That number is a claim
 * about what the roll engine does, and the Korea Fair Trade Commission fined
 * Nexon about US$8.9M in January 2024 for getting that claim wrong — not for
 * the rates themselves, for *disclosing incorrect probabilities*. So the claim
 * needs a test, and the test has to be able to fail in both directions:
 *
 *   * `js/roll.js` changes a rate, a bias or the pack size, and `js/odds.js`'s
 *     closed form no longer describes it.
 *   * `js/odds.js`'s arithmetic is wrong in the first place.
 *   * A species band moves, changing P(level = 16) and therefore the published
 *     purple rate, and nothing noticed.
 *   * Somebody types a rate into a page again instead of reading it from here.
 *
 * Which is why this does not compare `odds.js` against a table of expected
 * numbers — a table is a third copy that drifts too. It compares `odds.js`
 * against **the engine actually rolling packs**. Empirical against analytic.
 *
 * ==========================================================================
 * WHAT THIS CATCHES, AND WHAT IT CANNOT — verified, not assumed.
 * ==========================================================================
 *
 * Both were checked by actually breaking the engine and watching what happened:
 *
 *   MOVING A CONSTANT does NOT fail this, and that is correct. Setting
 *   `PULL_RATES.holo` to 1/15 leaves every check green, because `odds.js` reads
 *   the same constant `rollFinish` does — so the published figure moves with it
 *   and the two still agree. There is nothing to drift. That is the whole point
 *   of importing rather than restating, and a test that failed here would be
 *   testing that nobody ever retunes the game.
 *
 *   CHANGING THE SHAPE of the roll DOES fail it, immediately. Widening the holo
 *   branch to `red + holo * 1.6` without touching a constant took check 2 to
 *   "published 0.940000, engine rolled 0.909865" and check 4 to "no foil:
 *   published 0.53862, engine rolled 0.38682". That is the drift that can
 *   actually happen — a pity rule, a pack guarantee, a reordered branch, a
 *   finish that starts depending on level — and it is caught in one run.
 *
 *   A RATE TYPED INTO A PAGE is caught by check 6, which is a separate
 *   mechanism because it is a separate failure: prose does not import anything,
 *   so no amount of arithmetic checking reaches it. That is the one that had
 *   already happened (js/daglabs.js, "Roughly one in twenty").
 *
 * So: checks 1-5 keep `odds.js` an honest description of the engine, check 6
 * keeps the pages reading from `odds.js`, and between them the number above the
 * Buy button cannot say something the engine does not do.
 *
 *   node scripts/odds.test.mjs
 *
 * Part of `npm test`.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  EXTREME_RATE,
  GOLD_LEVEL,
  LEVEL_BIAS,
  PACK_SIZE,
  PULL_RATES,
  PURPLE_LEVEL,
  makeRng,
  openPack,
  rollLevel,
} from "../js/roll.js";
import {
  levelDistribution,
  oddsRows,
  oneIn,
  packOdds,
  showPercent,
  summaryLine,
} from "../js/odds.js";

const species = JSON.parse(readFileSync(new URL("../data/daglings.json", import.meta.url)));

let failures = 0;
function check(name, fn) {
  try {
    fn();
    console.log(`ok    ${name}`);
  } catch (e) {
    failures++;
    console.log(`FAIL  ${name}`);
    console.log(`        ${e.message.split("\n").join("\n        ")}`);
  }
}

/* ========================================================================== */
/* 1. The level distribution is the one rollLevel actually draws.             */
/* ========================================================================== */

/* Every distinct band on the roster, sampled through the real rollLevel and
   compared with the closed form. This is the part of odds.js most likely to be
   subtly wrong — the inverse of a power-biased uniform is easy to get backwards
   and still look plausible — and the only way to know is to ask the engine. */
check("levelDistribution matches rollLevel, band by band", () => {
  const bands = [...new Set(species.map((s) => `${s.band.min}-${s.band.max}`))].map((k) => {
    const [min, max] = k.split("-").map(Number);
    return { min, max };
  });

  const N = 200_000;
  for (const band of bands) {
    const rng = makeRng(`level-${band.min}-${band.max}`);
    const seen = new Map();
    for (let i = 0; i < N; i++) {
      const L = rollLevel(rng, band);
      seen.set(L, (seen.get(L) ?? 0) + 1);
    }
    for (const [level, p] of levelDistribution(band)) {
      const got = (seen.get(level) ?? 0) / N;
      /* Three standard errors, floored so a near-zero cell is not held to an
         impossible absolute tolerance. */
      const tol = Math.max(0.002, 3 * Math.sqrt((p * (1 - p)) / N));
      assert.ok(
        Math.abs(got - p) <= tol,
        `band ${band.min}-${band.max}, level ${level}: ` +
          `closed form ${p.toFixed(5)}, engine rolled ${got.toFixed(5)} (tol ${tol.toFixed(5)})`
      );
    }
    /* And nothing outside the band, ever — the band is the only gate on level
       and the whole evolution design rests on that. */
    for (const level of seen.keys()) {
      assert.ok(
        level >= band.min && level <= band.max,
        `band ${band.min}-${band.max} produced level ${level}`
      );
    }
  }
});

/* ========================================================================== */
/* 2. The published per-card finish rates are what openPack produces.         */
/* ========================================================================== */

check("per-card finish rates match openPack", () => {
  const odds = packOdds(species);

  /* 40,000 packs — 400,000 cards. Enough to pin plain, holo and red hard.
     Gold and purple are far too rare to see here and are checked separately
     below, by their factors, which is the only honest way to check a 1-in-a-few
     -hundred-thousand event without a supercomputer. */
  const PACKS = 40_000;
  const tally = { plain: 0, holo: 0, red: 0, gold: 0, purple: 0 };
  let cards = 0;
  for (let i = 0; i < PACKS; i++) {
    for (const c of openPack(species, { seed: `odds-${i}` })) {
      tally[c.finish] = (tally[c.finish] ?? 0) + 1;
      cards++;
    }
  }

  assert.equal(cards, PACKS * PACK_SIZE, "openPack deals PACK_SIZE cards");

  for (const finish of ["plain", "holo", "red"]) {
    const p = odds.perCard[finish];
    const got = tally[finish] / cards;
    const tol = 4 * Math.sqrt((p * (1 - p)) / cards);
    assert.ok(
      Math.abs(got - p) <= tol,
      `${finish}: published ${p.toFixed(6)} (${showPercent(p)}), ` +
        `engine rolled ${got.toFixed(6)} over ${cards} cards (tol ${tol.toFixed(6)})`
    );
  }

  /* The five outcomes are exhaustive and mutually exclusive, so they sum to 1.
     A rate added to rollFinish without a row here would break this. */
  const sum = Object.values(odds.perCard).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1) < 1e-12, `per-card rates sum to ${sum}, not 1`);
});

/* ========================================================================== */
/* 3. Gold and purple: checked by their FACTORS, not by sampling them.        */
/* ========================================================================== */

/* A purple is roughly one card in a few hundred thousand, so no test is going
   to observe one often enough to measure. But it has no rate of its own — it is
   P(red) x P(level = 16) x P(extreme), and every one of those three IS
   measurable. So each factor is checked against the engine and the product is
   checked against odds.js. That covers the same ground without pretending to
   sample a needle. */
check("gold and purple are the product of three measurable factors", () => {
  const odds = packOdds(species);
  const { pGoldLevel, pPurpleLevel } = odds.gates;

  // The extreme rate, straight out of rollSplit, through openPack's own cards.
  const PACKS = 40_000;
  let extremes = 0;
  let cards = 0;
  for (let i = 0; i < PACKS; i++) {
    for (const c of openPack(species, { seed: `extreme-${i}` })) {
      if (c.roll.atk === 0 || c.roll.def === 0) extremes++;
      cards++;
    }
  }
  const gotExtreme = extremes / cards;
  const tolE = 4 * Math.sqrt((EXTREME_RATE * (1 - EXTREME_RATE)) / cards);
  assert.ok(
    Math.abs(gotExtreme - EXTREME_RATE) <= tolE,
    `extreme rate: constant ${EXTREME_RATE}, engine rolled ${gotExtreme.toFixed(6)} ` +
      `(tol ${tolE.toFixed(6)}). The bell is supposed to be clamped off both ends so ` +
      `EXTREME_RATE is the actual rate and not a floor on it.`
  );

  // The two level windows, measured the same way.
  let atGold = 0;
  let atPurple = 0;
  for (let i = 0; i < PACKS; i++) {
    for (const c of openPack(species, { seed: `lvl-${i}` })) {
      if (c.roll.level >= GOLD_LEVEL && c.roll.level < PURPLE_LEVEL) atGold++;
      if (c.roll.level === PURPLE_LEVEL) atPurple++;
    }
  }
  for (const [name, p, got] of [
    ["P(gold's level window)", pGoldLevel, atGold / cards],
    ["P(level = PURPLE_LEVEL)", pPurpleLevel, atPurple / cards],
  ]) {
    const tol = Math.max(0.0004, 4 * Math.sqrt((p * (1 - p)) / cards));
    assert.ok(
      Math.abs(got - p) <= tol,
      `${name}: published ${p.toFixed(6)}, engine rolled ${got.toFixed(6)} (tol ${tol.toFixed(6)})`
    );
  }

  // And the products are what odds.js publishes.
  assert.ok(
    Math.abs(odds.perCard.gold - PULL_RATES.red * pGoldLevel * EXTREME_RATE) < 1e-15,
    "gold is not P(red) x P(level window) x P(extreme)"
  );
  assert.ok(
    Math.abs(odds.perCard.purple - PULL_RATES.red * pPurpleLevel * EXTREME_RATE) < 1e-15,
    "purple is not P(red) x P(level = 16) x P(extreme)"
  );
});

/* ========================================================================== */
/* 4. Per-pack figures, and the foilless pack in particular.                 */
/* ========================================================================== */

/* "Some packs have none" is printed on the shop and is the single most
   load-bearing honest sentence there, because it is what stands in for a
   guarantee the engine does not give. If it ever stops being true — a pity rule
   lands, say (research rec 10) — this goes red, and it should. */
check("per-pack figures match, including the foilless pack", () => {
  const odds = packOdds(species);
  const PACKS = 40_000;
  let noFoil = 0;
  let withHolo = 0;
  let withRedOrBetter = 0;
  for (let i = 0; i < PACKS; i++) {
    const pack = openPack(species, { seed: `pack-${i}` });
    if (pack.every((c) => c.finish === "plain")) noFoil++;
    if (pack.some((c) => c.finish === "holo")) withHolo++;
    if (pack.some((c) => ["red", "gold", "purple"].includes(c.finish))) withRedOrBetter++;
  }
  for (const [name, p, got] of [
    ["no foil at all", odds.perPack.noFoil, noFoil / PACKS],
    ["at least one holo", odds.perPack.holo, withHolo / PACKS],
    ["at least one red or better", odds.perPack.redOrBetter, withRedOrBetter / PACKS],
  ]) {
    const tol = 4 * Math.sqrt((p * (1 - p)) / PACKS);
    assert.ok(
      Math.abs(got - p) <= tol,
      `${name}: published ${p.toFixed(5)}, engine rolled ${got.toFixed(5)} (tol ${tol.toFixed(5)})`
    );
  }
  assert.ok(
    odds.perPack.noFoil > 0,
    "P(foilless pack) is zero, so the shop's 'some packs have none' is now a lie"
  );
});

/* ========================================================================== */
/* 5. The rounding never overstates a rare pull.                             */
/* ========================================================================== */

check("'1 in N' never claims an outcome is commoner than it is", () => {
  const odds = packOdds(species);
  for (const row of oddsRows(odds)) {
    if (!(row.perCard > 0)) continue;
    const n = oneIn(row.perCard);
    /* Printed N must be <= the true 1/p, so "1 in 20" for a true 1 in 20.4 is
       fine and "1 in 21" would not be. Erring the other way would advertise a
       gold as commoner than the engine makes it, which is the one direction a
       disclosure must never round in. */
    assert.ok(
      n <= 1 / row.perCard + 1e-9,
      `${row.label}: prints "1 in ${n}" for a true 1 in ${(1 / row.perCard).toFixed(1)} — ` +
        `that overstates how often it comes out`
    );
  }
});

/* ========================================================================== */
/* 6. NO PAGE MAY TYPE A RATE. Every surface reads it from js/odds.js.        */
/* ========================================================================== */

/* This is the rule the whole file exists to protect, and it is the one that was
   actually broken: js/daglabs.js carried "Roughly one in twenty" as prose, and
   nothing on earth would have noticed if PULL_RATES.holo had moved.
   Prose rates in a page are unauditable by construction, so they are banned and
   the ban is enforced here rather than remembered. */
check("no page hardcodes a pull rate in prose", () => {
  const FILES = [
    "../js/daglabs.js",
    "../js/shop-page.js",
    "../js/responsible-panel.js",
    "../js/rules.js",
    "../js/open.js",
    "../shop.html",
    "../rules.html",
    "../index.html",
    "../daglabs.html",
  ];
  /* Written-out rates, which is the form that actually shipped. Digit forms like
     "1/20" are left alone: they appear in the RULES citations inside js/roll.js's
     own comments, which is where they belong. */
  const BANNED = /\b(one|1) in (a hundred|a thousand|thousands|twenty|fifty|ten|two hundred)\b/i;

  /* COMMENTS ARE EXEMPT, and they have to be: the ban is on prose that reaches a
     reader, and the note in js/daglabs.js that explains why the rate was taken
     out necessarily quotes the sentence it removed. Banning it there would mean
     the rule could not be written down next to the code it governs.

     A line filter, not a parser. It catches the form that actually shipped — a
     rate inside a string literal or in HTML body text — and it would miss one
     hidden in a template literal that happens to start with `*`. That is a
     trade worth making for a check nobody has to maintain a tokenizer for. */
  const isComment = (line) => {
    const t = line.trim();
    return (
      t.startsWith("//") ||
      t.startsWith("*") ||
      t.startsWith("/*") ||
      t.startsWith("<!--") ||
      t.startsWith("-->")
    );
  };

  const offenders = [];
  for (const rel of FILES) {
    const url = new URL(rel, import.meta.url);
    let text;
    try {
      text = readFileSync(url, "utf8");
    } catch {
      continue; // a file that does not exist cannot carry a rate
    }
    /* HTML comment BLOCKS, which run over many lines and whose middles are not
       marked. index.html's copy rules are one of these and are pages long. */
    text = text.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " "));
    text.split(/\r?\n/).forEach((line, i) => {
      if (isComment(line)) return;
      if (BANNED.test(line)) offenders.push(`${rel.replace("../", "")}:${i + 1}  ${line.trim()}`);
    });
  }
  assert.deepEqual(
    offenders,
    [],
    "a rate is written out in prose instead of being read from js/odds.js:\n  " +
      offenders.join("\n  ")
  );
});

/* ========================================================================== */
/* 6b. THE BURN IS PROVENANCE AND COST, NEVER SUPPLY OR VALUE.               */
/* ========================================================================== */

/* Rec 7, and the same class of check as the one above it: a copy rule nobody has
   to remember. The home page carried "gone from the supply for good" and "a burn
   is the only subtraction Kaspa knows" — both true, both the wrong frame, and
   both invisible to every test on the repo.

   THE RISK IS REAL AND IT IS LEGAL, not aesthetic. Rec 7's cited precedents are
   the UK Gambling Commission's Sorare prosecution and the ESRB's AO 18+ rating
   for Gods Unchained: a cosmetic stat presented as a reason to expect value is a
   financial promise, and the first "not to do" on the list is keeping the token
   price out of the game loop entirely.

   It lives in this file rather than its own because it is the same mechanism —
   scan the surfaces, ban the phrasings — and a second file that did one scan
   would be a second file to remember to run. */
check("no page frames the burn as supply, deflation or holder value", () => {
  const FILES = [
    "../index.html",
    "../shop.html",
    "../rules.html",
    "../daglabs.html",
    "../js/burn.js",
    "../js/shop-page.js",
    "../js/responsible-panel.js",
    "../js/home.js",
  ];

  /* Each entry is [pattern, what is wrong with it]. Deliberately narrow: these
     match the FRAMING, not the vocabulary. "burn", "burned" and "burn address"
     are all fine and all necessary — what is banned is tying them to supply,
     scarcity, price or a benefit to holders. */
  const BANNED = [
    [/\bfrom the supply\b/i, "supply framing"],
    [/\bcirculating supply\b/i, "supply framing"],
    [/\bremoved from circulation\b/i, "supply framing"],
    [/\bdeflat(ion|ionary)\b/i, "deflation"],
    [/\bsupply shock\b/i, "supply framing"],
    [/\bonly subtraction\b/i, "supply framing"],
    [/\b(your|the) collection is worth\b/i, "valuation"],
    [/\bholder (value|benefit|reward)s?\b/i, "holder benefit"],
    [/\bprice (support|floor)\b/i, "price promise"],
    [/\bscarcer\b/i, "scarcity framing"],
  ];

  /* COMMENTS ARE NOT EXEMT HERE, unlike the rate check above, and the difference
     is worth stating: a rate quoted in a comment is documentation, while a supply
     claim sitting in a comment is a sentence somebody will paste into the page
     when they next rewrite the section.

     But the rule has to be writable next to the code it governs, and writing it
     means naming the phrasings it bans. So there is ONE exemption and it is
     explicit: a block fenced by these markers is skipped.

     A MARKER, NOT A HEURISTIC. The first version of this tried to recognise a
     rule-statement by nearby words ("used to say", "never pair"), and it
     exempted the wrong lines both ways — it is guessing at intent from prose. A
     marker cannot be earned by accident: somebody has to type it, which is
     exactly the deliberateness this check is for. Grep it to find every
     exemption on the repo. */
  const BEGIN = "BURN-FRAME-RULE-BEGIN";
  const END = "BURN-FRAME-RULE-END";

  const offenders = [];
  for (const rel of FILES) {
    let text;
    try {
      text = readFileSync(new URL(rel, import.meta.url), "utf8");
    } catch {
      continue;
    }
    let inRule = false;
    text.split(/\r?\n/).forEach((line, i) => {
      if (line.includes(BEGIN)) { inRule = true; return; }
      if (line.includes(END)) { inRule = false; return; }
      if (inRule) return;
      for (const [pattern, why] of BANNED) {
        if (pattern.test(line)) {
          offenders.push(`${rel.replace("../", "")}:${i + 1}  [${why}]  ${line.trim()}`);
          break;
        }
      }
    });
    assert.ok(!inRule, `${rel.replace("../", "")}: ${BEGIN} was never closed with ${END}`);
  }
  assert.deepEqual(
    offenders,
    [],
    "the burn is framed as supply, price or holder value:\n  " + offenders.join("\n  ")
  );
});

/* ========================================================================== */
/* 7. The wording is derived, and it stays readable.                          */
/* ========================================================================== */

check("the summary line and rows are built from the numbers", () => {
  const odds = packOdds(species);
  const line = summaryLine(odds);
  assert.ok(line.length > 40, `summary line is too short to say anything: ${line}`);
  assert.ok(
    /holo/i.test(line) && /no foil/i.test(line),
    `the summary must name the holo rate and the foilless pack: ${line}`
  );
  /* NOT LED BY THE RARE ROW. Cordes et al. (2024) measured showing only top
     results as raising willingness to pay ~45%, the same distortion as hiding
     the odds. So the headline names the outcome a buyer will meet, and gold and
     purple live in the table. */
  assert.ok(
    !/gold|purple/i.test(line),
    `the summary leads with a rare pull, which is the pattern rec 2 exists to stop: ${line}`
  );

  const rows = oddsRows(odds);
  assert.equal(rows.length, 5, "five finishes");
  for (const row of rows) {
    assert.ok(row.label, "every row is labelled");
    assert.ok(row.percent, `${row.label} has no percentage`);
    /* A "1 in N" sentence is required for every outcome that is neither
       impossible nor a majority. Blue is 93% of cards and is described by its
       share; a reciprocal is the wrong shape for it. */
    assert.ok(
      row.impossible || row.common || row.phrase,
      `${row.label} is an uncommon outcome with no plain-language phrase`
    );
    assert.ok(
      !(row.common && row.phrase),
      `${row.label} is a majority outcome and should not print a "1 in N" phrase: ${row.phrase}`
    );
    /* Never "0.00%" for something that can happen — a rate that rounds away is
       exactly the rate that most needs stating. */
    if (row.perCard > 0) {
      assert.ok(
        !/^0(\.0+)?%$/.test(row.percent),
        `${row.label} prints ${row.percent} for a rate of ${row.perCard}`
      );
    }
  }
});

/* ========================================================================== */
/* 8. The constants are imported, so a change to one moves the published odds */
/* ========================================================================== */

check("the published odds move when a constant moves", () => {
  /* A guard against the failure mode where odds.js grows its own copy of a
     constant: change the roster's bands and the purple rate must follow, with
     no code edit anywhere. */
  const none = species.map((s) => ({ ...s, band: { min: 1, max: 4 } }));
  assert.equal(
    packOdds(none).perCard.purple,
    0,
    "with no band reaching PURPLE_LEVEL, the published purple rate must be zero"
  );
  assert.equal(packOdds(none).gates.purpleSpecies, 0, "…and no species can produce one");

  const all = species.map((s) => ({ ...s, band: { min: PURPLE_LEVEL, max: PURPLE_LEVEL } }));
  const wide = packOdds(all);
  assert.ok(
    Math.abs(wide.perCard.purple - PULL_RATES.red * EXTREME_RATE) < 1e-15,
    "with every band pinned at PURPLE_LEVEL, purple must be exactly P(red) x P(extreme)"
  );
  assert.equal(wide.perCard.gold, 0, "…and gold must be zero, because 16 is purple's");

  assert.ok(LEVEL_BIAS > 1, "LEVEL_BIAS > 1 is what makes high levels rare; odds.js assumes it");
});

console.log(
  failures
    ? `\nodds: ${failures} check(s) failed`
    : `\nodds: all checks passed — the published odds are the engine's`
);
process.exit(failures ? 1 : 0);
