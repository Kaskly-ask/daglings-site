/**
 * DAGLINGS — the fake chain.
 *
 * ############################################################################
 * # STUB. This stands in for on-chain ownership.                             #
 * ############################################################################
 *
 * Why this file exists rather than holdings living inside wallet.js:
 *
 * A real wallet API is READ-ONLY. Settling a trade does not write to a wallet;
 * it changes state on the chain, and the wallet then reports the new balance.
 * If wallet.js exposed a "move these cards" call, the seam would promise
 * something no real wallet can deliver.
 *
 * So the ledger is modelled as what it actually is: shared state that both a
 * wallet (reads it) and a settlement layer (moves entries within it) look at.
 * When the real implementations land, this file is deleted — wallet.js reads
 * the chain, trade.js settles against it, and neither changes shape.
 *
 * A card instance is: { speciesId, roll: {level, atk, def}, finish, serial }.
 * `serial` is the unique id of an individual card and is what every trade API
 * refers to as a card id.
 */

const STORAGE_KEY = "daglings.ledger.v1";

/** The stub wallet's address. Kept here because the ledger is keyed by it. */
export const PLAYER_ADDRESS =
  "kaspa:qqp8x2k4v9m3n7wqz5r6t8y0u2i4o6p8a1s3d5f7g9h2j4k6x7f";

/** The demo counterparty, so the trade loop can be walked through solo. */
export const TRADER_ADDRESS =
  "kaspa:qz9v4m2n8x1c5b7k3j6h0g4f2d8s5a1p7o9i3u6y2t4r8e0w5trader";

/**
 * Opening balances. Every roll is legal — level inside the species band and
 * atk + def = 2 x level — because the card component renders what it is given.
 */
const SEED = {
  [PLAYER_ADDRESS]: [
    { speciesId: "carapip", roll: { level: 3, atk: 3, def: 3 }, finish: "plain", serial: "S1-000117" },
    { speciesId: "huskrit", roll: { level: 2, atk: 1, def: 3 }, finish: "plain", serial: "S1-000934" },
    { speciesId: "coaxolotl", roll: { level: 5, atk: 7, def: 3 }, finish: "holo", serial: "S1-000042" },
    { speciesId: "carapip", roll: { level: 4, atk: 8, def: 0 }, finish: "red", serial: "S1-000008" },
  ],
  [TRADER_ADDRESS]: [
    { speciesId: "scalder", roll: { level: 3, atk: 4, def: 2 }, finish: "holo", serial: "T1-000501" },
    { speciesId: "gravern", roll: { level: 6, atk: 5, def: 7 }, finish: "plain", serial: "T1-000502" },
    { speciesId: "kiwatt", roll: { level: 2, atk: 0, def: 4 }, finish: "plain", serial: "T1-000503" },
    { speciesId: "terrorbyte", roll: { level: 12, atk: 13, def: 11 }, finish: "holo", serial: "T1-000504" },
  ],
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* fall through to a fresh ledger */
  }
  return clone(SEED);
}

let ledger = load();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ledger));
  } catch {
    /* the demo simply will not survive a reload */
  }
}

/** @returns {Array} a copy — callers cannot mutate the ledger by accident. */
export function holdingsOf(address) {
  return clone(ledger[address] ?? []);
}

/** @returns {object|null} the instance with this serial, whoever holds it. */
export function findCard(serial) {
  for (const [address, cards] of Object.entries(ledger)) {
    const card = cards.find((c) => c.serial === serial);
    if (card) return { ...clone(card), owner: address };
  }
  return null;
}

export function ownerOf(serial) {
  return findCard(serial)?.owner ?? null;
}

/**
 * Move card instances between two addresses. This is what makes the demo
 * truthful: after a settlement the cards really are in the other deck.
 *
 * All-or-nothing — if any serial is not where it is claimed to be, nothing
 * moves. A half-applied settlement is the worst possible outcome.
 *
 * @returns {{ok: true} | {ok: false, error: string}}
 */
export function transfer(moves) {
  const next = clone(ledger);

  for (const { serial, from, to } of moves) {
    const source = next[from] ?? [];
    const index = source.findIndex((c) => c.serial === serial);
    if (index === -1) {
      return { ok: false, error: `${serial} is not held by ${from}` };
    }
    const [card] = source.splice(index, 1);
    next[to] = next[to] ?? [];
    next[to].push(card);
    next[from] = source;
  }

  ledger = next;
  persist();
  return { ok: true };
}

/** Test/demo affordance: back to opening balances. */
export function resetLedger() {
  ledger = clone(SEED);
  persist();
}
