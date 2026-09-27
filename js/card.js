/**
 * DAGLINGS — reusable card component.
 * Renders one card per docs/DAGLINGS_CARD_SPEC.md (v1 — LOCKED).
 *
 * Two layouts (§1). Full art is exclusive to holo finishes; plain blue is
 * windowed, showing a square crop. The layout is resolved from the finish,
 * never passed in.
 *
 * Adding a creature takes a PNG and a JSON entry (then the two asset scripts).
 */

/* The back's fine print. One builder for every Kaspa lockup on the site, so
   the mark's file, its alt text and the wording rule have a single home — see
   js/kaspa-mark.js. The module imports nothing, which is what lets a component
   use it. */
import { buildKaspaMark } from "./kaspa-mark.js";

/** Type wheel: each type beats the next (DAGLINGS_TYPES_AND_CLASSES.md). */
export const OPPOSITE_TYPE = {
  Heat: "Root",
  Root: "Ground",
  Ground: "Surge",
  Surge: "Coolant",
  Coolant: "Heat",
};

const TYPE_COLOR = {
  Heat: "var(--t-heat)",
  Root: "var(--t-root)",
  Ground: "var(--t-ground)",
  Surge: "var(--t-surge)",
  Coolant: "var(--t-coolant)",
};

/**
 * The four finishes (SPEC §2). `type: "opposite"` is the red rule — a red card
 * BECOMES the type its species normally beats, and prints it directly.
 * `layout` carries the §1 rule: full art is exclusive to holo finishes.
 */
export const FINISHES = {
  plain: {
    label: "Blue plain",
    layout: "windowed",
    art: "blue",
    frame: "#10151f",
    trim: "#1d2634",
    type: "own",
    badge: null,
    foil: null,
    footer: "BLUE",
  },
  holo: {
    label: "Blue holo",
    layout: "fullart",
    art: "blue",
    frame: "#10151f",
    trim: "#1d2634",
    type: "own",
    badge: null, // tagged in the footer only
    foil: "rainbow",
    footer: "HOLO",
  },
  red: {
    label: "Red",
    layout: "fullart",
    art: "red",
    frame: "#170f14",
    trim: "#3a1d24",
    type: "opposite",
    badge: "HOLOGRAPHIC",
    foil: "rainbow", // all reds are holo
    footer: "RED",
    // On a red the blue stand-in is plainly the wrong art, so say so.
    announceRedMissing: true,
  },
  gold: {
    label: "Gold",
    layout: "fullart",
    art: "red", // no unique gold art: red art + programmatic grade
    frame: "#171208",
    trim: "#f2c94c",
    type: "opposite",
    badge: "HOLOGRAPHIC",
    foil: "gold", // gold gets its own foil
    footer: "GOLD",
    // Gold still PREFERS the red art (a gold is a gilded red), but the gold
    // grade flattens the difference between red and blue source art to
    // near-nothing, so a missing red is not worth announcing here.
    announceRedMissing: false,
  },
  /* PURPLE — the apex, above gold. Built exactly as gold is: no unique art,
     the red art under a programmatic grade, its own exclusive foil. The foil
     reuses the locked band geometry and only swaps the spectrum, because the
     135deg angle and the 236px/1180px numbers encode fixed bugs (spec §3) and
     are not a style choice any finish gets to make. */
  purple: {
    label: "Purple",
    layout: "fullart",
    art: "red", // no unique purple art: red art + programmatic grade
    frame: "#140b1a",
    trim: "#b06cf0",
    type: "opposite",
    badge: "HOLOGRAPHIC",
    foil: "violet",
    footer: "PURPLE",
    // Same reasoning as gold: the grade swamps the source art's difference.
    announceRedMissing: false,
  },
};

/** "blue" is the spec's name for the plain finish; both spellings resolve. */
const FINISH_ALIASES = { blue: "plain" };

/** @returns {string} a valid key of FINISHES */
export function resolveFinish(key) {
  const k = FINISH_ALIASES[key] ?? key;
  return Object.prototype.hasOwnProperty.call(FINISHES, k) ? k : "plain";
}

/** The layout resolver: finish decides layout, never the caller. */
export function resolveLayout(key) {
  return FINISHES[resolveFinish(key)].layout;
}

const ART_DIR = "assets/daglings";
/* The two WebP widths scripts/make-thumbs.mjs writes (thumbs/ and w800/). */
const THUMB_WIDTH = 400;
const MID_WIDTH = 800;

/* The `sizes` hint for the standard card grid (Daglabs, My cards), measured:
   ~86vw in one column on a phone, then 248–334px across every other width.
   It decides between the two WebPs: a 265px card on a 1x screen takes the
   400px one, the same card on a 3x phone the 800px one. */
const GRID_SIZES = "(max-width: 520px) 86vw, (max-width: 1100px) 330px, 270px";

/**
 * Content hashes from assets/daglings/manifest.json, appended as ?v= so a
 * changed image can never be served from a stale cache. Set once at boot;
 * without it the URLs simply carry no version.
 */
let manifest = {};
export function setArtManifest(m) {
  manifest = m ?? {};
}

const version = (key) => (manifest[key] ? `?v=${manifest[key]}` : "");

/**
 * Resolve a species' art filename for a finish variant.
 * `art` is the blue variant's filename ("carapip_blue.png"); other variants
 * come from swapping the variant token. Filenames are case-sensitive on a
 * real server even though they are not on Windows — keep them lowercase.
 */
function artFile(species, variant) {
  const art = species.art;
  if (art && typeof art === "object") {
    return art[variant] ?? `${species.id}_${variant}.png`;
  }
  if (typeof art === "string" && art.includes(".")) {
    return art.replace(/_(?:blue|red)(\.\w+)$/i, `_${variant}$1`);
  }
  return `${art ?? species.id}_${variant}.png`;
}

/**
 * Which directory a windowed card's 1:1 art comes from.
 *
 * Every creature eventually has TWO pieces of art: a 3:4 portrait for the
 * full-art finishes and a natively generated 1:1 square for the windowed one.
 * `square/` is that generated square; `sq/` is the cropped stopgap from
 * scripts/make-square.mjs. Prefer the real square wherever it exists.
 *
 * The choice is made from the manifest rather than by trying a URL and
 * handling the 404, so no card ever pays for a failed request.
 */
function squareDir(file) {
  return manifest[`square/${file}`] ? "square/" : "sq/";
}

/** The manifest key a variant would have, for existence checks. */
function redKey(file, windowed) {
  if (!windowed) return file;
  return manifest[`square/${file}`] ? `square/${file}` : `sq/${file}`;
}

/**
 * Every URL a card's art needs, versioned.
 * @param {boolean} windowed  windowed cards use 1:1 art, full-art uses 3:4
 */
