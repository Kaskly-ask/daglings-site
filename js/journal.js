/**
 * DAGLINGS — the Field Journal: a daily streak that is hard to lose.
 *
 * ==========================================================================
 * THE FINDINGS THIS IS BUILT FROM ARE SPECIFIC, AND THEY ARE FOLLOWED.
 * ==========================================================================
 *
 * docs/RESEARCH_TCG_RETENTION.md §10 reports Duolingo's retention PM Jackson
 * Shuttleworth (Lenny's Podcast) on what actually moved the numbers:
 *
 *   * **Two streak freezes beat one, and three were no better than two.** So
 *     `MAX_FREEZES` is 2, and it is 2 because three measured no better — not
 *     because two felt about right.
 *   * **Giving NEW users two freezes when they start a streak raised retention.**
 *     So a first-time journal opens holding both, rather than earning them.
 *   * **Streaks lock in around 7 days, so be generous early and stricter later.**
 *     `EARN_BACK_DAYS` is wider inside the first week.
 *   * **"Earn Back" — winning a lost streak back with extra lessons — preserved
 *     the streak's value** where purchasable protection did not. So a broken
 *     streak can be won back by playing, and there is nothing to buy. Ever.
 *
 * And Duolingo's own blog reports streak wagers producing "statistically
 * significant increases in Day-1, Day-7 and Day-14 user retention, with Day-7
 * retention showing the greatest improvement at +14%". A wager is a bet, so that
 * part is not built: see below.
 *
 * ==========================================================================
 * THREE THINGS THIS DELIBERATELY DOES NOT DO.
 * ==========================================================================
 *
 * **NOTHING IS FOR SALE.** No streak repair, no freeze refill, no wager. Rec 12
 * says "rewarding cosmetics only", and the moment a streak can be protected with
 * money it stops being a record of playing and becomes a thing to be sold back to
 * you at the moment you care most. Duolingo's own finding is that earn-back
 * preserved the streak's value where purchasable protection did not, so this is
 * not even a trade-off.
 *
 * **NOTHING IS MINTED.** Milestones grant cosmetic titles, exactly like
 * `js/titles.js`, and for the same reason — a reward with value attached to a
 * client-side counter is a reward worth lying about. This module has no `mint`
 * anywhere near it and must not grow one.
 *
 * **NOTHING GUILT-TRIPS.** Rec 12's caution is "keep notifications opt-in and
 * non-guilt-tripping, especially for minors". There are no notifications here at
 * all yet, and when there are they are opt-in. The copy never says "don't lose
 * your streak" or counts down to midnight — a countdown is on the never-build
 * list, and a daily ritual that pursues you is the thing §10 warns about
 * importing from casino UX rather than the thing it recommends.
 *
 * ==========================================================================
 * DAYS ARE LOCAL, AND THAT IS THE OPPOSITE OF THE DAILY SIGHTING.
 * ==========================================================================
 *
 * A streak is a record of *your* days, so it follows your calendar: a player in
 * Auckland and a player in Lisbon each get their own midnight. The Daily Sighting
 * (docs/DESIGN_DAILY_SIGHTING.md) is UTC for the opposite reason — everyone has to
 * get the SAME species on the same day or it stops being worth talking about. Two
 * daily features, two boundaries, and the difference is which one the feature is
 * about.
 *
 * Storage-backed and keyed by address, like `js/discovery.js` and
 * `js/responsible.js`. A wallet-less player gets a journal too, under the loaner's
 * guest key — the free game is the thing this is a record of, and requiring a
 * wallet to keep a diary of it would undo rec 1.
 */

const KEY = "daglings.journal.v1";

/** Two, and two because three measured no better (Duolingo, via §10). */
export const MAX_FREEZES = 2;

/** One freeze back every this many logged days, capped at MAX_FREEZES. */
export const FREEZE_EVERY = 7;

/** Where a streak "locks in", per §10. Generosity is wider below this. */
export const LOCK_IN_DAYS = 7;

/**
 * How long a broken streak can be won back.
 *
 * WIDER INSIDE THE FIRST WEEK, which is §10's "be generous early and stricter
 * later" applied literally. Somebody three days in has nothing invested yet and is
 * exactly who a broken streak loses for good; somebody sixty days in will come
 * back anyway.
 */
export const EARN_BACK_DAYS = { early: 3, later: 1 };

/** What it takes to win a broken streak back in one day. */
export const EARN_BACK_ACTIVITIES = 2;

/**
 * Milestones. COSMETIC TITLES ONLY — see the header.
 *
 * The names are in the cataloguer's register, like `js/titles.js`, and none of
 * them reuses a campaign duelist's role.
 */
export const MILESTONES = [
  { days: 3, title: "Three Nights Out" },
  { days: 7, title: "A Week in the Dark" },
  { days: 14, title: "Steady Hand" },
  { days: 30, title: "Month of Sightings" },
  { days: 100, title: "Hundred Nights" },
];

