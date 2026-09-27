/**
 * DAGLINGS — are we being served by tools/serve.py?
 *
 * Only the dev server answers /__assets.json, so this is the dev-mode check for
 * anything that must never ship: the stale-art banner, the "act as other side"
 * toggle, the dev deck, Story's Unlock all. Cached, so repeated callers cost one
 * request.
 *
 * IMPORTS NOTHING, so the card component and js/pwa.js (which loads on every
 * page) can ask without dragging in the nav, the wallet and the ledger.
 */

let devModePromise = null;
export function isDevServer() {
  devModePromise ??= fetch("/__assets.json", { cache: "no-store" })
    .then((r) => r.ok)
    .catch(() => false);
  return devModePromise;
}
