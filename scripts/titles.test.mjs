/**
 * CATALOGUE COMPLETION PAYS OUT A NAME AND NOTHING ELSE.
 *
 * Japan's Consumer Affairs Agency ruled on 18 May 2012 that "complete gacha" is
 * prohibited card matching — a prize for completing a set of random items. Daglabs
 * is a set, packs are random, packs are paid. So the property this file defends is
 * not a preference, it is the thing keeping the catalogue clear of the one
 * collection mechanic with a written prohibition against it.
 *
 * The defence in the code is that titles are DERIVED rather than granted: there is
 * no award step and no claim endpoint, so there is no route from completion to a
 * mint. What this file checks is that the shape stays that way, because the
 * failure mode is not a bug — it is somebody reasonably adding "and you get a card
 * for finishing a type", which would look like a feature.
 *
 *   node scripts/titles.test.mjs
 *
 * Part of `npm test`.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { COMPLETION_NOTE, titlesFor } from "../js/titles.js";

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

/** A standings map, as js/discovery.js builds one. */
function standingsFor(ids, finishes = ["plain"]) {
  return new Map(
    ids.map((id) => [id, { discovered: true, finishes: new Set(finishes), levels: new Set([1]) }])
  );
}

const ALL = species.map((s) => s.id);

/* ========================================================================== */
/* 1. NOTHING A TITLE CARRIES CAN BE SPENT, PLAYED OR MINTED.                */
/* ========================================================================== */

check("a completed catalogue yields titles and nothing else", () => {
  const full = titlesFor(species, standingsFor(ALL, ["plain", "holo", "red", "gold", "purple"]));

  assert.ok(full.complete, "holding every species should read as complete");
  assert.ok(full.titles.length > 0, "completion should grant at least one title");

  /* EVERY FIELD ON EVERY TITLE, checked by name. A title is {title, why} and may
     never grow a card, a serial, a reward, a currency or a stat. This is the
     assertion that fails the day somebody adds the feature. */
  const ALLOWED_KEYS = ["title", "why"];
  const BANNED_KEY = /card|serial|mint|reward|prize|grant|bonus|kas|price|usd|currency|atk|def|level|discount|pack/i;
  for (const t of full.titles) {
    const keys = Object.keys(t);
    assert.deepEqual(
      keys.filter((k) => !ALLOWED_KEYS.includes(k)),
      [],
      `title ${JSON.stringify(t.title)} carries unexpected keys: ${keys.join(", ")}`
    );
    for (const k of keys) {
      assert.ok(!BANNED_KEY.test(k), `title ${JSON.stringify(t.title)} has a "${k}" field`);
      assert.equal(
        typeof t[k],
        "string",
        `title ${JSON.stringify(t.title)}'s ${k} is not a string — a title is text, nothing else`
      );
    }
  }

  /* And the returned object itself. Everything on it is a count, a flag or text;
     nothing is an item. */
  const shape = Object.keys(full).sort();
  assert.deepEqual(
    shape,
    ["byFinish", "byType", "complete", "discovered", "titles", "total"],
    `titlesFor() returned unexpected keys: ${shape.join(", ")}`
  );
});

/* ========================================================================== */
/* 2. NO TITLE'S TEXT PROMISES ANYTHING EITHER.                              */
/* ========================================================================== */

/* A cosmetic title called "Free Pack" would satisfy check 1 and break the rule
   anyway. The words matter as much as the shape. */
check("no title's wording implies a payout", () => {
  const full = titlesFor(species, standingsFor(ALL, ["plain", "holo", "red", "gold", "purple"]));
  const BANNED = /\b(free|bonus|reward|prize|claim|redeem|worth|earn|discount|unlock a card)\b/i;
  for (const t of full.titles) {
    for (const field of ["title", "why"]) {
      assert.ok(
        !BANNED.test(t[field]),
        `title ${JSON.stringify(t.title)} — its ${field} reads as a payout: ${JSON.stringify(t[field])}`
      );
    }
  }
});

/* ========================================================================== */
/* 3. THE MODULE CANNOT REACH A MINT.                                        */
/* ========================================================================== */

/* The strongest check available without a server: js/titles.js imports nothing
   that could move a card. A grant path would have to come through one of these. */