function artUrls(file, windowed) {
  const dir = windowed ? squareDir(file) : "";
  const full = `${dir}${file}`;
  const webp = `${dir}${file.replace(/\.png$/i, ".webp")}`;
  return {
    full: `${ART_DIR}/${full}${version(full)}`,
    thumb: `${ART_DIR}/thumbs/${webp}${version(full)}`,
    mid: `${ART_DIR}/w800/${webp}${version(full)}`,
  };
}

/**
 * The 400px square thumb for a species, preferring the natively generated
 * square over the cropped stopgap.
 *
 * Decided from the MANIFEST, never from whether a file happens to exist. The
 * asset pipeline writes derivatives but does not prune them, so a rename can
 * leave a stale thumb behind that still resolves over HTTP — picking by
 * existence (or by catching a 404) will happily serve the wrong creature's
 * art. The manifest is rebuilt from the sources every run, so it is the only
 * honest answer.
 *
 * Exported because the home page's band chips need exactly the choice a
 * windowed card makes internally, and two copies of that rule would drift.
 */
export function squareThumbUrl(species) {
  const file = artFile(species, "blue");
  const dir = squareDir(file);
  const full = `${dir}${file}`;
  const thumb = `thumbs/${dir}${file.replace(/\.png$/i, ".webp")}`;
  return `${ART_DIR}/${thumb}${version(full)}`;
}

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

/* A tiny deterministic LCG, for the block field below. Local, like the copies
   in js/pack.js and js/stub-ledger.js — this is four lines, and reaching into
   js/roll.js for it would tie the card component to the mint path. */
function backRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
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
  const rnd = backRng(0x5eed1e55);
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
function buildBack(variant) {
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

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/**
 * The art element plus its missing-art placeholder.
 *
 * NO CARD LOADS THE FULL PNG UNTIL IT IS OPENED. The srcset offers two WebPs,
 * 400px (~40 KB) and 800px (~100–160 KB), and `sizes` — each slot's measured
 * width — picks between them: a 265px Daglabs card takes the 400px one on a 1x
 * screen and the 800px one on a 3x phone. The full-resolution PNG (1.4–2.7 MB)
 * is parked on `data-full` and fetched only by the showcase (upgradeArt()).
 * It used to sit in the srcset as a 1086w candidate, and every slot wider than
 * 400 device pixels jumped straight to it: Daglabs was 64 MB scrolled.
 *
 * `eager` only means "fetch this first": the home hero, the record card and
 * the battle play card get loading=eager and high priority, and the same two
 * WebPs as everyone else.
 */
function buildArt(species, finish, card, opts) {
  const square = finish.layout === "windowed";
  const eager = Boolean(opts.eager);

  const file = artFile(species, finish.art);
  const fallbackFile = artFile(species, "blue");

  // Red and gold want the red variant. Most species do not have one yet, and
  // that is worth SHOWING rather than hiding: the card falls back to the blue
  // art so it still reads, and says plainly that it is standing in. Decided
  // from the manifest, so there is no failed request first.
  const wantsRed = finish.art === "red";
  const redMissing =
    wantsRed && Object.keys(manifest).length > 0 && !manifest[redKey(file, square)];
  /* Both red and gold fall back; only red announces it (see FINISHES) — and
     `redFlag: false` turns even that off for ONE kind of caller.

     THIS IS NOT A WAY TO HIDE MISSING ART AND MUST NOT BECOME ONE. The flag is
     right wherever a card is shown AS A CARD — Daglabs, My Deck, the trade
     picker — because there the reader is looking at the collection and a
     stand-in is information they need. It is wrong where a card is an
     ILLUSTRATION IN AN ARTICLE: the lore page's "The Rejected" is a red
     Terrorbyte because the copy says so, and a debug label across an in-world
     entry is a worse lie than the stand-in art it is labelling.

     The home page dodged this by choosing a species that HAS red art (see the
     name fan note in HANDOFF). The lore page cannot — the copy names the
     species. So the honest fix is the asset: assets/daglings/terrorbyte_red.png
     does not exist, and until it does this card shows blue art. That gap is an
     open item in HANDOFF, not something this flag being off makes go away. */
  const announce =
    redMissing && finish.announceRedMissing === true && opts.redFlag !== false;
  if (redMissing) card.classList.add("dc-card--redmissing");

  const primary = artUrls(redMissing ? fallbackFile : file, square);
  const fallback = artUrls(fallbackFile, square);

  const img = el("img", "dc-card__art");
  img.alt = "";
  img.loading = eager ? "eager" : "lazy";
  if (eager) img.fetchPriority = "high";
  img.decoding = "async";

  const apply = (urls) => {
    img.src = urls.thumb;
    img.srcset = `${urls.thumb} ${THUMB_WIDTH}w, ${urls.mid} ${MID_WIDTH}w`;
    img.sizes = opts.sizes ?? GRID_SIZES;
    img.dataset.full = urls.full;
  };

  // Gold and red want the red variant; fall back to blue so a species with no
  // red art yet still renders (gold keeps its grade either way).
  /* THE "ART NOT MINED YET" PANEL IS BUILT WHEN THE ART FAILS, not before.
     Four nodes on every card on the site, to say something that is true for
     almost none of them — and the deck builder holds a hundred at once, which
     is where four each stops being nothing. It is appended into the same place
     it was, so the CSS is unchanged; it simply is not there until the `error`
     that `.dc-card--noart` already marks. */
  let triedFallback = false;
  const showMissing = () => {
    card.classList.add("dc-card--noart");
    if (card.querySelector(".dc-card__missing")) return;
    const missing = el("div", "dc-card__missing");
    missing.append(
      el("div", "dc-card__missing-mark"),
      el("p", "dc-card__missing-title", "Art not mined yet"),
      el("p", "dc-card__missing-file", primary.full.split("?")[0])
    );
    img.after(missing);
  };

  img.addEventListener("error", () => {
    if (!triedFallback && primary.full !== fallback.full) {
      triedFallback = true;
      apply(fallback);
    } else {
      showMissing();
    }
  });
  apply(primary);

  const parts = [img];

  if (announce) {
    const flag = el("div", "dc-redflag");
    flag.append(
      el("span", "dc-redflag__label", "Red art missing"),
      el("span", "dc-redflag__file", artFile(species, "red"))
    );
    parts.push(flag);
  }

  return parts;
}

/**
 * A species' classes, primary first.
 *
 * The schema is `classes: ["Aquatic", "Beast"]`. The old singular `class`
 * string is still accepted so a half-migrated data file renders rather than
 * throwing — data/daglings.json is fully migrated, and this tolerance is for
 * the transition only. Delete it once nothing can be carrying the old key.
 */
export function classesOf(species) {
  if (Array.isArray(species.classes) && species.classes.length) return species.classes;
  return species.class ? [species.class] : [];
}

/** Joined for print: "Insect", or "Aquatic / Beast" for a dual-class. */
function classLabel(species) {
  return classesOf(species).join(" / ");
}

/** Name chip: the name, with the species' class beneath it. Both layouts use
    this same chip — the windowed one floats it over the art exactly as full
    art does. */
function buildName(species) {
  const name = el("div", "dc-chip dc-name");
  name.append(
    el("h3", "dc-name__name", species.name),
    el("p", "dc-name__sub", classLabel(species))
  );
  return name;
}

/** LV hex-block badge. Level appears once — it IS the cost (§1). */
function buildLevel(roll) {
  const lv = el("div", "dc-lv");
  const inner = el("div", "dc-lv__inner");
  inner.append(
    el("span", "dc-lv__label", "LV"),
    el("span", "dc-lv__num", String(roll.level))
  );
  lv.append(inner);
  return lv;
}

/** The species' block-width range. Compact form rides in the windowed footer;
    the full form is the full-art card's own pill. */
function bandLabel(species, compact) {
  const { min, max } = species.band;
  const range = min === max ? `${min}` : `${min}–${max}`;
  return compact ? `W ${range}` : `BLOCK WIDTH ${range}`;
}

/** Type pill (+ finish badge) left, BLOCK WIDTH tag right. Full-art only —
    the windowed layout splits these between its type line and its footer. */
function buildPills(species, finish, shownType) {
  const band = bandLabel(species, false);
  const pills = el("div", "dc-pills");
  pills.append(el("span", "dc-type", shownType));
  if (finish.badge) pills.append(el("span", "dc-finish-badge", finish.badge));
  pills.append(el("span", "dc-band", band));
  return pills;
}

/** Ability, or flavor when the card is vanilla. */
/**
 * THE TEXT IS WRAPPED IN A SPAN, and that span is load-bearing.
 *
 * The line clamp lives on the span, not on the box. `-webkit-line-clamp` only
 * works on a real `display: -webkit-box`, and a FLEX ITEM gets its display
 * blockified — `.dc-text` is a child of the flex column `.dc-bottom`, so
 * declaring the clamp on it computes to `flow-root` and does nothing at all.
 * The box was then left clipping on its stated height alone, slicing the last
 * line through the middle of its glyphs instead of ending on an ellipsis.
 *
 * The span is an ordinary child of a block, so nothing blockifies it.
 */
function buildText(species) {
  const hasAbility = Boolean(species.ability);
  const box = el("div", `dc-chip dc-text${hasAbility ? "" : " dc-text--flavor"}`);
  box.append(
    el("span", "dc-text__lines", hasAbility ? species.ability : species.flavor)
  );
  return box;
}

/* ---- windowed anatomy ---------------------------------------------------
   Classic TCG order: name bar, art window, type line, text box, stat
   emblems, footer. Full art keeps its floating chips — those are its
   identity — so these builders are windowed-only, while buildName,
   buildLevel and buildFooter stay shared with it and a data change lands on
   both layouts at once. */

/** "DAGLING · W 2–5" on the left, the type pill compacted on the right.
 *
 * The class used to live here; it moved up to the name chip, which left this
 * bar holding one word. The block width came up from the footer to fill it —
 * the footer was already a dense hairline and this bar was not carrying its
 * space. The width appears exactly once either way.
 */
function buildTypeLine(species, finish, shownType) {
  const line = el("div", "dc-typeline");
  const mark = el("span", "dc-typeline__mark");
  mark.append(el("span", "dc-type dc-type--compact", shownType));
  if (finish.badge) mark.append(el("span", "dc-finish-badge", finish.badge));
  line.append(
    el("span", "dc-typeline__text", `DAGLING · ${bandLabel(species, true)}`),
    mark
  );
  return line;
}

/** Rules text then flavor in italic beneath it, as printed cards order them.
    No species has an ability yet, so today every card is flavor alone — the
    slot is here so adding one is a data change. The two-line flavor law holds
    when an ability shares the box; flavor on its own may run to three. */
function buildTextBox(species) {
  const box = el("div", "dc-chip dc-text dc-textbox");
  const hasAbility = Boolean(species.ability);
  // Same span, same reason as buildText: these two are flex items of the box
  // above, so the clamp cannot sit on them either.
  const line = (cls, text) => {
    const p = el("p", cls);
    p.append(el("span", "dc-text__lines", text));
    return p;
  };
  if (hasAbility) box.append(line("dc-textbox__rules", species.ability));
  const flavor = line("dc-textbox__flavor", species.flavor);
  // Inherited by the span inside it, which is what the clamp reads.
  flavor.style.setProperty("--text-lines", hasAbility ? 2 : 3);
  box.append(flavor);
  return box;
}

/** ATK and DEF as corner plates overlapping the text box's bottom edge.
    Chamfered rather than rounded — the one place the card nods at the site's
    UI language. Two stacked clipped plates, not a border: clip-path discards
    borders, which is the same reason the LV hex is built this way. */
function buildEmblems(roll) {
  const emblems = el("div", "dc-emblems");
  for (const [kind, value] of [["atk", roll.atk], ["def", roll.def]]) {
    const plate = el("div", `dc-emblem dc-emblem--${kind}`);
    const inner = el("div", "dc-emblem__inner");
    inner.append(
      el("span", "dc-emblem__label", kind.toUpperCase()),
      el("span", "dc-emblem__num", String(value))
    );
    plate.append(inner);
    emblems.append(plate);
  }
  return emblems;
}

/** ATK left, DEF right, biggest numbers on the card (§1). Full-art only. */
function buildStats(roll) {
  const stats = el("div", "dc-chip dc-stats");
  const atk = el("div", "dc-stat dc-stat--atk");
  atk.append(
    el("span", "dc-stat__label", "ATK"),
    el("span", "dc-stat__num", String(roll.atk))
  );
  const def = el("div", "dc-stat dc-stat--def");
  def.append(
    el("span", "dc-stat__num", String(roll.def)),
    el("span", "dc-stat__label", "DEF")
  );
  stats.append(atk, def);
  return stats;
}

/** DAGLINGS · SEASON n · ### · finish | KASPA L1
    Shared by both layouts. The block width is NOT here: full art prints it as
    its own pill, and the windowed layout prints it on the type line. */
function buildFooter(finish, season, number) {
  const footer = el("footer", "dc-chip dc-footer");
  footer.append(
    el(
      "span",
      "dc-footer__left",
      `DAGLINGS · SEASON ${season} · ${number} · ${finish.footer}`
    ),
    el("span", "dc-footer__right", "KASPA L1")
  );
  return footer;
}

/* ========================================================================
   Showcase — click any card to bring it forward.

   Lives in the component, so every page that renders a card gets it with no
   wiring of its own. The card is MOVED into the overlay rather than cloned,
   which is what keeps its running foil and its tilt listeners alive; a
   placeholder of the same size holds its place so the grid does not reflow.

   The fly-in is a FLIP: measure the card where it sits, drop it into the
   centred stage, transform it back to where it was, then release. One full
   360 Y-rotation runs alongside, so the back passes the camera mid-flight and
   the card lands face-front.
   ======================================================================== */

/* The fly-in and the spin run on different elements — the unit carries the
   translate/scale, the flip holder carries the rotation — so they can have
   different durations. The card arrives quickly and keeps turning after it
   lands, which gives the back roughly twice as long in front of the camera
   as a single combined 900ms did. */
const SHOWCASE_MS = 900;
const SHOWCASE_SPIN_MS = 1800;
const SHOWCASE_EASE = "cubic-bezier(.2,.8,.25,1)";

/* The spin ran slowly through side-on for a while — keyframes pinned at the
   70/110 and 250/290 boundaries, each segment separately eased, ~280ms spent
   inside each profile window instead of 74ms across the whole turn. That was
   DIAGNOSTIC. It was built to prove a human could see the edge planes, back
   when the card vanished at 90deg; the actual fault turned out to be a broken
   CSS comment that deleted .dc-card__side entirely, so nothing was drawn to
   linger over. With the planes drawing, the thickness reads at normal speed
   and the spin is back to one ease across the turn.

   ?freeze= is the diagnostic surface that stays. Use ?freeze=90 to inspect
   side-on at leisure and ?freeze=pause&t= to hold a real frame of the spin —
   neither needs the easing bent to be useful. */

/* A hand-flipped card does not turn on a perfect axis. The Y angles are
   deliberately off the even quarters, a little X wobble eases through and
   settles level at the landing, and the card swells slightly as it comes
   past the camera. The spin runs on the Web Animations API rather than a
   transition because a transition can only interpolate between two states,
   and a wobble needs the middle of the turn to be somewhere the ends are
   not. */
const SPIN_KEYS = [
  { transform: "rotateY(0deg) rotateX(0deg) scale(1)" },
  { transform: "rotateY(97deg) rotateX(-4.6deg) scale(1.035)", offset: 0.26 },
  { transform: "rotateY(185deg) rotateX(2.9deg) scale(1.05)", offset: 0.52 },
  { transform: "rotateY(277deg) rotateX(-1.7deg) scale(1.025)", offset: 0.77 },
  { transform: "rotateY(360deg) rotateX(0deg) scale(1)" },
];

let openCard = null;

/* ---------------------------------------------------------------- freeze --
   ?freeze=<degrees> opens the first card on the page and HOLDS it at that
   rotation instead of spinning. The spin crosses side-on in roughly 50ms —
   about three frames — so "the planes are rendered" and "a human can see
   them" are not the same claim, and this is how to tell them apart.
   ?freeze=90 is dead side-on. Add &wobble=<deg> for X. */
const FREEZE = (() => {
  if (typeof location === "undefined") return null;
  const p = new URLSearchParams(location.search);
  if (!p.has("freeze")) return null;
  const raw = p.get("freeze");
  // ?freeze=spin auto-opens and runs the REAL spin — for watching it.
  if (raw === "spin") return { spin: true };
  /* ?freeze=pause&t=<ms> runs the real WAAPI spin and PAUSES it mid-flight.
     This is the one that answers "is it flat only while animating": the
     animation is live and applied, not a hand-set transform standing in for
     it. t defaults to 430ms, which is about where the spin passes 90deg. */
  if (raw === "pause") return { pause: Number(p.get("t")) || 430 };
  return { y: Number(raw) || 0, x: Number(p.get("wobble")) || 0 };
})();

/* ---- thickness that answers the pointer ---------------------------------
   One delegated listener for every card on the page, not one per card: it
   writes two numbers on a rAF, so a grid of twenty-one costs what one does.
   The slab offset is modulated by these, which is what makes the edge grow
   on the side tilting away instead of sitting there as a fixed border. */
let edgeCard = null;
let edgeRaf = 0;
let edgeX = 0;
let edgeY = 0;

function clearEdge(card) {
  card?.style.removeProperty("--edge-x");
  card?.style.removeProperty("--edge-y");
}

function writeEdge() {
  edgeRaf = 0;
  if (!edgeCard) return;
  edgeCard.style.setProperty("--edge-x", edgeX.toFixed(3));
  edgeCard.style.setProperty("--edge-y", edgeY.toFixed(3));
}

if (typeof document !== "undefined") {
  document.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType === "touch") return;
      const card = e.target?.closest?.(".dc-card") ?? null;
      if (card !== edgeCard) {
        clearEdge(edgeCard);
        edgeCard = card;
      }
      if (!card) return;
      const r = card.getBoundingClientRect();
      edgeX = ((e.clientX - r.left) / r.width - 0.5) * 2;
      edgeY = ((e.clientY - r.top) / r.height - 0.5) * 2;
      if (!edgeRaf) edgeRaf = requestAnimationFrame(writeEdge);
    },
    { passive: true }
  );
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function closeShowcase() {
  if (!openCard) return;
  const { overlay, unit, placeholder, flip, reduced } = openCard;
  const state = openCard;
  openCard = null;

  const finish = () => {
    unit.style.transition = "";
    unit.style.transform = "";
    // A filled animation keeps applying after it ends, so it has to be
    // cancelled or the card stays stuck at the landing transform once it is
    // back in the grid.
    state.spin?.cancel();
    state.unspin?.cancel();
    if (flip) {
      flip.style.transition = "";
      flip.style.transform = "";
    }
    placeholder.replaceWith(unit);
    overlay.remove();
    state.trigger?.focus?.({ preventScroll: true });
  };

  if (reduced) return finish();

  // Reverse: back to the hole it came from, unwinding the spin.
  const from = placeholder.getBoundingClientRect();
  const to = unit.getBoundingClientRect();
  const scale = from.width / to.width;
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);

  overlay.classList.remove("is-open");
  unit.style.transition = `transform 380ms ${SHOWCASE_EASE}`;
  unit.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;
  if (flip) {
    // Unwind from wherever the spin has got to — read the matrix first,
    // because cancelling removes it — so closing mid-turn eases back to
    // face-front instead of snapping.
    const at = getComputedStyle(flip).transform;
    state.spin?.cancel();
    state.unspin = flip.animate(
      [{ transform: at === "none" ? "rotateY(0deg)" : at }, { transform: "none" }],
      { duration: 380, easing: SHOWCASE_EASE, fill: "forwards" }
    );
  }
  unit.addEventListener("transitionend", finish, { once: true });
  setTimeout(finish, 600); // belt and braces if the transition never fires
}

