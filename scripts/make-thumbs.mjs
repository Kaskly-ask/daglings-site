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
 *     node scripts/make-thumbs.mjs [--check] [--force]
 *
 * Run make-square.mjs first; this thumbnails whatever crops exist. Freshness is
 * scripts/lib/freshness.mjs: each thumbs/ folder's sources.json records the
 * content hash of the art each thumb was made from.
 */

import sharp from "sharp";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { ROOT, commit, isMain, isPending, judge, jsonMatches, jsonText, markStale, rel, save, writeIfChanged } from "./lib/freshness.mjs";

const ART = path.join(ROOT, "assets", "daglings");
const SQ = path.join(ART, "sq");          // cropped stopgap squares
const SQUARE = path.join(ART, "square");  // natively generated squares
const THUMBS = path.join(ART, "thumbs");
const MANIFEST = path.join(ART, "manifest.json");

const THUMB_WIDTH = 400;
const QUALITY = 82;
/** Bump when the thumbnailing code changes, so every thumb is redone. */
const RECIPE = 1;

/* The ?v= hash the card appends. Deliberately NOT freshness.mjs's hash: this
   one is published in URLs, is 8 characters, and hashes raw bytes. */
function shortHash(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 8);
}

function pngsIn(dir) {
  try {
    return readdirSync(dir).filter((f) => /_(blue|red)\.png$/i.test(f)).sort();
  } catch {
    return [];
  }
}

async function thumbnail(srcDir, outDir, files, label, { check, force }) {
  if (!check) mkdirSync(outDir, { recursive: true });
  let made = 0;
  let skipped = 0;
  let bytesIn = 0;
  let bytesOut = 0;

  for (const file of files) {
    const src = path.join(srcDir, file);
    const dst = path.join(outDir, file.replace(/\.png$/i, ".webp"));
    const verdict = judge(dst, {
      by: "make-thumbs",
      inputs: [src],
      recipe: { RECIPE, width: THUMB_WIDTH, quality: QUALITY },
    });

    if (force || !verdict.fresh) {
      if (check) {
        made++;
        console.log(`  STALE  ${label}${file.replace(/\.png$/i, ".webp")}  (${verdict.reason})`);
        continue;
      }
      await sharp(src)
        .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
        .webp({ quality: QUALITY })
        .toFile(dst);
      commit(dst, verdict.want);
      made++;
    } else {
      skipped++;
    }
    if (check) continue;
    bytesIn += statSync(src).size;
    bytesOut += statSync(dst).size;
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

export async function run({ check = false, force = false } = {}) {
  const mb = (n) => (n / 1024 / 1024).toFixed(1);
  console.log(`thumbs (${THUMB_WIDTH}px webp)`);

  const manifest = {};
  let stale = 0;
  const upstream = [];
  for (const set of sets) {
    const files = pngsIn(set.dir);
    if (!files.length) {
      console.log(`  ${set.label}  (none)`);
      continue;
    }
    const r = await thumbnail(set.dir, path.join(THUMBS, set.prefix), files, `thumbs/${set.prefix}`, { check, force });
    stale += r.made;
    console.log(
      check
        ? `  ${set.label}  ${r.made} stale, ${r.skipped} up to date`
        : `  ${set.label}  ${r.made} written, ${r.skipped} up to date   ` +
            `${mb(r.bytesIn)}MB -> ${mb(r.bytesOut)}MB`
    );
    for (const file of files) {
      const src = path.join(set.dir, file);
      manifest[`${set.prefix}${file}`] = shortHash(src);
      if (isPending(rel(src))) upstream.push(`${set.prefix}${file}`);
    }
  }

  if (check) {
    // The manifest is stale whenever it disagrees with the files on disk —
    // that is what busts viewers' caches, so it counts as a derivative. In a
    // whole-pipeline check it is also stale when art it hashes is about to be
    // rebuilt.
    let current = {};
    try {
      current = JSON.parse(readFileSync(MANIFEST, "utf8"));
    } catch {
      /* absent counts as stale */
    }
    const keys = new Set([...Object.keys(manifest), ...Object.keys(current)]);
    const drift = [...keys].filter((k) => manifest[k] !== current[k]);
    for (const k of upstream) if (!drift.includes(k)) drift.push(k);
    // Same entries but not the text a build would write (order, format): a build rewrites it.
    if (!drift.length && !jsonMatches(MANIFEST, manifest)) drift.push("(format)");
    if (drift.length) {
      stale += drift.length;
      markStale(rel(MANIFEST), `${drift.length} entr${drift.length === 1 ? "y" : "ies"} out of date`);
      for (const k of drift.slice(0, 8)) console.log(`  STALE  manifest: ${k}`);
      if (drift.length > 8) console.log(`  STALE  manifest: +${drift.length - 8} more`);
    }
    console.log(stale ? `\n${stale} stale derivative(s). Run: npm run assets` : "\nAll derivatives current.");
    return stale;
  }
  save();
  const wrote = writeIfChanged(MANIFEST, jsonText(manifest));
  console.log(`  manifest  ${Object.keys(manifest).length} entries${wrote ? " -> assets/daglings/manifest.json" : ", unchanged"}`);
  return 0;
}

if (isMain(import.meta.url)) {
  const argv = process.argv;
  process.exitCode = (await run({ check: argv.includes("--check"), force: argv.includes("--force") })) ? 1 : 0;
}
