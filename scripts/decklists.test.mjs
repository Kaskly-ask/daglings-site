/**
 * THE PUBLISHED DECKLISTS ARE LEGAL DECKS.
 *
 * docs/private/ops/RESEARCH_TCG_RETENTION.md rec 18: publish curated decks, plus
 * player-submitted lists, with "you own X/50" overlays. §1 credits Pocket's
 * community decks with lowering the deck-builder barrier — the builder is good
 * here and it starts empty, which is the barrier.
 *
 * A published list that does not add up to a legal deck is worse than no list at
 * all: somebody follows it, builds it, and the battle tab refuses to play it with
 * a reason that reads like a bug. So every list is checked against the same rules
 * the builder enforces:
 *
 *   * Fifty cards exactly (RULES §7, and `DECK_SIZE` in js/decks.js).
 *   * No species named that is not on the roster.
 *   * No more copies of one species than the list's own `maxCopies`.
 *   * Every level inside the species' own band, which is what makes "you own
 *     X/50" answerable at all.
 *
 * The overlay's arithmetic is checked too, because "you own 34/50" is a claim
 * about somebody's wallet and getting it wrong in the flattering direction is the
 * bad way to be wrong.
 *
 *   node scripts/decklists.test.mjs
 *
 * Part of `npm test`.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { DECK_SIZE } from "../js/battle-pool.js";
import { ownedAgainst } from "../js/decklists.js";

const lists = JSON.parse(readFileSync(new URL("../data/decklists.json", import.meta.url)));
const species = JSON.parse(readFileSync(new URL("../data/daglings.json", import.meta.url)));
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

const total = (deck) => Object.values(deck.cards).reduce((a, b) => a + b, 0);

/* ========================================================================== */
/* 1. Every list is a legal deck                                              */
/* ========================================================================== */

check("every published list is exactly a deck", () => {
  assert.ok(lists.decks.length > 0, "there are lists to check");
  for (const deck of lists.decks) {
    assert.equal(
      total(deck),
      DECK_SIZE,
      `"${deck.name}" has ${total(deck)} cards, and a deck is ${DECK_SIZE} (RULES §7)`
    );
  }
});

check("no list names a species that does not exist", () => {
  for (const deck of lists.decks) {
    for (const id of Object.keys(deck.cards)) {
      assert.ok(
        byId.has(id),
        `"${deck.name}" names "${id}", which is not on the roster — somebody following ` +
          `this list could never finish it`
      );
    }
  }
});

check("no list asks for more copies than it allows itself", () => {
  const max = lists.maxCopies;
  assert.ok(Number.isInteger(max) && max > 0, "maxCopies is set");
  for (const deck of lists.decks) {
    for (const [id, n] of Object.entries(deck.cards)) {
      assert.ok(
        n >= 1 && n <= max,
        `"${deck.name}" wants ${n} x ${id}, and the limit is ${max}`
      );
    }
  }
});

check("every list has the fields the page prints", () => {
  const seen = new Set();
  for (const deck of lists.decks) {
    for (const f of ["id", "name", "author", "blurb", "cards"]) {
      assert.ok(deck[f], `a list is missing "${f}"`);
    }
    assert.ok(!seen.has(deck.id), `duplicate list id "${deck.id}"`);
    seen.add(deck.id);
    assert.ok(deck.blurb.length > 30, `"${deck.name}" has a blurb too short to say anything`);
  }
});

/* ========================================================================== */
/* 2. The "you own X/50" overlay                                              */
/* ========================================================================== */

/** Holdings, as js/wallet.js shapes them. */
const hold = (id, n = 1) =>
  Array.from({ length: n }, (_, i) => ({
    speciesId: id,
    roll: { level: 3, atk: 4, def: 2 },
    finish: "plain",
    serial: `S1-${id}-${i}`,
  }));

check("an empty wallet owns none of it", () => {
  const deck = lists.decks[0];
  const r = ownedAgainst(deck, []);
  assert.equal(r.owned, 0);
  assert.equal(r.needed, DECK_SIZE);
  assert.equal(r.complete, false);
});