/**
 * Bring a card forward into the full-screen showcase.
 *
 * Exported because a card is not always its own trigger. On the battle table
 * and in the deck builder a card's click is a MOVE — play it, add it to the
 * deck — so those pages build a second card for looking at and open it
 * directly. See js/card-viewer.js, which is the wrapper they use.
 *
 * The card must be in the document: the fly-in measures where it is now and
 * transforms back to there, so a detached node has nowhere to come from.
 */
/**
 * Swap a grid card's thumb for its full-resolution art, for the showcase.
 *
 * The full PNG is fetched and DECODED off-screen first and only then swapped
 * in, so the card never blanks or flashes a half-painted image mid-flight; if
 * it fails, the thumb simply stays. Once upgraded the card keeps the full art —
 * it is already downloaded, and going back would be a second request for
 * worse pixels.
 */
function upgradeArt(card) {
  for (const img of card.querySelectorAll("img.dc-card__art[data-full]")) {
    const full = img.dataset.full;
    delete img.dataset.full;
    const pre = new Image();
    pre.decoding = "async";
    pre.src = full;
    pre.decode().then(
      () => {
        img.removeAttribute("srcset");
        img.removeAttribute("sizes");
        img.src = full;
      },
      () => {
        img.dataset.full = full; // not fetched; a later open may try again
      }
    );
  }
}

