/**
 * Cut the baked pack wrapper to the asset spec (docs/PACK_ASSET.md).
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

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/* The untouched render, kept so the cut can be redone without re-rendering. */
const SRC = path.join(ROOT, "assets/pack/pack-body-source.png");
const OUT = path.join(ROOT, "assets/pack/pack-body.png");
const WEBP = path.join(ROOT, "assets/pack/pack-body.webp");

/* Target, per the spec. The source is already exactly 2:3, so this is a clean
   scale with no crop. */
const OUT_W = 1400;
const OUT_H = 2100;

/** Max per-channel jump for the flood to keep travelling. */
const STEP_TOL = 13;
/** The backdrop is dark. Nothing this bright is backdrop, whatever the step
 *  says — without this the flood can creep up a soft edge into the foil. */
const LUM_CAP = 96;

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

async function main() {
  const measureOnly = process.argv.includes("--measure");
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
  const push = (x, y) => {
    const i = y * W + x;
    if (bg[i]) return;
    const p = i * C;
    if (lum(data[p], data[p + 1], data[p + 2]) > LUM_CAP) return;
    bg[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < W; x++) { push(x, 0); push(x, H - 1); }
  for (let y = 0; y < H; y++) { push(0, y); push(W - 1, y); }

  while (stack.length) {
    const i = stack.pop();
    const x = i % W;
    const y = (i / W) | 0;
    const p = i * C;
    const r = data[p], g = data[p + 1], b = data[p + 2];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx;
      if (bg[ni]) continue;
      const np = ni * C;
      const nr = data[np], ng = data[np + 1], nb = data[np + 2];
      if (lum(nr, ng, nb) > LUM_CAP) continue;
      if (
        Math.abs(nr - r) <= STEP_TOL &&
        Math.abs(ng - g) <= STEP_TOL &&
        Math.abs(nb - b) <= STEP_TOL
      ) {
        bg[ni] = 1;
        stack.push(ni);
      }
    }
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

  // The bay: scan out from the centre until the plate ridge's bright line.
  const at = (x, y) => {
    const p = (y * W + x) * C;
    return lum(data[p], data[p + 1], data[p + 2]);
  };
  const cy = Math.round(H * 0.5);
  const cx = Math.round(W * 0.5);
  const bayLum = at(cx, cy);
  const JUMP = 26;
  let bl = cx, br = cx, bt = cy, bb = cy;
  while (bl > 1 && at(bl, cy) < bayLum + JUMP) bl--;
  while (br < W - 2 && at(br, cy) < bayLum + JUMP) br++;
  while (bt > 1 && at(cx, bt) < at(cx, cy) + JUMP) bt--;
  while (bb < H - 2 && at(cx, bb) < at(cx, cy) + JUMP) bb++;

  console.log("\n--- bay, inner edge of the emboss (% of image) ---");
  console.log(`x ${pct(bl, W)} .. ${pct(br, W)}`);
  console.log(`y ${pct(bt, H)} .. ${pct(bb, H)}`);

  if (measureOnly) return;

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

  const mb = (p) => (fs.statSync(p).size / 1024 / 1024).toFixed(2);
  console.log(
    `\nwrote ${OUT_W}x${OUT_H} (source was ${meta.width}x${meta.height})\n` +
      `  ${path.relative(ROOT, OUT)}   ${mb(OUT)} MB  master\n` +
      `  ${path.relative(ROOT, WEBP)}  ${mb(WEBP)} MB  served`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
