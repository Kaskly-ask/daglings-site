/**
 * DAGLINGS — grid thumbnails + the art manifest.
 *
 * TWO SIZES OF WEBP, and the card's srcset offers exactly these two. The full
 * PNG (1.4–2.7 MB) is never a candidate: it is fetched only when a card is
 * opened in the showcase (HANDOFF §35).
 *
 *   thumbs/  400px — a grid card on a 1x screen, and every small slot
 *   w800/    800px — the same card on a 2–3x phone, and the few single large
 *            cards (the home hero, the record card, the battle play card)
 *
 *     assets/daglings/<name>.png      -> thumbs/<name>.webp, w800/<name>.webp
 *     assets/daglings/sq/<name>.png   -> thumbs/sq/…,        w800/sq/…
 *     assets/daglings/square/<name>   -> thumbs/square/…,    w800/square/…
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
 * content hash of the art each thumb was made from (and each w800/ folder's
 * the same for its 800px copies; the width is in the recipe).
 */

import sharp from "sharp";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { pool } from "./lib/pool.mjs";
import { ROOT, commit, isMain, isPending, judge, jsonMatches, jsonText, markStale, rel, save, writeIfChanged } from "./lib/freshness.mjs";

const ART = path.join(ROOT, "assets", "daglings");
const SQ = path.join(ART, "sq");          // cropped stopgap squares
const SQUARE = path.join(ART, "square");  // natively generated squares
const MANIFEST = path.join(ART, "manifest.json");

/* Width -> output root. Keep in step with THUMB_WIDTH / MID_WIDTH in js/card.js. */
const SIZES = [
  { width: 400, root: path.join(ART, "thumbs"), name: "thumbs" },
  { width: 800, root: path.join(ART, "w800"), name: "w800" },
];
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

async function thumbnail(srcDir, outDir, files, label, width, { check, force }) {
  if (!check) mkdirSync(outDir, { recursive: true });
  let made = 0;
  let skipped = 0;
  let bytesIn = 0;
  let bytesOut = 0;

  /* A few at a time (lib/pool.mjs). A check never awaits, so it still runs
     and prints in file order. */
  await pool(files, async (file) => {
    const src = path.join(srcDir, file);
    const dst = path.join(outDir, file.replace(/\.png$/i, ".webp"));
    const verdict = judge(dst, {
      by: "make-thumbs",
      inputs: [src],
      recipe: { RECIPE, width, quality: QUALITY },
    });

    if (force || !verdict.fresh) {
      if (check) {
        made++;
        console.log(`  STALE  ${label}${file.replace(/\.png$/i, ".webp")}  (${verdict.reason})`);
        return;
      }
      await sharp(src)
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: QUALITY })
        .toFile(dst);
      commit(dst, verdict.want);
      made++;
    } else {
      skipped++;
    }
    if (check) return;
    bytesIn += statSync(src).size;
    bytesOut += statSync(dst).size;
  });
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
  const manifest = {};
  let stale = 0;
  const upstream = [];
  const squares = new Set(pngsIn(SQUARE));
  for (const size of SIZES) {
    console.log(`${size.name} (${size.width}px webp)`);
    for (const set of sets) {
      let files = pngsIn(set.dir);
      /* No 800px copy of a crop no card can request: card.js takes square/
         whenever it exists, so a crop beside a real square is dead weight. */
      if (size.width > 400 && set.prefix === "sq/") files = files.filter((f) => !squares.has(f));
      if (!files.length) {
        console.log(`  ${set.label}  (none)`);
        continue;
      }
      const r = await thumbnail(set.dir, path.join(size.root, set.prefix), files, `${size.name}/${set.prefix}`, size.width, { check, force });
      stale += r.made;
      console.log(
        check
          ? `  ${set.label}  ${r.made} stale, ${r.skipped} up to date`
          : `  ${set.label}  ${r.made} written, ${r.skipped} up to date   ` +
              `${mb(r.bytesIn)}MB -> ${mb(r.bytesOut)}MB`
      );
    }
  }
  for (const set of sets) {
    const files = pngsIn(set.dir);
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
