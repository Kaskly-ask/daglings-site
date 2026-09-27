/**
 * THE FIELD JOURNAL IS HARD TO LOSE, AND NOTHING ABOUT IT IS FOR SALE.
 *
 * js/journal.js implements docs/private/ops/RESEARCH_TCG_RETENTION.md rec 12 from §10's
 * specific Duolingo findings. The parts worth testing are the ones where being
 * subtly wrong produces a streak that looks forgiving and is not:
 *
 *   * Two freezes, because three measured no better than two — and a NEW journal
 *     starts holding both, which is the finding that raised retention.
 *   * A missed day spends a freeze rather than breaking the run.
 *   * Earn-back wins a broken run back by PLAYING, with a wider window inside the
 *     first week ("be generous early and stricter later").
 *   * The streak does not read zero every morning before you play. A streak that
 *     spends half its life lying is the one that produces "don't lose your
 *     streak!" copy.
 *   * Milestones are titles. There is no mint, no purchase and no wager anywhere
 *     in the module's surface.
 *
 *   node scripts/journal.test.mjs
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

const J = await import("../js/journal.js");

const ADDR = "kaspa:test";
const DAY = 86_400_000;
/** Noon, so nothing in these tests sits near a midnight boundary by accident. */
const BASE = new Date(2026, 8, 1, 12).getTime();
const on = (n) => BASE + n * DAY;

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
/* 1. Days, and the boundaries                                                */
/* ========================================================================== */

check("a day is a LOCAL calendar day", () => {
  /* 23:30 local on the 1st and 00:30 local on the 2nd are different days, even
     though in UTC they may be the same one. Building the key from toISOString()
     would put anybody east of Greenwich on tomorrow's date all evening — which is
     a streak that ticks over at teatime. */
  const late = new Date(2026, 8, 1, 23, 30).getTime();
  const early = new Date(2026, 8, 2, 0, 30).getTime();
  assert.equal(J.dayKey(late), "2026-09-01");
  assert.equal(J.dayKey(early), "2026-09-02");
  assert.equal(J.daysBetween("2026-09-01", "2026-09-02"), 1);
});

check("daysBetween survives a daylight-saving boundary", () => {
  /* The last Sunday in October is 25 hours long in most of Europe. Doing this
     arithmetic on local Date objects makes the difference 24.x hours, which rounds
     wrong — and a streak that breaks once a year on a Sunday in October would be
     very hard to explain and very easy to never notice. */
  assert.equal(J.daysBetween("2026-10-24", "2026-10-26"), 2);
  assert.equal(J.daysBetween("2026-10-25", "2026-10-26"), 1);
  assert.equal(J.daysBetween("2026-03-28", "2026-03-30"), 2);
});

/* ========================================================================== */
/* 2. The streak                                                              */
/* ========================================================================== */

check("consecutive days build a streak", () => {
  for (let d = 0; d < 5; d++) J.log(ADDR, "duel", on(d));
  assert.equal(J.state(ADDR, on(4)).streak, 5);
});

check("logging twice in a day does not count twice", () => {
  J.log(ADDR, "duel", on(0));
  J.log(ADDR, "deck", on(0) + 3600_000);
  assert.equal(J.state(ADDR, on(0)).streak, 1);
});

check("the streak does not read zero in the morning before you play", () => {
  for (let d = 0; d < 4; d++) J.log(ADDR, "duel", on(d));
  /* Day 4, nothing logged yet. The run is alive because yesterday is in it. */
  const s = J.state(ADDR, on(4));
  assert.equal(s.streak, 4, "yesterday's run still stands this morning");
  assert.equal(s.live, true);
  assert.equal(s.includesToday, false, "…and it knows today is not in it yet");
});

/* ========================================================================== */
/* 3. Freezes                                                                 */
/* ========================================================================== */

check("a new journal starts with two freezes", () => {
  /* The finding is specifically that giving NEW users two raised retention — not
     that two can be earned. */
  assert.equal(J.read(ADDR).freezes, J.MAX_FREEZES);
  assert.equal(J.MAX_FREEZES, 2, "two, because three measured no better");
  const s = J.state(ADDR, on(0));
  assert.equal(s.freezes, 2);
});

