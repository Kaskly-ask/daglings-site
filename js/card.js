/**
 * DAGLINGS — reusable card component.
 * Renders one card per docs/DAGLINGS_CARD_SPEC.md (v1 — LOCKED).
 *
 * Two layouts (§1). Full art is exclusive to holo finishes; plain blue is
 * windowed. The layout is never passed in — it is resolved from the finish.
 *
 * Adding a creature takes a PNG and a JSON entry. Nothing here is per-species.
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

/** `<slug>_<variant>.png`, unless the entry names its files explicitly. */
function artSrc(dagling, variant) {
  return dagling.art?.[variant] ?? `${ART_DIR}/${dagling.slug}_${variant}.png`;
}

function bandLabel(band) {
  if (Array.isArray(band)) {
    const [lo, hi] = band;
    return lo === hi ? `BLOCK WIDTH ${lo}` : `BLOCK WIDTH ${lo}–${hi}`;
  }
  return `BLOCK WIDTH ${band}`;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/**
 * The art element plus its missing-art placeholder, as one fragment-ish pair.
 * Used by both layouts — full art drops it straight into the frame, windowed
 * drops it into the window.
 */
function buildArt(dagling, finish, card) {
  const img = el("img", "dc-card__art");
  img.alt = "";
  img.loading = "lazy";
  img.decoding = "async";

  // Gold and red want the red variant; fall back to blue so a species with no
  // red art yet still renders (gold keeps its grade either way).
  const primary = artSrc(dagling, finish.art);
  const fallback = artSrc(dagling, "blue");
  img.addEventListener("error", () => {
    if (img.getAttribute("src") === primary && primary !== fallback) {
      img.setAttribute("src", fallback);
    } else {
      card.classList.add("dc-card--noart");
    }
  });
  img.setAttribute("src", primary);

  const missing = el("div", "dc-card__missing");
  missing.append(
    el("div", "dc-card__missing-mark"),
    el("p", "dc-card__missing-title", "Art not mined yet"),
    el("p", "dc-card__missing-file", primary)
  );

  return [img, missing];
}

/** Name + "Tangled Dagling" subtitle. `chip` is false on the solid panel. */
function buildName(dagling, chip) {
  const name = el("div", chip ? "dc-chip dc-name" : "dc-name dc-name--bare");
  name.append(
    el("h3", "dc-name__name", dagling.name),
    el("p", "dc-name__sub", "Tangled Dagling")
  );
  return name;
}

/** LV hex-block badge. Level appears once — it IS the cost (§1). */
function buildLevel(dagling) {
  const lv = el("div", "dc-lv");
  const inner = el("div", "dc-lv__inner");
  inner.append(
    el("span", "dc-lv__label", "LV"),
    el("span", "dc-lv__num", String(dagling.level))
  );
  lv.append(inner);
  return lv;
}

/** Type pill (+ finish badge) left, BLOCK WIDTH tag right. */
function buildPills(dagling, finish, shownType) {
  const pills = el("div", "dc-pills");
  pills.append(el("span", "dc-type", shownType));
  if (finish.badge) pills.append(el("span", "dc-finish-badge", finish.badge));
  pills.append(el("span", "dc-band", bandLabel(dagling.band)));
  return pills;
}

/** Ability, or flavor when the card is vanilla. */
function buildText(dagling) {
  const hasAbility = Boolean(dagling.ability);
  return el(
    "div",
    `dc-chip dc-text${hasAbility ? "" : " dc-text--flavor"}`,
    hasAbility ? dagling.ability : dagling.flavor
  );
}

/** ATK left, DEF right, biggest numbers on the card (§1). */
function buildStats(dagling) {
  const stats = el("div", "dc-chip dc-stats");
  const atk = el("div", "dc-stat dc-stat--atk");
  atk.append(
    el("span", "dc-stat__label", "ATK"),
    el("span", "dc-stat__num", String(dagling.atk))
  );
  const def = el("div", "dc-stat dc-stat--def");
  def.append(
    el("span", "dc-stat__num", String(dagling.def)),
    el("span", "dc-stat__label", "DEF")
  );
  stats.append(atk, def);
  return stats;
}

/** DAGLINGS · SEASON n · ### · finish | KASPA L1 */
function buildFooter(dagling, finish, season) {
  const number = String(dagling.number ?? 0).padStart(3, "0");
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
 * Build one card.
 * @param {object} dagling  an entry from data/daglings.json
 * @param {object} [opts]
 * @param {"plain"|"blue"|"holo"|"red"|"gold"} [opts.finish]
 * @param {number} [opts.season]
 * @returns {HTMLElement}
 */
export function createCard(dagling, opts = {}) {
  const finishKey = resolveFinish(opts.finish ?? dagling.finish ?? "plain");
  const finish = FINISHES[finishKey];
  const layout = finish.layout;
  const season = opts.season ?? 1;

  // Red and gold print the OPPOSITE type; blue prints its own.
  const shownType =
    finish.type === "opposite"
      ? OPPOSITE_TYPE[dagling.type] ?? dagling.type
      : dagling.type;

  const card = el("article", "dc-card");
  card.classList.add(`dc-card--${finishKey}`, `dc-card--${layout}`);
  if (finish.foil) card.classList.add(`dc-card--foil-${finish.foil}`);
  card.style.setProperty("--frame", finish.frame);
  card.style.setProperty("--frame-trim", finish.trim);
  card.style.setProperty("--type-color", TYPE_COLOR[shownType] ?? "#fff");
  card.setAttribute(
    "aria-label",
    `${dagling.name}, level ${dagling.level} ${shownType} ${dagling.class}, ` +
      `${dagling.atk} attack ${dagling.def} defense, ${finish.label} finish`
  );

  // Outer trim ring + drop shadow, then the card face. Both are chamfered;
  // see card.css for why the trim cannot be a border or box-shadow.
  const trim = el("div", "dc-card__trim");
  const frame = el("div", "dc-card__frame");
  trim.append(frame);
  card.append(trim);

  const art = buildArt(dagling, finish, card);

  if (layout === "windowed") {
    /* ---- Windowed: art in a chamfered window, solid panel below ---------- */
    const win = el("div", "dc-window");
    const winInner = el("div", "dc-window__inner");
    // Art is contained (whole creature, no crop); the veil feathers the
    // letterbox into the backfill so the join is invisible.
    winInner.append(...art, el("div", "dc-window__veil"));
    win.append(winInner);

    const panel = el("div", "dc-panel");
    const namebar = el("div", "dc-namebar");
    namebar.append(buildName(dagling, false), buildLevel(dagling));
    panel.append(
      namebar,
      buildPills(dagling, finish, shownType),
      buildText(dagling),
      buildStats(dagling),
      buildFooter(dagling, finish, season)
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
  top.append(buildName(dagling, true), buildLevel(dagling));

  const bottom = el("div", "dc-bottom");
  bottom.append(
    buildPills(dagling, finish, shownType),
    buildText(dagling),
    buildStats(dagling),
    buildFooter(dagling, finish, season)
  );

  ui.append(top, bottom);
  frame.append(grade, foil, ui);

  return card;
}
