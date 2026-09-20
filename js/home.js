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
   finishes only — two of them, drifting, so the strip reads as the same void
   running the wrong colour. */
function sowGlitch(host, count) {
  if (!host) return;
  for (let i = 0; i < count; i++) {
    const b = document.createElement("i");
    b.style.setProperty("--x", `${rand(8, 88).toFixed(2)}%`);
    b.style.setProperty("--y", `${rand(20, 80).toFixed(2)}%`);
    b.style.setProperty("--s", `${rand(9, 18).toFixed(1)}px`);
    b.style.setProperty("--dx", `${rand(-14, 14).toFixed(1)}px`);
    b.style.setProperty("--dur", `${rand(26, 44).toFixed(1)}s`);
    b.style.setProperty("--delay", `${(-rand(0, 26)).toFixed(1)}s`);
    host.append(b);
  }
}

/* ============================================================== bootstrap
   The drifting block field is mounted by mountChrome() — it is one continuous
   field behind the whole page now, shared with the roster, rather than a
   hero-only layer plus a separate page layer. */

sowGlitch(document.getElementById("glitch"), 2);

let roster = [];
let season = 1;

try {
  ({ species: roster, season } = await loadRoster());
} catch {
  /* The hero card is decoration; the page still reads without it. */
}

/**
 * The flagship card that fronts the site. This is a presentation choice, not
 * a roster one — collection numbers still come from file order, so Carapip
 * remains 001 regardless of what the hero shows.
 */
const HERO_ID = "coaxolotl";

const heroIndex = roster.findIndex((s) => s.id === HERO_ID);
const lead = heroIndex >= 0 ? roster[heroIndex] : roster[0];
const heroMount = document.getElementById("hero-card");

if (lead && heroMount) {
  // The hero prints its species as a stable example individual: the roll is
  // seeded by species id, so the same card shows on every load.
  heroMount.append(
    createCard(lead, rollFor(lead), {
      finish: "holo",
      season,
      number: (heroIndex >= 0 ? heroIndex : 0) + 1,
      eager: true,
    })
  );
  addTilt(heroMount.closest(".tilt-scene"));
  const cap = document.getElementById("hero-caption");
  if (cap) cap.textContent = `${lead.name} · blue holo`;
}
