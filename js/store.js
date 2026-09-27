/**
 * DAGLINGS — one JSON object in localStorage, read and written without ever
 * throwing.
 *
 * Every local store on the site (journal, notes, spend limits, campaign
 * progress) keeps one object keyed by address, and every one of them has to
 * survive a private window, blocked site data and a hand-edited value. Reading
 * anything that is not a JSON object gives `{}`, so a corrupted store degrades
 * to "nothing remembered", never to a throw. What losing the data COSTS differs
 * per store, and each caller says so beside its own key.
 *
 * IMPORTS NOTHING.
 */

/** @returns {object} the stored object, or `{}` */
export function readJSON(key) {
  try {
    const raw = localStorage.getItem(key);
    const v = raw ? JSON.parse(raw) : null;
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

/** @returns {boolean} whether it was stored */
export function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