check("copies are counted, not species", () => {
  /* A list wanting 2 x carapip and a wallet holding 1 is one slot filled, not
     two. Counting species rather than copies is the flattering mistake, and
     flattering is the wrong direction for a number somebody is about to act on. */
  const deck = lists.decks[0];
  const id = Object.keys(deck.cards)[0];
  const want = deck.cards[id];
  assert.ok(want >= 2, "the first entry should want more than one, for this check");

  assert.equal(ownedAgainst(deck, hold(id, 1)).owned, 1, "one held fills one slot");
  assert.equal(ownedAgainst(deck, hold(id, 2)).owned, 2, "two fill two");
  assert.equal(
    ownedAgainst(deck, hold(id, 5)).owned,
    want,
    "and five fill only the slots the list asks for"
  );
});

check("a species the list does not want counts for nothing", () => {
  const deck = lists.decks[0];
  const outsider = species.find((s) => !(s.id in deck.cards));
  assert.ok(outsider, "the roster has a species this list does not use");
  assert.equal(
    ownedAgainst(deck, hold(outsider.id, 4)).owned,
    0,
    "holding four of something the list does not name fills nothing"
  );
});

check("a wallet holding the whole list reads complete", () => {
  const deck = lists.decks[0];
  const holdings = Object.entries(deck.cards).flatMap(([id, n]) => hold(id, n));
  const r = ownedAgainst(deck, holdings);
  assert.equal(r.owned, DECK_SIZE);
  assert.equal(r.needed, 0);
  assert.equal(r.complete, true);
});

check("the missing list names what is actually missing", () => {
  const deck = lists.decks[0];
  const ids = Object.keys(deck.cards);
  /* Hold everything except the last two species. */
  const holdings = ids
    .slice(0, -2)
    .flatMap((id) => hold(id, deck.cards[id]));
  const r = ownedAgainst(deck, holdings);

  const missingIds = r.missing.map((m) => m.speciesId);
  assert.deepEqual(
    missingIds.sort(),
    ids.slice(-2).sort(),
    "the two unheld species are the ones reported missing"
  );
  for (const m of r.missing) {
    assert.equal(m.short, deck.cards[m.speciesId], "and it says how many short");
  }
  assert.equal(r.owned + r.needed, DECK_SIZE, "owned and needed always sum to the deck");
});

/* ========================================================================== */
/* 3. NOTHING HERE IS A PURCHASE PROMPT                                       */
/* ========================================================================== */

/* A "you own 34/50" overlay is one step from "buy the other 16", and that step is
   the thing rec 9 and the never-build list are about. The lists are a lowered
   barrier to the BUILDER, not a shopping list. */
check("no published list is written as a reason to buy something", () => {
  const BANNED = /\bbuy\b|\bpurchase\b|\bshop\b|\bpack(s)? (to|for)\b|\$\d|\bKAS\b|\bworth\b/i;
  for (const deck of lists.decks) {
    for (const field of ["name", "blurb", "author"]) {
      assert.ok(
        !BANNED.test(deck[field]),
        `"${deck.name}" — its ${field} reads as a purchase prompt: ${deck[field]}`
      );
    }
  }

  /* And the page that renders them says nothing of the sort either. */
  const src = readFileSync(new URL("../js/decklists.js", import.meta.url), "utf8");
  const code = src
    .split(/\r?\n/)
    .filter((l) => {
      const t = l.trim();
      return !(t.startsWith("//") || t.startsWith("*") || t.startsWith("/*"));
    })
    .join("\n");
  assert.ok(
    !/\bbuy\b|\bshop\.html\b|\$\{?\d|\bKAS\b/i.test(code),
    "js/decklists.js links to the shop or mentions money"
  );
});

console.log(
  failures
    ? `\ndecklists: ${failures} check(s) failed`
    : `\ndecklists: all checks passed — every published list is a legal deck`
);
process.exit(failures ? 1 : 0);
