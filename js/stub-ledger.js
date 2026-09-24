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

import { isGoldRoll, isPurpleRoll } from "./roll.js";

/**
 * The finish an individual is ENTITLED to, given what it rolled.
 *
 * Gold and purple are not assigned, they are emergent states of a red, so a
 * red carrying the right roll is not merely allowed to be gold — it IS gold,
 * and a gold without the roll is not a card the rules can describe. One
 * function so the ledger and the sweep cannot disagree about which.
 */
function entitledFinish(card) {
  if (card.finish !== "red" && card.finish !== "gold" && card.finish !== "purple") {
    return card.finish; // plain and holo are never gated
  }
  if (isPurpleRoll(card.roll)) return "purple";
  if (isGoldRoll(card.roll)) return "gold";
  return "red";
}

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

/**
 * Put right any card whose finish the rules say cannot exist.
 *
 * RULES §3b locks gold as EMERGENT: a red, level 10 to 15, with a true
 * extreme split (x/0 or 0/x) — and §3c takes 16 for purple, which is where
 * that ceiling comes from. It is not a finish that can be assigned. An
 * earlier build of the roll engine gated gold on level alone and rolled it
 * independently of red, which minted golds on ordinary splits — cards that
 * are now sitting in decks and cannot legally be there.
 *
 * Every direction is enforced, because "if and only if" cuts every way and
 * any mismatch is a card the rules cannot describe:
 *
 *   gold or purple without its gate  ->  red
 *   red that meets the gold gate     ->  gold
 *   red or gold that meets 16        ->  purple
 *
 * Anything that loses its gate falls back to RED specifically. The finish
 * roll is not persisted, so "what it actually rolled" is not recoverable;
 * red is the parent class of both under the rule, which makes it the nearest
 * legitimate state and never better than what the holder already had.
 *
 * This runs once at load, on whatever is in storage, so it fixes a deck
 * without anyone having to do anything.
 */
function sweepImpossibleFinishes(data) {
  const fixes = [];
  for (const cards of Object.values(data)) {
    for (const card of cards) {
      const should = entitledFinish(card);
      if (should !== card.finish) {
        fixes.push(`${card.serial}: ${card.finish} -> ${should}`);
        card.finish = should;
      }
    }
  }
  if (fixes.length) {
    console.warn(
      `[ledger] ${fixes.length} card(s) carried a finish the rules cannot ` +
        `describe and were put right:\n  ${fixes.join("\n  ")}`
    );
  }
  return fixes.length;
}

function load() {
  let data = clone(SEED);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) data = JSON.parse(raw);
  } catch {
    /* fall through to a fresh ledger */
  }
  if (sweepImpossibleFinishes(data)) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      /* the fix will simply be reapplied next load */
    }
  }
  return data;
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

/**
 * Bring new instances into existence in someone's holdings.
 *
 * Separate from transfer() because it is a different event: transfer moves
 * cards that already exist and conserves the total, mint creates them. A real
 * implementation is a mint transaction, not a send, and the two fail in
 * different ways — so collapsing them into one call would hide that.
 *
 * @param {string} address
 * @param {Array<{speciesId: string, roll: object, finish: string}>} cards
 *   without serials; this allocates them, because the chain decides.
 * @returns {{ok: true, cards: Array} | {ok: false, error: string}}
 */
export function mint(address, cards) {
  if (!address) return { ok: false, error: "no address" };
  const next = clone(ledger);
  const minted = cards.map((card) => ({
    ...clone(card),
    // Last line of defence. The sweep above fixes history; this stops an
    // impossible card being written in the first place, whoever asks.
    finish: entitledFinish(card),
    serial: nextSerial(),
  }));
  next[address] = [...(next[address] ?? []), ...minted];
  ledger = next;
  persist();
  return { ok: true, cards: minted };
}

