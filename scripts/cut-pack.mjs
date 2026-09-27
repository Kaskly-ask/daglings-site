/**
 * Cut the baked pack wrapper to the asset spec (docs/private/ops/PACK_ASSET.md).
 *
 * The render arrives on an opaque backdrop. The pack's alpha IS its
 * silhouette — the drop shadow is taken from it — so the backdrop has to come
 * off cleanly, including the gaps between the serration teeth.
 *
 * A luminance threshold is the obvious approach and the wrong one: the bay
 * interior is as dark as the backdrop, so thresholding punches a hole through
 * the middle of the pack. This floods inward from the image border instead.
 * The backdrop is connected to the border; the bay is not, because the pack
 * encloses it. Tolerance is per-STEP rather than measured against the seed, so
 * the flood follows the backdrop's smooth vignette without needing to model
 * it, and stops at the pack's dark outline where the step is large.
 *
 *   node scripts/cut-pack.mjs [--measure]
 *
 * --measure only prints the geometry it finds and writes nothing, which is how
 * the overlay zones in css/pack.css were derived from the render.
 */

import sharp from "sharp";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { commit, isMain, judge, save } from "./lib/freshness.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/* The untouched render, kept so the cut can be redone without re-rendering. */
const SRC = path.join(ROOT, "assets/pack/pack-body-source.png");
const OUT = path.join(ROOT, "assets/pack/pack-body.png");
const WEBP = path.join(ROOT, "assets/pack/pack-body.webp");

/* Target, per the spec. The source is already exactly 2:3, so this is a clean
   scale with no crop. */
const OUT_W = 1400;
const OUT_H = 2100;

/* The approved wrapper exports with a transparency CHECKERBOARD baked in as
   real pixels — near-white and light-grey squares. So "backdrop" is: bright
   and achromatic. Both tones are noisy (whites land 248-255, greys 199-215),
   so this is a band rather than an exact match.

   The pack has white sashes and white specular highlights that pass the same
   test, which is why this is a flood from the border and not a global mask:
   the sashes stop short of the silhouette behind a dark rolled edge, so they
   are never connected to the backdrop. */
const CHROMA_MAX = 14; /* max - min channel; the checker is grey */
const BRIGHT_MIN = 185; /* min channel; the grey squares sit around 205 */

const isBackdrop = (r, g, b) =>
  Math.max(r, g, b) - Math.min(r, g, b) <= CHROMA_MAX &&
  Math.min(r, g, b) >= BRIGHT_MIN;

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/* The bay reads as dark with a teal cast. The pack's lower half is near-black
   and neutral, so the cast is what separates them — a plain darkness test
   selects the whole bottom of the pack instead. */
const isBay = (r, g, b) => lum(r, g, b) < 110 && b - r >= 10 && g - r >= 10;

/** Bump when the cutting code below changes, so the cut is redone. */
const RECIPE = 1;

/** The one freshness rule (scripts/lib/freshness.mjs): each output is current
 *  when its sidecar records this source's content hash and this recipe. */
const verdicts = () =>
  [OUT, WEBP].map((out) => ({
    out,
    ...judge(out, { by: "cut-pack", inputs: [SRC], recipe: { RECIPE, OUT_W, OUT_H } }),
  }));

