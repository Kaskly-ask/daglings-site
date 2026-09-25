/**
 * A NICKNAME IS IDENTITY. IT IS NEVER A PRICE TAG.
 *
 * js/notes.js is research rec 15 — let owners nickname a card and add a short
 * note. §4's conclusion is why it is worth building here specifically: on-chain
 * ownership retains collectors when it attaches to IDENTITY and destroys retention
 * when it attaches to YIELD. A nickname is identity that costs nothing, is worth
 * nothing and changes no number.
 *
 * The one way it goes wrong is by becoming somewhere to write "worth 40 KAS" and
 * then showing that on a trade listing — a price in the game loop through the back
 * door, in the player's own words, where none of the site's copy rules reach. So
 * the filter is what this file is mostly about.
 *
 *   node scripts/notes.test.mjs
 *
 * Part of `npm test`.
 */

import assert from "node:assert/strict";

function installStorage() {
  const map = new Map();
  globalThis.localStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => void map.set(k, String(v)),
    removeItem: (k) => void map.delete(k),
    clear: () => map.clear(),
  };
}
installStorage();

const N = await import("../js/notes.js");

const A = "kaspa:alice";
const B = "kaspa:bob";
const CARD = "S1-000117";

let failures = 0;
function check(name, fn) {
  globalThis.localStorage.clear();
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
/* 1. THE MONEY FILTER                                                        */
/* ========================================================================== */

check("a price cannot be written into a nickname or a note", () => {
  const cases = [
    "worth $40",
    "worth 40 KAS",
    "selling for 200 kas",
    "$4.00 pack pull",
    "valued at 12 usd",
    "paid 30 dollars for this",
    "price 99",
  ];
  for (const text of cases) {
    const r = N.set(A, CARD, { note: text });
    assert.ok(r.strippedMoney, `"${text}" should have been flagged as money`);
    assert.ok(
      !/\$|\bkas\b|\busd\b|\bdollars?\b|\bworth\b|\bselling\b|\bvalue|\bpaid\b|\bprice/i.test(r.note),
      `"${text}" left money behind: "${r.note}"`
    );
  }
});

check("the strip is REPORTED, not done silently", () => {
  /* Editing somebody's words without telling them is its own small dishonesty, and
     the UI needs to be able to say what happened. */
  const quiet = N.set(A, CARD, { nickname: "Pip" });
  assert.equal(quiet.strippedMoney, false, "an ordinary name is not flagged");

  const loud = N.set(A, CARD, { nickname: "Pip worth 40 KAS" });
  assert.equal(loud.strippedMoney, true, "and one with a price in it is");
});

check("ordinary words that look like money survive", () => {
  /* The filter has to be narrow or it eats real notes. "Priceless" is a thing
     somebody would write about a card they like. */
  for (const text of ["My first ever", "Pip the brave", "Chews wires", "Priceless little idiot"]) {
    const r = N.set(A, CARD, { note: text });
    assert.equal(r.strippedMoney, false, `"${text}" should not be flagged`);
    assert.equal(r.note, text, `"${text}" should survive intact, got "${r.note}"`);
  }
});

/* ========================================================================== */
/* 2. Layout safety                                                           */
/* ========================================================================== */

check("newlines, control characters and zero-width spaces are removed", () => {
  /* A nickname with a newline breaks a table row. One with a zero-width space in
     it is a way to make two different names look identical, which on a trade
     listing is a way to impersonate somebody else's card. */
  const r = N.set(A, CARD, { nickname: "Pip\n\tthe​ brave\u0007" });
  assert.equal(r.nickname, "Pip the brave");
  assert.ok(!/[\n\t​\u0007]/.test(r.nickname));
});

check("length is capped", () => {
  const long = "x".repeat(500);
  const r = N.set(A, CARD, { nickname: long, note: long });
  assert.ok(r.nickname.length <= N.MAX_NICKNAME, `nickname ${r.nickname.length}`);
  assert.ok(r.note.length <= N.MAX_NOTE, `note ${r.note.length}`);
  assert.ok(N.MAX_NICKNAME < N.MAX_NOTE, "a nickname is shorter than a note");
});

/* ========================================================================== */
/* 3. Per owner, per card                                                     */
/* ========================================================================== */

check("a note belongs to the OWNER, not to the card", () => {
  N.set(A, CARD, { nickname: "Pip" });
  assert.equal(N.get(A, CARD).nickname, "Pip");
  /* THE CARD ARRIVES SOMEWHERE ELSE WITH NO NAME. Somebody else's pet name is not
     a thing you inherit, and a name that travelled with the card would be a way to
     write on a stranger's property. */
  assert.equal(N.get(B, CARD).nickname, "", "another owner sees nothing");
});

check("trade it away and back and the name is still yours", () => {
  /* The record is keyed to the person, so it survives the card leaving — the same
     shape as js/discovery.js's "a Dagling you traded away is still one you mined". */
  N.set(A, CARD, { nickname: "Pip", note: "My first ever" });
  const back = N.get(A, CARD);
  assert.equal(back.nickname, "Pip");
  assert.equal(back.note, "My first ever");
});

check("clearing both removes the row rather than storing two empty strings", () => {
  N.set(A, CARD, { nickname: "Pip" });
  assert.equal(N.count(A), 1);
  N.set(A, CARD, { nickname: "", note: "" });
  assert.equal(N.count(A), 0, "an emptied note is gone, not blank");
  assert.deepEqual(N.get(A, CARD), { nickname: "", note: "" });
});

check("two cards and two owners do not collide", () => {
  N.set(A, "S1-1", { nickname: "One" });
  N.set(A, "S1-2", { nickname: "Two" });
  N.set(B, "S1-1", { nickname: "Bob's" });
  assert.equal(N.get(A, "S1-1").nickname, "One");
  assert.equal(N.get(A, "S1-2").nickname, "Two");
  assert.equal(N.get(B, "S1-1").nickname, "Bob's");
  assert.equal(N.count(A), 2);
  assert.equal(N.count(B), 1);
});

/* ========================================================================== */
/* 4. Nothing here is worth anything                                          */
/* ========================================================================== */

check("the module has no concept of value, price or trading", () => {
  /* §4 again: identity retains, yield destroys. If this module ever grows a
     "valuation" or a "price" field it has stopped being a nickname. */
  const surface = Object.keys(N);
  const bad = surface.filter((k) => /price|value|worth|kas|usd|mint|sell/i.test(k));
  assert.deepEqual(bad, [], `js/notes.js exposes something about money: ${bad.join(", ")}`);

  const stored = N.set(A, CARD, { nickname: "Pip", note: "Chews wires" });
  assert.deepEqual(
    Object.keys(stored).sort(),
    ["nickname", "note", "strippedMoney"],
    "a stored note is a nickname, a note, and whether money was taken out"
  );
});

/* ========================================================================== */
/* 5. Degrading                                                               */
/* ========================================================================== */

check("blocked site data does not break anything", () => {
  const throwing = {
    getItem() { throw new Error("blocked"); },
    setItem() { throw new Error("blocked"); },
    removeItem() { throw new Error("blocked"); },
    clear() {},
  };
  const real = globalThis.localStorage;
  globalThis.localStorage = throwing;
  try {
    assert.doesNotThrow(() => N.set(A, CARD, { nickname: "Pip" }));
    assert.doesNotThrow(() => N.get(A, CARD));
    assert.doesNotThrow(() => N.count(A));
    /* And `set` still reports what it WOULD have stored, so the UI can show the
       cleaned text even where it cannot be remembered. */
    const r = N.set(A, CARD, { nickname: "Pip worth 40 KAS" });
    assert.equal(r.nickname, "Pip");
    assert.equal(r.strippedMoney, true);
  } finally {
    globalThis.localStorage = real;
  }
});

check("no address is not an owner", () => {
  const r = N.set(null, CARD, { nickname: "Pip" });
  assert.equal(r.nickname, "Pip", "it still cleans the text");
  assert.equal(N.get(null, CARD).nickname, "", "but stores nothing");
});

console.log(
  failures
    ? `\nnotes: ${failures} check(s) failed`
    : `\nnotes: all checks passed — a nickname is identity, never a price`
);
process.exit(failures ? 1 : 0);
