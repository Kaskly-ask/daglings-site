/**
 * DAGLINGS — responsible play: what has been spent, and the limits set on it.
 *
 * ==========================================================================
 * THE HONEST IMPORT FROM GAMBLING UX IS THE HARM-REDUCTION TOOLING.
 * ==========================================================================
 *
 * docs/RESEARCH_TCG_RETENTION.md §10 is blunt about this. The things worth taking
 * from casino and betting interfaces are "spending caps, cooling-off periods,
 * activity statements and clear odds" — and the things to REMOVE are the
 * in-flow temporary offers and currency cues that the 2026 livestream study
 * (PMC, 490 openings) found streaks forming around. This module is the first
 * list. The odds panel, the reveal rewrite and the missing "Open another" were
 * the second.
 *
 * Rec 21 asks for three things and this is all three:
 *
 *   * A monthly SPEND CAP, in fiat.
 *   * A PURCHASE HISTORY in fiat.
 *   * SELF-EXCLUSION from the shop.
 *
 * Ukie's 11 principles on paid loot boxes (July 2023) and the direction of both
 * the FTC order and the EU Digital Fairness Act all point here, and the research
 * notes this is "strong evidence of good faith for regulators". It is also just
 * the right thing to have before selling random paid products.
 *
 * ==========================================================================
 * THIS IS A CACHE OF WHAT THE SERVER MUST ENFORCE. IT IS NOT ENFORCEMENT.
 * ==========================================================================
 *
 * Everything here is localStorage in the buyer's browser, so all of it can be
 * cleared, edited or sidestepped in a private window. That is the same honesty
 * problem `js/wallet.js` has and it gets the same answer: the seam is written
 * correctly now so that the server's version drops in without the call sites
 * moving.
 *
 * What the server must own when it exists:
 *
 *   * The cap, checked at the moment a quote is issued and again at settlement.
 *   * The history, which is the authoritative record and the thing a refund
 *     request is argued from.
 *   * The exclusion, which must survive a cleared browser and a new device. A
 *     self-exclusion that a player can undo by clearing site data is not a
 *     self-exclusion, and this is the one of the three where the client-side
 *     version is closest to useless.
 *
 * Until then the UI is real, the numbers are real for this browser, and
 * `shop.html` says what it is.
 *
 * ==========================================================================
 * TWO DESIGN RULES THAT ARE NOT OBVIOUS
 * ==========================================================================
 *
 * **LOWERING A CAP IS IMMEDIATE. RAISING IT WAITS.** This is the standard
 * harm-reduction pattern and it is the whole reason a cap is worth anything: a
 * limit you can lift the moment it binds is a limit that has never bound. So a
 * decrease applies at once and an increase is a PENDING change that takes effect
 * after `RAISE_DELAY_MS`. The pending change is visible, and cancelling it is
 * immediate — backing out of a raise is always allowed.
 *
 * **NO COUNTDOWN ANYWHERE.** "Don't use countdown timers" is on the never-build
 * list, and although a cooling-off clock is a brake rather than a pressure cue, a
 * ticking number on a purchase screen is a ticking number. So a pending raise
 * states the date it lands on and nothing counts down to it.
 *
 * Pure apart from `localStorage`, which is behind the four functions at the top.
 */

const KEY = "daglings.responsible.v1";

/** How long a cap INCREASE waits before it applies. 24 hours. */
export const RAISE_DELAY_MS = 24 * 60 * 60 * 1000;

/** How long a self-exclusion lasts, when a period is chosen rather than forever. */
export const EXCLUSION_DAYS = [30, 90, 180];

/** The window the pack cool-down looks back over, and the count that trips it. */
export const COOLDOWN_WINDOW_MS = 10 * 60 * 1000;
export const COOLDOWN_AFTER = 3;

