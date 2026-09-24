/**
 * DAGLINGS — what this wallet has discovered.
 *
 * Daglabs is the in-world catalogue, and a species is dark until the connected
 * wallet has held one. "Has held", not "holds": a Dagling you traded away is
 * still a Dagling you mined, and a catalogue that forgets it the moment the
 * card leaves your wallet would punish the player for trading — which is the
 * one thing the trade page exists to encourage.
 *
 * So discovery is the UNION of two sources:
 *
 *   1. **Current holdings**, read through js/wallet.js like everything else.
 *      This is the truth, and it is the only source that needs a chain.
 *   2. **A local "seen" record**, keyed by address, that current holdings are
 *      folded into on every read. This is what survives a trade.
 *
 * The local record can only ever ADD to what the chain says — it is a memory,
 * not an authority. Clearing site data loses the memory of traded-away cards
 * and nothing else; everything the wallet still holds comes straight back on
 * the next read. That asymmetry is deliberate: a record that could withhold
 * discovery would be a way to lie about the catalogue, and one that can only
 * remember cannot.
 *
 * Keyed by address, so two wallets on one browser keep separate catalogues.
 *
 * WHEN THE WALLET GOES REAL, none of this changes. It reads holdings through
 * the same seam; if the chain later exposes transfer history, `readSeen` is
 * where that would come from instead of localStorage, and nothing above it
 * would notice.
 */

const STORAGE_PREFIX = "daglings.seen.v1:";

/**
 * One species' standing with this wallet.
 * @typedef {{discovered: boolean, finishes: Set<string>, levels: Set<number>}} Standing
 */

function keyFor(address) {
  return STORAGE_PREFIX + address;
}

/* Storage throws in private windows and where site data is blocked, and a
   catalogue that cannot be remembered is not a reason for the page to fail to
   load — it just means nothing is remembered past this visit. */
function readSeen(address) {
  if (!address) return {};
  try {
    const raw = localStorage.getItem(keyFor(address));
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeSeen(address, seen) {
  if (!address) return;
  try {
    localStorage.setItem(keyFor(address), JSON.stringify(seen));
  } catch {
    /* This visit still shows the right thing; it just will not be remembered. */
  }
}

/**
 * Fold the current holdings into the remembered record and return the whole
 * catalogue standing for this wallet.
 *
 * The record stores finishes and levels as sorted arrays rather than Sets
 * because it has to survive JSON; the Sets are rebuilt here, once, so callers
 * get something they can ask `.has()` of.
 *
 * @param {string|null} address
 * @param {Array<{speciesId: string, roll: {level: number}, finish: string}>} holdings
 * @returns {{standings: Map<string, Standing>, fresh: Set<string>}}
 *   `fresh` is the species that were not in the record before this call —
 *   the ones that just flipped, which is what the reveal animation plays for.
 */
export function recordHoldings(address, holdings) {
  const seen = readSeen(address);
  const fresh = new Set();

  for (const h of holdings) {
    const id = h.speciesId;
    if (!seen[id]) {
      seen[id] = { finishes: [], levels: [] };
      // Only new to the RECORD counts as fresh. A species you held last visit
      // is not a discovery every time you reload the page.
      if (address) fresh.add(id);
    }
    const entry = seen[id];
    if (h.finish && !entry.finishes.includes(h.finish)) entry.finishes.push(h.finish);
    const lvl = h.roll?.level;
    if (Number.isFinite(lvl) && !entry.levels.includes(lvl)) entry.levels.push(lvl);
  }

  // Sorted on write so the stored shape is stable and a diff of localStorage
  // is readable when something goes wrong.
  for (const entry of Object.values(seen)) {
    entry.finishes.sort();
    entry.levels.sort((a, b) => a - b);
  }
  writeSeen(address, seen);

  const standings = new Map();
  for (const [id, entry] of Object.entries(seen)) {
    standings.set(id, {
      discovered: true,
      finishes: new Set(entry.finishes),
      levels: new Set(entry.levels),
    });
  }
  return { standings, fresh };
}

/** The standing of a species nobody has mined. One object, shared and frozen. */
export const UNDISCOVERED = Object.freeze({
  discovered: false,
  finishes: new Set(),
  levels: new Set(),
});

/**
 * Forget a wallet's record. Not wired to any UI — it exists so that
 * "my catalogue is wrong" has an answer that is not "clear all site data".
 */
export function forget(address) {
  try {
    localStorage.removeItem(keyFor(address));
  } catch {
    /* nothing to do */
  }
}
