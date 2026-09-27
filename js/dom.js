/**
 * DAGLINGS — the one DOM-building helper every module shares.
 *
 * IMPORTS NOTHING, and must stay that way: components (the card, the booster
 * pack, the Kaspa mark) may only import import-free modules, so that a
 * component never drags a page, the wallet or the ledger in behind it.
 */

/** A new element with an optional class list and text. */
export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
