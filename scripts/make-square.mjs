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
 *     node scripts/make-square.mjs [--check] [--force]
 *
 * ONLY FOR A SPECIES WITH NO GENERATED SQUARE. js/card.js takes
 * `square/<file>` whenever the manifest lists it and falls back to this crop
 * only when it does not, so a crop beside a real square is one no card can ever
 * request. With every composited species writing its own square, that leaves
 * the species that have no cutout (Gravern, today).
 *
 * FRESHNESS is scripts/lib/freshness.mjs: a crop is current when its sidecar
 * (sq/sources.json) records the portrait's content hash and the crop_y it was
 * cut at, and both still match. So a crop_y edit re-cuts that one species,
 * which the old mtime rule never noticed.
 */

import sharp from "sharp";
import { readFileSync, readdirSync, mkdirSync } from "node:fs";
import path from "node:path";
import { ROOT, commit, isMain, judge, rel, save } from "./lib/freshness.mjs";

const ART = path.join(ROOT, "assets", "daglings");
const OUT = path.join(ART, "sq");
const DATA = path.join(ROOT, "data", "daglings.json");

const DEFAULT_CROP_Y = 0.1;
/** Bump when the cropping code below changes, so every crop is re-cut. */
const RECIPE = 1;

/** species id -> crop_y, keyed by the art stem so variants share a setting. */
function cropSettings() {
  const species = JSON.parse(readFileSync(DATA, "utf8"));
  const list = Array.isArray(species) ? species : species.species ?? [];
  const byStem = new Map();
  for (const s of list) {
    const stem = String(s.art ?? `${s.id}_blue.png`).replace(/_(blue|red)\.\w+$/i, "");
    if (typeof s.crop_y === "number") byStem.set(stem, s.crop_y);
  }
  return byStem;
}

/**
 * --check reports what is stale and writes nothing. Same freshness rule as a
 * real run, because it IS the same code path. Returns the stale count.
 */
export async function run({ check = false, force = false } = {}) {
  const crops = cropSettings();
  if (!check) mkdirSync(OUT, { recursive: true });

  /* BLUE ONLY. The square is the windowed layout's art, and the windowed layout is
     only ever blue — red, gold and purple are always full-art (see FINISHES in
     js/card.js). Cropping the red art too wrote ~34 squares and thumbs no card
     could ever request. */
  let hasSquare = new Set();
  try {
    hasSquare = new Set(readdirSync(path.join(ART, "square")));
  } catch {
    /* no squares yet: every species gets a crop */
  }
  const files = readdirSync(ART)
    .filter((f) => /_blue\.png$/i.test(f) && !hasSquare.has(f))
    .sort();

  let made = 0;
  let skipped = 0;
  const report = [];

  for (const file of files) {
    const src = path.join(ART, file);
    const dst = path.join(OUT, file);
    const stem = file.replace(/_(blue|red)\.png$/i, "");
    const cropY = crops.has(stem) ? crops.get(stem) : DEFAULT_CROP_Y;
    const verdict = judge(dst, { by: "make-square", inputs: [src], recipe: { RECIPE, cropY } });

    if (!force && verdict.fresh) {
      skipped++;
      continue;
    }

    if (check) {
      made++;
      report.push(`  STALE  ${rel(dst)}  (${verdict.reason})`);
      continue;
    }

    const image = sharp(src);
    const { width, height } = await image.metadata();

    // Crop window is the full width; square side = width.
    const side = Math.min(width, height);
    const slack = height - side; // vertical space we get to choose within
    const top = Math.max(0, Math.min(slack, Math.round(slack * cropY)));

    await image
      .extract({ left: Math.round((width - side) / 2), top, width: side, height: side })
      .png({ compressionLevel: 9 })
      .toFile(dst);
    commit(dst, verdict.want);

    made++;
    report.push(
      `  ${file.padEnd(24)} ${width}x${height} -> ${side}x${side}  top=${top}/${slack}` +
        `  crop_y=${cropY}${crops.has(stem) ? "" : " (default)"}`
    );
  }

  console.log(`square crops -> assets/daglings/sq/`);
  if (report.length) console.log(report.join("\n"));
  console.log(check ? `  ${made} stale, ${skipped} up to date` : `  ${made} written, ${skipped} up to date`);

  /* No marker file is written. An earlier version dropped a timestamped
     .generated here, which nothing ever read and which made `git status` dirty
     after every run even when nothing was rebuilt. The sidecar is rewritten
     only when a record changes. */
  if (!check) save();
  return check ? made : 0;
}

if (isMain(import.meta.url)) {
  const argv = process.argv;
  process.exitCode = (await run({ check: argv.includes("--check"), force: argv.includes("--force") })) ? 1 : 0;
}
