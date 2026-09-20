/**
 * DAGLINGS — crop review sheet.
 *
 * Lays every square crop out in one grid so you can see at a glance which
 * species are framed badly and need a "crop_y" in data/daglings.json. Much
 * easier to judge than hunting through the rendered gallery.
 *
 *     node scripts/contact-sheet.mjs [out.png]
 *
 * Prints the grid order so a bad cell maps back to a species name.
 */

import sharp from "sharp";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SQ = path.join(ROOT, "assets", "daglings", "sq");

const CELL = 300;
const COLS = 5;
const out = process.argv[2] ?? path.join(ROOT, "crops-review.png");

const raw = JSON.parse(await readFile(path.join(ROOT, "data", "daglings.json"), "utf8"));
const species = Array.isArray(raw) ? raw : raw.species ?? [];
const rows = Math.ceil(species.length / COLS);

const tiles = [];
for (let i = 0; i < species.length; i++) {
  tiles.push({
    input: await sharp(path.join(SQ, species[i].art)).resize(CELL, CELL).toBuffer(),
    left: (i % COLS) * CELL,
    top: Math.floor(i / COLS) * CELL,
  });
}

await sharp({
  create: {
    width: COLS * CELL,
    height: rows * CELL,
    channels: 3,
    background: "#151a24",
  },
})
  .composite(tiles)
  .png()
  .toFile(out);

console.log(`crop review sheet -> ${path.relative(ROOT, out)}  (${COLS} per row)`);
for (let r = 0; r < rows; r++) {
  const names = species.slice(r * COLS, r * COLS + COLS).map((s) => {
    const cy = typeof s.crop_y === "number" ? `(crop_y ${s.crop_y})` : "";
    return `${s.name}${cy}`;
  });
  console.log(`  row ${r + 1}: ${names.join(", ")}`);
}
