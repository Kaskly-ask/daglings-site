/**
 * THE SPEND CAP BINDS, AND LIFTING IT WAITS.
 *
 * js/responsible.js is the harm-reduction tooling rec 21 asks for: a monthly
 * spend cap, a fiat purchase history, and self-exclusion from the shop. The parts
 * worth a test are the ones where getting it subtly wrong would leave a control
 * that looks like it works:
 *
 *   * A cap that can be raised instantly has never bound. Lowering must be
 *     immediate and raising must wait.
 *   * A pending REMOVAL carries a null amount, so anything keyed on the amount
 *     rather than on the timestamp turns "remove my cap" into a no-op that looks
 *     like it worked. That bug was in the first version of this file.
 *   * Self-exclusion with an undo button is a cooling-off period with the door
 *     left open. There must be no way to lift one early.
 *   * The cool-down has to keep arriving, not fire once and go quiet.
 *
 * It runs in node with a localStorage stub, because the module is storage-backed
 * by design — a version that took its state as an argument would be more testable
 * and would push the persistence into every call site.
 *
 *   node scripts/responsible.test.mjs
 *
 * Part of `npm test`.
 */

import assert from "node:assert/strict";

/* A localStorage that behaves like the real one, including throwing nowhere —
   the module's own try/catch is exercised by the "blocked storage" check below. */
function installStorage() {
  const map = new Map();
  globalThis.localStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => void map.set(k, String(v)),
    removeItem: (k) => void map.delete(k),
    clear: () => map.clear(),
  };
  return map;
}
installStorage();

const R = await import("../js/responsible.js");

const ADDR = "kaspa:test";
const DAY = 24 * 60 * 60 * 1000;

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

/** A purchase, as payForProduct hands one over. */
const paid = (usd, product = "booster") => ({ product, usd, kas: usd * 25 });

/* ========================================================================== */
/* 1. The history, and the month it is counted over                           */
/* ========================================================================== */

check("purchases are recorded in fiat, newest first", () => {
  R.recordPurchase(ADDR, paid(4), "Season 1 Booster");
  R.recordPurchase(ADDR, paid(10), "Starter Deck");

  const h = R.history(ADDR);
  assert.equal(h.length, 2);
  assert.equal(h[0].name, "Starter Deck", "newest first");
  assert.equal(h[0].usd, 10);
  assert.equal(R.spentEver(ADDR), 14);
  /* The statement is in dollars. A KAS figure is kept alongside for the record
     but the totals are fiat, which is the point of rec 3 and rec 21 together. */
  assert.equal(typeof h[0].kas, "number", "the KAS paid is kept for the record");
});

check("the month is a CALENDAR month, not a rolling window", () => {
  const now = new Date(2026, 8, 25, 12).getTime(); // 25 Sep 2026
  const lastMonth = new Date(2026, 7, 31, 23).getTime(); // 31 Aug
  const thisMonth = new Date(2026, 8, 1, 0, 1).getTime(); // 1 Sep

  /* Written straight into storage, because recordPurchase stamps Date.now() and
     the point here is the boundary rather than the recording. */
  localStorage.setItem(
    "daglings.responsible.v1",
    JSON.stringify({
      [ADDR]: {
        history: [
          { at: lastMonth, product: "booster", name: "b", usd: 100, kas: 1 },
          { at: thisMonth, product: "booster", name: "b", usd: 7, kas: 1 },
        ],
      },
    })
  );

  assert.equal(
    R.spentThisMonth(ADDR, now),
    7,
    "August's spend is not counted against September's cap"
  );
  assert.equal(R.spentEver(ADDR), 107, "…but it is still in the statement");
});

/* ========================================================================== */
/* 2. THE CAP. Lowering is immediate; raising waits.                          */
/* ========================================================================== */

check("lowering a cap applies at once", () => {
  const t = Date.now();
  assert.equal(R.setCap(ADDR, 50, t).applied, "now", "a first cap is a lowering from none");
  assert.equal(R.cap(ADDR, t), 50);

  assert.equal(R.setCap(ADDR, 20, t).applied, "now");
  assert.equal(R.cap(ADDR, t), 20, "20 binds immediately");
  assert.equal(R.pendingCap(ADDR, t), null, "and nothing is pending");
});

check("raising a cap waits, and the wait is what makes a cap worth having", () => {
  const t = Date.now();
  R.setCap(ADDR, 20, t);

  const res = R.setCap(ADDR, 100, t);
  assert.equal(res.applied, "pending", "a raise does not apply at once");
  assert.equal(R.cap(ADDR, t), 20, "the old cap still binds");

  const p = R.pendingCap(ADDR, t);
  assert.ok(p, "the raise is visible as pending");
  assert.equal(p.usd, 100);
  assert.equal(p.removing, false);
  assert.equal(p.at, t + R.RAISE_DELAY_MS);

  /* An hour before it lands: still the old cap. */
  assert.equal(R.cap(ADDR, t + R.RAISE_DELAY_MS - 1000), 20);
  /* And after: the new one, applied lazily on read rather than by a timer — a
     timer only fires in an open tab. */
  assert.equal(R.cap(ADDR, t + R.RAISE_DELAY_MS + 1), 100);
  assert.equal(R.pendingCap(ADDR, t + R.RAISE_DELAY_MS + 1), null, "and stops being pending");
});

