/**
 * DAGLINGS — roster page.
 *
 * Every species, in whichever finish is selected. Blue is windowed; holo, red
 * and gold are full art with their foils.
 *
 * Filters show the WHOLE world, not just what has surfaced: all five types and
 * all twelve classes are always listed, with the empty ones dimmed. The roster
 * should read as a world with room to grow, not as a complete set.
 */

import { createCard, FINISHES, resolveFinish, setArtManifest } from "./card.js";
import { rollFor } from "./roll.js";
import { loadRoster } from "./data.js";
import { mountChrome } from "./chrome.js";

/** The battle axis — fixed at five (DAGLINGS_TYPES_AND_CLASSES.md). */
export const TYPES = ["Heat", "Root", "Ground", "Surge", "Coolant"];

/**
 * The body axis — fixed at twelve. Avian was folded into Beast and Cyborg was
 * retired; tangle-tech is the franchise theme, not a class.
 * Source: docs/DAGLINGS_TYPES_AND_CLASSES.md.
 */
export const CLASSES = [
  "Beast",
  "Mythic",
  "Aquatic",
  "Insect",
  "Flora",
  "Dinosaur",
  "Humanoid",
  "Ooze",
  "Undead",
  "Tech",
  "Construct",
  "Corrupt",
];

const TYPE_COLOR = {
  Heat: "var(--t-heat)",
  Root: "var(--t-root)",
  Ground: "var(--t-ground)",
  Surge: "var(--t-surge)",
  Coolant: "var(--t-coolant)",
};

const FINISH_ORDER = ["plain", "holo", "red", "gold", "purple"];
const FINISH_NOTE = {
  plain:
    "Consensus, and the only windowed layout — full art is exclusive to holo finishes.",
  holo: "The same canonical block, surfaced with a foil on it. Roughly one in twenty.",
  red: "The chain ran red the block it was mined. Every red is holo, and prints the type its species normally beats.",
  gold: "The rarest state of a red: level 10 to 15 with a true extreme roll. No unique art — a red under a gold grade.",
  purple:
    "The apex: a red at level 16 exactly with a true extreme roll — purple instead of gold. No species band reaches 16 yet, so purple is unpullable until the first Titan-band species ships.",
};

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const grid = document.getElementById("roster-grid");
const empty = document.getElementById("roster-empty");
const countEl = document.getElementById("roster-count");
const typeRow = document.getElementById("type-filters");
const classRow = document.getElementById("class-filters");
const tabRow = document.getElementById("finish-tabs");
const noteEl = document.getElementById("finish-note");

let roster = [];
let season = 1;
let finish = "plain";
let typeFilter = null;
let classFilter = null;

mountChrome("roster");

/* ------------------------------------------------------------------- tilt */
function addTilt(scene, max = 8) {
  if (reduced) return;
  const target = scene.querySelector("[data-tilt]") ?? scene;
  let raf = 0;
  let rx = 0;
  let ry = 0;
  const apply = () => {
    raf = 0;
    target.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
    target.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
  };
  const queue = () => {
    if (!raf) raf = requestAnimationFrame(apply);
  };
  scene.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const r = scene.getBoundingClientRect();
    ry = ((e.clientX - r.left) / r.width - 0.5) * max * 2;
    rx = -((e.clientY - r.top) / r.height - 0.5) * max * 2;
    queue();
  });
  scene.addEventListener("pointerleave", () => {
    rx = 0;
    ry = 0;
    queue();
  });
}

function tilted(cardEl) {
  const scene = document.createElement("div");
  scene.className = "tilt-scene";
  const inner = document.createElement("div");
  inner.className = "tilt";
  inner.setAttribute("data-tilt", "");
  inner.append(cardEl);
  scene.append(inner);
  addTilt(scene);
  return scene;
}

/* ------------------------------------------------------------------ tabs */
function buildTabs() {
  for (const key of FINISH_ORDER) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tab cut";
    b.textContent = FINISHES[key].label;
    b.dataset.finish = key;
    b.setAttribute("role", "tab");
    b.addEventListener("click", () => setFinish(key));
    tabRow.append(b);
  }
}

