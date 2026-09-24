/**
 * DAGLINGS — PWA icon set.
 *
 *   node scripts/make-icons.mjs
 *
 * Renders every installable icon from ONE source: the site's own emblem, the
 * teal block held in a knot of chain links that buildEmblem() draws on the
 * card back and in the nav. The geometry is duplicated here rather than
 * imported because js/card.js builds DOM and this runs in node — so if the
 * emblem is ever redrawn, redraw it in both places. It is eleven numbers.
 *
 * Output (assets/brand/):
 *   icon-192.png          the small install icon
 *   icon-512.png          the large one, and what a splash screen scales from
 *   icon-maskable-512.png the same mark inside the safe zone (see below)
 *   apple-touch-icon.png  180px, what iOS uses for Add to Home Screen
 *   favicon-32.png        the tab
 *
 * MASKABLE IS NOT THE SAME IMAGE. Android crops an installed icon to whatever
 * shape the launcher uses — circle, squircle, rounded square — and only the
 * middle 80% is guaranteed to survive. So the maskable render draws the mark
 * at 56% of the canvas on a full-bleed ground, and the ordinary icons draw it
 * at 76% with the corners left alone. One file used for both would either be
 * clipped or float in a sea of background.
 */

import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const OUT = fileURLToPath(new URL("../assets/brand/", import.meta.url));

/* The brand's two colours, from CLAUDE.md. */
const VOID = "#0a0e16";
const TEAL = "#49e0c0";

/**
 * The emblem, at `scale` of the canvas. Mirrors buildEmblem() in js/card.js.
 * @param {number} size    canvas edge in px
 * @param {number} scale   how much of the canvas the mark occupies, 0–1
 * @param {boolean} bleed  paint the ground edge to edge (maskable) or inset
 */
function emblemSvg(size, scale, bleed) {
  const art = size * scale;
  const pad = (size - art) / 2;
  const ground = bleed
    ? `<rect width="${size}" height="${size}" fill="${VOID}"/>`
    : `<rect width="${size}" height="${size}" rx="${size * 0.18}" fill="${VOID}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  ${ground}
  <g transform="translate(${pad} ${pad}) scale(${art / 120})" fill="none" color="${TEAL}">
    <g stroke="${TEAL}" stroke-width="3.2" stroke-linejoin="miter" stroke-linecap="square">
      <path d="M60 14 78 24 78 44 60 54 42 44 42 24 Z" opacity=".95"/>
      <path d="M92 38 104 56 94 74 74 74 62 56 72 38 Z" opacity=".7"/>
      <path d="M58 64 70 82 60 100 40 100 28 82 38 64 Z" opacity=".7"/>
      <path d="M28 38 40 56 30 74 10 74 -2 56 8 38 Z" opacity=".45" transform="translate(6 0)"/>
    </g>
    <rect x="49" y="49" width="22" height="22" fill="${TEAL}"/>
    <rect x="44" y="44" width="32" height="32" stroke="${TEAL}" stroke-width="2" opacity=".5" fill="none"/>
  </g>
</svg>`;
}

const JOBS = [
  { file: "icon-192.png", size: 192, scale: 0.76, bleed: false },
  { file: "icon-512.png", size: 512, scale: 0.76, bleed: false },
  // 56%: comfortably inside the 80% safe zone even after a circular crop.
  { file: "icon-maskable-512.png", size: 512, scale: 0.56, bleed: true },
  // iOS does not round-trip transparency or apply a mask, so this one is
  // full-bleed too — the system rounds the corners itself.
  { file: "apple-touch-icon.png", size: 180, scale: 0.72, bleed: true },
  { file: "favicon-32.png", size: 32, scale: 0.84, bleed: false },
];

await mkdir(OUT, { recursive: true });

for (const job of JOBS) {
  const svg = emblemSvg(job.size, job.scale, job.bleed);
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(OUT + job.file);
  console.log(`  ${job.file}  ${job.size}x${job.size}`);
}

// The SVG source is kept alongside the PNGs: it is what a future icon size
// should be rendered from, and it is what a browser that prefers vector can
// be handed later.
await writeFile(OUT + "icon.svg", emblemSvg(512, 0.76, false), "utf8");
console.log("  icon.svg      vector source");
console.log(`\n${JOBS.length + 1} files written to assets/brand/`);