check("REMOVING a cap is a raise, and it actually lands", () => {
  const t = Date.now();
  R.setCap(ADDR, 20, t);

  const res = R.setCap(ADDR, null, t);
  assert.equal(res.applied, "pending", "removing a cap waits like any other raise");
  assert.equal(R.cap(ADDR, t), 20, "the cap still binds until it lands");

  const p = R.pendingCap(ADDR, t);
  assert.ok(p, "the removal is visible as pending");
  assert.equal(p.removing, true, "and says it is a removal");

  /* THE BUG THIS CHECK EXISTS FOR. A pending removal carries `pendingCapUsd:
     null`, which is also what "nothing pending" looks like — so keying the
     landing on the amount rather than on the timestamp made "remove my cap" a
     change that never happened, silently, while the UI said it was coming. */
  assert.equal(
    R.cap(ADDR, t + R.RAISE_DELAY_MS + 1),
    null,
    "after the delay the cap is really gone"
  );
});

check("cancelling a pending raise is immediate — backing out is never delayed", () => {
  const t = Date.now();
  R.setCap(ADDR, 20, t);
  R.setCap(ADDR, 100, t);
  assert.ok(R.pendingCap(ADDR, t), "pending");

  R.cancelPendingCap(ADDR);
  assert.equal(R.pendingCap(ADDR, t), null, "cancelled at once");
  assert.equal(R.cap(ADDR, t + R.RAISE_DELAY_MS * 2), 20, "and the raise never lands");
});

/* ========================================================================== */
/* 3. mayBuy — the one question the shop asks                                 */
/* ========================================================================== */

check("mayBuy refuses a purchase that would pass the cap", () => {
  const t = Date.now();
  R.setCap(ADDR, 10, t);
  R.recordPurchase(ADDR, paid(8), "Season 1 Booster");

  const ok = R.mayBuy(ADDR, 2, t);
  assert.equal(ok.ok, true, "$2 fits inside the $2 left");

  const no = R.mayBuy(ADDR, 4, t);
  assert.equal(no.ok, false, "$4 does not");
  assert.equal(no.why, "cap");
  assert.match(no.reason, /\$10\.00/, "the reason names the cap");
  assert.match(no.reason, /\$2\.00 left/, "and how much is left");

  /* No cap at all: always fine. */
  R.cancelPendingCap(ADDR);
  localStorage.clear();
  assert.equal(R.mayBuy(ADDR, 9999, t).ok, true, "with no cap set, nothing is refused");
});

check("mayBuy answers for the exclusion as well as the cap", () => {
  const t = Date.now();
  R.exclude(ADDR, 30, t);
  const no = R.mayBuy(ADDR, 1, t);
  assert.equal(no.ok, false);
  assert.equal(no.why, "excluded", "the exclusion is checked, and it is checked FIRST");
  assert.match(no.reason, /excluded yourself/i);
  /* One function answers both, because from the shop's point of view it is one
     question — and a call site that checked only the cap would sell to somebody
     who had excluded themselves. */
});

/* ========================================================================== */
/* 4. Self-exclusion cannot be lifted early                                   */
/* ========================================================================== */

check("an exclusion runs its course and there is no way to end it early", () => {
  const t = Date.now();
  R.exclude(ADDR, 30, t);
  assert.ok(R.exclusion(ADDR, t), "excluded now");
  assert.ok(R.exclusion(ADDR, t + 29 * DAY), "still excluded at 29 days");
  assert.equal(R.exclusion(ADDR, t + 31 * DAY), null, "lifted after 30");

  /* THE API MUST NOT OFFER AN UNDO. A self-exclusion with a cancel button is a
     cooling-off period with the door left open, which is the one thing it cannot
     be. Asserted on the module's surface so adding one is a failing test rather
     than a plausible-looking commit. */
  const surface = Object.keys(R);
  const undo = surface.filter((k) => /cancelExclusion|unexclude|liftExclusion|endExclusion/i.test(k));
  assert.deepEqual(undo, [], `js/responsible.js exports a way to undo an exclusion: ${undo.join(", ")}`);
});

check("forever means forever", () => {
  const t = Date.now();
  R.exclude(ADDR, "forever", t);
  assert.equal(R.exclusion(ADDR, t), "forever");
  assert.equal(R.exclusion(ADDR, t + 3650 * DAY), "forever", "ten years later, still excluded");
});

