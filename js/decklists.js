/**
 * DAGLINGS — published decklists, and how much of one you are holding.
 *
 * ==========================================================================
 * THE BUILDER IS GOOD AND IT STARTS EMPTY. THAT IS THE BARRIER.
 * ==========================================================================
 *
 * docs/private/ops/RESEARCH_TCG_RETENTION.md rec 18 asks for curated decks with "you own
 * X/50" overlays, and §1 credits Pocket's community decks with lowering the
 * deck-builder barrier. A fifty-card deck assembled from a grid of hundreds, with
 * no idea what a good one looks like, is a lot to ask of somebody who has opened
 * two packs — and `js/deck-build.js` is a careful builder that cannot help with
 * the one thing a new player does not have, which is a plan.
 *
 * ==========================================================================
 * A PUBLISHED LIST NAMES SPECIES. A SAVED DECK NAMES CARDS.
 * ==========================================================================
 *
 * That difference is the whole shape of this module and it is not a detail.
 * `js/decks.js` decklists are lists of SERIALS — specific physical cards —
 * because a deck you play is made of cards you own (CLAUDE.md, "A deck is a list
 * of card IDs"). A list you hand to somebody else cannot be: they do not own your
 * cards, and a serial means nothing to them.
 *
 * So `data/decklists.json` holds species and counts, and `ownedAgainst()` is the
 * translation back: how many of these fifty slots can this wallet fill. That is
 * what the overlay is, and it is why it has to count COPIES rather than species —
 * a list wanting two Carapips and a wallet holding one is one slot filled, not
 * two. Counting species is the flattering mistake, and flattering is the wrong
 * direction to be wrong in for a number somebody is about to act on.
 *
 * ==========================================================================
 * IT IS A ROUTE INTO THE BUILDER, NOT A SHOPPING LIST.
 * ==========================================================================
 *
 * "You own 34/50" is one step from "buy the other 16", and that step is exactly
 * what rec 9 and the never-build list are about. So this module links to the
 * BUILDER and never to the shop, names no price, and the missing cards are listed
 * as things to look out for rather than as things to go and get.
 * `scripts/decklists.test.mjs` fails on a link to the shop or a money-shaped
 * string in here or in the lists themselves.
 *
 * Pure apart from `fetch`, and node-importable so the checks can run the
 * arithmetic without a browser.
 */

const URL_ = "data/decklists.json";

let promise = null;

/** @returns {Promise<{maxCopies: number, decks: Array}>} */
export function loadDecklists() {
  promise ??= fetch(URL_)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .catch((e) => {
      console.warn(`[decklists] ${URL_} unreadable (${e.message}) — none will be shown.`);
      return { maxCopies: 2, decks: [] };
    });
  return promise;
}

/**
 * How much of a published list this wallet can already fill.
 *
 * COUNTS COPIES AGAINST THE SLOTS THE LIST ASKS FOR, and caps at them: holding
 * five of something a list wants two of fills two. Holding something the list does
 * not name fills nothing — it is not a worse deck, it is a different one, and
 * saying "you own 50/50" because the totals happen to match would be nonsense.
 *
 * @param {{cards: Record<string, number>}} deck
 * @param {Array<{speciesId: string}>} holdings  as js/wallet.js returns them
 * @returns {{owned: number, size: number, needed: number, complete: boolean,
 *            missing: Array<{speciesId: string, want: number, have: number, short: number}>}}
 */
export function ownedAgainst(deck, holdings) {
  const have = new Map();
  for (const h of holdings ?? []) {
    have.set(h.speciesId, (have.get(h.speciesId) ?? 0) + 1);
  }

  let owned = 0;
  let size = 0;
  const missing = [];
  for (const [speciesId, want] of Object.entries(deck.cards)) {
    size += want;
    const got = Math.min(want, have.get(speciesId) ?? 0);
    owned += got;
    if (got < want) {
      missing.push({ speciesId, want, have: have.get(speciesId) ?? 0, short: want - got });
    }
  }

  return { owned, size, needed: size - owned, complete: owned === size, missing };
}

/**
 * The list, as the builder's own decklist shape, from cards this wallet holds.
 *
 * WHAT IT CAN FILL AND NOTHING ELSE. A partial deck saves fine — the builder is a
 * process and `js/decks.js` stores an invalid deck deliberately ("building is a
 * process, and a builder that refused to remember 37 cards until you found the
 * other 13 would be unusable") — so handing over 34 of 50 is a real starting
 * point rather than a failure.
 *
 * Serials are picked in the order the wallet returned them, which is stable
 * enough; nothing here decides WHICH of two copies, because they are two rolls of
 * one species and the list has no opinion about rolls.
 *
 * @returns {string[]} serials
 */
export function serialsFor(deck, holdings) {
  const pool = new Map();
  for (const h of holdings ?? []) {
    if (!pool.has(h.speciesId)) pool.set(h.speciesId, []);
    pool.get(h.speciesId).push(h.serial);
  }
  const out = [];
  for (const [speciesId, want] of Object.entries(deck.cards)) {
    const got = pool.get(speciesId) ?? [];
    for (let i = 0; i < Math.min(want, got.length); i++) out.push(got[i]);
  }
  return out;
}