export function openShowcase(card) {
  if (openCard) return;
  upgradeArt(card);

  // Move the whole tilt unit when there is one, so tilt keeps working while
  // the card is showcased.
  const unit = card.closest(".tilt-scene") ?? card;
  const from = unit.getBoundingClientRect();

  const overlay = el("div", "dc-showcase");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", card.getAttribute("aria-label") ?? "Card");
  const stage = el("div", "dc-showcase__stage");
  overlay.append(stage);

  const placeholder = el("div", "dc-showcase__hole");
  placeholder.style.width = `${from.width}px`;
  placeholder.style.height = `${from.height}px`;
  unit.replaceWith(placeholder);
  stage.append(unit);
  document.body.append(overlay);
  attachThicknessDial(overlay);

  const flip = card.querySelector(".dc-card__flip");
  const reduced = prefersReducedMotion();
  openCard = { overlay, unit, placeholder, flip, reduced, trigger: card };

  if (reduced) {
    overlay.classList.add("is-open");
  } else {
    const to = unit.getBoundingClientRect();
    const scale = from.width / to.width;
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);

    unit.style.transition = "none";
    unit.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;

    /* Commit the start state, then release — synchronously.
       This used to release inside a requestAnimationFrame, which has two
       problems. A backgrounded tab produces no frames, so the card would be
       left stuck at its shrunken fly-in transform until the tab came back.
       And the one-frame gap was a real race: the showcase could be closed
       inside it by a fast Escape or a second click, leaving openCard null and
       throwing on the spin handle. Forcing layout does the same job with no
       gap for either to happen in. */
    void unit.offsetWidth;
    overlay.classList.add("is-open");
    unit.style.transition = `transform ${SHOWCASE_MS}ms ${SHOWCASE_EASE}`;
    unit.style.transform = "translate(0, 0) scale(1)";
    if (flip && FREEZE && FREEZE.pause) {
      openCard.spin = flip.animate(SPIN_KEYS, {
        duration: SHOWCASE_SPIN_MS,
        easing: SHOWCASE_EASE,
        fill: "forwards",
      });
      openCard.spin.pause();
      openCard.spin.currentTime = FREEZE.pause;
    } else if (flip && FREEZE && !FREEZE.spin) {
      // Held, not spun. Inspecting side-on at leisure.
      flip.style.transition = "none";
      flip.style.transform = `rotateY(${FREEZE.y}deg) rotateX(${FREEZE.x}deg)`;
    } else if (flip) {
      // The spin is on the flip holder, the fly on the unit and the pointer
      // tilt on the .tilt wrapper between them — three separate elements, so
      // the browser composes them instead of one overwriting another. That is
      // what keeps the cursor live: moving it mid-spin nudges the axis the
      // card is turning on.
      openCard.spin = flip.animate(SPIN_KEYS, {
        duration: SHOWCASE_SPIN_MS,
        easing: SHOWCASE_EASE,
        fill: "forwards",
      });
    }
  }

  overlay.addEventListener("click", (e) => {
    // Backdrop only — clicks on the card itself stay in the showcase.
    if (!e.target.closest(".dc-card")) closeShowcase();
  });
}

// One document-level key handler, however many cards exist.
if (typeof document !== "undefined") {
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !openCard) return;
    // The showcase is the frontmost modal, so Escape belongs to it and must
    // not also reach whatever is underneath. Without this, pressing Escape on
    // a card showcased from the pack-opening reveal closed the showcase AND
    // tore down the whole opening sequence behind it.
    e.stopImmediatePropagation();
    closeShowcase();
  });
}

/* ---------------------------------------------------------- dev thickness --
   A live dial for --card-thickness and --card-edge-reveal, so the value can be
   found by looking at it rather than by round-tripping numbers. Gated on the
   same /__assets.json check as the stale-art banner — only the no-cache dev
   server answers it, so this cannot reach production.

   TEMPORARY. Delete this block and the .dc-dial rules once the thickness is
   settled; the variables stay. */
const REF_PX = 750; // the card spec's reference width, what the numbers mean

let devServer = null;
function isDev() {
  devServer ??= fetch("/__assets.json", { cache: "no-store" })
    .then((r) => r.ok)
    .catch(() => false);
  return devServer;
}

const toCqw = (px) => `${((px / REF_PX) * 100).toFixed(4)}cqw`;

async function attachThicknessDial(overlay) {
  if (!(await isDev())) return;
  if (!overlay.isConnected) return;

  const root = document.documentElement;
  const panel = el("div", "dc-dial");
  panel.addEventListener("click", (e) => e.stopPropagation());

  const row = (label, varName, value, max) => {
    const wrap = el("label", "dc-dial__row");
    const name = el("span", "dc-dial__name", label);
    const out = el("span", "dc-dial__val", `${value}px`);
    const input = document.createElement("input");
    input.type = "range";
    input.min = "0";
    input.max = String(max);
    input.step = "0.5";
    input.value = String(value);
    input.addEventListener("input", () => {
      const px = Number(input.value);
      out.textContent = `${px}px`;
      root.style.setProperty(varName, toCqw(px));
    });
    wrap.append(name, input, out);
    return wrap;
  };

  panel.append(
    el("p", "dc-dial__title", "Card thickness · dev"),
    row("Thickness", "--card-thickness", 14, 40),
    row("Edge at rest", "--card-edge-reveal", 7, 30),
    el("p", "dc-dial__note", "Values are px at the 750px reference.")
  );
  overlay.append(panel);
}