/* ------------------------------------------------------------- dev only --
   A deck big enough to be slow.

   Paging and the off-screen foil pausing only matter at a few hundred cards,
   and nobody is going to open twenty packs by hand to test them. This mints a
   legal deck of any size into the player's holdings.

   Every card it makes is a card the rules can describe: the level rolls inside
   the species' own band, atk + def is exactly 2 x level, and the finish goes
   through entitledFinish() like any other mint — so a gold only appears where
   a gold is entitled to. A test deck of illegal cards would be worse than no
   test deck, because the console would fill with roll warnings that are the
   seeder's fault and look like the page's.

   CALLERS MUST DEV-GATE THIS. It is exported rather than hidden because the
   gate belongs at the call site (isDevServer()), where the page also decides
   whether to offer it at all.

   DELETE THIS with the rest of the stub.

   @param {number} target   how many holdings the player should end up with
   @param {Array} species   data/daglings.json entries, for the bands
   @returns {number} the holding count afterwards
*/
export function seedDemoHoldings(target, species) {
  const have = (ledger[PLAYER_ADDRESS] ?? []).length;
  if (!species.length || have >= target) return have;

  /* Seeded, not Math.random: the same ?demo=400 gives the same deck every
     time, so "it stutters on page 6" is a thing somebody else can go and
     look at. */
  let seed = 0x9e3779b9;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const batch = [];
  for (let i = have; i < target; i++) {
    const sp = species[Math.floor(rand() * species.length)];
    const { min, max } = sp.band;
    const level = min + Math.floor(rand() * (max - min + 1));
    const budget = level * 2;
    const atk = Math.floor(rand() * (budget + 1));
    const roll = { level, atk, def: budget - atk };
    // Weighted to look like a real deck: mostly plain, a holo in twenty, the
    // occasional red — which entitledFinish may promote to gold or purple.
    const r = rand();
    const finish = r < 0.012 ? "red" : r < 0.062 ? "holo" : "plain";
    batch.push({ speciesId: sp.id, roll, finish });
  }

  mint(PLAYER_ADDRESS, batch);
  return (ledger[PLAYER_ADDRESS] ?? []).length;
}

/* Serials are allocated from a counter that survives a reload, so two packs
   opened in one session cannot collide and neither can a pack opened after a
   refresh. High start so it never runs into the seeded balances above. */
const SERIAL_KEY = "daglings.serial.v1";
function nextSerial() {
  let n = 100000;
  try {
    n = Number(localStorage.getItem(SERIAL_KEY)) || n;
  } catch {
    /* fall back to the floor; collisions only matter across reloads */
  }
  n += 1;
  try {
    localStorage.setItem(SERIAL_KEY, String(n));
  } catch {
    /* the demo simply will not survive a reload */
  }
  return `S1-${String(n).padStart(6, "0")}`;
}

/* ------------------------------------------------- sealed products ----
   A sealed booster or a sealed starter deck is an owned item, so it lives on
   the ledger rather than in page state — an unopened one has to survive a
   reload the same way a card does.

   Its own storage key rather than a new shape for `ledger`, so an existing
   card ledger in a browser is not invalidated by this feature landing.

   THE SHAPE CHANGED WHEN THE SHOP GREW A SECOND PRODUCT. It used to be
   `{ address: n }` — one number, boosters implied. It is
   `{ address: { booster: n, starter: n } }` now, keyed by the product ids in
   data/pricing.json, because "how many sealed things does this wallet hold"
   stopped having one answer. The old key is migrated on read rather than
   dropped: somebody's demo inventory is not worth throwing away over a schema
   change, and a migration that runs once is cheaper than a support question. */
const ITEMS_KEY = "daglings.items.v1";
const LEGACY_PACKS_KEY = "daglings.packs.v1";

function loadItems() {
  try {
    const raw = localStorage.getItem(ITEMS_KEY);
    if (raw) return JSON.parse(raw);
    const legacy = JSON.parse(localStorage.getItem(LEGACY_PACKS_KEY) ?? "null");
    if (!legacy) return {};
    const migrated = {};
    for (const [addr, n] of Object.entries(legacy)) {
      if (n > 0) migrated[addr] = { booster: n };
    }
    return migrated;
  } catch {
    return {};
  }
}

let items = loadItems();

function persistItems() {
  try {
    localStorage.setItem(ITEMS_KEY, JSON.stringify(items));
  } catch {
    /* as above */
  }
}

/** @returns {number} sealed items of one product this address holds. */
export function heldOf(address, product = "booster") {
  return items[address]?.[product] ?? 0;
}

/** @returns {Record<string, number>} every product this address holds, counted. */
export function allHeldOf(address) {
  return { ...(items[address] ?? {}) };
}

