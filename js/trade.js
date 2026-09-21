/**
 * DAGLINGS — settlement seam.
 *
 * ############################################################################
 * # SETTLEMENT IS A STUB. Nothing here touches a chain.                      #
 * ############################################################################
 *
 * This module owns every trade rule. The pages call it and render what it
 * says; they contain no trade logic of their own. Swapping in real settlement
 * means rewriting THIS FILE ONLY — the API below must not change shape.
 *
 * Planned path: server-mediated settlement first (a backend holds the trade
 * and submits the swap), on-chain escrow later. Both fit this API, because
 * every call is already async-shaped and already returns {ok} | {ok:false,
 * error} rather than throwing on rule violations.
 *
 * What a real implementation must additionally do, none of which the stub
 * simulates: authenticate the signer (a signature here is a boolean, not a
 * cryptographic signature over the trade contents), survive one party
 * disappearing mid-trade, expire trades on a real clock, handle settlement
 * failing after both signatures, and reconcile when the chain disagrees with
 * the local view. `expired` exists in the status set for that reason.
 *
 * THE SAFETY PROPERTY, and the one rule not to soften:
 *   Any change to either side's cards voids BOTH signatures.
 * A signature means "I agree to exactly these cards". If the other side can
 * alter the contents after you sign, your signature no longer means anything.
 * Every mutation here routes through touch(), which resets both.
 */

import { getAddress } from "./wallet.js";
import {
  PLAYER_ADDRESS,
  TRADER_ADDRESS,
  findCard,
  holdingsOf,
  ownerOf,
  transfer,
} from "./stub-ledger.js";

const STORAGE_KEY = "daglings.trades.v1";
const SEEKING_MAX = 80;

export { PLAYER_ADDRESS, TRADER_ADDRESS };

/**
 * open        — listed, nobody has countered
 * negotiating — a counterparty has opened it and cards are moving
 * signed_one  — exactly one side has signed
 * signed_both — both signed; settle() may run
 * settled     — cards have moved
 * declined    — called off
 * expired     — reserved for the real implementation's clock
 */
export const STATUSES = [
  "open",
  "negotiating",
  "signed_one",
  "signed_both",
  "settled",
  "declined",
  "expired",
];

const ACTIVE = new Set(["open", "negotiating", "signed_one", "signed_both"]);

/* ----------------------------------------------------------------- store -- */

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* fresh */
  }
  return { trades: [], seq: 1 };
}

let store = load();
const listeners = new Set();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    /* demo will not survive a reload */
  }
  for (const fn of [...listeners]) fn();
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const clone = (v) => JSON.parse(JSON.stringify(v));
const find = (id) => store.trades.find((t) => t.id === id);

/* ------------------------------------------------------------ state rules -- */

/** The side `address` is on, or null if they are not a party. */
export function sideOf(trade, address) {
  if (trade.maker === address) return "maker";
  if (trade.taker === address) return "taker";
  return null;
}

/**
 * Recompute status from signatures. Never call this to SET a signature —
 * only to reflect one.
 */
function restatus(trade) {
  if (!ACTIVE.has(trade.status)) return;
  const signs = Number(trade.signed.maker) + Number(trade.signed.taker);
  if (signs === 2) trade.status = "signed_both";
  else if (signs === 1) trade.status = "signed_one";
  else trade.status = trade.taker ? "negotiating" : "open";
}

/**
 * THE safety property. Any change to the contents of either side voids both
 * signatures, so nobody is ever bound to a trade they have not seen in its
 * current form. `reason` is surfaced to the UI so the state change can be
 * narrated rather than silently happening.
 */
function touch(trade, reason) {
  const had = trade.signed.maker || trade.signed.taker;
  trade.signed.maker = false;
  trade.signed.taker = false;
  trade.voidedReason = had ? reason : null;
  trade.updatedAt = Date.now();
  restatus(trade);
}

