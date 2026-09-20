/**
 * DAGLINGS — reusable card component.
 * Renders one card per docs/DAGLINGS_CARD_SPEC.md (v1 — LOCKED).
 *
 * All cards are full art (§1); finishes differ by foil and frame treatment
 * only.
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
 */
export const FINISHES = {
  plain: {
    label: "Blue plain",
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

const ART_DIR = "assets/daglings";

/**
 * Resolve a species' art file for a finish variant.
 *
 * `art` is the blue variant's filename ("carapip_blue.png"); other variants
 * come from swapping the variant token, so only one filename is ever stored.
 * An object form ({ blue, red }) names each variant outright, and a bare stem
 * still works. Filenames are case-sensitive on a real web server even though
 * they are not on Windows — keep them lowercase.
 */
function artSrc(species, variant) {
  const art = species.art;

  if (art && typeof art === "object") {
    const named = art[variant];
    return named
      ? `${ART_DIR}/${named}`
      : `${ART_DIR}/${species.id}_${variant}.png`;
  }
  if (typeof art === "string" && art.includes(".")) {
    // A filename: swap _blue/_red for the variant we want.
    const swapped = art.replace(/_(?:blue|red)(\.\w+)$/i, `_${variant}$1`);
    return `${ART_DIR}/${swapped}`;
  }
  return `${ART_DIR}/${art ?? species.id}_${variant}.png`;
}

/** The species' allowed block-width range — not the individual's level. */
function bandLabel(band) {
  const { min, max } = band;
  return min === max
    ? `BLOCK WIDTH ${min}`
    : `BLOCK WIDTH ${min}–${max}`;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/** The art element plus its missing-art placeholder. */
function buildArt(species, finish, card, eager) {
  const img = el("img", "dc-card__art");
  img.alt = "";
  // Above-the-fold cards (the hero) load eagerly; the rest stay lazy.
  img.loading = eager ? "eager" : "lazy";
  if (eager) img.fetchPriority = "high";
  img.decoding = "async";

  // Gold and red want the red variant; fall back to blue so a species with no
  // red art yet still renders (gold keeps its grade either way).
  const primary = artSrc(species, finish.art);
  const fallback = artSrc(species, "blue");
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

/** Name chip + "Tangled Dagling" subtitle. */
function buildName(species) {
  const name = el("div", "dc-chip dc-name");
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
  const pills = el("div", "dc-pills");
  pills.append(el("span", "dc-type", shownType));
  if (finish.badge) pills.append(el("span", "dc-finish-badge", finish.badge));
  pills.append(el("span", "dc-band", bandLabel(species.band)));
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
 * @param {boolean} [opts.eager]  load the art eagerly (above-the-fold cards)
 * @returns {HTMLElement}
 */
export function createCard(species, roll, opts = {}) {
  const finishKey = resolveFinish(opts.finish ?? "plain");
  const finish = FINISHES[finishKey];
  const season = opts.season ?? 1;
  const number = String(opts.number ?? 0).padStart(3, "0");

  // Red and gold print the OPPOSITE type; blue prints its own.
  const shownType =
    finish.type === "opposite"
      ? OPPOSITE_TYPE[species.type] ?? species.type
      : species.type;

  const card = el("article", "dc-card");
  card.classList.add(`dc-card--${finishKey}`);
  if (finish.foil) card.classList.add(`dc-card--foil-${finish.foil}`);
  card.style.setProperty("--frame", finish.frame);
  card.style.setProperty("--frame-trim", finish.trim);
  card.style.setProperty("--type-color", TYPE_COLOR[shownType] ?? "#fff");
  card.setAttribute(
    "aria-label",
    `${species.name}, level ${roll.level} ${shownType} ${species.class}, ` +
      `${roll.atk} attack ${roll.def} defense, ${finish.label} finish`
  );

  // Outer trim ring + drop shadow, then the card face. Both are chamfered;
  // see card.css for why the trim cannot be a border or box-shadow.
  const trim = el("div", "dc-card__trim");
  const frame = el("div", "dc-card__frame");
  trim.append(frame);
  card.append(trim);

  // Art fills the face; UI floats over it as chips.
  frame.append(...buildArt(species, finish, card, Boolean(opts.eager)));

  const grade = el("div", "dc-grade");
  grade.append(el("div", "dc-grade__color"), el("div", "dc-grade__soft"));

  const foil = el("div", "dc-foil");
  foil.append(el("div", "dc-foil__bands"), el("div", "dc-foil__glare"));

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
  frame.append(grade, foil, ui);

  return card;
}
