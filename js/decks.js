/**
 * DAGLINGS — decklists.
 *
 * A deck is a NAMED LIST OF CARD IDS belonging to one wallet. Not species, not
 * counts of species: the specific physical cards, by serial. Two consequences
 * follow, and both are deliberate:
 *
 *  - **One card can sit in several decklists.** A decklist is a plan, not a
 *    container; nothing is moved or locked by being listed. You cannot play
 *    two decks at once, so nothing has to stop you planning two that share a
 *    card.
 *  - **A deck can go stale underneath you.** Trade a card away and the deck
 *    that listed it is now short one card that no longer exists in your
 *    wallet. It is not silently dropped — it is flagged, and the deck is
 *    invalid until it is replaced. Quietly editing somebody's decklist
 *    because the chain moved is worse than telling them.
 *
 * Ownership is never stored here. The wallet is the authority on what is
 * held; this module holds intentions and asks the caller for the current
 * holdings whenever it needs to know whether an intention is still legal.
 *
 * Storage is localStorage keyed by address, so two wallets on one browser
 * keep separate decks — the same shape as js/discovery.js.
 *
 * WHEN THE WALLET GOES REAL none of this changes. It takes holdings as an
 * argument and has no idea where they came from.
 */

const STORAGE_PREFIX = "daglings.decks.v1:";

/**
 * Drafts — the builder's crash protection, and NOT the deck.
 *
 * The builder holds an edit in memory until Save is pressed, which means a
 * crash, a closed tab or a flat battery between the first tap and Save would
 * take the work with it. So the working copy is mirrored here on every change:
 * one draft per deck per wallet, overwritten in place.
 *
 * > **A DRAFT IS NEVER THE ANSWER TO "what is in this deck".** Nothing reads it
 * > except the builder, and only to OFFER it back — "restore unsaved changes?"
 * > — when that deck is next opened. It is never merged into the stored deck
 * > without somebody pressing Save, and `commitDeck` clears it. The battle tab,
 * > the campaign and every other reader see the stored deck and nothing else.
 *
 * Separate key from the decks themselves, so a draft cannot corrupt the store
 * it is protecting: the worst a broken draft can do is fail to parse and be
 * ignored.
 */
const DRAFT_PREFIX = "daglings.decks.draft.v1:";

/**
 * A play deck is exactly 50 cards (DAGLINGS_RULES.md §7).
 *
 * DUPLICATED, on purpose, from DECK_SIZE in js/battle-pool.js. That module is
 * the engine's side of the fence and is imported by the node tests, so it must
 * not reach into browser code; this one is the site's side. The two are
 * asserted equal in scripts/battle-rules.test.mjs, so they cannot drift
 * without something going red.
 */
export const DECK_SIZE = 50;

/** Names are a UI concern, but an unbounded one becomes a storage concern. */
const MAX_NAME = 40;

function keyFor(address) {
  return STORAGE_PREFIX + address;
}

function blank() {
  return { decks: [], activeId: null };
}

/* Storage throws in private windows and where site data is blocked. A wallet
   that cannot remember its decks still has to render the builder. */
function read(address) {
  if (!address) return blank();
  try {
    const raw = localStorage.getItem(keyFor(address));
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || !Array.isArray(parsed.decks)) return blank();
    return { decks: parsed.decks, activeId: parsed.activeId ?? null };
  } catch {
    return blank();
  }
}

function write(address, state) {
  if (!address) return state;
  try {
    localStorage.setItem(keyFor(address), JSON.stringify(state));
  } catch {
    /* The edit stands for this visit and is lost on reload. */
  }
  return state;
}