/* With ?freeze= set, open the first card on the page by itself — the point is
   to land on a URL and be looking at a side profile, not to have to catch one.
   Dev only.

   THIS BLOCK LIVES DOWN HERE FOR A REASON. It calls isDev(), which reads the
   `let devServer` declared just above it. Sited higher up the file — where it
   reads better next to FREEZE — it ran during module evaluation and hit that
   binding in its temporal dead zone, throwing a ReferenceError that took the
   whole module down and left every page importing it blank. Function
   declarations hoist; `let` does not. */
if (typeof document !== "undefined" && FREEZE) {
  isDev().then((dev) => {
    if (!dev) return;
    let tries = 0;
    const grab = () => {
      const card = document.querySelector(".dc-card:not(.dc-card--static)");
      if (card) return openShowcase(card);
      // Generous: a cold profile fetching webfonts and twenty-one card images
      // can render the grid well past the few seconds this used to allow, and
      // then the freeze silently never fires.
      if (tries++ < 150) setTimeout(grab, 100);
    };
    grab();
  });
}

/**
 * Make a card clickable-to-showcase after the fact.
 *
 * createCard wires this itself unless `showcase: false`. It is exported
 * because a card can start as a control and become an ordinary card later —
 * the pack reveal seats each card as a click target that advances the
 * sequence, then hands it its own click back once it has landed in the grid.
 */
export function enableShowcase(card) {
  if (card.dataset.showcase === "on") return;
  card.dataset.showcase = "on";
  card.classList.remove("dc-card--static");
  card.tabIndex = 0;
  card.addEventListener("click", () => openShowcase(card));
  card.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openShowcase(card);
    }
  });
}

/* ------------------------------------------------- the corner edge walls --
   The four straight edge planes stop at the corner radius, which leaves the
   wall open across each corner arc. A flat plane cannot be the quarter
   cylinder that is really there, so each arc is approximated by CORNER_CHORDS
   flat chords.

   Placement is pure formula, so it is generated rather than written out: with
   the arc divided into equal steps, a chord starting at angle `a` around the
   corner's centre begins at centre + R(cos a, sin a), runs 2R·sin(step/2)
   long, and is aimed along the arc's tangent at its midpoint. Everything else
   about the wall — standing it up, centring it on the card's midplane — is
   one rule in css/card.css.

   CHORDS PER CORNER IS A VISUAL TRADEOFF, and this constant is the whole
   dial. The chords are inscribed, so the face's true arc overhangs them by
   R(1 − cos(45/n)), which shows as a hairline notch at the corner when the
   card is part-turned. Against 4 more elements per card per step:

     n=2  7.6% of R  ~1.98px at the 750px reference   visible at a zoom
     n=3  3.4% of R  ~0.89px                          sub-pixel in practice
     n=4  1.9% of R  ~0.50px                          invisible

   Inscribed and not circumscribed on purpose: inside the arc can only ever
   hide the wall, while outside it would poke past the rounded corner — the
   exact fault the full-length planes had. */
const CORNER_CHORDS = 3;

function buildCornerWalls() {
  const step = 90 / CORNER_CHORDS;
  const chord = (2 * Math.sin((step / 2) * (Math.PI / 180))).toFixed(6);
  const rad = (d) => d * (Math.PI / 180);
  const R = "var(--radius)";
  const near = R;
  const far = `(100% - ${R})`;
  // Each corner's centre, and the angle its arc starts at, in outline order.
  const corners = [
    { x: near, y: near, from: 180 }, // top-left
    { x: far,  y: near, from: 270 }, // top-right
    { x: far,  y: far,  from: 0 },   // bottom-right
    { x: near, y: far,  from: 90 },  // bottom-left
  ];

  const walls = [];
  for (const c of corners) {
    for (let i = 0; i < CORNER_CHORDS; i++) {
      const start = c.from + i * step;
      const mid = start + step / 2;
      const wall = el("div", "dc-card__side dc-card__corner");
      wall.style.left = `calc(${c.x} + ${R} * ${Math.cos(rad(start)).toFixed(6)})`;
      wall.style.top = `calc(${c.y} + ${R} * ${Math.sin(rad(start)).toFixed(6)})`;
      wall.style.setProperty("--chord", `calc(${R} * ${chord})`);
      // The tangent at the chord's midpoint is a quarter turn off the radius.
      wall.style.setProperty("--turn", `${(mid + 90).toFixed(4)}deg`);
      /* Carry the neighbouring plane's light round the corner rather than
         stepping at the join: the wall faces outward along `mid`, and the
         top and bottom planes sit at brightness 1.25 and 0.7. */
      const facing = Math.sin(rad(mid));
      const lit = 1 - (facing <= 0 ? 0.25 : 0.3) * facing;
      wall.style.filter = `brightness(${lit.toFixed(3)})`;
      walls.push(wall);
    }
  }
  return walls;
}

/**
 * Build one card: a species, printed as one individual of it.
 *
 * The roll is rendered as given — this does not generate or correct it. Use
 * rollFor() in roll.js to produce one, and validateRoll() to check it.
 *
 * @param {object} species  an entry from data/daglings.json (no stats on it)
 * @param {{level: number, atk: number, def: number}} roll  the individual
 * @param {object} [opts]
 * @param {"plain"|"blue"|"holo"|"red"|"gold"} [opts.finish]
 * @param {number} [opts.season]
 * @param {number} [opts.number]  collection number for the footer
 * @param {boolean} [opts.eager]  load first (hero): loading=eager, high priority
 * @param {string} [opts.sizes]   srcset sizes hint for grid cards
 * @returns {HTMLElement}
 */