/** What counts as a day's activity. All free; none involves spending anything. */
export const ACTIVITIES = {
  duel: "played a duel",
  deck: "worked on a deck",
  labs: "logged a find in Daglabs",
};

/* ------------------------------------------------------------------ dates --
   A local calendar day as "YYYY-MM-DD". Local, not UTC — see the header. Built
   from the date parts rather than from toISOString(), which converts to UTC and
   would put anybody east of Greenwich on tomorrow's date all evening. */
export function dayKey(at = Date.now()) {
  const d = new Date(at);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Whole days between two day keys. Positive when `b` is later. */
export function daysBetween(a, b) {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  /* UTC.UTC for the ARITHMETIC only, on dates that are already local day keys.
     Using local Date objects here would make the difference wrong across a
     daylight-saving boundary by an hour, which rounds to a whole day about twice
     a year — a streak that breaks on the last Sunday in October would be very
     hard to explain and very easy to miss. */
  const ms = Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad);
  return Math.round(ms / 86_400_000);
}

/* ---------------------------------------------------------------- storage -- */

const empty = () => ({
  /** Day keys with activity, newest last. Capped — see `log`. */
  days: [],
  /** How many were done on the most recent day, for earn-back. */
  todayCount: 0,
  freezes: MAX_FREEZES,
  /** Day keys a freeze was spent on, so the record explains itself. */
  frozen: [],
  /** Milestones already reached, so one cannot be "reached" twice. */
  reached: [],
});

function readAll() {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : null;
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

function writeAll(all) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* Private window or blocked site data. The journal is a record of free play,
       so losing it costs nothing that was paid for — it just is not remembered. */
  }
}

export function read(address) {
  if (!address) return empty();
  return { ...empty(), ...(readAll()[address] ?? {}) };
}

function save(address, rec) {
  if (!address) return rec;
  const all = readAll();
  all[address] = rec;
  writeAll(all);
  return rec;
}

/* ------------------------------------------------------------- the streak -- */

/** Kept days. A year is plenty to draw a journal from and bounds the storage. */
const KEEP_DAYS = 400;

/**
 * Record that something happened today.
 *
 * IDEMPOTENT PER DAY for the streak, but it counts how many things were done —
 * earn-back needs to know that today was a bigger day than usual.
 *
 * @param {string} address
 * @param {keyof ACTIVITIES} [what]
 * @returns {{streak: number, newDay: boolean, earnedBack: boolean, unlocked: string[]}}
 */
export function log(address, what = "duel", at = Date.now()) {
  const rec = read(address);
  const today = dayKey(at);
  const last = rec.days[rec.days.length - 1] ?? null;
  const before = streakOf(rec, at).streak;

  const newDay = last !== today;
  if (newDay) {
    /* THE GAP IS SETTLED BEFORE TODAY IS ADDED, because what today means depends
       on it: a day after a one-day gap continues a streak through a freeze, and a
       day after a four-day gap starts a new one. */
    if (last) {
      const gap = daysBetween(last, today);
      const missed = Math.max(0, gap - 1);
      if (missed > 0) spendFreezes(rec, last, missed);
    }
    rec.days.push(today);
    if (rec.days.length > KEEP_DAYS) rec.days = rec.days.slice(-KEEP_DAYS);
    rec.todayCount = 1;
  } else {
    rec.todayCount = (rec.todayCount ?? 0) + 1;
  }

  /* EARN-BACK. A streak that broke recently is won back by doing more in one day
     — never by paying, which is the whole point (Duolingo's own finding is that
     earn-back preserved the streak's value where purchasable protection did not).
     It restores the run that was lost by marking the missed days as frozen after
     the fact. */
  let earnedBack = false;
  const broke = brokenRun(rec, at);
  if (
    broke &&
    rec.todayCount >= EARN_BACK_ACTIVITIES &&
    broke.missed <= earnBackWindow(broke.length)
  ) {
    for (const d of broke.days) if (!rec.frozen.includes(d)) rec.frozen.push(d);
    earnedBack = true;
  }

  const after = streakOf(rec, at);
  /* Milestones are recorded so the panel can say "new" once rather than for ever,
     and so a streak that dips below one does not un-reach it. */
  const unlocked = [];
  for (const m of MILESTONES) {
    if (after.streak >= m.days && !rec.reached.includes(m.title)) {
      rec.reached.push(m.title);
      unlocked.push(m.title);
    }
  }

  save(address, rec);
  return { streak: after.streak, newDay, earnedBack, unlocked, before };
}

/** How wide the earn-back window is for a streak of this length. */
const earnBackWindow = (length) =>
  length < LOCK_IN_DAYS ? EARN_BACK_DAYS.early : EARN_BACK_DAYS.later;