/**
 * Everything for one address.
 * @typedef {{
 *   capUsd: number|null,
 *   pendingCapUsd: number|null,
 *   pendingCapAt: number|null,
 *   excludedUntil: number|"forever"|null,
 *   history: Array<{at: number, product: string, name: string, usd: number, kas: number}>,
 *   opens: number[]
 * }} Record
 */

const empty = () => ({
  capUsd: null,
  pendingCapUsd: null,
  pendingCapAt: null,
  /* A pending change that REMOVES the cap. It needs its own flag because
     `pendingCapUsd: null` already means "nothing pending" — without this,
     "remove my cap" would land as a no-op and the cap would stay forever. */
  pendingRemove: false,
  excludedUntil: null,
  history: [],
  opens: [],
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
    /* Private window, or blocked site data. Nothing is remembered past this
       visit — which for a spend cap is a reason the server has to own it. */
  }
}

/** @returns {Record} */
export function read(address) {
  if (!address) return empty();
  return { ...empty(), ...(readAll()[address] ?? {}) };
}

function save(address, record) {
  if (!address) return record;
  const all = readAll();
  all[address] = record;
  writeAll(all);
  return record;
}

/* ====================================================================== */
/* The purchase history                                                    */
/* ====================================================================== */

/** How many entries are kept. Enough to be a statement, not a log file. */
const HISTORY_MAX = 200;

/**
 * Record a completed purchase.
 *
 * Called from the shop AFTER `payForProduct` has said ok, because a purchase that
 * failed is not a purchase and a history that recorded intentions would overstate
 * what somebody has spent — which is the wrong direction to be wrong in for a
 * number a spend cap is computed from.
 *
 * @param {string} address
 * @param {{product: string, usd: number, kas: number}} paid  from payForProduct
 * @param {string} name  the product's display name, for the statement
 */
export function recordPurchase(address, paid, name) {
  const rec = read(address);
  rec.history = [
    { at: Date.now(), product: paid.product, name, usd: paid.usd, kas: paid.kas },
    ...rec.history,
  ].slice(0, HISTORY_MAX);
  return save(address, rec);
}

/** Newest first. */
export const history = (address) => read(address).history;