/** Serials locked in any still-active trade. */
export function lockedSerials() {
  const locked = new Set();
  for (const t of store.trades) {
    if (!ACTIVE.has(t.status)) continue;
    for (const s of t.offer.maker) locked.add(s);
    for (const s of t.offer.taker) locked.add(s);
  }
  return locked;
}

/** @returns {string|null} the id of the active trade holding this serial */
export function tradeHolding(serial) {
  for (const t of store.trades) {
    if (!ACTIVE.has(t.status)) continue;
    if (t.offer.maker.includes(serial) || t.offer.taker.includes(serial)) return t.id;
  }
  return null;
}

/* -------------------------------------------------------------- queries -- */

export function browseListings({ type, finish } = {}) {
  let rows = store.trades.filter((t) => t.status === "open" || t.status === "negotiating");
  if (finish) rows = rows.filter((t) => t.offer.maker.some((s) => findCard(s)?.finish === finish));
  if (type) {
    rows = rows.filter((t) =>
      t.offer.maker.some((s) => typeOfSerial(s) === type)
    );
  }
  return clone(rows).sort((a, b) => b.createdAt - a.createdAt);
}

/** Set by the page once the roster is loaded, so trade.js can filter by type
 *  without importing the data layer. */
let speciesType = () => null;
export function setSpeciesTypeResolver(fn) {
  speciesType = fn;
}
function typeOfSerial(serial) {
  const card = findCard(serial);
  return card ? speciesType(card.speciesId) : null;
}

export function getTrade(id) {
  const t = find(id);
  return t ? clone(t) : null;
}

/**
 * The card instance behind a serial, wherever it currently sits. Exposed so
 * pages can render a trade's contents without reaching into the ledger —
 * when settlement becomes real this keeps resolving, it just asks the chain.
 */
export function cardInstance(serial) {
  return findCard(serial);
}

export function myTrades(address) {
  return clone(store.trades.filter((t) => sideOf(t, address) && ACTIVE.has(t.status)));
}

/** Holdings minus anything already committed to an active trade. */
export function availableToOffer(address, exceptTradeId = null) {
  const locked = new Set();
  for (const t of store.trades) {
    if (!ACTIVE.has(t.status) || t.id === exceptTradeId) continue;
    for (const s of t.offer.maker) locked.add(s);
    for (const s of t.offer.taker) locked.add(s);
  }
  return holdingsOf(address).filter((c) => !locked.has(c.serial));
}

/* -------------------------------------------------------------- actions -- */

function fail(error) {
  return { ok: false, error };
}

/**
 * @param {string[]} offeredCardIds serials from the caller's holdings
 * @param {string} seeking free text, what they are hoping for
 */
export function createListing(offeredCardIds, seeking, address = getAddress()) {
  if (!address) return fail("Connect a wallet first.");
  if (!offeredCardIds?.length) return fail("Offer at least one Dagling.");

  const text = String(seeking ?? "").trim().slice(0, SEEKING_MAX);
  const locked = lockedSerials();
  const owned = new Set(holdingsOf(address).map((c) => c.serial));

  for (const serial of offeredCardIds) {
    if (!owned.has(serial)) return fail(`${serial} is not in your deck.`);
    if (locked.has(serial)) return fail(`${serial} is already in another trade.`);
  }

  const trade = {
    id: `T${store.seq++}`,
    maker: address,
    taker: null,
    // Reserved for directed offers. Open listings only for now; a "to:
    // address" field sets this at creation and browse() filters on it.
    toAddress: null,
    seeking: text,
    offer: { maker: [...offeredCardIds], taker: [] },
    signed: { maker: false, taker: false },
    status: "open",
    voidedReason: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    settledAt: null,
  };
  store.trades.push(trade);
  persist();
  return { ok: true, trade: clone(trade) };
}

