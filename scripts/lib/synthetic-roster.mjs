/**
 * DAGLINGS — a SYNTHETIC roster, for measuring the site at a size it is not yet.
 *
 * FOR MEASUREMENT ONLY. Nothing here is ever written into data/daglings.json,
 * and nothing the site ships imports it. scripts/perf-roster.mjs serves it in
 * place of the real roster through request interception, and the scale tests
 * hand it to the pure modules (odds, campaign decks, battle pool) directly.
 *
 * The real roster comes first, untouched and in order, so every real species
 * keeps its collection number; synthetic species fill 036 onward. Each one is
 * LEGAL — a band inside 1–16, one of the five types, one or two of the twelve
 * classes — and each BORROWS a real species' art: its own `art` filename is
 * `synth036_blue.png`, and `borrow` says which real file stands behind it.
 * That keeps every art URL distinct (so the browser cannot dedupe 150 cards
 * into 34 image requests and flatter the measurement) while every one still
 * resolves: the caller maps the synthetic path to the real file.
 *
 * Deterministic: the same `n` gives the same roster forever, so a measurement
 * taken today can be retaken after a change and compared.
 */

import { lcg } from "../../js/lcg.js";

export const TYPES = ["Heat", "Root", "Ground", "Surge", "Coolant"];
export const CLASSES = [
  "Beast", "Mythic", "Aquatic", "Insect", "Flora", "Dinosaur",
  "Humanoid", "Ooze", "Undead", "Tech", "Construct", "Corrupt",
];

const HEAD = ["bram", "glim", "vex", "tor", "quil", "mur", "zeph", "ort", "cind", "flux",
  "skar", "dun", "pell", "rho", "lum", "crag", "wisp", "nib", "gant", "sol"];
const TAIL = ["ling", "ette", "odon", "ix", "ara", "ump", "ore", "wick", "ag", "on",
  "isk", "urn", "el", "ox", "ith", "ane"];

/* Evolution lines as the real roster draws them: a three-stage line, a
   two-stage line, or a single. The bands are the shapes the real file uses. */
const LINES = [
  [{ min: 1, max: 4 }, { min: 5, max: 9 }, { min: 10, max: 14 }],
  [{ min: 1, max: 5 }, { min: 6, max: 10 }, { min: 11, max: 15 }],
  [{ min: 1, max: 4 }, { min: 5, max: 9 }, { min: 10, max: 16 }],
  [{ min: 2, max: 6 }, { min: 7, max: 11 }],
  [{ min: 3, max: 7 }],
  [{ min: 1, max: 3 }],
  [{ min: 4, max: 8 }],
  [{ min: 2, max: 5 }],
];

const pad = (n) => String(n).padStart(3, "0");

/** True for a synthetic species id. */
export const isSynthetic = (id) => /^synth\d{3}$/.test(id);

/**
 * @param {object[]} real  the real roster, as data/daglings.json holds it
 * @param {number} n       total species wanted (real ones included)
 * @returns {{ species: object[], borrow: Map<string, string> }}
 *   `borrow` maps a synthetic id to the real species id whose art it shows.
 */
export function syntheticRoster(real, n = 150) {
  const rng = lcg(0x150);
  const pick = (a) => a[Math.floor(rng() * a.length)];
  const species = real.slice(0, n).map((s) => ({ ...s }));
  const borrow = new Map();
  /* Only species whose art has a composite (every one with an `art_*`-free or
     tuned cutout) — all 35 today, so borrow round-robin over the lot. */
  const donors = real.filter((s) => typeof s.art === "string");
  const names = new Set(real.map((s) => s.name.toLowerCase()));

  let d = 0;
  while (species.length < n) {
    const line = pick(LINES);
    const type = TYPES[species.length % TYPES.length];
    const primary = CLASSES[species.length % CLASSES.length];
    const dual = rng() < 0.2 ? pick(CLASSES.filter((c) => c !== primary)) : null;
    let prev = null;
    for (const band of line) {
      if (species.length >= n) break;
      const id = `synth${pad(species.length + 1)}`;
      let name;
      do name = cap(pick(HEAD) + pick(TAIL)); while (names.has(name.toLowerCase()) && names.size < 300);
      names.add(name.toLowerCase());
      const donor = donors[d++ % donors.length];
      borrow.set(id, donor.id);
      const sp = {
        id,
        name,
        classes: dual ? [primary, dual] : [primary],
        type,
        band: { ...band },
        art: `${id}_blue.png`,
        flavor: donor.flavor,
      };
      /* The donor's placement keys come with its art, so the synthetic card is
         framed exactly as the real one it borrows from. */
      for (const k of Object.keys(donor)) if (/^(art_|window_|red_|crop_y)/.test(k)) sp[k] = donor[k];
      if (prev) {
        sp.evolves_from = prev.id;
        prev.evolves_to = id;
      }
      species.push(sp);
      prev = sp;
    }
  }
  return { species, borrow };
}

const cap = (s) => s[0].toUpperCase() + s.slice(1);

/**
 * The art manifest with an entry for every synthetic file, copied from the file
 * it borrows. Without it the card component would take the `sq/` fallback for
 * every synthetic species (squareDir() decides from the manifest).
 */
export function syntheticManifest(manifest, borrow) {
  const out = { ...manifest };
  for (const [id, donor] of borrow) {
    for (const [k, v] of Object.entries(manifest)) {
      const m = k.match(/^(.*?)([a-z0-9-]+)_(blue|red)\.png$/);
      if (m && m[2] === donor) out[`${m[1]}${id}_${m[3]}.png`] = v;
    }
  }
  return out;
}

/**
 * A request path for synthetic art, mapped to the real file it borrows.
 * Returns null for any path that is not synthetic.
 *   /assets/daglings/thumbs/square/synth040_blue.webp -> …/thumbs/square/megabyte_blue.webp
 */
export function borrowedPath(pathname, borrow) {
  const m = pathname.match(/(synth\d{3})_(blue|red)\.(png|webp)$/);
  if (!m || !borrow.has(m[1])) return null;
  return pathname.replace(m[1], borrow.get(m[1]));
}
