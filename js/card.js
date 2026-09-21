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
const THUMB_WIDTH = 400;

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
  const thumb = `thumbs/${dir}${file.replace(/\.png$/i, ".webp")}`;
  return {
    full: `${ART_DIR}/${full}${version(full)}`,
    thumb: `${ART_DIR}/${thumb}${version(full)}`,
  };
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

/**
 * The card back. One uniform design for every card — it must never carry
 * species, finish or roll information, or it stops being a back.
 *
 * Drawn in CSS and inline SVG at the same 750x1050 proportions and 26px
 * chamfer as the face: a teal block held in a knot of angular chain links,
 * DAGLINGS beneath, over a near-black void with blocks gathering toward the
 * bottom the way the art style does.
 */
function buildBack() {
  const back = el("div", "dc-back");
  back.setAttribute("aria-hidden", "true");

  const trim = el("div", "dc-back__trim");
  const face = el("div", "dc-back__face");

  const blocks = el("div", "dc-back__blocks");
  // Fixed, hand-placed positions: a back is the same on every card, so these
  // must not be random or two cards would differ.
  // Kept below the wordmark so nothing crowds it, and gathering toward the
  // bottom edge the way the generated art does.
  const spots = [
    [10, 78, 5], [24, 90, 4], [41, 84, 6], [58, 93, 4.5], [74, 80, 5],
    [88, 89, 3.5], [17, 96, 4], [67, 87, 3.5], [33, 97, 4.5], [50, 76, 3.5],
    [81, 96, 4], [94, 82, 3.5], [3, 88, 3],
  ];
  for (const [x, y, s] of spots) {
    const b = el("i");
    b.style.cssText = `left:${x}%;top:${y}%;width:${s}cqw;height:${s}cqw`;
    blocks.append(b);
  }

  const emblem = buildEmblem("dc-back__emblem");

  const mark = el("div", "dc-back__mark");
  mark.append(emblem, el("p", "dc-back__word", "Daglings"));

  face.append(blocks, mark);
  trim.append(face);
  back.append(trim);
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
 * Grid cards get a srcset so the browser can take the ~400px WebP instead of
 * a ~2MB PNG; the hero opts out and always loads full resolution.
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
  // Both red and gold fall back; only red announces it (see FINISHES).
  const announce = redMissing && finish.announceRedMissing === true;
  if (redMissing) card.classList.add("dc-card--redmissing");

  const primary = artUrls(redMissing ? fallbackFile : file, square);
  const fallback = artUrls(fallbackFile, square);

  const img = el("img", "dc-card__art");
  img.alt = "";
  img.loading = eager ? "eager" : "lazy";
  if (eager) img.fetchPriority = "high";
  img.decoding = "async";

  const apply = (urls) => {
    img.src = urls.full;
    if (eager) {
      img.removeAttribute("srcset");
      img.removeAttribute("sizes");
    } else {
      img.srcset = `${urls.thumb} ${THUMB_WIDTH}w, ${urls.full} 1086w`;
      img.sizes = opts.sizes ?? "(max-width: 700px) 92vw, 420px";
    }
  };

  // Gold and red want the red variant; fall back to blue so a species with no
  // red art yet still renders (gold keeps its grade either way).
  let triedFallback = false;
  img.addEventListener("error", () => {
    if (!triedFallback && primary.full !== fallback.full) {
      triedFallback = true;
      apply(fallback);
    } else {
      card.classList.add("dc-card--noart");
    }
  });
  apply(primary);

  const missing = el("div", "dc-card__missing");
  missing.append(
    el("div", "dc-card__missing-mark"),
    el("p", "dc-card__missing-title", "Art not mined yet"),
    el("p", "dc-card__missing-file", primary.full.split("?")[0])
  );

  const parts = [img, missing];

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

/** Name chip + "Tangled Dagling" subtitle. `chip` is false on a solid panel. */
function buildName(species, chip) {
  const name = el("div", chip ? "dc-chip dc-name" : "dc-name dc-name--bare");
  name.append(
    el("h3", "dc-name__name", species.name),
    el("p", "dc-name__sub", "Tangled Dagling")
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

/** Type pill (+ finish badge) left, BLOCK WIDTH tag right. */
function buildPills(species, finish, shownType) {
  const { min, max } = species.band;
  const band = min === max ? `BLOCK WIDTH ${min}` : `BLOCK WIDTH ${min}–${max}`;
  const pills = el("div", "dc-pills");
  pills.append(el("span", "dc-type", shownType));
  if (finish.badge) pills.append(el("span", "dc-finish-badge", finish.badge));
  pills.append(el("span", "dc-band", band));
  return pills;
}

/** Ability, or flavor when the card is vanilla. */
function buildText(species) {
  const hasAbility = Boolean(species.ability);
  return el(
    "div",
    `dc-chip dc-text${hasAbility ? "" : " dc-text--flavor"}`,
    hasAbility ? species.ability : species.flavor
  );
}

/** ATK left, DEF right, biggest numbers on the card (§1). */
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

/** DAGLINGS · SEASON n · ### · finish | KASPA L1 */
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

function openShowcase(card) {
  if (openCard) return;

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
    if (flip) {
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
 * @param {boolean} [opts.eager]  full-resolution art, loaded eagerly (hero)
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
    `${species.name}, level ${roll.level} ${shownType} ${species.class}, ` +
      `${roll.atk} attack ${roll.def} defense, ${finish.label} finish`
  );

  // The flip holder carries the 3D. It is a real box, not two planes: front
  // and back are pushed half the stock's thickness apart along z, and two
  // side planes stand between them at the left and right edges. That is why
  // the card no longer vanishes at 90deg in the showcase — side-on, the side
  // plane is the face pointing at the camera.
  //
  // Only the left and right sides exist. A Y-spin can never expose the top or
  // bottom edge by more than the few degrees of X wobble, and two more planes
  // to cover a sliver nobody sees is not worth the layers.
  const flip = el("div", "dc-card__flip");
  const front = el("div", "dc-card__front");
  flip.append(
    front,
    buildBack(),
    el("div", "dc-card__side dc-card__side--l"),
    el("div", "dc-card__side dc-card__side--r")
  );
  card.append(flip);

  // The printed border and the card face.
  //
  // The border follows the chamfered cut edge; the face inside it is a
  // RECTANGLE, exactly as on a real card where the art window is square-cornered
  // inside a rounded or cut outer edge. That is also what makes a border this
  // thick possible at all: every inset chamfered ring shrinks the cut by 3.41x
  // its own width, so a 21px ring would consume the 26px chamfer completely.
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
    /* ---- Windowed: square art window, solid panel below ------------------ */
    const win = el("div", "dc-window");
    const winInner = el("div", "dc-window__inner");
    winInner.append(...art);
    win.append(winInner);

    const panel = el("div", "dc-panel");
    const namebar = el("div", "dc-namebar");
    namebar.append(buildName(species, false), buildLevel(roll));
    panel.append(
      namebar,
      buildPills(species, finish, shownType),
      buildText(species),
      buildStats(roll),
      buildFooter(finish, season, number)
    );

    frame.append(win, panel, el("div", "dc-grain"));
    return card;
  }

  /* ---- Full art: art fills the face, UI floats over it as chips --------- */
  frame.append(...art);

  const grade = el("div", "dc-grade");
  grade.append(el("div", "dc-grade__color"), el("div", "dc-grade__soft"));

  const foil = el("div", "dc-foil");
  foil.append(el("div", "dc-foil__bands"), el("div", "dc-foil__glare"));

  const ui = el("div", "dc-ui");
  const top = el("header", "dc-top");
  top.append(buildName(species, true), buildLevel(roll));

  const bottom = el("div", "dc-bottom");
  bottom.append(
    buildPills(species, finish, shownType),
    buildText(species),
    buildStats(roll),
    buildFooter(finish, season, number)
  );

  ui.append(top, bottom);
  frame.append(grade, foil, ui, el("div", "dc-grain"));

  return card;
}