check("one missed day spends a freeze and the streak survives", () => {
  for (let d = 0; d < 3; d++) J.log(ADDR, "duel", on(d));
  // Nothing on day 3. Back on day 4.
  const res = J.log(ADDR, "duel", on(4));
  assert.equal(res.streak, 5, "day 3 was frozen, so the run is unbroken");
  const s = J.state(ADDR, on(4));
  assert.equal(s.freezes, 1, "and it cost one freeze");
  assert.equal(s.frozen, 1);
});

check("two missed days spend both freezes, and the streak still survives", () => {
  for (let d = 0; d < 3; d++) J.log(ADDR, "duel", on(d));
  const res = J.log(ADDR, "duel", on(5)); // missed 3 and 4
  assert.equal(res.streak, 6);
  assert.equal(J.state(ADDR, on(5)).freezes, 0, "both freezes gone");
});

check("with no freezes left, a missed day really does break it", () => {
  for (let d = 0; d < 3; d++) J.log(ADDR, "duel", on(d));
  J.log(ADDR, "duel", on(5)); // spends both
  assert.equal(J.state(ADDR, on(5)).freezes, 0);

  /* A gap now, with nothing left to cover it. Forgiving is not the same as
     unlosable — a streak that cannot break is not a streak. */
  const res = J.log(ADDR, "duel", on(9));
  assert.equal(res.streak, 1, "the run restarts");
});

/* ========================================================================== */
/* 4. Earn-back                                                               */
/* ========================================================================== */

check("a broken run is won back by PLAYING MORE, not by paying", () => {
  for (let d = 0; d < 3; d++) J.log(ADDR, "duel", on(d));
  J.log(ADDR, "duel", on(5)); // spends both freezes
  const before = J.state(ADDR, on(5)).streak;
  assert.equal(before, 6);

  /* Now a real break with no freezes: miss days 6 and 7, come back on 8. */
  let res = J.log(ADDR, "duel", on(8));
  assert.equal(res.streak, 1, "one day back is one day");
  assert.equal(res.earnedBack, false);

  /* A SECOND activity the same day wins the run back. The run was 6 long, which
     is inside the first week, so the window is the generous one. */
  res = J.log(ADDR, "deck", on(8) + 3600_000);
  assert.equal(res.earnedBack, true, "two activities in a day wins it back");
  assert.ok(res.streak > 1, `the run is restored, got ${res.streak}`);
});

check("the earn-back window is WIDER inside the first week", () => {
  /* §10: streaks lock in around 7 days, so be generous early and stricter later.
     A three-day run gets a three-day window; a locked-in one gets a day. */
  assert.ok(
    J.EARN_BACK_DAYS.early > J.EARN_BACK_DAYS.later,
    `early ${J.EARN_BACK_DAYS.early} should exceed later ${J.EARN_BACK_DAYS.later}`
  );
  assert.equal(J.LOCK_IN_DAYS, 7, "the lock-in point from the research");
});

check("a run broken long ago cannot be won back", () => {
  J.log(ADDR, "duel", on(0));
  /* Ten days later. Forgiveness has a limit or the streak means nothing. */
  const res = J.log(ADDR, "duel", on(10));
  J.log(ADDR, "deck", on(10) + 1000);
  assert.equal(res.earnedBack, false);
  assert.equal(J.state(ADDR, on(10)).streak, 1);
});

/* ========================================================================== */
/* 5. Milestones are cosmetic, and nothing is for sale                        */
/* ========================================================================== */

check("milestones grant titles and are reached once", () => {
  let unlocked = [];
  for (let d = 0; d < 7; d++) unlocked = J.log(ADDR, "duel", on(d)).unlocked;
  const s = J.state(ADDR, on(6));
  assert.ok(s.titles.includes("Three Nights Out"), `got ${s.titles.join(", ")}`);
  assert.ok(s.titles.includes("A Week in the Dark"));

  /* Logging again does not re-unlock anything. */
  const again = J.log(ADDR, "duel", on(7));
  assert.deepEqual(again.unlocked, [], "a milestone is reached once");
});