export function createCard(species, roll, opts = {}) {
  const finishKey = resolveFinish(opts.finish ?? "plain");
  const finish = FINISHES[finishKey];
  const layout = finish.layout;
  const season = opts.season ?? 1;
  const number = String(opts.number ?? 0).padStart(3, "0");

  // Red and gold print the OPPOSITE type; blue prints its own.
  const shownType =
    finish.type === "opposite"
      ? OPPOSITE_TYPE[species.type] ?? species.type
      : species.type;

  const card = el("article", "dc-card");
  card.classList.add(`dc-card--${finishKey}`, `dc-card--${layout}`);
  if (finish.foil) card.classList.add(`dc-card--foil-${finish.foil}`);
  /* STILL: a card that cannot move, for a grid that holds fifty of them.
     It DROPS what it cannot show rather than pausing it — the travelling foil,
     the back face, and the sixteen planes of the stock's edge. See the three
     places below that read it, and the long note at the flip holder.

     The flag lives here rather than in the page's stylesheet because what a
     card is made of is the card component's to decide; a page reaching in to
     stop `.dc-foil__glare` would be the exact rule this file exists to hold
     (CLAUDE.md). */
  const still = opts.animate === false;
  if (still) card.classList.add("dc-card--still");
  const typeColor = TYPE_COLOR[shownType] ?? "#fff";
  card.style.setProperty("--frame", finish.frame);
  card.style.setProperty("--type-color", typeColor);
  /* The printed accent rule inside the border. Type colour on every finish
     except the two graded ones, which keep their own — a gold's identity is
     the gilding, and a purple's is the violet. */
  const RULE_OVERRIDE = { gold: "#f2c94c", purple: "#b06cf0" };
  card.style.setProperty("--rule-color", RULE_OVERRIDE[finishKey] ?? typeColor);
  card.setAttribute(
    "aria-label",
    `${species.name}, level ${roll.level} ${shownType} ${classLabel(species)}, ` +
      `${roll.atk} attack ${roll.def} defense, ${finish.label} finish`
  );

  // The flip holder carries the 3D. It is a real box, not two planes: front
  // and back are pushed half the stock's thickness apart along z, and two
  // side planes stand between them at the left and right edges. That is why
  // the card no longer vanishes at 90deg in the showcase — side-on, the side
  // plane is the face pointing at the camera.
  //
  // All four edges. Left and right were the only ones that mattered at a
  // hairline thickness; at a thickness you can actually see, the X wobble in
  // the spin shows the top and bottom too — and the corners between them.
  const flip = el("div", "dc-card__flip");
  const front = el("div", "dc-card__front");
  flip.append(front);

  /* A STILL CARD IS NOT BUILT WITH A BACK OR A SLAB.
     ================================================
     This used to append both unconditionally, and both are invisible on a card
     that cannot turn: the BACK only shows once something flips it, and the
     sixteen edge planes are the stock's thickness, which reads only when the
     card is tilted or spun. A grid card does neither — no tilt, no showcase,
     and the deck builder's View button builds its own card for the viewer.

     Measured on one deck-builder card: 113 nodes inside `.dc-card`, of which
     the back was 45 (34 of them the block field's `<i>`s) and the slab another
     16. Sixty-one nodes per card, drawing nothing, on the one screen that holds
     fifty of them — and each corner wall carries an inline `filter:
     brightness()`, which is a compositing layer of its own.

     THIS IS NOT THE "same card at every size" RULE BEING BROKEN. That rule is
     about the card's FACE: nothing on it hides or rearranges, at any width, in
     either layout, and none of that changes here. What is dropped is a second
     face nobody can turn to and the geometry of an edge nobody can see. A
     still card's front is identical, printed identically, at every size. */
  if (!still) {
    flip.append(
      buildBack(opts.backVariant),
      el("div", "dc-card__side dc-card__side--l"),
      el("div", "dc-card__side dc-card__side--r"),
      el("div", "dc-card__side dc-card__side--t"),
      el("div", "dc-card__side dc-card__side--b"),
      // The straight planes stop at the radius, so each corner arc needs its
      // own wall or the edge is open there. These keep .dc-card__side too, so
      // the cut-stock gradient has exactly one definition.
      ...buildCornerWalls()
    );
  }
  card.append(flip);

  // The printed border and the card face.
  //
  // The border follows the rounded die-cut edge; the face inside it is a
  // RECTANGLE, exactly as on a real card where the art window is square-cornered
  // inside a rounded outer edge. Rounding also made a border this thick easy:
  // an inset ring of a rounded rect just loses the inset from its radius,
  // where every inset CHAMFERED ring shrank the cut by 3.41x its own width —
  // a 21px ring would have eaten the whole 26px chamfer.
  // A rectangular face also means the accent rule can be a real CSS border
  // instead of another stacked layer.
  // trim = the light cut-edge hairline, stock = the card body, frame = the
  // face. The hairline is its own layer because clip-path discards borders,
  // so a 1px ring has to be a filled shape with a slightly smaller one on
  // top of it.
  //
  // slab = the thickness seen at rest. Real geometry cannot give you that:
  // a card lying square to the camera shows no edge at all, which is exactly
  // why cards rendered as two planes look painted on. So the resting
  // thickness is drawn — the same silhouette, offset a couple of pixels down
  // and right behind the face, so a sliver of layered stock shows along the
  // bottom and one side. It carries the shadows too, because the shadow
  // belongs to the slab's underside, not to the printed face.
  const slab = el("div", "dc-card__slab");
  const trim = el("div", "dc-card__trim");
  const stock = el("div", "dc-card__stock");
  const frame = el("div", "dc-card__frame");
  stock.append(frame);
  trim.append(stock);
  front.append(slab, trim);

  // Click (or Enter/Space) brings the card forward. Wired here so every page,
  // present and future, gets the showcase without opting in.
  //
  // opts.showcase === false turns it off, for cards that are themselves a
  // control — a selectable mini in a picker needs its click for selecting,
  // and two meanings on one click is a trap.
  if (opts.showcase !== false) {
    enableShowcase(card);
  } else {
    card.classList.add("dc-card--static");
  }

  const art = buildArt(species, finish, card, opts);

  if (layout === "windowed") {
    /* ---- Windowed: classic TCG anatomy, top to bottom -------------------
       name bar / art window / type line / text box with stat emblems /
       footer. The heights are derived in css/card.css; see the budget
       comment there before moving any of them. */
    const win = el("div", "dc-window");
    const winInner = el("div", "dc-window__inner");
    winInner.append(...art);
    /* The name chip and LV hex float OVER the art, exactly as they do on a
       full-art card — same .dc-top, same chip treatment. That is what makes
       the two layouts siblings: identical top, different bottom. */
    const top = el("header", "dc-top");
    top.append(buildName(species), buildLevel(roll));
    win.append(winInner, top);

    // The emblems overlap the text box's bottom edge, so the two share a
    // positioning context rather than being siblings in the column.
    const textzone = el("div", "dc-textzone");
    textzone.append(buildTextBox(species), buildEmblems(roll));

    const panel = el("div", "dc-panel");
    panel.append(
      buildTypeLine(species, finish, shownType),
      textzone,
      buildFooter(finish, season, number)
    );

    frame.append(win, panel, el("div", "dc-grain"));
    return card;
  }

  /* ---- Full art: art fills the face, UI floats over it as chips --------- */
  frame.append(...art);

  const grade = el("div", "dc-grade");
  grade.append(el("div", "dc-grade__color"), el("div", "dc-grade__soft"));

  /* The travelling foil: three elements, two of them blended. A still card
     gets none of them rather than a paused animation — `animation-play-state:
     paused` stops the motion and keeps the compositing, which on a phone is
     the half that costs. The finish still reads: the grade below it, the
     frame, the trim and the footer all stay, so a holo is still visibly a
     holo, it simply does not sweep. */
  const foil = still ? null : el("div", "dc-foil");
  foil?.append(el("div", "dc-foil__bands"), el("div", "dc-foil__glare"));

  const ui = el("div", "dc-ui");
  const top = el("header", "dc-top");
  top.append(buildName(species), buildLevel(roll));

  const bottom = el("div", "dc-bottom");
  bottom.append(
    buildPills(species, finish, shownType),
    buildText(species),
    buildStats(roll),
    buildFooter(finish, season, number)
  );

  ui.append(top, bottom);
  frame.append(grade, ...(foil ? [foil] : []), ui, el("div", "dc-grain"));

  return card;
}