export async function run({ check = false, force = false, measure = false } = {}) {
  const measureOnly = measure;
  const checkOnly = check;
  const judged = verdicts();

  if (checkOnly || (!force && !measureOnly)) {
    const stale = judged.some((v) => !v.fresh);
    if (checkOnly) {
      console.log(
        stale
          ? `pack     STALE  assets/pack/pack-body.{png,webp}  (${judged.find((v) => !v.fresh).reason})\n\n` +
              "1 stale derivative(s). Run: npm run assets"
          : "pack     up to date"
      );
      return stale ? 1 : 0;
    }
    if (!stale) {
      console.log("pack     up to date (--force to re-cut)");
      return 0;
    }
  }

  const img = sharp(SRC);
  const meta = await img.metadata();
  const { data, info } = await img
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: W, height: H, channels: C } = info;
  console.log(`source ${W}x${H}, ${C} channels`);

  // ---- flood the backdrop from every border pixel ------------------------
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

  let cut = 0;
  for (let i = 0; i < W * H; i++) if (bg[i]) cut++;
  console.log(`backdrop: ${((cut / (W * H)) * 100).toFixed(1)}% of the frame`);

  // ---- drop the islands ---------------------------------------------------
  // The render has faint light wisps in the backdrop that sit above LUM_CAP,
  // so the flood goes round them and leaves them behind as little opaque
  // scraps floating beside the pack. The pack is one connected shape, so keep
  // the largest opaque component and cut everything else.
  const label = new Int32Array(W * H).fill(-1);
  let best = -1;
  let bestSize = 0;
  let next = 0;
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
  let islands = 0;
  for (let i = 0; i < W * H; i++) {
    if (!bg[i] && label[i] !== best) { bg[i] = 1; islands++; }
  }

  /* The checkerboard is antialiased against the pack, so the boundary pixels
     are a blend of both and fail isBackdrop — left alone they ring the whole
     silhouette in a pale fringe. Cut one pixel back, but ONLY where the pixel
     still looks like checker contamination: the pack's own dark rolled edge
     must survive, or the silhouette loses its outline. */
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
      if (Math.min(r, g, b) >= 140 && Math.max(r, g, b) - Math.min(r, g, b) <= 40) {
        fringe.push(i);
      }
    }
  }
  for (const i of fringe) bg[i] = 1;
  console.log(`fringe: ${fringe.length} px trimmed`);
  console.log(
    `islands: ${next - 1} dropped, ${islands} px ` +
      `(pack is ${((bestSize / (W * H)) * 100).toFixed(1)}% of the frame)`
  );

  // ---- geometry, measured on the cut silhouette --------------------------
  const opaqueRow = (y) => {
    let lo = -1, hi = -1;
    for (let x = 0; x < W; x++) if (!bg[y * W + x]) { lo = x; break; }
    for (let x = W - 1; x >= 0; x--) if (!bg[y * W + x]) { hi = x; break; }
    return [lo, hi];
  };
  const pct = (v, total) => ((v / total) * 100).toFixed(2);

  let top = -1, bottom = -1;
  for (let y = 0; y < H; y++) if (opaqueRow(y)[0] >= 0) { top = y; break; }
  for (let y = H - 1; y >= 0; y--) if (opaqueRow(y)[0] >= 0) { bottom = y; break; }

  let widestY = 0, widestW = 0;
  for (let y = top; y <= bottom; y++) {
    const [lo, hi] = opaqueRow(y);
    if (hi - lo > widestW) { widestW = hi - lo; widestY = y; }
  }
  const sealRow = opaqueRow(top + Math.round(H * 0.02));
  const midRow = opaqueRow(Math.round(H * 0.5));

  console.log("\n--- silhouette (% of image) ---");
  console.log(`top ${pct(top, H)}  bottom ${pct(bottom, H)}`);
  console.log(`seal      x ${pct(sealRow[0], W)} .. ${pct(sealRow[1], W)}`);
  console.log(`mid-body  x ${pct(midRow[0], W)} .. ${pct(midRow[1], W)}`);
  console.log(`widest    y ${pct(widestY, H)}  x ${pct((W - widestW) / 2, W)}`);

  /* The bay, as the largest connected dark-teal region. Scanning outward from
     the centre for a brightness jump does not survive this render — the bay
     carries its own glow, so the scan trips on the glow's own falloff long
     before it reaches the frame. A connected component does not care. */
  const seen = new Uint8Array(W * H);
  let bay = null;
  let baySize = 0;
  for (let seed = 0; seed < W * H; seed++) {
    if (seen[seed] || bg[seed]) continue;
    const sp = seed * C;
    if (!isBay(data[sp], data[sp + 1], data[sp + 2])) continue;
    let size = 0;
    let x0 = W, x1 = 0, y0 = H, y1 = 0;
    const q = [seed];
    seen[seed] = 1;
    while (q.length) {
      const i = q.pop();
      size++;
      const x = i % W;
      const y = (i / W) | 0;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (const ni of [i - 1, i + 1, i - W, i + W]) {
        if (ni < 0 || ni >= W * H || seen[ni] || bg[ni]) continue;
        if (Math.abs((ni % W) - x) > 1) continue; // no wrapping at the edges
        const np = ni * C;
        if (!isBay(data[np], data[np + 1], data[np + 2])) continue;
        seen[ni] = 1;
        q.push(ni);
      }
    }
    if (size > baySize) { baySize = size; bay = [x0, x1, y0, y1]; }
  }

  console.log("\n--- bay, inner face (% of image) ---");
  if (bay) {
    const [x0, x1, y0, y1] = bay;
    console.log(`x ${pct(x0, W)} .. ${pct(x1, W)}   (${x0}..${x1} px)`);
    console.log(`y ${pct(y0, H)} .. ${pct(y1, H)}   (${y0}..${y1} px)`);
    // Where the bay's chamfer starts, measured as the inset of the top row
    // relative to the widest row — the overlays have to respect the cut.
    const rowSpan = (y) => {
      let lo = -1, hi = -1;
      for (let x = x0; x <= x1; x++) {
        const p = (y * W + x) * C;
        if (isBay(data[p], data[p + 1], data[p + 2])) { lo = x; break; }
      }
      for (let x = x1; x >= x0; x--) {
        const p = (y * W + x) * C;
        if (isBay(data[p], data[p + 1], data[p + 2])) { hi = x; break; }
      }
      return [lo, hi];
    };
    const topSpan = rowSpan(y0 + 2);
    console.log(
      `chamfer: top row spans ${pct(topSpan[0], W)}..${pct(topSpan[1], W)}, ` +
        `so the cut is ~${pct(topSpan[0] - x0, W)} of width`
    );
  } else {
    console.log("not found");
  }

  if (measureOnly) return 0;

  // ---- write the alpha and scale to spec ---------------------------------
  const out = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const p = i * C;
    out[i * 4] = data[p];
    out[i * 4 + 1] = data[p + 1];
    out[i * 4 + 2] = data[p + 2];
    out[i * 4 + 3] = bg[i] ? 0 : data[p + 3];
  }

  const scaled = sharp(out, { raw: { width: W, height: H, channels: 4 } })
    .resize(OUT_W, OUT_H, { kernel: "lanczos3", fit: "fill" });

  const { default: fs } = await import("node:fs");

  // The PNG is the master: spec size, lossless, the thing to re-derive from.
  await scaled.clone().png({ compressionLevel: 9, palette: false }).toFile(OUT + ".tmp");
  fs.renameSync(OUT + ".tmp", OUT);

  // The WebP is what the browser actually loads. A 1400x2100 lossless PNG of
  // a smooth metallic gradient is several megabytes, which is not a thing to
  // put on a shop page; lossy WebP with a high alpha quality is a tenth of
  // that and indistinguishable at any size the pack is ever drawn.
  await scaled
    .clone()
    .webp({ quality: 88, alphaQuality: 92, effort: 6 })
    .toFile(WEBP);
  for (const v of judged) commit(v.out, v.want);
  save();

  const mb = (p) => (fs.statSync(p).size / 1024 / 1024).toFixed(2);
  console.log(
    `\nwrote ${OUT_W}x${OUT_H} (source was ${meta.width}x${meta.height})\n` +
      `  ${path.relative(ROOT, OUT)}   ${mb(OUT)} MB  master\n` +
      `  ${path.relative(ROOT, WEBP)}  ${mb(WEBP)} MB  served`
  );
}

if (isMain(import.meta.url)) {
  const argv = process.argv;
  run({ check: argv.includes("--check"), force: argv.includes("--force"), measure: argv.includes("--measure") }).then(
    (n) => (process.exitCode = n ? 1 : 0),
    (e) => {
      console.error(e);
      process.exit(1);
    }
  );
}
