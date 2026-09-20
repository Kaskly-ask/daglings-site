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
const SQ = path.join(ART, "sq");
const THUMBS = path.join(ART, "thumbs");
const THUMBS_SQ = path.join(THUMBS, "sq");

const THUMB_WIDTH = 400;
const QUALITY = 82;
const force = process.argv.includes("--force");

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
async function thumbnail(srcDir, outDir, files) {
  await mkdir(outDir, { recursive: true });
  let made = 0;
  let skipped = 0;
  let bytesIn = 0;
  let bytesOut = 0;

  for (const file of files) {
    const src = path.join(srcDir, file);
    const dst = path.join(outDir, file.replace(/\.png$/i, ".webp"));

    if (force || !(await newerThan(dst, src))) {
      await sharp(src)
        .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
        .webp({ quality: QUALITY })
        .toFile(dst);
      made++;
    } else {
      skipped++;
    }
    bytesIn += (await stat(src)).size;
    bytesOut += (await stat(dst)).size;
  }
  return { made, skipped, bytesIn, bytesOut };
}

const full = await pngsIn(ART);
const square = await pngsIn(SQ);

const a = await thumbnail(ART, THUMBS, full);
const b = await thumbnail(SQ, THUMBS_SQ, square);

const mb = (n) => (n / 1024 / 1024).toFixed(1);
console.log(`thumbs (${THUMB_WIDTH}px webp)`);
console.log(`  full art  ${a.made} written, ${a.skipped} up to date   ${mb(a.bytesIn)}MB -> ${mb(a.bytesOut)}MB`);
console.log(`  square    ${b.made} written, ${b.skipped} up to date   ${mb(b.bytesIn)}MB -> ${mb(b.bytesOut)}MB`);

/* ---- manifest -------------------------------------------------------- */
const manifest = {};
for (const file of full) {
  manifest[file] = await shortHash(path.join(ART, file));
}
for (const file of square) {
  manifest[`sq/${file}`] = await shortHash(path.join(SQ, file));
}
await writeFile(
  path.join(ART, "manifest.json"),
  JSON.stringify(manifest, null, 2) + "\n"
);
console.log(`  manifest  ${Object.keys(manifest).length} entries -> assets/daglings/manifest.json`);
