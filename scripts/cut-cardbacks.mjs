/**
 * Cut the rendered card backs, and write the list the site discovers them from.
 *
 * THE COUNT IS NEVER WRITTEN DOWN. This globs `assets/brand/cardback-*.png`,
 * cuts every one it finds, and emits `data/cardbacks.json` with the result.
 * Adding a fourth back is: drop `cardback-4.png` in, run `npm run assets`.
 * Nothing in the CSS, the JS or the service worker states how many there are.
 *
 * Same checkerboard problem as the pack and the deck stack, and the same fix —
 * see scripts/cut-pack.mjs for the long version. The renders arrive with a
 * transparency CHECKERBOARD baked in as real pixels, so "backdrop" means bright
 * and achromatic and it comes off by a FLOOD FROM THE IMAGE BORDER. A global
 * brightness threshold would punch the DAGLINGS wordmark and the specular along
 * the frame straight out of the artwork; the flood cannot reach them, because
 * dark card stock encloses them.
 *
 *   node scripts/cut-cardbacks.mjs [--check] [--force]
 *
 * OUTPUT GOES TO A SUBDIRECTORY, `assets/brand/cardbacks/`, so the sources can
 * keep the names they arrived with and a new one can be dropped beside them
 * without a rename. The pack and the deck stack use a `-source` suffix instead;
 * they are single files, and this is a set that grows.
 *
 * THE DELIVERED BOX IS EXACTLY 5:7 — the front's ratio. The renders are not:
 * their card sits at about 0.705 against the front's 0.7143, so each is
 * stretched by a little over a percent to land on it. That is deliberate and it
 * is the point: the back has to fill the SAME box as the front, or a flip shows
 * two different silhouettes. The stretch per file is logged; if one ever needs
 * more than ~2% the render is wrong, not this script.
 */

import sharp from "sharp";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BRAND = path.join(ROOT, "assets/brand");
const OUT_DIR = path.join(BRAND, "cardbacks");
const LIST = path.join(ROOT, "data/cardbacks.json");

/* 2x the largest a back is ever drawn. That is the showcase stage, which is
   `min(440px, 86vw, 57vh)` in css/card.css — so 440px, and 880 here. The hero
   flip is ~380px, the preview page ~290px and the battle board ~104px. Raise
   this if the showcase does. Height follows from 5:7 and is not a free number. */
const OUT_W = 880;
const OUT_H = Math.round((OUT_W * 7) / 5); // 1232

/* Measured off these renders' border rings, and the same band the pack and the
   deck stack use: the checker's greys sit around 203-219, its whites 248-255. */
const CHROMA_MAX = 14;
const BRIGHT_MIN = 185;

const isBackdrop = (r, g, b) =>
  Math.max(r, g, b) - Math.min(r, g, b) <= CHROMA_MAX &&
  Math.min(r, g, b) >= BRIGHT_MIN;

/** Every source, in name order, so the list is stable across machines. */
function sources() {
  return fs
    .readdirSync(BRAND)
    .filter((f) => /^cardback-[^/\\]*\.png$/i.test(f))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .map((f) => ({ id: path.basename(f, path.extname(f)), src: path.join(BRAND, f) }));
}

const outputsFor = (id) => ({
  png: path.join(OUT_DIR, `${id}.png`),
  webp: path.join(OUT_DIR, `${id}.webp`),
});

/** Stale when a source is newer than its outputs, when an output is missing,
 *  or when the LIST does not name exactly the sources on disk — a removed back
 *  has to drop out of the list, not just stop being rebuilt. */
function staleness(list) {
  const stale = [];
  for (const { id, src } of list) {
    const { png, webp } = outputsFor(id);
    const m = fs.statSync(src).mtimeMs;
    for (const out of [png, webp]) {
      if (!fs.existsSync(out) || fs.statSync(out).mtimeMs < m) stale.push(`${id} -> ${path.relative(ROOT, out)}`);
    }
  }
  let listed = [];
  try {
    listed = JSON.parse(fs.readFileSync(LIST, "utf8")).variants.map((v) => v.id);
  } catch {
    stale.push("data/cardbacks.json missing or unreadable");
    return stale;
  }
  const want = list.map((v) => v.id).join(",");
  if (listed.join(",") !== want) stale.push(`data/cardbacks.json lists [${listed}], sources are [${want}]`);
  return stale;
}

