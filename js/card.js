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
    foil: "gold", // the rarest finish is the only one with its own foil
    footer: "GOLD",
    // Gold still PREFERS the red art (a gold is a gilded red), but the gold
    // grade flattens the difference between red and blue source art to
    // near-nothing, so a missing red is not worth announcing here.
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
  // A windowed card has no foil to identify it, so the outer ring carries the
  // type colour instead. Set here rather than in CSS because this property is
  // written inline, and an inline value beats any stylesheet rule.
  card.style.setProperty(
    "--frame-trim",
    layout === "windowed" ? typeColor : finish.trim
  );
  card.setAttribute(
    "aria-label",
    `${species.name}, level ${roll.level} ${shownType} ${species.class}, ` +
      `${roll.atk} attack ${roll.def} defense, ${finish.label} finish`
  );

  // Three stacked chamfered layers make the machined double border:
  // trim (type/finish colour) > edge (dark hairline) > frame (the card face).
  // Each is a separate element because clip-path discards borders — see
  // card.css for the geometry that keeps every ring an even width.
  const trim = el("div", "dc-card__trim");
  const edge = el("div", "dc-card__edge");
  const frame = el("div", "dc-card__frame");
  edge.append(frame);
  trim.append(edge);
  card.append(trim);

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

    frame.append(win, panel);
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
  frame.append(grade, foil, ui);

  return card;
}
