/**
 * The pure parts of the game at a roster size it does not have yet.
 *
 *   node scripts/roster-scale.test.mjs            (in npm test)
 *   node scripts/roster-scale.test.mjs --report   also prints the measurements
 *
 * The roster is 35 species and about to pass 130. Everything here runs on the
 * SYNTHETIC roster from scripts/lib/synthetic-roster.mjs — the real 35 first,
 * then legal made-up species to 150 — and never touches data/daglings.json.
 * The browser side (Daglabs, the builder) is measured by scripts/perf-roster.mjs.
 *
 * What it proves, at 150 and at 35:
 *
 *   1. THE GENERATED BATTLE DECK IS FIFTY CARDS. It was "every species once,
 *      plus the cheapest again" — at 150 that was a 150-card deck. Past fifty
 *      species js/battle-pool.js now spreads fifty across the cost curve; at 35
 *      the deal must be byte-for-byte what it was, which is checked against
 *      buildDeck over the full key list.
 *   2. THE ODDS STAY A DISTRIBUTION, and the purple gate counts what it says.
 *   3. THE CAMPAIGN'S DECKS DO NOT MOVE. They are designed (DESIGN_CAMPAIGN_DECKS.md),
 *      named card by card, so rebuilding them from the doc reproduces
 *      data/campaign.json at today's roster and again at 150 — new species
 *      must not leak into a designed deck the way they entered the placeholders.
 *   4. TITLES AND THE PACK ROLL are well-formed over 150.
 */

import assert from "node:assert";
import { readFileSync } from "node:fs";
import { syntheticRoster } from "./lib/synthetic-roster.mjs";
import { registerRoster, DECK_SIZE } from "../js/battle-pool.js";
import * as E from "../js/battle-engine.js";
import { packOdds } from "../js/odds.js";
import { openPack, validateRoll } from "../js/roll.js";
import { titlesFor } from "../js/titles.js";
import { parseDeckDoc, buildDesignedDeck } from "./lib/campaign-decks.mjs";

const REPORT = process.argv.includes("--report");
const say = (...a) => REPORT && console.log(...a);
const root = new URL("..", import.meta.url);
const real = JSON.parse(readFileSync(new URL("data/daglings.json", root), "utf8"));
const campaign = JSON.parse(readFileSync(new URL("data/campaign.json", root), "utf8"));

const SIZES = [real.length, 150];
const rosterOf = (n) => (n === real.length ? real : syntheticRoster(real, n).species);

/* ---- 1. the generated deck ------------------------------------------------ */
{
  /* Below the cap: exactly the old deal. `keys` is every species, which is
     what deckFor passed buildDeck before the cap existed. The real roster
     passed the cap at the 2026-09 intake (122 species), so the below-the-cap
     proof runs on Season 1's 35, and the real roster is held to the cap. */
  const season1 = real.filter((s) => !s.provisional);
  assert(season1.length <= DECK_SIZE, "the below-the-cap check needs a roster under the deck size");
  const pool = registerRoster(season1);
  for (const seed of [1, 2, 1234, 0x51ed270b]) {
    assert.deepStrictEqual(
      pool.deckFor(seed),
      E.buildDeck(seed >>> 0, pool.keys),
      `at ${season1.length} species the generated deck for seed ${seed} must be unchanged`
    );
  }
  assert.equal(pool.deckFor(7).length, DECK_SIZE);
  const poolReal = registerRoster(real);
  for (const seed of [1, 2, 1234]) {
    assert.equal(poolReal.deckFor(seed).length, DECK_SIZE, `at ${real.length} species the generated deck must be ${DECK_SIZE}`);
  }

  const big = rosterOf(150);
  const pool150 = registerRoster(big);
  const byId = new Map(big.map((s) => [s.id, s]));
  for (const seed of [1, 2, 99, 0x9e3779b9]) {
    const deck = pool150.deckFor(seed);
    assert.equal(deck.length, DECK_SIZE, `at 150 species the generated deck must be ${DECK_SIZE}, got ${deck.length}`);
    for (const c of deck) {
      const sp = byId.get(c.species);
      assert(sp, `${c.species} is not on the roster`);
      assert(c.level >= sp.band.min && c.level <= sp.band.max, `${c.species} rolled outside its band`);
    }
    assert.deepStrictEqual(deck, pool150.deckFor(seed), "the same seed must deal the same deck");
  }
  const lv = (d) => d.map((c) => c.level).sort((a, b) => a - b);
  const median = (a) => a[a.length >> 1];
  say(`generated deck: ${season1.length} → median level ${median(lv(pool.deckFor(1)))}; 150 → ${median(lv(pool150.deckFor(1)))}`);

  /* A game deals and plays from it. */
  const g = E.newGame({ seed: 5, names: ["You", "Rival"], decks: [pool150.deckFor(1), pool150.deckFor(2)] });
  for (const p of g.players) assert.equal(p.deck.length + p.hand.length, DECK_SIZE, "a 150-roster game starts with 50 cards each");
  /* Put the real roster back, so nothing after this reads synthetic species. */
  registerRoster(real);
}

