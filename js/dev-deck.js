/**
 * DAGLINGS — DEV ONLY: a wallet with a legal deck, in one call.
 *
 * ############################################################################
 * # DELETE THIS FILE with the rest of the stub. It exists because half the   #
 * # site refuses to do anything without a legal 50-card deck of owned cards  #
 * # — the battle tab deals one, the campaign will not start a duel without   #
 * # one — and collecting that by hand is fifty clicks every time a browser   #
 * # is cleared. A test you have to set up by hand is a test that stops being #
 * # run.                                                                     #
 * ############################################################################
 *
 * IT IS NOT GATED HERE. Every caller gates on `isDevServer()` from
 * js/chrome.js, which asks for `/__assets.json` — a path only tools/serve.py
 * answers, so none of this can happen in production. The gate is at the call
 * site rather than inside because the caller also has to decide whether to
 * OFFER the control at all, and a function that silently does nothing in
 * production is worse than one that is never reached.
 *
 * WHAT IT DOES: sixty holdings into the stub ledger, a fresh deck of the first
 * fifty, set active, and the wallet connected. A FRESH deck every time rather
 * than filling whichever one is open — the point is a known state, and quietly
 * adding fifty cards to somebody's work in progress is the opposite of that.
 */

import { connect, isConnected } from "./wallet.js";

/** Holdings to mint, and cards in the deck. Fifty is RULES §7. */
export const DEV_HOLDINGS = 60;
export const DEV_DECK_SIZE = 50;

/**
 * @param {Iterable} species  the roster, for seedDemoHoldings to roll from
 * @returns {Promise<{address: string, holdings: number, deck: string}>}
 */
export async function seedDevDeck(species) {
  const { seedDemoHoldings, PLAYER_ADDRESS, holdingsOf } = await import("./stub-ledger.js");
  const decks = await import("./decks.js");

  const holdings = seedDemoHoldings(DEV_HOLDINGS, [...species]);
  const { deck } = decks.createDeck(PLAYER_ADDRESS, "Dev deck");

  /* Committed in ONE call, not fifty adds. The builder's Save is authoritative
     now and `commitDeck` is what it uses, so seeding through the same door
     means a dev deck is a saved deck like any other — and cannot leave a
     half-applied decklist behind if something throws in the middle. */
  const cards = holdingsOf(PLAYER_ADDRESS).slice(0, DEV_DECK_SIZE);
  const labels = {};
  for (const h of cards) {
    const sp = [...species].find((s) => s.id === h.speciesId);
    labels[h.serial] = `${sp?.name ?? h.speciesId} · Lv ${h.roll.level}`;
  }
  decks.commitDeck(PLAYER_ADDRESS, deck.id, {
    name: deck.name,
    cards: cards.map((h) => h.serial),
    labels,
  });
  decks.setActiveDeck(PLAYER_ADDRESS, deck.id);

  if (!isConnected()) await connect().catch(() => {});

  console.warn(
    `[dev] seeded ${holdings} holdings and saved "${deck.name}" ` +
      `(${cards.length} cards, active) for ${PLAYER_ADDRESS}`
  );
  return { address: PLAYER_ADDRESS, holdings, deck: deck.name };
}
