/**
 * THE THREE STARTER DECKS ARE LEGAL DECKS, AND STILL NOT FOR SALE.
 *
 * RULES §2: a starter deck is fifty cards, three variants, each a FIXED,
 * CURATED list — every copy of a variant identical, no random rolls. So a
 * starter is a list of INDIVIDUALS (species + roll + finish), not of species:
 * data/starters.json is what a mint would hand over, card for card.
 *
 * Every list is checked against:
 *
 *   * Fifty cards exactly (RULES §7, `DECK_SIZE` in js/battle-pool.js).
 *   * Every card a species on the roster, of one of the starter's two types.
 *   * Every roll legal — level inside the species' band, atk + def = 2 x level
 *     (`validateRoll` in js/roll.js, the same check a booster card passes).
 *   * The level curve the file declares, bucket for bucket — the same
 *     16 / 16 / 11 / 7 the campaign decks are built to (scripts/lib/
 *     campaign-decks.mjs), because blocks arrive two a turn and a deck that is
 *     mostly deep sits in hand doing nothing.
 *   * No species more than the file's `maxCopies` times.
 *   * RULES §3b: exactly ONE holo — the deck's signature, its highest-level
 *     Dagling — and every other card plain. Never red, gold or purple: those
 *     are the scarcity layer, and a starter is not.
 *
 * And the product gate: data/pricing.json keeps the starter `available: false`.
 * These lists existing is what that gate was waiting for, but switching it on
 * is a separate decision (opening a starter is not built) — so this test fails
 * if it flips, and whoever flips it updates this line on purpose.
 *
 *   node scripts/starters.test.mjs
 *
 * Part of `npm test`.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { DECK_SIZE } from "../js/battle-pool.js";
import { validateRoll } from "../js/roll.js";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const file = read("../data/starters.json");
const species = read("../data/daglings.json");
const pricing = read("../data/pricing.json");
const byId = new Map(species.map((s) => [s.id, s]));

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

const TYPES = ["Heat", "Root", "Ground", "Surge", "Coolant"];
const FIELDS = ["id", "name", "types", "blurb", "signature", "cards"];
const CARD_FIELDS = ["species", "level", "atk", "def", "finish"];

check("there are three starters, as RULES §2 says", () => {
  assert.ok(Array.isArray(file.starters), "starters is a list");
  assert.equal(file.starters.length, 3, "RULES §2: three variants");
  const ids = new Set(file.starters.map((s) => s.id));
  assert.equal(ids.size, 3, "starter ids are unique");
});

check("every starter has the fields a product needs", () => {
  for (const s of file.starters) {
    for (const f of FIELDS) assert.ok(s[f] != null, `${s.id ?? "a starter"} is missing "${f}"`);
    assert.equal(s.types.length, 2, `${s.id}: a starter is two types`);
    for (const t of s.types) assert.ok(TYPES.includes(t), `${s.id}: "${t}" is not a type`);
    assert.ok(s.blurb.length > 30, `${s.id}: the blurb is too short to say anything`);
    for (const c of s.cards) {
      for (const f of CARD_FIELDS) assert.ok(c[f] != null, `${s.id}: a card is missing "${f}"`);
    }
  }
});

check("every starter is exactly a deck", () => {
  for (const s of file.starters) {
    assert.equal(s.cards.length, DECK_SIZE, `${s.id} has ${s.cards.length} cards; a deck is ${DECK_SIZE} (RULES §7)`);
  }
});

check("every card is a species on the roster, of the starter's own types", () => {
  for (const s of file.starters) {
    for (const c of s.cards) {
      const sp = byId.get(c.species);
      assert.ok(sp, `${s.id}: "${c.species}" is not on the roster`);
      assert.ok(s.types.includes(sp.type), `${s.id}: ${c.species} is ${sp.type}, not ${s.types.join("/")}`);
    }
  }
});

check("every roll is legal (band, and atk + def = 2 x level)", () => {
  for (const s of file.starters) {
    for (const c of s.cards) {
      const errs = validateRoll(byId.get(c.species), c);
      assert.deepEqual(errs, [], `${s.id}: ${c.species} ${c.level} ${c.atk}/${c.def} — ${errs.join("; ")}`);
    }
  }
});

check("every starter follows the declared level curve", () => {
  const curve = file.curve;
  assert.ok(Array.isArray(curve) && curve.length, "the file declares its curve");
  assert.equal(curve.reduce((a, b) => a + b.count, 0), DECK_SIZE, "the curve's buckets add up to a deck");
  for (let i = 1; i < curve.length; i++) assert.ok(curve[i].max > curve[i - 1].max, "buckets ascend");
  assert.ok(curve.at(-1).max >= 16, "the top bucket reaches the maximum level");
  for (const s of file.starters) {
    const got = curve.map(() => 0);
    for (const c of s.cards) got[curve.findIndex((b) => c.level <= b.max)]++;
    assert.deepEqual(
      got,
      curve.map((b) => b.count),
      `${s.id}'s curve is ${got.join("/")}, and a starter is ${curve.map((b) => b.count).join("/")}`
    );
  }
});

check("no species appears more than maxCopies times", () => {
  const max = file.maxCopies;
  assert.ok(Number.isInteger(max) && max > 0, "maxCopies is set");
  for (const s of file.starters) {
    const n = new Map();
    for (const c of s.cards) n.set(c.species, (n.get(c.species) ?? 0) + 1);
    for (const [id, k] of n) assert.ok(k <= max, `${s.id} has ${k} x ${id}; the limit is ${max}`);
  }
});

check("one holo, on the signature — the highest-level card (RULES §3b)", () => {
  for (const s of file.starters) {
    const holos = s.cards.filter((c) => c.finish === "holo");
    assert.equal(holos.length, 1, `${s.id} has ${holos.length} holos; a starter has exactly one`);
    for (const c of s.cards) {
      assert.ok(c.finish === "plain" || c.finish === "holo", `${s.id}: ${c.species} is ${c.finish} — a starter is not the scarcity layer`);
    }
    const top = Math.max(...s.cards.map((c) => c.level));
    const [holo] = holos;
    assert.equal(holo.level, top, `${s.id}'s holo is level ${holo.level}, but its highest card is ${top}`);
    assert.equal(holo.species, s.signature, `${s.id}'s holo is ${holo.species}, and its signature is ${s.signature}`);
  }
});

check("the three starters are the same size of deck in total level", () => {
  /* Not a rule of the game — a design constraint of these three, recorded in
     docs/private/ops/DESIGN_STARTERS.md. Three fixed products sold at one
     price should not differ in how much stat they put on the table; balance
     between them is then a matter of what the stats are spent on. */
  const totals = file.starters.map((s) => s.cards.reduce((a, c) => a + c.level, 0));
  assert.ok(
    Math.max(...totals) - Math.min(...totals) <= file.levelTotalTolerance,
    `level totals ${totals.join(", ")} differ by more than ${file.levelTotalTolerance}`
  );
});

check("the starter deck is still not on sale", () => {
  const p = pricing.products.find((x) => x.id === "starter");
  assert.ok(p, "pricing.json still lists the starter");
  assert.equal(
    p.available,
    false,
    "the starter deck is enabled in data/pricing.json. The lists existing does not decide that — " +
      "opening a starter is not built. If this is deliberate, change this test in the same commit."
  );
  assert.equal(file.productEnabled, false, "data/starters.json says the product is not enabled");
});

console.log(
  failures
    ? `\nstarters: ${failures} check(s) failed`
    : `\nstarters: all checks passed — three legal 50-card starters, and none of them on sale`
);
process.exit(failures ? 1 : 0);
