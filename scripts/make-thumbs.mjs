/**
 * DAGLINGS — grid thumbnails + the art manifest.
 *
 * The gallery renders 21 cards. At full size that is ~45MB of PNG for art
 * that is displayed a few hundred pixels wide. This writes WebP thumbs used
 * by the grid via srcset; the hero keeps the full-resolution file.
 *
 *     assets/daglings/<name>.png      -> assets/daglings/thumbs/<name>.webp
 *     assets/daglings/sq/<name>.png   -> assets/daglings/thumbs/sq/<name>.webp
 *
 * It also writes assets/daglings/manifest.json: a map of published art path
 * to a short CONTENT hash, which card.js appends as ?v=. Content hash rather
 * than mtime on purpose — mtime changes on every clone and checkout, which
 * would bust every viewer's cache for files that never changed.
 *
 *     node scripts/make-thumbs.mjs [--force]
 *
 * Run make-square.mjs first; this thumbnails whatever crops exist.
 */

import sharp from "sharp";
import { createHash } from "node:crypto";
import { readdir, mkdir, stat, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ART = path.join(ROOT, "assets", "daglings");
const SQ = path.join(ART, "sq");          // cropped stopgap squares
const SQUARE = path.join(ART, "square");  // natively generated squares
const THUMBS = path.join(ART, "thumbs");

const THUMB_WIDTH = 400;
const QUALITY = 82;
const force = process.argv.includes("--force");
/* --check reports what is stale and writes nothing, exiting non-zero if any. */
const checkOnly = process.argv.includes("--check");

async function newerThan(a, b) {
  try {
    const [sa, sb] = await Promise.all([stat(a), stat(b)]);
    return sa.mtimeMs > sb.mtimeMs;
  } catch {
    return false;
  }
}

async function shortHash(file) {
  return createHash("sha256")
    .update(await readFile(file))
    .digest("hex")
    .slice(0, 8);
}

async function pngsIn(dir) {
  try {
    return (await readdir(dir)).filter((f) => /_(blue|red)\.png$/i.test(f)).sort();
  } catch {
    return [];
  }
}

/** @returns {Promise<{made: number, skipped: number, bytesIn: number, bytesOut: number}>} */
async function thumbnail(srcDir, outDir, files, label) {
  if (!checkOnly) await mkdir(outDir, { recursive: true });
  let made = 0;
  let skipped = 0;
  let bytesIn = 0;
  let bytesOut = 0;

  for (const file of files) {
    const src = path.join(srcDir, file);
    const dst = path.join(outDir, file.replace(/\.png$/i, ".webp"));

    if (force || !(await newerThan(dst, src))) {
      if (checkOnly) {
        made++;
        console.log(`  STALE  ${label}${file.replace(/\.png$/i, ".webp")}`);
        continue;
      }
      await sharp(src)
        .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
        .webp({ quality: QUALITY })
        .toFile(dst);
      made++;
    } else {
      skipped++;
    }
    if (checkOnly) continue;
    bytesIn += (await stat(src)).size;
    bytesOut += (await stat(dst)).size;
  }
  return { made, skipped, bytesIn, bytesOut };
}

/* Three source sets: the 3:4 portraits, the cropped stopgap squares, and the
   natively generated squares that will replace those crops. */
const sets = [
  { prefix: "", dir: ART, label: "portrait" },
  { prefix: "sq/", dir: SQ, label: "sq crop " },
  { prefix: "square/", dir: SQUARE, label: "square  " },
];

const mb = (n) => (n / 1024 / 1024).toFixed(1);
console.log(`thumbs (${THUMB_WIDTH}px webp)`);

const manifest = {};
let stale = 0;
for (const set of sets) {
  const files = await pngsIn(set.dir);
  if (!files.length) {
    console.log(`  ${set.label}  (none)`);
    continue;
  }
  const r = await thumbnail(
    set.dir,
    path.join(THUMBS, set.prefix),
    files,
    `thumbs/${set.prefix}`
  );
  stale += r.made;
  console.log(
    checkOnly
      ? `  ${set.label}  ${r.made} stale, ${r.skipped} up to date`
      : `  ${set.label}  ${r.made} written, ${r.skipped} up to date   ` +
          `${mb(r.bytesIn)}MB -> ${mb(r.bytesOut)}MB`
  );
  for (const file of files) {
    manifest[`${set.prefix}${file}`] = await shortHash(path.join(set.dir, file));
  }
}

if (checkOnly) {
  // The manifest is stale whenever it disagrees with the files on disk —
  // that is what busts viewers' caches, so it counts as a derivative.
  let current = {};
  try {
    current = JSON.parse(await readFile(path.join(ART, "manifest.json"), "utf8"));
  } catch {
    /* absent counts as stale */
  }
  const keys = new Set([...Object.keys(manifest), ...Object.keys(current)]);
  const drift = [...keys].filter((k) => manifest[k] !== current[k]);
  if (drift.length) {
    stale += drift.length;
    for (const k of drift.slice(0, 8)) console.log(`  STALE  manifest: ${k}`);
    if (drift.length > 8) console.log(`  STALE  manifest: +${drift.length - 8} more`);
  }
  console.log(stale ? `\n${stale} stale derivative(s). Run: npm run assets` : "\nAll derivatives current.");
  process.exit(stale ? 1 : 0);
}
await writeFile(
  path.join(ART, "manifest.json"),
  JSON.stringify(manifest, null, 2) + "\n"
);
console.log(`  manifest  ${Object.keys(manifest).length} entries -> assets/daglings/manifest.json`);
