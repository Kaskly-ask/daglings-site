/**
 * DAGLINGS — square art crops.
 *
 * The windowed layout (plain blue) shows art in a 1:1 window. The source art
 * is 3:4, so this produces a square center-top crop for every variant:
 *
 *     assets/daglings/<name>_blue.png  ->  assets/daglings/sq/<name>_blue.png
 *
 * The crop window is the FULL image width, so nothing is lost horizontally
 * and the framing matches the art's own composition. Vertically it is
 * anchored near the top, because the locked art style puts the creature's
 * focal point in the upper two-thirds.
 *
 * Per-species nudging without new art: set "crop_y" on a species in
 * data/daglings.json. 0 = flush top, 0.5 = centred, 1 = flush bottom. It is
 * the position of the crop window within the leftover vertical space, so it
 * is resolution-independent.
 *
 *     node scripts/make-square.mjs [--force]
 *
 * Skips files whose crop is already newer than the source unless --force.
 *
 * ONLY FOR A SPECIES WITH NO GENERATED SQUARE. js/card.js takes
 * `square/<file>` whenever the manifest lists it and falls back to this crop
 * only when it does not, so a crop beside a real square is one no card can ever
 * request. With every composited species writing its own square, that leaves
 * the species that have no cutout (Gravern, today).
 */

import sharp from "sharp";
import { readFile, readdir, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ART = path.join(ROOT, "assets", "daglings");
const OUT = path.join(ART, "sq");
const DATA = path.join(ROOT, "data", "daglings.json");

const DEFAULT_CROP_Y = 0.1;
const force = process.argv.includes("--force");
/* --check reports what is stale and writes nothing, exiting non-zero if any.
   Same freshness rule as a real run, because it IS the same code path. */
const checkOnly = process.argv.includes("--check");

/** species id -> crop_y, keyed by the art stem so variants share a setting. */
async function cropSettings() {
  const species = JSON.parse(await readFile(DATA, "utf8"));
  const list = Array.isArray(species) ? species : species.species ?? [];
  const byStem = new Map();
  for (const s of list) {
    const stem = String(s.art ?? `${s.id}_blue.png`).replace(/_(blue|red)\.\w+$/i, "");
    if (typeof s.crop_y === "number") byStem.set(stem, s.crop_y);
  }
  return byStem;
}

async function newerThan(a, b) {
  try {
    const [sa, sb] = await Promise.all([stat(a), stat(b)]);
    return sa.mtimeMs > sb.mtimeMs;
  } catch {
    return false;
  }
}

const crops = await cropSettings();
await mkdir(OUT, { recursive: true });

/* BLUE ONLY. The square is the windowed layout's art, and the windowed layout is
   only ever blue — red, gold and purple are always full-art (see FINISHES in
   js/card.js). Cropping the red art too wrote ~34 squares and thumbs no card
   could ever request. */
const SQUARE = path.join(ART, "square");
const hasSquare = new Set(
  await readdir(SQUARE).catch(() => [])
);
const files = (await readdir(ART))
  .filter((f) => /_blue\.png$/i.test(f) && !hasSquare.has(f))
  .sort();

let made = 0;
let skipped = 0;
const report = [];

for (const file of files) {
  const src = path.join(ART, file);
  const dst = path.join(OUT, file);

  if (!force && (await newerThan(dst, src))) {
    skipped++;
    continue;
  }

  if (checkOnly) {
    made++;
    report.push(`  STALE  sq/${file}`);
    continue;
  }

  const image = sharp(src);
  const { width, height } = await image.metadata();

  // Crop window is the full width; square side = width.
  const side = Math.min(width, height);
  const slack = height - side; // vertical space we get to choose within
  const stem = file.replace(/_(blue|red)\.png$/i, "");
  const cropY = crops.has(stem) ? crops.get(stem) : DEFAULT_CROP_Y;
  const top = Math.max(0, Math.min(slack, Math.round(slack * cropY)));

  await image
    .extract({ left: Math.round((width - side) / 2), top, width: side, height: side })
    .png({ compressionLevel: 9 })
    .toFile(dst);

  made++;
  report.push(
    `  ${file.padEnd(24)} ${width}x${height} -> ${side}x${side}  top=${top}/${slack}` +
      `  crop_y=${cropY}${crops.has(stem) ? "" : " (default)"}`
  );
}

console.log(`square crops -> assets/daglings/sq/`);
if (report.length) console.log(report.join("\n"));
console.log(
  checkOnly
    ? `  ${made} stale, ${skipped} up to date`
    : `  ${made} written, ${skipped} up to date`
);

if (checkOnly) {
  process.exit(made ? 1 : 0);
}

/* No marker file is written. An earlier version dropped a timestamped
   .generated here, which nothing ever read and which made `git status` dirty
   after every run even when nothing was rebuilt — exactly the noise that
   teaches you to ignore a dirty tree. Freshness is mtime, nothing else. */