/** Joining an open listing as the counterparty. */
export function openTrade(listingId, address = getAddress()) {
  const t = find(listingId);
  if (!t) return fail("That trade no longer exists.");
  if (!address) return fail("Connect a wallet first.");
  if (t.maker === address) return { ok: true, trade: clone(t) };
  if (!ACTIVE.has(t.status)) return fail("That trade is closed.");
  if (t.taker && t.taker !== address) return fail("Someone else is already in this trade.");

  if (!t.taker) {
    t.taker = address;
    t.status = "negotiating";
    t.updatedAt = Date.now();
    persist();
  }
  return { ok: true, trade: clone(t) };
}

export function attachCards(tradeId, side, cardIds) {
  const t = find(tradeId);
  if (!t) return fail("That trade no longer exists.");
  if (!ACTIVE.has(t.status)) return fail("That trade is closed.");
  if (side !== "maker" && side !== "taker") return fail("Unknown side.");

  const party = t[side];
  if (!party) return fail("That side has no one in it yet.");

  const owned = new Set(holdingsOf(party).map((c) => c.serial));
  const lockedElsewhere = new Set();
  for (const other of store.trades) {
    if (!ACTIVE.has(other.status) || other.id === t.id) continue;
    for (const s of [...other.offer.maker, ...other.offer.taker]) lockedElsewhere.add(s);
  }

  for (const serial of cardIds) {
    if (!owned.has(serial)) return fail(`${serial} is not held by that side.`);
    if (lockedElsewhere.has(serial)) return fail(`${serial} is already in another trade.`);
    if (t.offer[side].includes(serial)) continue;
    t.offer[side].push(serial);
  }

  touch(t, `${side === "maker" ? "They" : "They"} changed the offer`);
  persist();
  return { ok: true, trade: clone(t) };
}

export function removeCards(tradeId, side, cardIds) {
  const t = find(tradeId);
  if (!t) return fail("That trade no longer exists.");
  if (!ACTIVE.has(t.status)) return fail("That trade is closed.");

  const drop = new Set(cardIds);
  t.offer[side] = t.offer[side].filter((s) => !drop.has(s));
  touch(t, "The offer changed");
  persist();
  return { ok: true, trade: clone(t) };
}

export function sign(tradeId, side) {
  const t = find(tradeId);
  if (!t) return fail("That trade no longer exists.");
  if (!ACTIVE.has(t.status)) return fail("That trade is closed.");
  if (!t.taker) return fail("Nobody has taken this trade yet.");
  if (!t.offer.maker.length && !t.offer.taker.length) return fail("Nothing is on the table.");

  t.signed[side] = true;
  t.voidedReason = null;
  t.updatedAt = Date.now();
  restatus(t);
  persist();
  return { ok: true, trade: clone(t) };
}

export function decline(tradeId) {
  const t = find(tradeId);
  if (!t) return fail("That trade no longer exists.");
  if (!ACTIVE.has(t.status)) return fail("That trade is closed.");
  t.status = "declined";
  t.updatedAt = Date.now();
  persist();
  return { ok: true, trade: clone(t) };
}

/**
 * Both sides signed: move the cards. In the stub this really does move them,
 * so My Deck tells the truth afterwards.
 */
export function settle(tradeId) {
  const t = find(tradeId);
  if (!t) return fail("That trade no longer exists.");
  if (t.status !== "signed_both") return fail("Both sides have to sign first.");

  const moves = [
    ...t.offer.maker.map((serial) => ({ serial, from: t.maker, to: t.taker })),
    ...t.offer.taker.map((serial) => ({ serial, from: t.taker, to: t.maker })),
  ];

  // Guard against the ledger having moved underneath us — the real
  // implementation will hit this constantly and must not half-apply.
  for (const m of moves) {
    if (ownerOf(m.serial) !== m.from) return fail(`${m.serial} is no longer where it was.`);
  }

  const result = transfer(moves);
  if (!result.ok) return fail(result.error);

  t.status = "settled";
  t.settledAt = Date.now();
  t.updatedAt = t.settledAt;
  persist();
  return { ok: true, trade: clone(t) };
}

/** Demo affordance — clears trades. The ledger resets separately. */
export function resetTrades() {
  store = { trades: [], seq: 1 };
  persist();
}
