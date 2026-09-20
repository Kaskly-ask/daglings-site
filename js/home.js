/**
 * DAGLINGS — front page.
 * Every card on this page is the live component from card.js, never an image.
 */

import { createCard, FINISHES } from "./card.js";
import { rollFor } from "./roll.js";

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const TYPES = ["Heat", "Root", "Ground", "Surge", "Coolant"];
const TYPE_COLOR = {
  Heat: "var(--t-heat)",
  Root: "var(--t-root)",
  Ground: "var(--t-ground)",
  Surge: "var(--t-surge)",
  Coolant: "var(--t-coolant)",
};

const rand = (lo, hi) => lo + Math.random() * (hi - lo);

/* ---------------------------------------------------------------- squares
   Sparse, drifting, denser toward the bottom — the art style's scattered
   floor of blocks. Elements are generated here; the drift itself is CSS. */
function sowSquares(host, count) {
  if (!host) return;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const s = document.createElement("div");
    s.className = "square";
    // Math.pow(r, 0.55) biases toward 1, i.e. toward the bottom of the frame.
    const y = Math.pow(Math.random(), 0.55) * 100;
    s.style.setProperty("--x", `${rand(0, 100).toFixed(2)}%`);
    s.style.setProperty("--y", `${y.toFixed(2)}%`);
    s.style.setProperty("--s", `${rand(5, 18).toFixed(1)}px`);
    s.style.setProperty("--a", rand(0.35, 0.85).toFixed(2));
    s.style.setProperty("--dx", `${rand(-26, 26).toFixed(1)}px`);
    s.style.setProperty("--dur", `${rand(26, 64).toFixed(1)}s`);
    s.style.setProperty("--delay", `${(-rand(0, 40)).toFixed(1)}s`);
    frag.append(s);
  }
  host.append(frag);
}

/* ------------------------------------------------------------------- tilt
   Subtle 3D cursor tilt, GPU-transformed, so the running foil catches it.
   Pointer-driven only: on touch there is no hover, and the foil animation
   carries the card on its own. */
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

/** Wrap a card in a tilt scene so it can be dropped into any grid. */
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

/* ------------------------------------------------------------ red glitch
   The blocks the chain nearly threw away. Red is used here and on red/gold
   finishes only. */
function sowGlitch(host, count) {
  if (!host) return;
  for (let i = 0; i < count; i++) {
    const b = document.createElement("i");
    b.style.setProperty("--x", `${rand(0, 100).toFixed(2)}%`);
    b.style.setProperty("--y", `${rand(0, 100).toFixed(2)}%`);
    b.style.setProperty("--s", `${rand(6, 20).toFixed(1)}px`);
    b.style.setProperty("--dur", `${rand(5, 13).toFixed(1)}s`);
    b.style.setProperty("--delay", `${(-rand(0, 10)).toFixed(1)}s`);
    host.append(b);
  }
}

/* ------------------------------------------------------------- the scale */
function buildScale(host) {
  if (!host) return;
  for (let n = 1; n <= 16; n++) {
    const bar = document.createElement("div");
    // Rarity falls off with width, so the bar climbs with level.
    bar.style.setProperty("--h", `${18 + (n / 16) * 82}%`);
    bar.dataset.n = String(n);
    bar.title = `Level ${n}`;
    host.append(bar);
  }
}

/* --------------------------------------------------------------- filters */
function makePill(label, value, color) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "pill cut";
  b.textContent = label;
  b.dataset.value = value;
  b.setAttribute("aria-pressed", "false");
  if (color) b.style.setProperty("--pill", color);
  return b;
}

/* ============================================================== bootstrap */

sowSquares(document.getElementById("squares"), 30);
sowGlitch(document.getElementById("glitch"), 7);
buildScale(document.getElementById("scale"));

let roster = [];
let season = 1;

try {
  const res = await fetch("data/daglings.json");
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  const data = await res.json();
  roster = data.species ?? [];
  season = data.season ?? 1;
} catch (err) {
  const count = document.getElementById("roster-count");
  if (count) count.textContent = `Could not read the roster — ${err.message}`;
}

