/**
 * DAGLINGS — the booster pack, closed.
 *
 * TWO BODIES, ONE COMPONENT.
 *
 * The pack body is an IMAGE SLOT. Hand-authored CSS took the material as far
 * as it goes — the silhouette, the emboss and the specular crests all read,
 * but every gradient is axis-aligned with a smooth mathematical falloff, and
 * the reference (docs/pack-reference.png) is irregular in a way that only a
 * real render produces. So the large pack loads a baked wrapper and the CSS
 * build stays underneath it as:
 *
 *   - the FALLBACK, if the asset is missing or fails to load, and
 *   - the SMALL-SIZE VARIANT, where the material subtleties do not read
 *     anyway and staying resolution-independent is worth more.
 *
 * Either way the same layers run OVER the body — the gloss hotspot, the tilt,
 * the art zone, the print and the tear guide — so nothing downstream has to
 * know which body it got. See PACK_IMAGE below for the asset contract.
 *
 * The CSS body's lighting model, bottom to top:
 *
 *   base     the metallic falloff, with hard specular crests down the
 *            pillowed edges — deep shadow to near-white in ~2% of the width
 *   tent     the card block pushing the film outward through the middle
 *   creases  vertical micro-creases
 *   crest    the moving half of the specular, shifted by --gx on tilt
 *   plate    three clipped rings: lit outer slope, dark inner slope, and the
 *            recessed face — an embossed frame pressed INTO the film
 *   crimps   corrugated ribs, a fold shadow and a specular run across them
 *
 * The art zone is generic: pass any portrait and it slots in, because future
 * seasons and pack variants will front different Daglings.
 */

import { buildEmblem } from "./card.js";
import { buildKaspaMark } from "./kaspa-mark.js";
/* The printed card count comes from the roll engine, not a literal here —
   two places both claiming to know how many cards are in a pack is how a
   wrapper ends up advertising a number the pack does not contain. */
import { PACK_SIZE } from "./roll.js";

/* ------------------------------------------------------------------ asset
   THE BAKED WRAPPER.

   2:3, transparent outside the silhouette — the alpha IS the pack's shape,
   because the drop-shadow is taken from it. The bay is left EMPTY: the art,
   the wordmark and the tear guide are live layers over the top, so one
   wrapper serves every season and every featured creature.

   WebP, not the PNG. The master is a 1400x2100 lossless PNG of a smooth
   metallic gradient, which is nearly 5MB — not a thing to put on a shop page.
   scripts/cut-pack.mjs writes both from the untouched render.

   Full spec, including where the bay sits, is in docs/PACK_ASSET.md. */
const PACK_IMAGE = "assets/pack/pack-body.webp";

const TEETH = 40;       /* serration teeth across one seal */
const TOOTH = 0.72;     /* serration depth, % of height */
const FACETS = 15;      /* corrugated ribs across the crimp band */
const CRIMP_H = 8;      /* crimp band height, % of height */

/* The seal is the WIDEST part of the pack, not the narrowest. Film is pulled
   flat and pressed between two bars, so it spreads; the body then creases
   sharply inward below the seal and bulges back out around the cards, never
   quite reaching the seal's width again. Pinched, then bulging — the profile
   every real sealed pouch has, and the thing that was missing while the seal
   and the body shared one width. */
const XS = 0.6;         /* the flared seal edge, % in from the box */
const XN = 7.4;         /* the neck below the seal — the narrowest point */
const BULGE = 4.9;      /* how far the pillow flares back out from the neck */
const NECK_T = 0.15;    /* how much of the half-height the crease takes */
const NECK_STEPS = 7;   /* samples through the crease */
const BULGE_STEPS = 16; /* samples down the pillow */

/* Where the wrapper tears: just BELOW the top crimp, on the film rather than
   on the seal itself. On the crimp the dashed rule fought the corrugation and
   was unreadable; a printed tear guide sits under the seal anyway, because
   that is where the film is single-thickness and will actually give.

   Stage 2 rips along this line, which is why it is a real element with a known
   position, and why the bake must NOT print one. */
export const TEAR_Y = 9.6;

/* Where the gloss hotspot sits with no pointer on the pack: the upper-left
   shoulder, catching the crimp the way the render's own key light does.
   Resting it dead centre — which is what 0.5/0.36 did — parks a bright
   highlight on the creature's face and washes the art out. */