check("every milestone is a title and nothing else", () => {
  for (const m of J.MILESTONES) {
    assert.deepEqual(
      Object.keys(m).sort(),
      ["days", "title"],
      `milestone ${m.title} carries something other than a day count and a name`
    );
    assert.equal(typeof m.title, "string");
    /* And its wording promises nothing. A cosmetic title called "Free Pack" would
       satisfy a shape check and break the rule anyway. */
    assert.ok(
      !/\b(free|bonus|reward|prize|claim|pack|card|kas|worth)\b/i.test(m.title),
      `milestone "${m.title}" reads as a payout`
    );
  }
});

check("NOTHING in the module can be bought, and nothing mints", () => {
  /* The rule this file exists to hold. A streak that can be protected with money
     stops being a record of playing and becomes a thing sold back to you at the
     moment you care most — and Duolingo's own finding is that earn-back preserved
     the streak's value where purchasable protection did not, so there is not even
     a trade-off to make. */
  const surface = Object.keys(J);
  const forSale = surface.filter((k) =>
    /buy|purchase|pay|price|wager|repair|refill|restore/i.test(k)
  );
  assert.deepEqual(surface.filter((k) => /mint/i.test(k)), [], "nothing mints");
  assert.deepEqual(forSale, [], `something is for sale: ${forSale.join(", ")}`);
});

/* ========================================================================== */
/* 6. No countdown, no deadline                                               */
/* ========================================================================== */

check("state() offers a milestone distance but never a deadline", () => {
  for (let d = 0; d < 4; d++) J.log(ADDR, "duel", on(d));
  const s = J.state(ADDR, on(3));
  assert.equal(s.next.days, 7, "the next milestone is named");
  assert.equal(s.toNext, 3, "and how many days it is away — a fact, not a clock");

  /* NOTHING says how long is left today. "Don't use countdown timers" is on the
     never-build list, and a daily ritual with a clock on it is the thing §10
     warns about importing from casino UX rather than the thing it recommends. */
  const keys = Object.keys(s);
  assert.deepEqual(
    keys.filter((k) => /until|deadline|expires|remaining|countdown|endsAt/i.test(k)),
    [],
    `state() exposes a deadline: ${keys.join(", ")}`
  );
});

/* ========================================================================== */
/* 7. The calendar, and blocked storage                                       */
/* ========================================================================== */

check("the recent calendar marks logged days and frozen ones apart", () => {
  for (let d = 0; d < 3; d++) J.log(ADDR, "duel", on(d));
  J.log(ADDR, "duel", on(4)); // freezes day 3

  const s = J.state(ADDR, on(4));
  const byDay = Object.fromEntries(s.recent.map((r) => [r.day, r]));
  assert.equal(byDay[J.dayKey(on(2))].logged, true, "day 2 was played");
  assert.equal(byDay[J.dayKey(on(3))].logged, false, "day 3 was not");
  assert.equal(byDay[J.dayKey(on(3))].frozen, true, "…it was frozen");
  /* The two are different states on purpose: a reader counting their own days
     deserves to know which ones they actually showed up for. */
});

check("blocked site data degrades to 'nothing remembered'", () => {
  const throwing = {
    getItem() { throw new Error("blocked"); },
    setItem() { throw new Error("blocked"); },
    removeItem() { throw new Error("blocked"); },
    clear() {},
  };
  const real = globalThis.localStorage;
  globalThis.localStorage = throwing;
  try {
    assert.doesNotThrow(() => J.log(ADDR, "duel", on(0)));
    assert.doesNotThrow(() => J.state(ADDR, on(0)));
    assert.doesNotThrow(() => J.refreshFreezes(ADDR, on(0)));
  } finally {
    globalThis.localStorage = real;
  }
});

check("a wallet-less player still gets a journal", () => {
  /* The free game is what this is a record of, so requiring a wallet to keep a
     diary of it would undo rec 1. The caller passes the loaner's guest key. */
  const GUEST = "loaner:field-guide";
  J.log(GUEST, "duel", on(0));
  J.log(GUEST, "duel", on(1));
  assert.equal(J.state(GUEST, on(1)).streak, 2);
});

console.log(
  failures
    ? `\njournal: ${failures} check(s) failed`
    : `\njournal: all checks passed — forgiving, cosmetic, and not for sale`
);
process.exit(failures ? 1 : 0);