const lead = roster[0];

// The site prints each species as its stable example individual: the roll is
// seeded by species id, so the same card shows on every load.
const numberOf = (species) => roster.indexOf(species) + 1;

/* --- hero card --------------------------------------------------------- */
const heroMount = document.getElementById("hero-card");
if (lead && heroMount) {
  heroMount.append(
    createCard(lead, rollFor(lead), {
      finish: "holo",
      season,
      number: numberOf(lead),
      eager: true,
    })
  );
  addTilt(heroMount.closest(".tilt-scene"), 9);
  const cap = document.getElementById("hero-caption");
  if (cap) cap.textContent = `${lead.name} · blue holo`;
}

/* --- roster ------------------------------------------------------------ */
const grid = document.getElementById("roster-grid");
const empty = document.getElementById("roster-empty");
const countEl = document.getElementById("roster-count");
const typeRow = document.getElementById("type-filters");
const classRow = document.getElementById("class-filters");

let typeFilter = null;
let classFilter = null;

function renderRoster() {
  const shown = roster.filter(
    (d) =>
      (typeFilter === null || d.type === typeFilter) &&
      (classFilter === null || d.class === classFilter)
  );
  grid.replaceChildren();
  for (const species of shown) {
    grid.append(
      tilted(
        createCard(species, rollFor(species), {
          finish: "holo",
          season,
          number: numberOf(species),
        })
      )
    );
  }
  empty.hidden = shown.length > 0;
}

function wireGroup(row, onPick) {
  row.addEventListener("click", (e) => {
    const btn = e.target.closest(".pill");
    if (!btn) return;
    const isOn = btn.getAttribute("aria-pressed") === "true";
    for (const p of row.querySelectorAll(".pill")) {
      p.setAttribute("aria-pressed", "false");
    }
    btn.setAttribute("aria-pressed", String(!isOn));
    onPick(isOn ? null : btn.dataset.value);
    renderRoster();
  });
}

if (grid && roster.length) {
  // Types are the fixed five; classes come from whatever has surfaced.
  for (const t of TYPES) typeRow.append(makePill(t, t, TYPE_COLOR[t]));
  const classes = [...new Set(roster.map((d) => d.class))].sort();
  for (const c of classes) classRow.append(makePill(c, c));

  wireGroup(typeRow, (v) => (typeFilter = v));
  wireGroup(classRow, (v) => (classFilter = v));

  const n = roster.length === 1 ? "One" : String(roster.length);
  countEl.textContent =
    `${n} so far. The population is finite but unknown — more surface as the chain keeps running.`;

  renderRoster();
}

/* --- finishes ---------------------------------------------------------- */
const FINISH_COPY = {
  plain: "Consensus. The block was well connected and the chain kept it without hesitating. Most Daglings surface blue.",
  holo: "The same canonical block, surfaced with a foil on it. Roughly one in twenty.",
  red: "The chain ran red the block it was mined — GHOSTDAG called that block an outlier and very nearly discarded it. It came through anyway, printing the type its species normally beats. Every red is holo.",
  gold: "The rarest state of a red: level 10 or higher, with a true extreme roll. No unique art — a red under a gold grade, and the rarest thing in the game.",
};

const finishRow = document.getElementById("finish-row");
if (lead && finishRow) {
  for (const key of ["plain", "holo", "red", "gold"]) {
    const item = document.createElement("article");
    item.className = `finish finish--${key}`;

    // Same species, same individual — only the finish differs.
    const card = createCard(lead, rollFor(lead), {
      finish: key,
      season,
      number: numberOf(lead),
    });
    const h3 = document.createElement("h3");
    h3.textContent = FINISHES[key].label;
    const p = document.createElement("p");
    p.textContent = FINISH_COPY[key];

    item.append(tilted(card), h3, p);
    finishRow.append(item);
  }
}