const REST_LX = 0.2;
const REST_LY = 0.1;

function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}

/** Deterministic LCG. The outline wobbles, but it wobbles the same way every
 *  load — a pack whose teeth reshuffled on reload would read as noise. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Half-width of the pack at height y: flat and flared across the seal, a
 * sharp crease just below it, then the pillow bulging back out. Mirrored
 * about the middle, so one function describes the whole side.
 */
function sideInset(y) {
  const yy = y > 50 ? 100 - y : y;
  if (yy <= CRIMP_H) return XS;
  const t = (yy - CRIMP_H) / (50 - CRIMP_H);
  if (t <= NECK_T) {
    const u = t / NECK_T;
    // smoothstep: film creases, it does not turn a corner
    return XS + (XN - XS) * (u * u * (3 - 2 * u));
  }
  const u = (t - NECK_T) / (1 - NECK_T);
  return XN - BULGE * Math.sin((Math.PI / 2) * u) ** 0.8;
}

/** y samples down one side, dense through the crease where curvature is
 *  highest and sparse down the long straight-ish pillow. */
function sideSamples() {
  const half = 50 - CRIMP_H;
  const ys = [];
  for (let i = 1; i <= NECK_STEPS; i++) {
    ys.push(CRIMP_H + half * NECK_T * (i / NECK_STEPS));
  }
  for (let i = 1; i <= BULGE_STEPS; i++) {
    ys.push(CRIMP_H + half * (NECK_T + (1 - NECK_T) * (i / BULGE_STEPS)));
  }
  // mirror into the lower half, skipping the midpoint so it is not doubled
  for (let i = ys.length - 2; i >= 0; i--) ys.push(100 - ys[i]);
  return ys;
}

/** The whole closed-pack outline as one polygon, clockwise from top-left. */
function silhouette() {
  const r = rng(0x5eed);
  const depth = [];
  for (let i = 0; i <= TEETH; i++) depth.push(TOOTH * (0.55 + r() * 0.8));

  const pts = [];
  const span = 100 - 2 * XS;
  const toothX = (i) => XS + (i / TEETH) * span;
  const ys = sideSamples();

  // top seal, left to right — the zigzag belongs to the flared seal
  for (let i = 0; i <= TEETH; i++) {
    pts.push([toothX(i), i % 2 ? depth[i] : depth[i] * 0.1]);
  }
  // right side, down through the crease and the pillow
  pts.push([100 - XS, CRIMP_H]);
  for (const y of ys) pts.push([100 - sideInset(y), y]);
  pts.push([100 - XS, 100 - CRIMP_H]);
  // bottom seal, right to left
  for (let i = TEETH; i >= 0; i--) {
    const d = i % 2 ? depth[i] : depth[i] * 0.1;
    pts.push([toothX(i), 100 - d]);
  }
  // left side, back up
  pts.push([XS, 100 - CRIMP_H]);
  for (let i = ys.length - 1; i >= 0; i--) pts.push([sideInset(ys[i]), ys[i]]);
  pts.push([XS, CRIMP_H]);

  return `polygon(${pts.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(", ")})`;
}

/**
 * The embossed frame plate.
 *
 * THE RENDER IS THE TRUTH. These numbers were measured off the baked wrapper
 * (`node scripts/cut-pack.mjs --measure` prints them), not chosen: the bay's
 * inner face sits at x 23.14–76.86% and y 18.42–74.54% of the pack, so the CSS
 * build puts its plate in the same place. That is what lets one set of
 * overlay positions land correctly on either body.
 *
 * Earlier this was a chamfered shape with a step where a narrow upper bay
 * widened into a lower one, copied from the reference image. The render has a
 * single rounded bay and no step, so the step is gone.
 *
 * `ix` is a parallel offset inward, in percent of the pack's WIDTH. A true
 * parallel offset leaves edge directions alone, so the chamfer length is
 * constant and only the straight runs move — which is why this is generated
 * per ring rather than scaled.
 */
function platePoints(ix) {
  const iy = ix * (2 / 3); // pack width ÷ height — % resolve on different axes
  /* Set so the innermost ring lands on the render's measured bay:
     x 23.14–76.86%, y 18.42–74.54%. */
  const L = 20.1 + ix;
  const R = 79.9 - ix;
  const T = 16.4 + iy;
  const B = 76.5 - iy;
  const CH = 3.6;          // the render's bay is chamfered, like the site UI
  const CHY = CH * (2 / 3);

  return [
    [L + CH, T], [R - CH, T], [R, T + CHY], [R, B - CHY],
    [R - CH, B], [L + CH, B], [L, B - CHY], [L, T + CHY],
  ];
}