/** Spend freezes to cover `missed` days after `last`. Mutates. */
function spendFreezes(rec, last, missed) {
  for (let i = 1; i <= missed; i++) {
    if (rec.freezes <= 0) break;
    const d = addDays(last, i);
    if (rec.frozen.includes(d)) continue;
    rec.frozen.push(d);
    rec.freezes -= 1;
  }
}

function addDays(key, n) {
  const [y, m, d] = key.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d) + n * 86_400_000);
  const p = (x) => String(x).padStart(2, "0");
  return `${t.getUTCFullYear()}-${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())}`;
}

/**
 * The current streak: consecutive days back from today, counting frozen days.
 *
 * TODAY NOT BEING LOGGED DOES NOT BREAK IT. A streak that read zero every morning
 * until you played would be a streak that spends most of its life lying, and it is
 * exactly the reading that produces "don't lose your streak!" copy. A run is alive
 * while yesterday is in it.
 */
export function streakOf(rec, at = Date.now()) {
  const today = dayKey(at);
  const set = new Set([...rec.days, ...rec.frozen]);
  if (!rec.days.length) return { streak: 0, live: false, includesToday: false };

  /* Start from today if it is logged, else yesterday. Anything older means the
     run has ended. */
  let cursor = set.has(today) ? today : addDays(today, -1);
  if (!set.has(cursor)) return { streak: 0, live: false, includesToday: false };

  let streak = 0;
  while (set.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return { streak, live: true, includesToday: rec.days.includes(today) };
}

/**
 * The run that just ended, if one did and it is still within reach.
 *
 * Returns the days that would have to be covered and how long the run was, or
 * null when there is nothing to win back.
 */
function brokenRun(rec, at = Date.now()) {
  const today = dayKey(at);
  const logged = rec.days.filter((d) => d !== today);
  if (!logged.length) return null;
  const last = logged[logged.length - 1];
  const gap = daysBetween(last, today);
  if (gap <= 1) return null; // nothing was missed

  const missed = gap - 1;
  if (missed > Math.max(...Object.values(EARN_BACK_DAYS))) return null;

  // How long the run was, counting back from `last`.
  const set = new Set([...logged, ...rec.frozen]);
  let cursor = last;
  let length = 0;
  while (set.has(cursor)) {
    length += 1;
    cursor = addDays(cursor, -1);
  }

  const days = [];
  for (let i = 1; i <= missed; i++) days.push(addDays(last, i));
  return { days, missed, length };
}

/* ---------------------------------------------------------------- reading -- */

/**
 * Everything a panel needs, in one call.
 *
 * NO "DAYS UNTIL" AND NO DEADLINE. The next milestone is stated as a number of
 * days, which is a fact; how long is left today is not stated at all, because that
 * is a countdown and countdowns are on the never-build list.
 */
export function state(address, at = Date.now()) {
  const rec = read(address);
  const { streak, live, includesToday } = streakOf(rec, at);
  const next = MILESTONES.find((m) => m.days > streak) ?? null;
  const broke = brokenRun(rec, at);

  return {
    streak,
    live,
    /** Has today been logged? Drives "today is in" rather than any urgency. */
    includesToday,
    freezes: rec.freezes,
    maxFreezes: MAX_FREEZES,
    /** Titles reached, in milestone order. */
    titles: MILESTONES.filter((m) => rec.reached.includes(m.title)).map((m) => m.title),
    next,
    toNext: next ? next.days - streak : null,
    /** Days a freeze covered, so the record can explain a gap it bridged. */
    frozen: rec.frozen.length,
    /** A run that could still be won back today, and what it would take. */
    earnBack: broke
      ? {
          days: broke.missed,
          length: broke.length,
          needs: EARN_BACK_ACTIVITIES,
          done: rec.days[rec.days.length - 1] === dayKey(at) ? rec.todayCount : 0,
        }
      : null,
    /** The last 28 days, for a small calendar. */
    recent: recent(rec, at, 28),
  };
}

/** `[{ day, logged, frozen }]`, oldest first. */
export function recent(rec, at = Date.now(), n = 28) {
  const today = dayKey(at);
  const logged = new Set(rec.days);
  const frozen = new Set(rec.frozen);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = addDays(today, -i);
    out.push({ day: d, logged: logged.has(d), frozen: frozen.has(d) });
  }
  return out;
}

/**
 * Freezes earned back by playing.
 *
 * Called on the same beat as `log`, and separately so the arithmetic is readable:
 * one freeze per FREEZE_EVERY logged days, capped. It is the only way to get one
 * — there is nothing to buy.
 */
export function refreshFreezes(address, at = Date.now()) {
  const rec = read(address);
  const earned = Math.floor(rec.days.length / FREEZE_EVERY);
  const spent = rec.frozen.length;
  rec.freezes = Math.max(0, Math.min(MAX_FREEZES, MAX_FREEZES + earned - spent));
  return save(address, rec);
}

/** Forget a journal. Not wired to any UI. */
export function forget(address) {
  const all = readAll();
  delete all[address];
  writeAll(all);
}
