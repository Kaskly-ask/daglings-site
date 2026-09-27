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
/* Width -> output root. Keep in step with THUMB_WIDTH / MID_WIDTH in js/card.js. */
const SIZES = [
  { width: 400, root: path.join(ART, "thumbs"), name: "thumbs" },
  { width: 800, root: path.join(ART, "w800"), name: "w800" },
];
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
async function thumbnail(srcDir, outDir, files, label, width) {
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
        .resize({ width, withoutEnlargement: true })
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
const manifest = {};
let stale = 0;
for (const size of SIZES) {
  console.log(`${size.name} (${size.width}px webp)`);
  const squares = new Set(await pngsIn(SQUARE));
  for (const set of sets) {
    let files = await pngsIn(set.dir);
    /* No 800px copy of a crop no card can request: card.js takes square/
       whenever it exists, so a crop beside a real square is dead weight. */
    if (size.width > 400 && set.prefix === "sq/") files = files.filter((f) => !squares.has(f));
    if (!files.length) {
      console.log(`  ${set.label}  (none)`);
      continue;
    }
    const r = await thumbnail(
      set.dir,
      path.join(size.root, set.prefix),
      files,
      `${size.name}/${set.prefix}`,
      size.width
    );
    stale += r.made;
    console.log(
      checkOnly
        ? `  ${set.label}  ${r.made} stale, ${r.skipped} up to date`
        : `  ${set.label}  ${r.made} written, ${r.skipped} up to date   ` +
            `${mb(r.bytesIn)}MB -> ${mb(r.bytesOut)}MB`
    );
  }
}
for (const set of sets) {
  const files = await pngsIn(set.dir);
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
