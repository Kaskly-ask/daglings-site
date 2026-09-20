/**
 * DAGLINGS — gallery page.
 * One card per species in data/daglings.json, each printed as its stable
 * example individual: the roll is seeded by species id, so every page load
 * shows the same one.
 *
 * Adding a creature is a PNG in assets/daglings/ plus a species entry.
 */

import { createCard, FINISHES, resolveFinish } from "./card.js";
import { rollFor } from "./roll.js";

const grid = document.querySelector("#grid");
const status = document.querySelector("#status");
const picker = document.querySelector("#finish");

let roster = [];
let season = 1;

function render() {
  const finish = picker.value;
  grid.replaceChildren();
  roster.forEach((species, i) => {
    const cell = document.createElement("div");
    cell.className = "cell";
    cell.append(
      createCard(species, rollFor(species), {
        finish,
        season,
        number: i + 1,
      })
    );
    grid.append(cell);
  });
}

for (const [key, def] of Object.entries(FINISHES)) {
  const opt = document.createElement("option");
  opt.value = key;
  opt.textContent = def.label;
  picker.append(opt);
}

// ?finish=gold deep-links a finish (?finish=blue works too); holo otherwise.
const wanted = new URLSearchParams(location.search).get("finish");
picker.value = wanted == null ? "holo" : resolveFinish(wanted);
picker.addEventListener("change", render);

try {
  const res = await fetch("data/daglings.json");
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  const data = await res.json();
  roster = data.species ?? [];
  season = data.season ?? 1;
  status.textContent = `${roster.length} surfaced · Season ${season}`;
  render();
} catch (err) {
  status.textContent = `Could not read data/daglings.json — ${err.message}`;
  status.classList.add("error");
}
