/**
 * Cut the rendered deck stack to its delivered pair.
 *
 * Same problem and the same solution as scripts/cut-pack.mjs, which the
 * comments there explain at length: the render arrives with a transparency
 * CHECKERBOARD baked in as real pixels — it is not alpha — so "backdrop" means
 * bright and achromatic, and it is removed by a FLOOD FROM THE IMAGE BORDER
 * rather than by a global mask.
 *
 * The flood matters here for the same reason it matters there. The deck's own
 * DAGLINGS wordmark is near-white and passes the brightness test, but it is
 * enclosed by dark card stock and so is never connected to the border; a global
 * threshold would punch it straight out of the artwork.
 *
 *   node scripts/cut-deck.mjs [--check] [--force]
 *
 * Output is TRIMMED to the silhouette, so the stack itself fills whatever box
 * it is given — "fit to the deck slot's width" means the cards, not the render's
 * margins. That is why the delivered aspect ratio is not the source's.
 *
 * SIZE. The largest the stack is ever drawn is the shop's product shot at
 * 190px (`.deckshot`, css/shop.css); the battle pile is at most 104px
 * (`--cw`, css/battle.css) and the inventory's held deck 108px. 2x the largest
 * is 380px, which covers a 2x display at the biggest placement and every
 * smaller one with room to spare. Raise DELIVERED_W if a placement grows.
 */

import sharp from "sharp";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { commit, isMain, judge, save } from "./lib/freshness.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/* The untouched render, kept so the cut can be redone without re-rendering. */
const SRC = path.join(ROOT, "assets/brand/deck-stack-source.png");
const OUT = path.join(ROOT, "assets/brand/deck-stack.png");
const WEBP = path.join(ROOT, "assets/brand/deck-stack.webp");

const DELIVERED_W = 380; /* 2x the 190px shop product shot */

/* Measured off this render's border ring: min channel 203, max 255, max chroma
   6 — the same profile as the pack's export, so the same band works. */
const CHROMA_MAX = 14;
const BRIGHT_MIN = 185;

const isBackdrop = (r, g, b) =>
  Math.max(r, g, b) - Math.min(r, g, b) <= CHROMA_MAX &&
  Math.min(r, g, b) >= BRIGHT_MIN;

/** Bump when the cutting code below changes, so the cut is redone. */
const RECIPE = 1;

/** The one freshness rule (scripts/lib/freshness.mjs): each output is current
 *  when its sidecar records this source's content hash and this recipe. */
const verdicts = () =>
  [OUT, WEBP].map((out) => ({
    out,
    ...judge(out, { by: "cut-deck", inputs: [SRC], recipe: { RECIPE, DELIVERED_W } }),
  }));

export async function run({ check = false, force = false } = {}) {
  const checkOnly = check;
  const judged = verdicts();

  if (checkOnly || !force) {
    const stale = judged.some((v) => !v.fresh);
    if (checkOnly) {
      console.log(
        stale
          ? `deck     STALE  assets/brand/deck-stack.{png,webp}  (${judged.find((v) => !v.fresh).reason})\n\n` +
              "1 stale derivative(s). Run: npm run assets"
          : "deck     up to date"
      );
      return stale ? 1 : 0;
    }
    if (!stale) {
      console.log("deck     up to date (--force to re-cut)");
      return 0;
    }
  }

  const meta = await sharp(SRC).metadata();
  const { data, info } = await sharp(SRC)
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

  let cutPx = 0;
  for (let i = 0; i < W * H; i++) if (bg[i]) cutPx++;
  console.log(`backdrop: ${((cutPx / (W * H)) * 100).toFixed(1)}% of the frame`);

  // ---- keep only the largest opaque component ----------------------------
  // The flood travels around any checker square the test misses and leaves it
  // behind as a bright scrap beside the stack. The stack is one connected
  // shape, so everything else goes.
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
  let islands = 0;
  for (let i = 0; i < W * H; i++) {
    if (!bg[i] && label[i] !== best) { bg[i] = 1; islands++; }
  }

  /* The checker is antialiased against the stack, so boundary pixels are a
     blend of both and fail isBackdrop — left alone they ring the silhouette in
     a pale fringe. Cut one pixel back, but ONLY where the pixel still looks
     like checker contamination: the stock's own dark edge has to survive or
     the stack loses its outline. */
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
    `islands: ${Math.max(0, next - 1)} dropped, ${islands} px ` +
      `(stack is ${((bestSize / (W * H)) * 100).toFixed(1)}% of the frame)`
  );

  // ---- trim to the silhouette --------------------------------------------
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
  const tw = x1 - x0 + 1;
  const th = y1 - y0 + 1;
  console.log(`silhouette: x ${x0}..${x1}, y ${y0}..${y1}  (${tw}x${th})`);

  // ---- write the alpha, crop, scale --------------------------------------
  const rgba = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const p = i * C;
    rgba[i * 4] = data[p];
    rgba[i * 4 + 1] = data[p + 1];
    rgba[i * 4 + 2] = data[p + 2];
    rgba[i * 4 + 3] = bg[i] ? 0 : data[p + 3];
  }

  const outH = Math.round((DELIVERED_W * th) / tw);
  const base = sharp(rgba, { raw: { width: W, height: H, channels: 4 } })
    .extract({ left: x0, top: y0, width: tw, height: th })
    .resize(DELIVERED_W, outH, { kernel: "lanczos3", fit: "fill" });

  const { default: fs } = await import("node:fs");

  // The PNG is the <picture> fallback, and lossless so it is also the thing to
  // re-derive a different size from without a second generation of loss.
  await base.clone().png({ compressionLevel: 9, palette: false }).toFile(OUT + ".tmp");
  fs.renameSync(OUT + ".tmp", OUT);

  // The WebP is what the browser actually loads.
  await base.clone().webp({ quality: 90, alphaQuality: 95, effort: 6 }).toFile(WEBP);
  for (const v of judged) commit(v.out, v.want);
  save();

  const kb = (p) => (fs.statSync(p).size / 1024).toFixed(0);
  console.log(
    `\nwrote ${DELIVERED_W}x${outH} (source was ${meta.width}x${meta.height})\n` +
      `  ${path.relative(ROOT, OUT)}   ${kb(OUT)} KB  fallback\n` +
      `  ${path.relative(ROOT, WEBP)}  ${kb(WEBP)} KB  served`
  );
}

if (isMain(import.meta.url)) {
  const argv = process.argv;
  run({ check: argv.includes("--check"), force: argv.includes("--force") }).then(
    (n) => (process.exitCode = n ? 1 : 0),
    (e) => {
      console.error(e);
      process.exit(1);
    }
  );
}
