/**
 * DAGLINGS — reusable card component.
 * Renders one full-art card per docs/DAGLINGS_CARD_SPEC.md (v1 — LOCKED).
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
 * Build one card.
 * @param {object} dagling  an entry from data/daglings.json
 * @param {object} [opts]
 * @param {"plain"|"holo"|"red"|"gold"} [opts.finish]
 * @param {number} [opts.season]
 * @returns {HTMLElement}
 */
export function createCard(dagling, opts = {}) {
  const finishKey = opts.finish ?? dagling.finish ?? "plain";
  const finish = FINISHES[finishKey] ?? FINISHES.plain;
  const season = opts.season ?? 1;

  // Red and gold print the OPPOSITE type; blue prints its own.
  const shownType =
    finish.type === "opposite"
      ? OPPOSITE_TYPE[dagling.type] ?? dagling.type
      : dagling.type;

  const card = el("article", "dc-card");
  card.classList.add(`dc-card--${finishKey}`);
  if (finish.foil) card.classList.add(`dc-card--foil-${finish.foil}`);
  card.style.setProperty("--frame", finish.frame);
  card.style.setProperty("--frame-trim", finish.trim);
  card.style.setProperty("--type-color", TYPE_COLOR[shownType] ?? "#fff");
  card.setAttribute(
    "aria-label",
    `${dagling.name}, level ${dagling.level} ${shownType} ${dagling.class}, ` +
      `${dagling.atk} attack ${dagling.def} defense, ${finish.label} finish`
  );

  /* --- art ------------------------------------------------------------- */
  const img = el("img", "dc-card__art");
  img.alt = "";
  img.loading = "lazy";
  img.decoding = "async";
  // Gold and red want the red variant; fall back to blue so a species with no
  // red art yet still renders (gold keeps its grade either way).
  const primary = artSrc(dagling, finish.art);
  const fallback = artSrc(dagling, "blue");
  img.addEventListener("error", function onError() {
    if (img.src.endsWith(primary) && primary !== fallback) {
      img.src = fallback;
    } else {
      card.classList.add("dc-card--noart");
    }
  });
  img.src = primary;
  card.append(img);

  const missing = el("div", "dc-card__missing");
  missing.append(
    el("div", "dc-card__missing-mark"),
    el("p", "dc-card__missing-title", "Art not mined yet"),
    el("p", "dc-card__missing-file", primary)
  );
  card.append(missing);

  /* --- gold grade (§2) -------------------------------------------------- */
  const grade = el("div", "dc-grade");
  grade.append(el("div", "dc-grade__color"), el("div", "dc-grade__soft"));
  card.append(grade);

  /* --- foil (§3) -------------------------------------------------------- */
  const foil = el("div", "dc-foil");
  foil.append(el("div", "dc-foil__bands"), el("div", "dc-foil__glare"));
  card.append(foil);

  /* --- UI chips --------------------------------------------------------- */
  const ui = el("div", "dc-ui");

  // Top bar: name chip left, LV hex badge right.
  const top = el("header", "dc-top");
  const nameChip = el("div", "dc-chip dc-name");
  nameChip.append(
    el("h3", "dc-name__name", dagling.name),
    el("p", "dc-name__sub", "Tangled Dagling")
  );
  const lv = el("div", "dc-lv");
  const lvInner = el("div", "dc-lv__inner");
  lvInner.append(
    el("span", "dc-lv__label", "LV"),
    el("span", "dc-lv__num", String(dagling.level))
  );
  lv.append(lvInner);
  top.append(nameChip, lv);

  // Bottom stack: pills -> text box -> stat bar -> footer.
  const bottom = el("div", "dc-bottom");

  const pills = el("div", "dc-pills");
  pills.append(el("span", "dc-type", shownType));
  if (finish.badge) pills.append(el("span", "dc-finish-badge", finish.badge));
  pills.append(el("span", "dc-band", bandLabel(dagling.band)));

  const hasAbility = Boolean(dagling.ability);
  const text = el(
    "div",
    `dc-chip dc-text${hasAbility ? "" : " dc-text--flavor"}`,
    hasAbility ? dagling.ability : dagling.flavor
  );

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

  bottom.append(pills, text, stats, footer);
  ui.append(top, bottom);
  card.append(ui);

  return card;
}
