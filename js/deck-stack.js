/**
 * DAGLINGS — the pictured deck.
 *
 * A rendered stack of the site's own card back, used wherever a DECK is shown
 * as an object: the battle board's draw pile, the shop's starter-deck product
 * shot, and a held deck in the inventory. One builder, so a deck looks like the
 * same deck everywhere it is pictured.
 *
 * IT REPLACED THREE STACKED `createCardBack()`s. Those were the honest
 * placeholder while no render existed — a real sealed deck is a stack of those
 * — but three CSS backs offset by a few pixels read as three cards, not as
 * fifty. The render has the stock's edge, its thickness and its perspective,
 * which is the thing a pile is supposed to communicate.
 *
 * THE ASSET IS CUT, NOT RAW. `assets/brand/deck-stack-source.png` is the
 * untouched render and arrives with a transparency CHECKERBOARD baked in as
 * real pixels; `scripts/cut-deck.mjs` floods it off, trims to the silhouette
 * and writes the delivered pair. See that file and docs/private/ops/PACK_ASSET.md — the
 * pack had the identical problem. The delivered images are 380px wide, which
 * is 2x the largest placement (the shop's 190px product shot).
 *
 * WEBP WITH THE PNG AS FALLBACK, through <picture>: 41KB against 368KB, and
 * the fallback is lossless so a future size can be re-derived from it without
 * a second generation of loss.
 *
 * SIZED BY WIDTH, never by a fixed box. The render is not a card's 5:7 — a
 * stack in perspective is its own shape — so every placement gives it a width
 * and lets the height follow. Forcing it into a card's ratio squashes a
 * photographed object, which is the one thing a render is bought to avoid.
 */

const SRC_WEBP = "assets/brand/deck-stack.webp";
const SRC_PNG = "assets/brand/deck-stack.png";

/* The delivered pixel size. Written on the <img> so the box is known before
   the bytes land and nothing reflows around it. */
const NATURAL_W = 380;
const NATURAL_H = 496;

/**
 * @param {object} [opts]
 * @param {string} [opts.label]  alt text. Empty (the default) marks it
 *   decorative, which is right wherever the control around it already says
 *   what it is — the battle pile's button labels itself.
 * @param {boolean} [opts.lazy]  defer the image (default true).
 * @returns {HTMLPictureElement}
 */
export function buildDeckStack({ label = "", lazy = true } = {}) {
  const pic = document.createElement("picture");
  pic.className = "deckstack";

  const webp = document.createElement("source");
  webp.type = "image/webp";
  webp.srcset = SRC_WEBP;

  const img = Object.assign(document.createElement("img"), {
    className: "deckstack__img",
    src: SRC_PNG,
    alt: label,
    width: NATURAL_W,
    height: NATURAL_H,
    decoding: "async",
  });
  if (lazy) img.loading = "lazy";

  pic.append(webp, img);
  return pic;
}