function platePolygon(ix) {
  return `polygon(${platePoints(ix)
    .map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`)
    .join(", ")})`;
}

/**
 * Mask for the pointer-tracked gloss hotspot: full strength on the foil,
 * heavily damped over the bay.
 *
 * Gloss film throws a tight, bright highlight; recessed print under it does
 * not, so a hotspot crossing the bay should dim rather than sit on the
 * creature and wash it out. Built from the same plate geometry as everything
 * else, so it follows the bay if the bay ever moves.
 *
 * The rect and the bay are ONE evenodd path, which punches the bay out as a
 * hole; a second polygon paints it back at 16%. That gives alpha 1 outside and
 * 0.16 inside with plain alpha masking — drawing a translucent shape on top of
 * an opaque rect would just composite back to 1.
 */
function glossMask() {
  const pts = platePoints(0);
  const bay = pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const d =
    "M0,0H100V100H0Z M" + pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join("L") + "Z";
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" ' +
    'preserveAspectRatio="none">' +
    `<path d="${d}" fill="#fff" fill-rule="evenodd"/>` +
    `<polygon points="${bay}" fill="#fff" fill-opacity="0.16"/>` +
    "</svg>";
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/**
 * One crimp band. Each rib is its own element with its own crest position and
 * brightness, and the gradient across a rib is ASYMMETRIC — lit face, hot
 * crest, then a near-black shadowed face right beside it. A symmetric rib
 * (dark, bright, dark) tiles into a repeating texture stamp, which is what
 * made earlier seals read flat however many of them there were.
 */
function buildCrimp(which) {
  const band = el("div", `pack__crimp pack__crimp--${which}`);
  const r = rng(which === "top" ? 0xc0ffee : 0xba5eba11);
  const step = 100 / FACETS;
  for (let i = 0; i < FACETS; i++) {
    const rib = el("i", "pack__rib");
    rib.style.left = `${(i * step).toFixed(3)}%`;
    rib.style.width = `${step.toFixed(3)}%`;
    // Ribs are pressed by rollers, not printed: vary the crest position and
    // brightness a little or the band reads as a barcode.
    rib.style.setProperty("--crest", `${(44 + r() * 14).toFixed(1)}%`);
    rib.style.setProperty("--hot", (0.5 + r() * 0.45).toFixed(2));
    band.append(rib);
  }
  // A specular sweep ACROSS the ribs, so individual teeth catch hotspots
  // instead of the whole band brightening together. Tracks the pointer.
  band.append(el("i", "pack__crimp-run"));
  // The crimp bar's own horizontal compression lines.
  band.append(el("i", "pack__crimp-ridges"));
  // The crease where the seal meets the pillow — the darkest line on the
  // pack, because the film folds through nearly 180 degrees there.
  band.append(el("i", "pack__fold"));
  return band;
}

/**
 * The tear guide. Printed ink on the wrapper, not UI: a fine dashed rule with
 * a small scissors sitting on its left end, the way every snack and booster
 * wrapper carries one.
 *
 * STAGE 2 RIPS HERE. The tear animation takes everything above this line as
 * the strip that comes away, so the line is a real element with a known
 * position rather than a painted-in detail — and it stays a live layer on the
 * baked wrapper for the same reason.
 */
function buildTear() {
  const tear = el("div", "pack__tear");
  tear.style.top = `${TEAR_Y}%`;

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "pack__scissors");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML =
    '<g fill="none" stroke="currentColor" stroke-width="1.9" ' +
    'stroke-linecap="round"><circle cx="6.2" cy="18.2" r="2.7"/>' +
    '<circle cx="17.8" cy="18.2" r="2.7"/>' +
    '<path d="M8.1 16.3 18.4 3.9"/><path d="M15.9 16.3 5.6 3.9"/></g>';

  tear.append(svg, el("i", "pack__tear-line"));
  return tear;
}

/**
 * Tilt drives the rotation AND the specular set. Highlights that slide across
 * the surface are the whole reason gloss reads as gloss — and they run over
 * the baked body exactly as they do over the CSS one.
 */
function addTilt(pack, max = 8) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let raf = 0;
  let rx = 0;
  let ry = 0;
  let lx = REST_LX;
  let ly = REST_LY;
  const apply = () => {
    raf = 0;
    pack.style.setProperty("--tilt-x", `${rx.toFixed(2)}deg`);
    pack.style.setProperty("--tilt-y", `${ry.toFixed(2)}deg`);
    pack.style.setProperty("--lx", lx.toFixed(3));
    pack.style.setProperty("--ly", ly.toFixed(3));
    // The edge crests shift the opposite way to the surface normal, which is
    // what makes the pouch look round rather than painted.
    pack.style.setProperty("--gx", ((0.5 - lx) * 5).toFixed(2));
  };
  const queue = () => {
    if (!raf) raf = requestAnimationFrame(apply);
  };
  pack.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const r = pack.getBoundingClientRect();
    const u = (e.clientX - r.left) / r.width;
    const v = (e.clientY - r.top) / r.height;
    ry = (u - 0.5) * max * 2;
    rx = -(v - 0.5) * max * 2;
    lx = u;
    ly = v;
    pack.classList.add("is-tilting");
    queue();
  });
  pack.addEventListener("pointerleave", () => {
    rx = 0;
    ry = 0;
    lx = REST_LX;
    ly = REST_LY;
    pack.classList.remove("is-tilting");
    queue();
  });
}

/** The hand-authored foil, used as the small variant and as the fallback. */
function buildFoil() {
  const frag = document.createDocumentFragment();
  frag.append(
    el("div", "pack__tent"),    // the card block tenting the film outward
    el("div", "pack__creases"), // vertical micro-creases in the foil
    el("div", "pack__crest")    // the two hard specular crests, moving
  );
  // The embossed frame plate: three clipped rings — lit outer slope, dark
  // inner slope, recessed face. clip-path discards borders and box-shadows,
  // so a ridge has to be built from filled shapes stacked on one another,
  // the same trick the card trim uses for its cut edge.
  const rim = el("div", "pack__plate-rim");
  rim.style.clipPath = platePolygon(0);
  const groove = el("div", "pack__plate-groove");
  groove.style.clipPath = platePolygon(1.6);
  const face = el("div", "pack__plate-face");
  face.style.clipPath = platePolygon(3.0);
  frag.append(rim, groove, face);
  return frag;
}

/**
 * The footer line on the wrapper's black lower zone:
 *
 *     10 CARDS · SEASON 1 · [mark] KASPA L1
 *
 * THE HOUSE EMBLEM DOES NOT MOVE. buildEmblem() stays where it is, inside the
 * bay under the wordmark — that is the game's own mark and it is what the pack
 * is branded with. The Kaspa mark states something different, which is which
 * chain the cards live on, so it belongs on the footer line beside the words
 * rather than anywhere near the emblem. Two marks in one lockup would read as
 * a co-brand, which "Built on Kaspa" is specifically not (CLAUDE.md).
 *
 * IT IS A THIRD ITEM ON THE EXISTING LINE, not a line of its own. The black
 * lower zone is one band deep (docs/PACK_ASSET.md, "Live layers"), so a second
 * row would either crowd the count or fall off the zone onto the film.
 *
 * The mark supplies no word of its own, so this placement supplies "Kaspa L1" —
 * the same words the card footer prints, and for the same reason. Sentence case
 * here because css/pack.css uppercases the whole line, which is how the count
 * and the season have always been written.
 */
function buildMeta(count, season) {
  const meta = el("p", "pack__meta");
  /* The separator is an ordinary "· " like the other two, so the mark sits the
     same distance off the dot as every other item on the line. Its own clear
     space — the gap between mark and word — is `.kaspamark`'s, in em, and so
     holds at every size the pack is drawn. */
  meta.append(
    `${count} cards · Season ${season} · `,
    buildKaspaMark("kaspamark--cap pack__l1", "Kaspa L1")
  );
  return meta;
}

/**
 * Fill a pack body. Everything above the body layer is identical in both
 * modes, which is the point — no page, and nothing in stage 2, needs to know
 * which body it is looking at.
 */
function fillBody(body, { art, count, season, baked, onImageError }) {
  /* Where the printed and glazing layers go.
     In the CSS build the body's clip-path contains them. The baked body has
     no clip-path — the image's alpha is the silhouette — so they need their
     own boundary or the gloss hotspot renders as a rectangle
     spilling past the pack.
     They cannot simply be masked ON THE BODY: filters are applied before
     masks, so the drop-shadow would be computed from the unmasked rectangles
     and then masked away entirely. Hence a masked wrapper inside the body —
     the shadow then sees the image's alpha plus the clipped overlay, which is
     exactly the silhouette. */
  let host = body;

  if (baked) {
    body.classList.add("pack__body--baked");
    body.style.clipPath = "";
    const img = el("img", "pack__image");
    img.src = PACK_IMAGE;
    img.alt = "";
    img.decoding = "async";
    // No asset yet, or a bad one: drop straight back to the CSS build rather
    // than showing an empty pack. One listener, fires once.
    img.addEventListener("error", onImageError, { once: true });
    body.append(img);

    host = el("div", "pack__overlay");
    const mask = `url("${PACK_IMAGE}")`;
    host.style.webkitMaskImage = mask;
    host.style.maskImage = mask;
    body.append(host);
  } else {
    body.classList.remove("pack__body--baked");
    body.style.clipPath = silhouette();
    body.append(buildFoil());
  }

  // --- the featured creature, printed inside the plate --------------------
  // Vignetted into the wrapper rather than pasted: the art is masked so it
  // fades to nothing at its edges, the way booster art printed on foil does.
  if (art) {
    const zone = el("div", "pack__art");
    const img = el("img", "pack__art-img");
    img.src = art;
    img.alt = "";
    img.decoding = "async";
    zone.append(img, el("div", "pack__art-rim"));
    host.append(zone);
  }

  // The wordmark and the brand mark live INSIDE the bay, under the art. The
  // card count does not: this wrapper has a black lower zone beneath the bay
  // and that is where a real pack prints its count, so it is a separate layer
  // rather than the last row of the print stack.
  const print = el("div", "pack__print");
  print.append(el("p", "pack__word", "Daglings"), buildEmblem("pack__emblem"));
  host.append(print);
  host.append(buildMeta(count, season));

  // Printed on the wrapper, so it sits under the glazing with everything else
  // that is printed.
  host.append(buildTear());

  // --- glazing, over everything printed -----------------------------------
  // ONE light, not three. The drifting foil sheen and the travelling glare
  // both came out before the bake, when the CSS body needed help reading as
  // film; against the render's own highlights they were noise on top of
  // lighting that already works. What is left is the pointer-tracked hotspot,
  // which the render cannot do because it is a still image.
  //
  // Print sits under the film, so the hotspot crosses the wordmark too.
  const gloss = el("div", "pack__gloss");
  const mask = glossMask();
  gloss.style.webkitMaskImage = mask;
  gloss.style.maskImage = mask;
  host.append(gloss);

  // Seals last: they are the nearest thing to the viewer. The baked wrapper
  // prints its own, so these are part of the CSS body only.
  if (!baked) body.append(buildCrimp("top"), buildCrimp("bottom"));
}

/**
 * @param {object} [opts]
 * @param {string} [opts.art]    portrait URL for the featured creature
 * @param {string} [opts.name]   who is on the front, for the label
 * @param {number} [opts.count]  cards in the pack (defaults to PACK_SIZE)
 * @param {number} [opts.season]
 * @param {boolean} [opts.tilt]  pointer tilt (default true)
 * @param {boolean} [opts.baked] load the rendered wrapper (default true).
 *   Pass false for small packs — inventory rows, shop thumbnails — where the
 *   material subtleties do not read and staying resolution-independent is
 *   worth more than the render.
 * @returns {HTMLElement}
 */
export function createPack({
  art = null,
  name = null,
  count = PACK_SIZE,
  season = 1,
  tilt = true,
  baked = true,
} = {}) {
  const pack = el("div", "pack");
  pack.setAttribute("role", "img");
  pack.setAttribute(
    "aria-label",
    `Sealed Daglings booster pack${name ? `, featuring ${name}` : ""}, ${count} cards, season ${season}`
  );

  const body = el("div", "pack__body");
  const opts = { art, count, season };
  const onImageError = () => {
    body.replaceChildren();
    fillBody(body, { ...opts, baked: false });
  };
  fillBody(body, { ...opts, baked, onImageError });

  pack.append(body);
  if (tilt) addTilt(pack);
  return pack;
}
