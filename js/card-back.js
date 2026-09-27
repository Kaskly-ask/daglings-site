/**
 * DAGLINGS — the card back, and the house emblem it prints.
 *
 * Split out of js/card.js, which re-exports what pages use, so nothing that
 * imports the card had to change. The rule this file keeps is the one in
 * CLAUDE.md, "A card back may never say which card it is": the only input to
 * which back is shown is a board slot index, never the card.
 *
 * A component: it imports only import-free modules.
 */

import { el } from "./dom.js";
import { lcg } from "./lcg.js";
/* The back's fine print. One builder for every Kaspa lockup on the site, so
   the mark's file, its alt text and the wording rule have a single home — see
   js/kaspa-mark.js. That module imports only js/dom.js, which imports nothing,
   and that is what lets a component use it. */
import { buildKaspaMark } from "./kaspa-mark.js";

/**
 * The house mark: a teal block held in a knot of four angular chain links —
 * the creature caught in the chain, reduced to a symbol.
 *
 * Exported because it is brand, not card furniture: the card back and the
 * booster pack both print it, and a brand mark must have exactly one
 * definition or the two drift apart.
 *
 * @param {string} className
 * @returns {SVGElement}
 */
export function buildEmblem(className) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", "0 0 120 120");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `
    <g stroke="currentColor" stroke-width="3.2" stroke-linejoin="miter" stroke-linecap="square">
      <path d="M60 14 78 24 78 44 60 54 42 44 42 24 Z" opacity=".95"/>
      <path d="M92 38 104 56 94 74 74 74 62 56 72 38 Z" opacity=".7"/>
      <path d="M58 64 70 82 60 100 40 100 28 82 38 64 Z" opacity=".7"/>
      <path d="M28 38 40 56 30 74 10 74 -2 56 8 38 Z" opacity=".45" transform="translate(6 0)"/>
    </g>
    <rect x="49" y="49" width="22" height="22" fill="currentColor"/>
    <rect x="44" y="44" width="32" height="32" stroke="currentColor" stroke-width="2" opacity=".5"/>
  `;
  return svg;
}

/* ---- the card back's art ------------------------------------------------
   The back is a RENDERED IMAGE now, one of a set. The generated block field
   and the house emblem that used to be drawn here are gone; buildEmblem() is
   kept and still prints on the booster pack, which is the one place it is
   still a live mark rather than something the render already contains.

   THE LIST IS DISCOVERED, NEVER COUNTED. data/cardbacks.json is written by
   scripts/cut-cardbacks.mjs from whatever `assets/brand/cardback-*.png` files
   exist, and js/data.js hands it here. Nothing in this file, the stylesheets
   or the service worker states how many variants there are, so adding a fourth
   is: drop the PNG in and run `npm run assets`. */
let CARD_BACKS = [];
let CARD_BACK_BOX = { width: 880, height: 1232 };

/**
 * @param {{box?: {width:number,height:number}, variants?: object[]}} data
 *   data/cardbacks.json, as js/data.js loads it. Absent or unreadable is not
 *   fatal — `pickBack` then returns null and every back falls back to the
 *   CSS-drawn one, which is why that is kept.
 */
export function setCardBacks(data) {
  CARD_BACKS = Array.isArray(data?.variants) ? data.variants : [];
  if (data?.box?.width && data?.box?.height) CARD_BACK_BOX = data.box;
}

/**
 * Which back a card shows.
 *
 * THE VARIANT MUST NEVER DERIVE FROM THE CARD. Not from its species, its
 * finish, its roll, its id, its serial — nothing about the card and nothing
 * about its stats. A back that varied with any of those would be a fingerprint
 * on a face-down card, readable off the page by anyone who learned the
 * mapping, and createCardBack() exists precisely so a rival's card carries
 * nothing to read. This is the single rule in this file most worth defending:
 * it is easy to "improve" by seeding from the card id, and that silently turns
 * the back into an oracle.
 *
 * So there are exactly two legitimate inputs:
 *
 *   A BOARD SLOT INDEX, for a card on the field. Position is already public —
 *   everyone can see which slot a card is in — so keying off it leaks nothing,
 *   and it keeps a board visually stable instead of reshuffling its backs on
 *   every re-render. Both players' boards index the same set, so slot 2 is the
 *   same back on either side of the table.
 *
 *   NOTHING, for everywhere else — the hero flip, a showcased card, the
 *   preview pages. Then it is a fresh random draw, re-drawn every time a back
 *   is built, which is the strongest possible guarantee that the back cannot
 *   be telling you anything about the card behind it.
 *
 * @param {number} [variant]  a board slot index, or undefined for a draw
 */
function pickBack(variant) {
  if (!CARD_BACKS.length) return null;
  /* A BOARD SLOT INDEX IS THE ONLY THING THAT ASKS FOR THE ART. Anything else
     — undefined, null, a string — gets the drawn back, which is the default
     everywhere but the battle board. So the art is strictly opt-in and one
     caller opts in; `js/battle-page.js` passes the slot for a card on the
     board and nothing at all for a card in the hand, which is why a hand card
     draws the CSS back without that file having to say so. */
  if (!Number.isInteger(variant) || variant < 0) return null;
  return CARD_BACKS[variant % CARD_BACKS.length];
}

/**
 * WebP with the PNG as fallback. Both are cut to the card's own edge and
 * delivered at exactly 5:7 by scripts/cut-cardbacks.mjs, so the box here needs
 * no ratio of its own — see `.dc-back__art` in css/card.css.
 */
function buildBackArt(v) {
  const pic = document.createElement("picture");
  pic.className = "dc-back__art";

  const webp = document.createElement("source");
  webp.type = "image/webp";
  webp.srcset = v.webp;

  const img = Object.assign(document.createElement("img"), {
    className: "dc-back__img",
    src: v.png,
    alt: "",
    width: CARD_BACK_BOX.width,
    height: CARD_BACK_BOX.height,
    decoding: "async",
    loading: "lazy",
  });
  /* If the art cannot load, REMOVE the picture rather than leaving it empty:
     the CSS back is painted underneath and becomes what shows, which is the
     whole reason it is still built. An <img alt=""> that fails renders nothing
     in most browsers, but "most" is not a fallback. */
  img.addEventListener("error", () => pic.remove(), { once: true });

  pic.append(webp, img);
  return pic;
}

/* ---- the block field on the drawn back ----------------------------------
   Sediment: densest along the bottom, thinning as it rises, gone before the
   emblem. Size and opacity both fall off with height, so the field reads as
   something that settled rather than as a scatter.

   ONE FIELD, SHARED BY EVERY BACK. It is generated once here, at module load,
   from a fixed seed, and every card gets the same list. That is not an
   optimisation — a back that differed per card would be a fingerprint on a
   face-down card, and createCardBack() exists precisely so a rival's card has
   nothing in it to read. Seeded rather than hand-typed so the distribution can
   be stated as a rule; seeded rather than Math.random() so the field is
   identical on every render, in every tab, for everyone.

   THE TWO LIMITS ARE LOAD-BEARING, and both are y measured from the top.

   TOP (63.5%) is set just under the emblem. The emblem is --back-mark (31cqw)
   tall and centred on a card 140cqw tall, so its bottom edge lands at
   50% + 15.5/140 = 61.1%; the smallest blocks rise about 1.6% above their own
   bottom edge, which puts the highest ink at ~61.9% and leaves the emblem
   clear space all round. "Fading to nothing about halfway up" is the brief and
   this is the nearest a centred 31cqw emblem allows — at a true 50% the field
   would lap over the emblem's lower half.

   BOTTOM (92.5%) stops above the fine print rather than at the card's edge,
   for the same kind of reason: KASPA L1 prints across the bottom inside the
   trim, and teal micro-type over teal-bordered blocks is unreadable at every
   size a card is drawn.

   Blocks are positioned by their BOTTOM edge, not their top, because the field
   sits on a floor — anchoring by top would let a big block hang down into the
   print and a small one leave a gap. */
const BACK_FIELD_TOP = 63.5;
const BACK_FIELD_BOTTOM = 92.5;

const BACK_BLOCKS = (() => {
  const rnd = lcg(0x5eed1e55);
  const N = 34;
  const out = [];
  for (let i = 0; i < N; i++) {
    /* t is height within the band: 0 at the floor, 1 at the ceiling. Squaring
       a uniform draw piles most of the blocks onto the floor, which is the
       density gradient — the size and alpha ramps below then make the few that
       do climb small and faint, so thinning is not carried by count alone. */
    const t = rnd() ** 2;
    const y = BACK_FIELD_BOTTOM - (BACK_FIELD_BOTTOM - BACK_FIELD_TOP) * t;
    /* x is stratified — one block per column of the card, jittered inside its
       own column — which spreads the field evenly without the clumping pure
       random gives at this count. Same trick as the page void in chrome.js. */
    const x = ((i + rnd()) / N) * 100;
    const size = (6.4 - 4.2 * t) * (0.86 + rnd() * 0.28);
    /* Fades to nothing at the ceiling by construction: the (1-t) term is zero
       there whatever the jitter does. */
    const alpha = (1 - t) ** 1.5 * (0.72 + rnd() * 0.28);
    out.push({ x, y, size, alpha });
  }
  return out;
})();

/**
 * The card back. One uniform design for every card — it must never carry
 * species, finish or roll information, or it stops being a back.
 *
 * THE DRAWN BACK IS THE DEFAULT, EVERYWHERE BUT THE BATTLE BOARD. It is built
 * in CSS at the same 750x1050 proportions and 26px corner radius as the face:
 * DAGLINGS across the top, the house emblem on the card's own centre, KASPA L1
 * in fine print across the bottom, over a near-black void with the block field
 * settled along the lower half. The hero flip, the home page's cards, Daglabs,
 * My Deck, the trade picker and the preview pages all show this.
 *
 * THE RENDERED IMAGE IS FOR THE BATTLE BOARD ONLY, and strictly opt-in: it
 * appears only when a caller passes a board slot index, which `pickBack` is
 * the sole judge of. `js/battle-page.js` passes one for a card on the board
 * and nothing for a card in the hand, so a hand card draws like every other
 * card on the site without that file needing to know the rule.
 *
 * Both are built either way and the image simply covers the drawing when it is
 * there. That is what makes the image's failure path free: if it 404s or will
 * not decode, `buildBackArt` removes itself and the drawn back underneath is
 * already correct and complete.
 *
 * Every card on the site carries this — createCard(), createCardSilhouette()
 * and createCardBack() all call it — so changing it here changes the rival's
 * face-down cards, the hero flip, a showcased card and the preview pages at
 * once. That is the point of it being one function.
 *
 * @param {number} [variant]  board slot index. Omitted everywhere but the
 *   battle board. See `pickBack` — it may never be derived from the card.
 */
export function buildBack(variant) {
  const back = el("div", "dc-back");
  back.setAttribute("aria-hidden", "true");

  /* The same resting-thickness slab the front carries, for the same reason:
     real edge geometry gives a card lying square to the camera nothing at all
     — no side is pointing at you — so the thickness at rest has to be drawn.
     The front had it and the back did not, which is the whole of why a flipped
     card read as a printed plane rather than as the object turned over.
     It carries the drop shadows too, because they belong to the slab's
     underside, not to the printed face. */
  const slab = el("div", "dc-back__slab");

  /* ---- the drawn back: the default, and the image's fallback ----------- */
  const trim = el("div", "dc-back__trim");
  const face = el("div", "dc-back__face");

  const blocks = el("div", "dc-back__blocks");
  for (const { x, y, size, alpha } of BACK_BLOCKS) {
    const b = el("i");
    b.style.cssText =
      `left:${x.toFixed(2)}%;bottom:${(100 - y).toFixed(2)}%;` +
      `width:${size.toFixed(2)}cqw;height:${size.toFixed(2)}cqw;` +
      `opacity:${alpha.toFixed(3)}`;
    blocks.append(b);
  }

  /* THE CENTRE MARK IS THE HOUSE EMBLEM — the same buildEmblem() the booster
     pack prints, so the object a player turns over carries the game's own mark
     rather than the chain's. The Kaspa mark that used to sit here, over "TCG",
     is gone from the centre; the chain is still stated on this face, but as
     fine print along the bottom where the face puts it too. A back is the
     game's furniture, and the house symbol is what belongs at its middle.
     Same box and same centring the Kaspa mark had: --back-mark, on 50/50. */
  const emblem = el("div", "dc-back__emblem");
  emblem.append(buildEmblem("dc-back__mark"));

  /* The fine print, centred across the bottom inside the trim. Set in the FACE
     FOOTER'S type — 2.1cqw, 0.14em tracking, uppercase, teal — because it is
     the same statement the front makes, printed on the other side of the same
     card, and two different treatments of one line would read as two claims.
     The mark leads it at the line's own cap height; css/card.css derives the
     box, and styles this lockup outright rather than borrowing `.kaspamark`
     from css/site.css, because card.css has to stand on its own. */
  const fine = buildKaspaMark("dc-back__l1", "Kaspa L1");

  /* THE WORDMARK, THE EMBLEM AND THE FINE PRINT ARE SIBLINGS ON THE FACE, not
     a stacked column. They were a column, which is why the mark could only
     ever be centred within that column: "centred on the card" has to mean the
     card. Each is positioned against the face now — the wordmark across the
     top inside the trim, the emblem on the card's own centre, the fine print
     across the bottom — so moving any one of them cannot move the others. */
  face.append(blocks, el("p", "dc-back__word", "Daglings"), emblem, fine);
  trim.append(face);
  back.append(slab, trim);

  /* ---- the battle board's art, and the light over it -------------------- */
  /* ONE CLIPPING WRAPPER for both, at the card's outer edge and the front's
     radius. The sheen needs a clip — it is `inset: -30%`, deliberately
     oversized so its own edge can never travel into view — and it used to get
     one from `.dc-back__face`'s overflow. The art is full-bleed and so cannot
     live inside the inset face, so both moved out here together. The wrapper
     is built whether or not there is art, because the sheen belongs to every
     back. */
  const over = el("div", "dc-back__over");
  const art = pickBack(variant);
  if (art) over.append(buildBackArt(art));
  /* The moving highlight, over the print. A translating element rather than a
     gradient whose stops are recomputed from --edge-x, because the front's
     tilt response is a transform and transforms are the cheap half of this. */
  over.append(el("div", "dc-back__sheen"));
  back.append(over);

  return back;
}