export function addHeld(address, product = "booster", n = 1) {
  const row = { ...(items[address] ?? {}) };
  row[product] = (row[product] ?? 0) + n;
  items = { ...items, [address]: row };
  persistItems();
  return heldOf(address, product);
}

/**
 * Consume one sealed item. Returns false when there is none, and the caller
 * must not open anything in that case — this is the check that keeps the
 * inventory honest when two tabs are open on the same wallet.
 */
export function takeHeld(address, product = "booster") {
  if (heldOf(address, product) < 1) return false;
  const row = { ...(items[address] ?? {}) };
  row[product] -= 1;
  items = { ...items, [address]: row };
  persistItems();
  return true;
}

/** @returns {number} sealed boosters this address holds. */
export function packsOf(address) {
  return heldOf(address, "booster");
}

export const addPacks = (address, n = 1) => addHeld(address, "booster", n);

/**
 * Pay for a product against a locked quote.
 *
 * ############################################################################
 * # STUB. NOTHING IS CHARGED. No KAS moves and no balance is checked.        #
 * ############################################################################
 *
 * It is here rather than in js/wallet.js for the reason at the top of this
 * file: a real wallet API is READ-ONLY. Paying is a chain write — the wallet
 * signs it and then reports the new balance — so a `pay()` on wallet.js would
 * promise something no wallet can deliver. Settlement lives with the ledger,
 * exactly like transfer() and mint().
 *
 * WHAT A REAL IMPLEMENTATION MUST DO, and none of which the stub simulates:
 *
 *   1. Ask the server for the quote, not the client. The `quote` handed in
 *      here is the BUYER'S copy and is worth nothing as evidence — see the
 *      mint server contract in HANDOFF. This call sends `quote.id`; the
 *      server looks up what it actually issued under that id.
 *   2. Build a payment for `quote.kas` — the eight-decimal figure, never the
 *      two-decimal display one — and hand it to the wallet to sign.
 *   3. Handle: a refused signature, an insufficient balance, a broadcast that
 *      fails, a transaction that is accepted and then reorged out, and the
 *      quote expiring between signing and confirmation.
 *   4. THE PURCHASE IS ONE TRANSACTION WITH TWO OUTPUTS — treasury and burn,
 *      half each — and the mint requires the burn output to be in the same
 *      transaction. A payment that reaches the treasury without it is not a
 *      purchase and mints nothing. That contract is the server's and is
 *      written up in HANDOFF; it is named here because this is the function
 *      that will build the transaction.
 *   5. Only credit the item once the payment is CONFIRMED. The stub credits
 *      it immediately, which is the one thing here that is a lie of timing
 *      rather than of substance.
 *
 * The return shape is already the async `{ok}` / `{ok:false, error}` the other
 * settlement calls use, so the real version fits without the call site moving.
 *
 * @param {string} address
 * @param {object} quote  from lockQuote() in js/pricing.js; names its product
 * @returns {Promise<{ok: true, held: number, paid: object} | {ok: false, error: string}>}
 */
export async function payForProduct(address, quote) {
  if (!address) return { ok: false, error: "no address" };
  if (!quote || quote.address !== address) {
    return { ok: false, error: "that quote is not yours" };
  }
  // Re-checked here as well as at the call site. The UI's countdown is a
  // courtesy; this is the check that actually decides, because the tab may
  // have been asleep with a stale timer since before the quote ran out.
  if (Date.now() >= quote.expiresAt) {
    return { ok: false, error: "the quote expired — get a new one" };
  }
  if (!(quote.kas > 0)) return { ok: false, error: "that quote has no amount" };
  if (!quote.product) return { ok: false, error: "that quote does not say what it is for" };

  addHeld(address, quote.product, 1);
  return {
    ok: true,
    held: heldOf(address, quote.product),
    paid: {
      product: quote.product,
      kas: quote.kas,
      burnKas: quote.burnKas,
      usd: quote.usd,
      usdPerKas: quote.usdPerKas,
      quoteId: quote.id,
    },
  };
}

/** Consume one sealed booster. See takeHeld. */
export const takePack = (address) => takeHeld(address, "booster");

/** Test/demo affordance: back to opening balances. */
export function resetLedger() {
  ledger = clone(SEED);
  persist();
  items = {};
  persistItems();
}