check("excluding cancels a pending cap raise", () => {
  const t = Date.now();
  R.setCap(ADDR, 20, t);
  R.setCap(ADDR, 200, t);
  assert.ok(R.pendingCap(ADDR, t));

  R.exclude(ADDR, 30, t);
  assert.equal(
    R.pendingCap(ADDR, t),
    null,
    "a raise waiting on the far side of an exclusion is not what anybody excluding themselves asked for"
  );
});

/* ========================================================================== */
/* 5. The cool-down keeps arriving                                            */
/* ========================================================================== */

check("the cool-down trips every COOLDOWN_AFTER packs, not once", () => {
  const t = Date.now();
  for (let i = 1; i <= 12; i++) {
    R.recordOpen(ADDR, t + i * 1000);
    const due = R.needsCooldown(ADDR, t + i * 1000);
    const should = i % R.COOLDOWN_AFTER === 0 && i >= R.COOLDOWN_AFTER;
    assert.equal(
      due,
      should,
      `after ${i} opens the cool-down should${should ? "" : " not"} be due`
    );
  }
});

check("the cool-down window is a window — old opens fall out of it", () => {
  const t = Date.now();
  R.recordOpen(ADDR, t);
  R.recordOpen(ADDR, t + 1000);
  R.recordOpen(ADDR, t + 2000);
  assert.equal(R.needsCooldown(ADDR, t + 2000), true, "three in a few seconds trips it");

  const later = t + R.COOLDOWN_WINDOW_MS + 60_000;
  assert.equal(R.opensInWindow(ADDR, later), 0, "and they are out of the window later");
  assert.equal(R.needsCooldown(ADDR, later), false, "so it is not due");
});

check("the session summary is in fiat and says nothing about worth", () => {
  const t = Date.now();
  R.setCap(ADDR, 25, t);
  R.recordPurchase(ADDR, paid(4), "Season 1 Booster");
  R.recordPurchase(ADDR, paid(4), "Season 1 Booster");
  R.recordOpen(ADDR, t);
  R.recordOpen(ADDR, t + 1);
  R.recordOpen(ADDR, t + 2);

  const s = R.sessionSummary(ADDR, t + 3);
  assert.equal(s.opens, 3);
  assert.equal(s.packsBought, 2);
  assert.equal(s.usd, 8, "spend in the window, in dollars");
  assert.equal(s.monthUsd, 8);
  assert.equal(s.cap, 25);
  assert.equal(s.windowMinutes, 10);

  /* NO KAS FIGURE AND NO VALUATION. A cost stated in a unit the buyer does not
     think in is the dark pattern the FTC's Genshin order named, and "what your
     collection is worth" is the first item on the never-build list. */
  const keys = Object.keys(s);
  assert.deepEqual(
    keys.filter((k) => /kas|worth|value|profit/i.test(k)),
    [],
    `the cool-down summary carries a non-fiat or valuation field: ${keys.join(", ")}`
  );
});

/* ========================================================================== */
/* 6. Blocked storage does not break anything                                 */
/* ========================================================================== */

check("blocked site data degrades to 'nothing remembered', not to a throw", () => {
  const throwing = {
    getItem() { throw new Error("blocked"); },
    setItem() { throw new Error("blocked"); },
    removeItem() { throw new Error("blocked"); },
    clear() {},
  };
  const real = globalThis.localStorage;
  globalThis.localStorage = throwing;
  try {
    const t = Date.now();
    /* Every one of these has to survive, because a private window is a normal way
       to browse and a shop that throws in one is broken for everybody who does. */
    assert.doesNotThrow(() => R.read(ADDR));
    assert.doesNotThrow(() => R.recordPurchase(ADDR, paid(4), "b"));
    assert.doesNotThrow(() => R.setCap(ADDR, 10, t));
    assert.doesNotThrow(() => R.exclude(ADDR, 30, t));
    assert.doesNotThrow(() => R.recordOpen(ADDR, t));
    assert.doesNotThrow(() => R.sessionSummary(ADDR, t));
    /* AND `mayBuy` MUST STILL SAY YES rather than failing closed on a read error.
       Failing closed would mean a private window cannot buy anything at all, and
       failing open is correct here precisely because this module is a cache of
       what the server enforces — the server is what must not fail open. */
    assert.equal(R.mayBuy(ADDR, 4, t).ok, true);
  } finally {
    globalThis.localStorage = real;
  }
});

/* ========================================================================== */
/* 7. No address is not a user                                                */
/* ========================================================================== */

check("with no address nothing is recorded and nothing is refused", () => {
  const t = Date.now();
  assert.doesNotThrow(() => R.recordPurchase(null, paid(4), "b"));
  assert.deepEqual(R.history(null), [], "no address, no history");
  assert.equal(R.spentThisMonth(null, t), 0);
  assert.equal(R.cap(null, t), null);
  assert.equal(R.mayBuy(null, 4, t).ok, true, "the wallet gate is what stops this, not the cap");
});

console.log(
  failures
    ? `\nresponsible: ${failures} check(s) failed`
    : `\nresponsible: all checks passed — the cap binds and lifting it waits`
);
process.exit(failures ? 1 : 0);