function syncTabs() {
  for (const b of tabRow.querySelectorAll(".tab")) {
    const on = b.dataset.finish === finish;
    b.setAttribute("aria-selected", String(on));
    b.classList.toggle("is-current", on);
  }
  noteEl.textContent = FINISH_NOTE[finish] ?? "";
}

function setFinish(key) {
  finish = resolveFinish(key);
  syncTabs();
  render();
  // Deep-linkable, and survives a reload, without adding a history entry per click.
  const url = new URL(location.href);
  url.searchParams.set("finish", finish);
  history.replaceState(null, "", url);
}

/* --------------------------------------------------------------- filters */
function makePill(label, value, color, present) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "pill cut";
  b.textContent = label;
  b.dataset.value = value;
  b.setAttribute("aria-pressed", "false");
  if (color) b.style.setProperty("--pill", color);
  if (!present) {
    // Shown, not hidden: the world is bigger than what has surfaced.
    b.disabled = true;
    b.classList.add("is-empty");
    b.title = `No ${label} Daglings have surfaced yet`;
  }
  return b;
}

function buildFilters() {
  const haveTypes = new Set(roster.map((s) => s.type));
  const haveClasses = new Set(roster.map((s) => s.class));

  for (const t of TYPES) {
    typeRow.append(makePill(t, t, TYPE_COLOR[t], haveTypes.has(t)));
  }
  for (const c of CLASSES) {
    classRow.append(makePill(c, c, null, haveClasses.has(c)));
  }

  wireGroup(typeRow, (v) => (typeFilter = v));
  wireGroup(classRow, (v) => (classFilter = v));
}

function wireGroup(row, onPick) {
  row.addEventListener("click", (e) => {
    const btn = e.target.closest(".pill");
    if (!btn || btn.disabled) return;
    const isOn = btn.getAttribute("aria-pressed") === "true";
    for (const p of row.querySelectorAll(".pill")) {
      p.setAttribute("aria-pressed", "false");
    }
    btn.setAttribute("aria-pressed", String(!isOn));
    onPick(isOn ? null : btn.dataset.value);
    render();
  });
}

/* --------------------------------------------------------- offscreen foils
   21 holos on screen at once means 21 foil band layers painting every frame.
   The band animation is a paint by nature (the locked recipe animates
   background-position), so the win is not running it for cards that are not
   in view. Purely additive: if IntersectionObserver is missing, every foil
   simply runs as before. */
const foilWatcher =
  typeof IntersectionObserver === "function"
    ? new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            e.target.classList.toggle("dc-card--offscreen", !e.isIntersecting);
          }
        },
        { rootMargin: "200px 0px" }
      )
    : null;

/* ---------------------------------------------------------------- render */
function render() {
  const shown = roster.filter(
    (s) =>
      (typeFilter === null || s.type === typeFilter) &&
      (classFilter === null || s.class === classFilter)
  );
  foilWatcher?.disconnect();
  grid.replaceChildren();
  for (const species of shown) {
    const card = createCard(species, rollFor(species), {
      finish,
      season,
      number: roster.indexOf(species) + 1,
    });
    grid.append(tilted(card));
    foilWatcher?.observe(card);
  }
  empty.hidden = shown.length > 0;
}

/* ------------------------------------------------------------- bootstrap */
try {
  ({ species: roster, season } = await loadRoster());
} catch (err) {
  countEl.textContent = `Could not read the roster — ${err.message}`;
  setArtManifest({});
}

if (roster.length) {
  const wanted = new URLSearchParams(location.search).get("finish");
  finish = wanted == null ? "plain" : resolveFinish(wanted);

  countEl.textContent =
    `${roster.length} surfaced so far. The population is finite but unknown — ` +
    `more surface as the chain keeps running.`;

  buildTabs();
  buildFilters();
  syncTabs();
  render();
}