check("js/titles.js imports nothing that can mint, pay or hold cards", () => {
  const src = readFileSync(new URL("../js/titles.js", import.meta.url), "utf8");

  const imports = [...src.matchAll(/^\s*import\s[^;]*?from\s+["']([^"']+)["']/gm)].map((m) => m[1]);
  assert.deepEqual(
    imports,
    [],
    `js/titles.js should import nothing at all — it is a pure derivation. Found: ${imports.join(", ")}`
  );

  /* And no call to anything that writes. `titlesFor` is a read. */
  const WRITES = /\b(mint|payForProduct|addHeld|takePack|localStorage|sessionStorage|fetch)\s*\(/;
  const hit = src.split(/\r?\n/).findIndex((l) => WRITES.test(l) && !l.trim().startsWith("*"));
  assert.equal(
    hit,
    -1,
    `js/titles.js line ${hit + 1} calls something that writes or fetches: it must be pure`
  );
});

/* ========================================================================== */
/* 4. THE PAGE SAYS THERE IS NO PRIZE.                                       */
/* ========================================================================== */

check("the completion note states plainly that nothing is minted", () => {
  assert.ok(COMPLETION_NOTE.length > 60, "the note is too short to say anything");
  assert.match(COMPLETION_NOTE, /cosmetic/i, "the note must say the titles are cosmetic");
  assert.match(
    COMPLETION_NOTE,
    /mints nothing|no card|nothing is minted/i,
    "the note must say completion mints nothing"
  );
  /* It also has to rule out a gameplay advantage, which is the second not-to-do
     on the research list: ownership must never multiply anything. */
  assert.match(
    COMPLETION_NOTE,
    /duel|battle|gameplay/i,
    "the note must say completion changes nothing in a duel"
  );

  /* And the page must actually print it. A note nobody renders is not a
     disclosure — this is the same reasoning as the odds panel having to be on
     screen rather than merely computed. */
  const daglabs = readFileSync(new URL("../js/daglabs.js", import.meta.url), "utf8");
  assert.match(
    daglabs,
    /COMPLETION_NOTE/,
    "js/daglabs.js must render COMPLETION_NOTE, not merely import titles.js"
  );
});

/* ========================================================================== */
/* 5. THE TRACKER IS HONEST ABOUT PROGRESS.                                  */
/* ========================================================================== */

check("progress counts what is held, and only what is held", () => {
  const none = titlesFor(species, new Map());
  assert.equal(none.discovered, 0, "an empty wallet has discovered nothing");
  assert.equal(none.titles.length, 0, "…and has earned no titles");
  assert.equal(none.complete, false, "…and is not complete");
  assert.ok(none.byType.every((t) => t.held === 0), "…and no type shows progress");
  assert.ok(none.byType.every((t) => !t.complete), "…and no type reads as complete");

  /* One species: the first milestone and nothing above it. */
  const one = titlesFor(species, standingsFor([ALL[0]]));
  assert.equal(one.discovered, 1);
  assert.deepEqual(one.titles.map((t) => t.title), ["First Sighting"]);

  /* A type completes only when every species of it is held — and the count comes
     from the roster, so adding a species to a type un-completes it, which is
     correct and is the behaviour a catalogue has to have. */
  const heat = species.filter((s) => s.type === "Heat").map((s) => s.id);
  const heatDone = titlesFor(species, standingsFor(heat));
  const heatRow = heatDone.byType.find((t) => t.type === "Heat");
  assert.ok(heatRow.complete, "holding every Heat species completes Heat");
  assert.ok(
    heatDone.titles.some((t) => t.title === "Heat Cataloguer"),
    `completing Heat should grant its title; got ${heatDone.titles.map((t) => t.title).join(", ")}`
  );
  const short = titlesFor(species, standingsFor(heat.slice(0, -1)));
  assert.ok(
    !short.byType.find((t) => t.type === "Heat").complete,
    "one short of a type is not a completed type"
  );

  /* Every type on the roster gets a row, including one with no species held —
     the same rule the filter pills follow: the catalogue shows the whole world. */
  // A provisional species with no type yet (type: null) belongs to no row.
  const types = [...new Set(species.map((s) => s.type).filter(Boolean))];
  assert.equal(none.byType.length, types.length, "every type has a row even at zero");
});

check("a finish title needs the finish, and survives a trade", () => {
  const plainOnly = titlesFor(species, standingsFor(ALL, ["plain"]));
  assert.ok(
    !plainOnly.titles.some((t) => t.title === "Foil-Struck"),
    "a wallet that has only held blues has not held a holo"
  );
  const withHolo = titlesFor(species, standingsFor(ALL, ["plain", "holo"]));
  assert.ok(
    withHolo.titles.some((t) => t.title === "Foil-Struck"),
    "having held a holo grants its title"
  );

  /* "Survives a trade" is a property of js/discovery.js — the record can only add
     — so from this module's side it is simply that the finish set is the input.
     Asserted here because it is the reason a title can be safely permanent. */
  const traded = titlesFor(species, standingsFor(ALL, ["plain", "holo"]));
  assert.deepEqual(
    traded.titles.map((t) => t.title),
    withHolo.titles.map((t) => t.title),
    "the same discovery record yields the same titles regardless of current holdings"
  );
});

console.log(
  failures
    ? `\ntitles: ${failures} check(s) failed`
    : `\ntitles: all checks passed — completion grants a name and nothing else`
);
process.exit(failures ? 1 : 0);