const now = () => Date.now();
const newId = () => `d${now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

function clean(name) {
  return String(name ?? "").trim().slice(0, MAX_NAME) || "Untitled deck";
}

/** A name that is not already taken: "My deck", "My deck 2", … */
function uniqueName(state, wanted) {
  const taken = new Set(state.decks.map((d) => d.name));
  if (!taken.has(wanted)) return wanted;
  for (let n = 2; ; n++) {
    const candidate = clean(`${wanted} ${n}`);
    if (!taken.has(candidate)) return candidate;
  }
}

/* ========================================================================
   Reading
   ======================================================================== */

/** @returns {{decks: Array, activeId: string|null}} */
export function loadDecks(address) {
  return read(address);
}

export function getDeck(address, id) {
  return read(address).decks.find((d) => d.id === id) ?? null;
}

/* ========================================================================
   Writing — every one of these returns the new state, already persisted
   ======================================================================== */

export function createDeck(address, name = "New deck") {
  const state = read(address);
  const deck = {
    id: newId(),
    name: uniqueName(state, clean(name)),
    cards: [],
    /* Display-only memory of what each serial was when it was added, so a
       card that has since left the wallet can be named in the deck list
       instead of showing as a bare serial. NEVER authoritative — anything
       that decides something reads the wallet. */
    labels: {},
    createdAt: now(),
    updatedAt: now(),
  };
  state.decks.push(deck);
  // The first deck a wallet makes is the active one; otherwise making a deck
  // must not quietly change which deck the battle tab is about to play.
  if (!state.activeId) state.activeId = deck.id;
  write(address, state);
  return { state, deck };
}

export function renameDeck(address, id, name) {
  const state = read(address);
  const deck = state.decks.find((d) => d.id === id);
  if (!deck) return state;
  const wanted = clean(name);
  // uniqueName would append a number to the deck's own existing name.
  deck.name = wanted === deck.name ? wanted : uniqueName(state, wanted);
  deck.updatedAt = now();
  return write(address, state);
}

export function duplicateDeck(address, id) {
  const state = read(address);
  const src = state.decks.find((d) => d.id === id);
  if (!src) return { state, deck: null };
  const deck = {
    id: newId(),
    name: uniqueName(state, clean(`${src.name} copy`)),
    cards: [...src.cards],
    labels: { ...src.labels },
    createdAt: now(),
    updatedAt: now(),
  };
  state.decks.push(deck);
  write(address, state);
  return { state, deck };
}

export function deleteDeck(address, id) {
  const state = read(address);
  state.decks = state.decks.filter((d) => d.id !== id);
  // Deleting the active deck hands active to whatever is left rather than
  // leaving the battle tab pointing at nothing.
  if (state.activeId === id) state.activeId = state.decks[0]?.id ?? null;
  return write(address, state);
}

export function setActiveDeck(address, id) {
  const state = read(address);
  if (id !== null && !state.decks.some((d) => d.id === id)) return state;
  state.activeId = id;
  return write(address, state);
}

/**
 * Add one card. A serial can be in many decks but only once in any one deck —
 * there is one physical card, and it cannot be in two slots of the same list.
 */
export function addCard(address, deckId, serial, label = null) {
  const state = read(address);
  const deck = state.decks.find((d) => d.id === deckId);
  if (!deck || deck.cards.includes(serial)) return state;
  deck.cards.push(serial);
  if (label) deck.labels[serial] = label;
  deck.updatedAt = now();
  return write(address, state);
}

export function removeCard(address, deckId, serial) {
  const state = read(address);
  const deck = state.decks.find((d) => d.id === deckId);
  if (!deck) return state;
  deck.cards = deck.cards.filter((s) => s !== serial);
  delete deck.labels[serial];
  deck.updatedAt = now();
  return write(address, state);
}

/* ========================================================================
   Validity
   ======================================================================== */

/**
 * Is this deck playable?
 *
 * Two ways to fail, and they are reported separately because they need
 * different things done about them:
 *
 *   size     — not 50 cards. Add or remove some.
 *   missing  — lists cards the wallet no longer holds. Replace them.
 *
 * An invalid deck still SAVES. Building a deck is a process, and a builder
 * that refused to remember 37 cards until you found the other 13 would be
 * unusable. It just cannot be played.
 *
 * @param {object} deck
 * @param {Set<string>} ownedSerials
 * @returns {{size: number, missing: string[], valid: boolean, reason: string|null}}
 */
export function validateDeck(deck, ownedSerials) {
  const cards = deck?.cards ?? [];
  const missing = cards.filter((s) => !ownedSerials.has(s));
  const size = cards.length;
  let reason = null;
  if (missing.length) {
    reason = `${missing.length} card${missing.length === 1 ? "" : "s"} in this deck ${
      missing.length === 1 ? "is" : "are"
    } no longer in your wallet.`;
  } else if (size !== DECK_SIZE) {
    reason =
      size < DECK_SIZE
        ? `${DECK_SIZE - size} more card${DECK_SIZE - size === 1 ? "" : "s"} needed.`
        : `${size - DECK_SIZE} card${size - DECK_SIZE === 1 ? "" : "s"} too many.`;
  }
  return { size, missing, valid: reason === null, reason };
}

/* ========================================================================
   The seam the battle tab reads
   ======================================================================== */

/**
 * The active deck, as engine card specs.
 *
 * The engine wants `{ species, level, atk, def, finish }` per card and knows
 * nothing about serials, wallets or decklists — which is why the translation
 * happens here and not in the engine.
 *
 * Never throws and never half-answers: either a complete, legal 50 and
 * `ok: true`, or `ok: false` and a sentence saying why, which the battle tab
 * shows before falling back to a generated deck.
 *
 * @param {string|null} address
 * @param {Array} holdings  from wallet.getHoldings()
 * @returns {{ok: true, specs: Array, deck: object} | {ok: false, reason: string, deck: object|null}}
 */
export function activeDeckSpecs(address, holdings) {
  const state = read(address);
  const deck = state.decks.find((d) => d.id === state.activeId) ?? null;
  if (!deck) {
    return { ok: false, reason: "No deck is set as active.", deck: null };
  }

  const bySerial = new Map(holdings.map((h) => [h.serial, h]));
  const check = validateDeck(deck, new Set(bySerial.keys()));
  if (!check.valid) return { ok: false, reason: check.reason, deck };

  const specs = deck.cards.map((serial) => {
    const h = bySerial.get(serial);
    return {
      species: h.speciesId,
      level: h.roll.level,
      atk: h.roll.atk,
      def: h.roll.def,
      finish: h.finish,
    };
  });
  return { ok: true, specs, deck };
}

/* ========================================================================
   Drafts — see the note at the top of this file
   ======================================================================== */

const draftKey = (address) => DRAFT_PREFIX + address;

function readDrafts(address) {
  if (!address) return {};
  try {
    return JSON.parse(localStorage.getItem(draftKey(address)) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

function writeDrafts(address, all) {
  if (!address) return;
  try {
    localStorage.setItem(draftKey(address), JSON.stringify(all));
  } catch {
    /* No crash protection this visit. The edit still works; it is just not
       mirrored, which is exactly the situation before drafts existed. */
  }
}

/**
 * Mirror the working copy for one deck.
 * @param {{name: string, cards: string[]}} working
 */
export function saveDraft(address, deckId, working) {
  if (!address || !deckId) return;
  const all = readDrafts(address);
  all[deckId] = { name: working.name, cards: [...working.cards], at: now() };
  writeDrafts(address, all);
}

/** @returns {{name: string, cards: string[], at: number}|null} */
export function readDraft(address, deckId) {
  const d = readDrafts(address)[deckId];
  return d && Array.isArray(d.cards) ? d : null;
}

export function clearDraft(address, deckId) {
  if (!address || !deckId) return;
  const all = readDrafts(address);
  if (!(deckId in all)) return;
  delete all[deckId];
  writeDrafts(address, all);
}

/**
 * Write a working copy over the stored deck. THIS IS WHAT SAVE DOES.
 *
 * One call rather than a rename plus fifty adds, because a save is one event:
 * a half-applied save is a deck nobody asked for. The draft is cleared here —
 * once the edit is stored there is nothing left to protect it from.
 */
export function commitDeck(address, deckId, working) {
  const state = read(address);
  const deck = state.decks.find((d) => d.id === deckId);
  if (!deck) return state;
  const wanted = clean(working.name);
  deck.name = wanted === deck.name ? wanted : uniqueName(state, wanted);
  deck.cards = [...working.cards];
  /* Labels are the display memory for a card that has since left the wallet,
     so they are kept for every serial the deck now lists and dropped for the
     rest — a label for a card that is no longer in the deck is dead weight. */
  const keep = {};
  for (const s of deck.cards) if (deck.labels?.[s]) keep[s] = deck.labels[s];
  deck.labels = { ...keep, ...(working.labels ?? {}) };
  deck.updatedAt = now();
  write(address, state);
  clearDraft(address, deckId);
  return state;
}

/** Forget a wallet's decks. Not wired to any UI; an answer to "reset mine". */
export function forgetDecks(address) {
  try {
    localStorage.removeItem(draftKey(address));
  } catch {
    /* nothing to do */
  }
  try {
    localStorage.removeItem(keyFor(address));
  } catch {
    /* nothing to do */
  }
}