/* ---- 2. the odds ------------------------------------------------------------ */
for (const n of SIZES) {
  const roster = rosterOf(n);
  const t = performance.now();
  const odds = packOdds(roster);
  const ms = performance.now() - t;
  const sum = Object.values(odds.perCard).reduce((a, b) => a + b, 0);
  assert(Math.abs(sum - 1) < 1e-12, `per-card odds must sum to 1 at ${n}, got ${sum}`);
  const reach = roster.filter((s) => s.band.max >= 16).length;
  assert.equal(odds.gates.purpleSpecies, reach);
  assert.equal(odds.gates.speciesCount, n);
  say(
    `odds at ${n}: purple ${odds.gates.purpleSpecies} of ${odds.gates.speciesCount} species, ` +
      `P(purple) per card 1 in ${Math.round(1 / odds.perCard.purple).toLocaleString('en-US')}, gold 1 in ${Math.round(1 / odds.perCard.gold).toLocaleString('en-US')} (${ms.toFixed(2)}ms)`
  );
}

/* ---- 3. the campaign decks -------------------------------------------------- */
{
  const sections = parseDeckDoc(readFileSync(new URL("docs/private/story/DESIGN_CAMPAIGN_DECKS.md", root), "utf8"));
  for (const n of SIZES) {
    const roster = rosterOf(n);
    const problems = [];
    for (const d of campaign.duelists) {
      const deck = buildDesignedDeck(d, sections.get(d.name), roster, problems);
      assert.deepStrictEqual(deck.cards, d.deck.cards, `${d.id}: at ${n} species the designed deck no longer reproduces campaign.json`);
      assert.deepStrictEqual(deck.rig, d.deck.rig, `${d.id}: at ${n} species the rig moved`);
    }
    assert.deepStrictEqual(problems, [], `at ${n} species the designed decks report problems:\n${problems.join("\n")}`);
    say(`campaign decks at ${n}: all ten unchanged`);
  }
}

/* ---- 4. titles and the pack roll -------------------------------------------- */
{
  const big = rosterOf(150);
  const all = new Map(big.map((s) => [s.id, { discovered: true, finishes: new Set(["plain"]), levels: new Set([s.band.min]) }]));
  const t = titlesFor(big, all);
  assert.equal(t.discovered, 150);
  assert.equal(t.total, 150);
  assert(t.titles.some((x) => x.title === "Keeper of the Catalogue"), "the full-catalogue title is reachable at 150");
  const byId = new Map(big.map((s) => [s.id, s]));
  const t0 = performance.now();
  for (let i = 0; i < 2000; i++) {
    for (const c of openPack(big, { seed: `scale-${i}` })) {
      assert.deepStrictEqual(validateRoll(byId.get(c.speciesId), c.roll), [], `${c.speciesId} rolled illegally`);
    }
  }
  say(`2000 packs over 150 species in ${(performance.now() - t0).toFixed(0)}ms`);
}

console.log(`roster-scale: ok (${real.length} real, Season 1's ${real.filter((x) => !x.provisional).length}, and 150 synthetic)`);
