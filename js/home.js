/**
 * DAGLINGS — home page.
 * Hero, the Tangling, the DAGnight strip. The roster and the finish showcase
 * live on roster.html; this page sells the world, that page sells the cards.
 */

import { createCard } from "./card.js";
import { rollFor } from "./roll.js";
import { loadRoster } from "./data.js";
import { mountChrome } from "./chrome.js";

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const rand = (lo, hi) => lo + Math.random() * (hi - lo);

mountChrome("home");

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
   Subtle 3D cursor tilt, GPU-transformed, so the running foil catches it. */
function addTilt(scene, max = 9) {
  if (reduced || !scene) return;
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

/* ============================================================== bootstrap */

sowSquares(document.getElementById("squares"), 30);
sowGlitch(document.getElementById("glitch"), 7);

let roster = [];
let season = 1;

try {
  ({ species: roster, season } = await loadRoster());
} catch {
  /* The hero card is decoration; the page still reads without it. */
}

const lead = roster[0];
const heroMount = document.getElementById("hero-card");

if (lead && heroMount) {
  // The hero prints its species as a stable example individual: the roll is
  // seeded by species id, so the same card shows on every load.
  heroMount.append(
    createCard(lead, rollFor(lead), {
      finish: "holo",
      season,
      number: 1,
      eager: true,
    })
  );
  addTilt(heroMount.closest(".tilt-scene"));
  const cap = document.getElementById("hero-caption");
  if (cap) cap.textContent = `${lead.name} · blue holo`;
}