/** The first instant of the current calendar month, local time. */
function monthStart(now = Date.now()) {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

/**
 * Spent this calendar month, in dollars.
 *
 * CALENDAR MONTH, not a rolling 30 days, because a cap a player sets is one they
 * have to be able to reason about — "£20 a month" means the month on the
 * calendar, and a rolling window makes "have I got any left" a question only the
 * software can answer.
 */
export function spentThisMonth(address, now = Date.now()) {
  const from = monthStart(now);
  return read(address)
    .history.filter((h) => h.at >= from)
    .reduce((sum, h) => sum + (Number(h.usd) || 0), 0);
}

/** Everything ever, in dollars. The other half of an activity statement. */
export const spentEver = (address) =>
  read(address).history.reduce((sum, h) => sum + (Number(h.usd) || 0), 0);

/* ====================================================================== */
/* The spend cap                                                           */
/* ====================================================================== */

/**
 * The cap in force right now, with any pending raise applied if it has landed.
 *
 * APPLIED LAZILY, on read, rather than by a timer. A timer only fires in a tab
 * that is open, so a pending raise set on Monday and read on Wednesday in a fresh
 * tab would still be pending — which would be a cap that silently never rose. The
 * write-back keeps the stored shape tidy but the answer does not depend on it.
 *
 * @returns {number|null} dollars per calendar month, or null for no cap
 */
export function cap(address, now = Date.now()) {
  const rec = read(address);
  /* Keyed on pendingCapAt, NOT on pendingCapUsd — a pending removal carries a
     null amount, and testing the amount would make "remove my cap" a change that
     never lands. */
  if (rec.pendingCapAt != null && now >= rec.pendingCapAt) {
    rec.capUsd = rec.pendingRemove ? null : rec.pendingCapUsd;
    rec.pendingCapUsd = null;
    rec.pendingCapAt = null;
    rec.pendingRemove = false;
    save(address, rec);
  }
  return rec.capUsd;
}

/**
 * A change that has been asked for and has not landed yet.
 * @returns {{usd: number|null, at: number, removing: boolean}|null}
 */
export function pendingCap(address, now = Date.now()) {
  cap(address, now); // lands it if it is due
  const rec = read(address);
  return rec.pendingCapAt == null
    ? null
    : { usd: rec.pendingCapUsd, at: rec.pendingCapAt, removing: !!rec.pendingRemove };
}

/**
 * Set the cap.
 *
 * LOWER IS IMMEDIATE, HIGHER WAITS. The whole value of a cap is that it binds at
 * the moment it is least welcome, so lifting it cannot be instant — and lowering
 * it must be, because somebody deciding to spend less should never be asked to
 * wait for permission. Removing the cap entirely counts as raising it.
 *
 * @param {string} address
 * @param {number|null} usd  null removes the cap (treated as a raise)
 * @returns {{applied: "now"|"pending", at?: number}}
 */
export function setCap(address, usd, now = Date.now()) {
  const current = cap(address, now);
  const rec = read(address);

  const removing = usd == null;
  const lowering = !removing && (current == null || usd < current);

  if (lowering) {
    rec.capUsd = usd;
    rec.pendingCapUsd = null;
    rec.pendingCapAt = null;
    save(address, rec);
    return { applied: "now" };
  }

  /* Raising, removing, or setting the same number. Same number is treated as a
     raise-with-no-effect rather than special-cased: it changes nothing either
     way, and a branch for it is a branch to get wrong. */
  rec.pendingCapUsd = removing ? null : usd;
  rec.pendingCapAt = now + RAISE_DELAY_MS;
  /* REMOVING NEEDS A MARKER, because `pendingCapUsd: null` is also "nothing
     pending". Without this, "remove my cap" would silently do nothing. */
  rec.pendingRemove = removing;
  save(address, rec);
  return { applied: "pending", at: rec.pendingCapAt };
}

/** Cancel a pending raise. Always immediate — backing out is never delayed. */
export function cancelPendingCap(address) {
  const rec = read(address);
  rec.pendingCapUsd = null;
  rec.pendingCapAt = null;
  rec.pendingRemove = false;
  return save(address, rec);
}

/**
 * May this purchase go ahead?
 *
 * THE ONE FUNCTION THE SHOP ASKS. It answers for the cap and the exclusion
 * together, because from a caller's point of view they are the same question and
 * splitting them invites a call site that checks one.
 *
 * @param {string} address
 * @param {number} usd  the purchase being considered
 * @returns {{ok: true} | {ok: false, reason: string, why: "excluded"|"cap"}}
 */
export function mayBuy(address, usd, now = Date.now()) {
  const ex = exclusion(address, now);
  if (ex) {
    return {
      ok: false,
      why: "excluded",
      reason:
        ex === "forever"
          ? "You have excluded yourself from the shop."
          : `You have excluded yourself from the shop until ${dateText(ex)}.`,
    };
  }

  const limit = cap(address, now);
  if (limit == null) return { ok: true };

  const spent = spentThisMonth(address, now);
  const left = limit - spent;
  if (usd > left) {
    return {
      ok: false,
      why: "cap",
      reason:
        left <= 0
          ? `That would pass your monthly cap of ${money(limit)}. You have spent ${money(spent)} this month.`
          : `That would pass your monthly cap of ${money(limit)}. ${money(left)} left this month.`,
    };
  }
  return { ok: true };
}

/* ====================================================================== */
/* Self-exclusion                                                          */
/* ====================================================================== */

/**
 * The exclusion in force, if any.
 * @returns {number|"forever"|null} the instant it lifts, "forever", or null
 */
export function exclusion(address, now = Date.now()) {
  const v = read(address).excludedUntil;
  if (v === "forever") return "forever";
  if (typeof v === "number" && v > now) return v;
  return null;
}

/**
 * Exclude from the shop.
 *
 * IT CANNOT BE LIFTED EARLY, and that is the feature rather than an omission.
 * Self-exclusion whose "undo" is a button is a cooling-off period with the door
 * left open, which is the one thing it must not be. There is deliberately no
 * `cancelExclusion()` in this module.
 *
 * The honest caveat, which shop.html states: this is localStorage, so clearing
 * site data clears it. The server's version has to survive that, and of the three
 * tools here this is the one where the client-side version is closest to useless.
 *
 * @param {string} address
 * @param {number|"forever"} days  from EXCLUSION_DAYS, or "forever"
 */
export function exclude(address, days, now = Date.now()) {
  const rec = read(address);
  rec.excludedUntil = days === "forever" ? "forever" : now + days * 24 * 60 * 60 * 1000;
  /* A cap raise in flight is cancelled by excluding: a pending increase that
     landed during an exclusion would be waiting on the other side of it, which
     is not what anybody excluding themselves has asked for. */
  rec.pendingCapUsd = null;
  rec.pendingCapAt = null;
  rec.pendingRemove = false;
  return save(address, rec);
}

/* ====================================================================== */
/* The pack cool-down                                                      */
/* ====================================================================== */

/**
 * Note that a pack was opened.
 *
 * OPENINGS, NOT PURCHASES. The livestream study's finding is about multi-opening
 * streaks — 93.1% of openings happened inside one — and somebody who bought five
 * packs on Monday and opens them on Friday is not in a streak. What the cool-down
 * is looking at is the rhythm of opening.
 */
export function recordOpen(address, now = Date.now()) {
  const rec = read(address);
  rec.opens = [...rec.opens, now].filter((t) => now - t <= COOLDOWN_WINDOW_MS * 6);
  return save(address, rec);
}

/** Packs opened inside the cool-down window. */
export function opensInWindow(address, now = Date.now()) {
  return read(address).opens.filter((t) => now - t <= COOLDOWN_WINDOW_MS).length;
}

/**
 * Should a cool-down summary be shown?
 *
 * EVERY `COOLDOWN_AFTER` PACKS, not once. A single interstitial at the third pack
 * and silence through the next twelve would be a gesture. The modulo means it
 * returns at 3, 6, 9 — a pause that keeps arriving, which is what a cool-down is.
 */
export function needsCooldown(address, now = Date.now()) {
  const n = opensInWindow(address, now);
  return n >= COOLDOWN_AFTER && n % COOLDOWN_AFTER === 0;
}

/**
 * What the cool-down screen says, as data.
 *
 * SPEND IS IN FIAT AND THERE IS NO KAS FIGURE HERE. The screen exists to tell
 * somebody what this session has cost, and a cost in a currency they do not think
 * in is the dark pattern the FTC's Genshin order named. There is no "worth"
 * anywhere in it either — the first item on the never-build list.
 */
export function sessionSummary(address, now = Date.now()) {
  const opens = opensInWindow(address, now);
  const since = now - COOLDOWN_WINDOW_MS;
  const bought = read(address).history.filter((h) => h.at >= since);
  return {
    opens,
    windowMinutes: Math.round(COOLDOWN_WINDOW_MS / 60000),
    packsBought: bought.length,
    usd: bought.reduce((s, h) => s + (Number(h.usd) || 0), 0),
    monthUsd: spentThisMonth(address, now),
    cap: cap(address, now),
  };
}

/* ====================================================================== */
/* Formatting                                                              */
/* ====================================================================== */

export const money = (usd) => `$${Number(usd || 0).toFixed(2)}`;

/** A date, never a countdown. See the note at the top of this file. */
export function dateText(ms) {
  try {
    return new Date(ms).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

/** A date and time, for a purchase statement where the order matters. */
export function stampText(ms) {
  try {
    return new Date(ms).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
  }
}

/** Forget everything for an address. Not wired to any UI. */
export function forget(address) {
  const all = readAll();
  delete all[address];
  writeAll(all);
}