/**
 * A card the holder has never seen: its shape, blacked out.
 *
 * For Daglabs, where a species is a silhouette until the wallet has held one.
 * It is the real art at `brightness(0)` — a true silhouette of the actual
 * creature, so the shape is a genuine clue — inside the real frame, at the
 * real collection number, holding the real place in the grid.
 *
 * Everything else is ABSENT, not hidden: no name, no type, no class, no
 * width band, no stats, no flavor. A catalogue whose undiscovered entries
 * carry their answers in the DOM is not a catalogue, it is a spoiler with a
 * stylesheet over it — the same reasoning as createCardBack().
 *
 * The number stays because the grid position is the one thing the reader is
 * meant to be able to count: 014 being dark is the information.
 *
 * @param {object} species   used ONLY to resolve the art file
 * @param {object} [opts]
 * @param {number} [opts.season]
 * @param {number} [opts.number]
 * @param {string} [opts.sizes]
 * @param {string} [opts.hint]  the tap/hover text
 * @returns {HTMLElement}
 */
export function createCardSilhouette(species, opts = {}) {
  const finish = FINISHES.plain; // windowed, blue art — the catalogue's default
  const season = opts.season ?? 1;
  const number = String(opts.number ?? 0).padStart(3, "0");
  const hint = opts.hint ?? "Still tangled in the chain.";

  const card = el("article", "dc-card dc-card--plain dc-card--windowed dc-card--silhouette dc-card--static");
  card.style.setProperty("--frame", finish.frame);
  // No type is known to the reader, so the accent rule is not a type colour.
  card.style.setProperty("--type-color", "rgba(238, 243, 251, 0.18)");
  card.style.setProperty("--rule-color", "rgba(238, 243, 251, 0.14)");
  card.setAttribute("aria-label", `Dagling ${number} — undiscovered. ${hint}`);
  card.title = hint;

  const flip = el("div", "dc-card__flip");
  const front = el("div", "dc-card__front");
  flip.append(
    front,
    buildBack(),
    el("div", "dc-card__side dc-card__side--l"),
    el("div", "dc-card__side dc-card__side--r"),
    el("div", "dc-card__side dc-card__side--t"),
    el("div", "dc-card__side dc-card__side--b"),
    ...buildCornerWalls()
  );
  card.append(flip);

  const slab = el("div", "dc-card__slab");
  const trim = el("div", "dc-card__trim");
  const stock = el("div", "dc-card__stock");
  const frame = el("div", "dc-card__frame");
  stock.append(frame);
  trim.append(stock);
  front.append(slab, trim);

  const win = el("div", "dc-window");
  const winInner = el("div", "dc-window__inner");
  winInner.append(...buildArt(species, finish, card, opts));
  win.append(winInner);

  // The panel keeps its shape — an empty type line and text box — so a dark
  // entry is the same object as a lit one rather than a different, shorter
  // card that makes the grid jump when it fills in.
  const panel = el("div", "dc-panel");
  panel.append(
    el("div", "dc-typeline dc-typeline--blank"),
    el("div", "dc-textzone dc-textzone--blank", hint),
    buildFooter(finish, season, number)
  );

  frame.append(win, panel, el("div", "dc-grain"));
  return card;
}

/**
 * Stop the foils painting for cards nobody is looking at.
 *
 * The foil band layer animates `background-position`, which is a paint by
 * nature — that is inherent to the locked recipe in SPEC §3 and not something
 * to "fix" by rewriting it as a transform. What can be done is not running it
 * off-screen: fifty holos in a grid would otherwise paint fifty foils every
 * frame while you scroll.
 *
 * The class it toggles (`.dc-card--offscreen`) is defined in css/card.css, so
 * the observer belongs to the component too rather than being re-typed on
 * every page that happens to show a grid.
 *
 * Purely additive: where IntersectionObserver is missing, every foil simply
 * runs as it did before, and the returned object is a no-op of the same shape.
 *
 * @param {number} [margin]  px of slack around the viewport, so a card is
 *                           already running by the time it scrolls in
 * @returns {{observe: (el: Element) => void, disconnect: () => void}}
 */
export function watchFoils(margin = 200) {
  if (typeof IntersectionObserver !== "function") {
    return { observe() {}, disconnect() {} };
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        e.target.classList.toggle("dc-card--offscreen", !e.isIntersecting);
      }
    },
    { rootMargin: `${margin}px 0px` }
  );
  return {
    observe: (el2) => io.observe(el2),
    disconnect: () => io.disconnect(),
  };
}

/**
 * A card showing only its back — no face behind it at all.
 *
 * For a card the viewer is not entitled to see: the opponent's face-down
 * Daglings in a battle, or a deck pile. Turning a real card round with
 * `dc-card--flipped` would leave its name, type and stats sitting in the DOM
 * one devtools inspection away, which is not a hidden card. This builds the
 * same stock — the trim, the four edge planes, the corner walls, the one
 * uniform back — around nothing.
 *
 * Never call this for a card the viewer owns: they are entitled to their own,
 * so those get a real card with `dc-card--flipped` and can be turned over.
 *
 * @param {object} [opts]
 * @param {string} [opts.label]  aria-label, when the context has a better one
 * @param {number} [opts.backVariant]  board slot index. Omit everywhere else —
 *   it is then a fresh random draw. NEVER pass anything derived from the card;
 *   see `pickBack`.
 * @returns {HTMLElement}
 */
export function createCardBack(opts = {}) {
  const card = el("article", "dc-card dc-card--back dc-card--flipped dc-card--static");
  // A back has no finish and so no frame colour of its own; take the plain
  // one, which is what the stock and the edge planes read from.
  card.style.setProperty("--frame", FINISHES.plain.frame);
  card.setAttribute("aria-label", opts.label ?? "Face-down card");

  const flip = el("div", "dc-card__flip");
  flip.append(
    buildBack(opts.backVariant),
    el("div", "dc-card__side dc-card__side--l"),
    el("div", "dc-card__side dc-card__side--r"),
    el("div", "dc-card__side dc-card__side--t"),
    el("div", "dc-card__side dc-card__side--b"),
    ...buildCornerWalls()
  );
  card.append(flip);
  return card;
}