async function cut(src) {
  const meta = await sharp(src).metadata();
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H, channels: C } = info;

  // ---- flood the backdrop in from every border pixel ----------------------
  const bg = new Uint8Array(W * H);
  const stack = [];
  const push = (i) => {
    if (bg[i]) return;
    const p = i * C;
    if (!isBackdrop(data[p], data[p + 1], data[p + 2])) return;
    bg[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (stack.length) {
    const i = stack.pop();
    const x = i % W;
    const y = (i / W) | 0;
    if (x > 0) push(i - 1);
    if (x < W - 1) push(i + 1);
    if (y > 0) push(i - W);
    if (y < H - 1) push(i + W);
  }

  // ---- keep only the largest opaque component ----------------------------
  const label = new Int32Array(W * H).fill(-1);
  let best = -1, bestSize = 0, next = 0;
  for (let seed = 0; seed < W * H; seed++) {
    if (bg[seed] || label[seed] !== -1) continue;
    const id = next++;
    let size = 0;
    const q = [seed];
    label[seed] = id;
    while (q.length) {
      const i = q.pop();
      size++;
      const x = i % W;
      const y = (i / W) | 0;
      if (x > 0 && !bg[i - 1] && label[i - 1] === -1) { label[i - 1] = id; q.push(i - 1); }
      if (x < W - 1 && !bg[i + 1] && label[i + 1] === -1) { label[i + 1] = id; q.push(i + 1); }
      if (y > 0 && !bg[i - W] && label[i - W] === -1) { label[i - W] = id; q.push(i - W); }
      if (y < H - 1 && !bg[i + W] && label[i + W] === -1) { label[i + W] = id; q.push(i + W); }
    }
    if (size > bestSize) { bestSize = size; best = id; }
  }
  for (let i = 0; i < W * H; i++) if (!bg[i] && label[i] !== best) bg[i] = 1;

  /* Fringe: the checker is antialiased against the card, so boundary pixels are
     a blend of both and fail isBackdrop. Cut one back, but only where the pixel
     still looks like checker contamination — the card's own dark edge has to
     survive or the silhouette loses its outline. */
  const fringe = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (bg[i]) continue;
      const touches =
        (x > 0 && bg[i - 1]) || (x < W - 1 && bg[i + 1]) ||
        (y > 0 && bg[i - W]) || (y < H - 1 && bg[i + W]);
      if (!touches) continue;
      const p = i * C;
      const r = data[p], g = data[p + 1], b = data[p + 2];
      if (Math.min(r, g, b) >= 140 && Math.max(r, g, b) - Math.min(r, g, b) <= 40) fringe.push(i);
    }
  }
  for (const i of fringe) bg[i] = 1;

  // ---- the card's own bounding box ---------------------------------------
  let x0 = W, x1 = -1, y0 = H, y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (bg[y * W + x]) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;

  const rgba = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const p = i * C;
    rgba[i * 4] = data[p];
    rgba[i * 4 + 1] = data[p + 1];
    rgba[i * 4 + 2] = data[p + 2];
    rgba[i * 4 + 3] = bg[i] ? 0 : data[p + 3];
  }

  return {
    meta, W, H, cw, ch, x0, y0, fringe: fringe.length,
    islands: Math.max(0, next - 1),
    /* `fit: "fill"` on purpose — see the header. The crop is the card's own
       edge and the target is the front's 5:7, so this is the stretch that makes
       the two silhouettes the same. */
    pipeline: sharp(rgba, { raw: { width: W, height: H, channels: 4 } })
      .extract({ left: x0, top: y0, width: cw, height: ch })
      .resize(OUT_W, OUT_H, { kernel: "lanczos3", fit: "fill" }),
  };
}

async function main() {
  const checkOnly = process.argv.includes("--check");
  const force = process.argv.includes("--force");

  const list = sources();
  if (!list.length) {
    console.log("cardbacks: no assets/brand/cardback-*.png found");
    process.exit(checkOnly ? 0 : 0);
  }

  if (checkOnly || !force) {
    const stale = staleness(list);
    if (checkOnly) {
      console.log(
        stale.length
          ? `cardbacks STALE\n  ${stale.join("\n  ")}\n\n` +
              `${stale.length} stale derivative(s). Run: npm run assets`
          : `cardbacks up to date (${list.length} variant${list.length === 1 ? "" : "s"})`
      );
      process.exit(stale.length ? 1 : 0);
    }
    if (!stale.length) {
      console.log(`cardbacks up to date (${list.length}) (--force to re-cut)`);
      return;
    }
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const variants = [];

  for (const { id, src } of list) {
    const r = await cut(src);
    const { png, webp } = outputsFor(id);
    await r.pipeline.clone().png({ compressionLevel: 9, palette: false }).toFile(png + ".tmp");
    fs.renameSync(png + ".tmp", png);
    await r.pipeline.clone().webp({ quality: 90, alphaQuality: 95, effort: 6 }).toFile(webp);

    const srcRatio = r.cw / r.ch;
    const stretch = ((OUT_W / OUT_H) / srcRatio - 1) * 100;
    const kb = (p) => (fs.statSync(p).size / 1024).toFixed(0);
    console.log(
      `${id}  ${r.meta.width}x${r.meta.height} -> card ${r.cw}x${r.ch} ` +
        `(${srcRatio.toFixed(4)}) -> ${OUT_W}x${OUT_H}  ` +
        `stretch ${stretch >= 0 ? "+" : ""}${stretch.toFixed(2)}%  ` +
        `fringe ${r.fringe}px  islands ${r.islands}  ` +
        `png ${kb(png)}KB  webp ${kb(webp)}KB`
    );
    if (Math.abs(stretch) > 2) {
      console.warn(`  WARNING: ${id} needs more than 2% stretch to reach 5:7. Check the render.`);
    }

    variants.push({
      id,
      webp: path.relative(ROOT, webp).split(path.sep).join("/"),
      png: path.relative(ROOT, png).split(path.sep).join("/"),
    });
  }

  const json = {
    _comment:
      "GENERATED by scripts/cut-cardbacks.mjs from assets/brand/cardback-*.png. " +
      "Do not hand-edit. The site reads this rather than counting files, so adding " +
      "a back is: drop the PNG in assets/brand/ and run `npm run assets`.",
    box: { width: OUT_W, height: OUT_H, ratio: "5:7" },
    variants,
  };
  fs.writeFileSync(LIST, JSON.stringify(json, null, 2) + "\n");
  console.log(`\nwrote ${path.relative(ROOT, LIST)} with ${variants.length} variant(s)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
