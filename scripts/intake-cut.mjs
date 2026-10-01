#!/usr/bin/env node
/**
 * Cut a baked backdrop out of creature renders that arrived without alpha.
 *
 *   node scripts/intake-cut.mjs <source-dir> [--review <dir>]
 *
 * Reads every PNG in <source-dir> that has no alpha channel, cuts its backdrop
 * off FROM THE BORDER, and writes the RGBA result to
 * assets/Daglings_NoBackground/ under the same name. A one-shot intake tool,
 * not a pipeline step: the compositor's job starts at a real cutout, and the
 * source renders are not kept in the repo.
 *
 * Two backdrops arrived in the 2026-09 intake:
 *
 *   - a LIGHT CHECKERBOARD baked in as pixels (two greys, most often 208/240,
 *     on some renders a darker 144/176 pair). Cut with the shared flood in
 *     scripts/lib/cut-backdrop.mjs, its band read off this image's own border,
 *     because the pair varies between exports.
 *   - SOLID BLACK. Not a checkerboard, but the same problem and the same answer:
 *     a flood from the border, never a global threshold, because the creatures
 *     have near-black outlines of their own and a threshold would eat them
 *     wherever they are not enclosed. Only near-black that is CONNECTED to the
 *     border goes; enclosed pockets go only when they are true black and big.
 *
 * Every cut is then checked, and the checks are what make a cut "doubtful":
 *
 *   - GREY EDGE: the share of the figure's new edge that is itself achromatic
 *     and near the backdrop's tones — creature colour close to the checker
 *     grey (or, on black, near-black), which is exactly where a flood either
 *     bites into the figure or leaves backdrop behind.
 *   - ISLANDS: how much was thrown away as not-the-largest-component (sparks,
 *     a detached tail, or a real part of the figure).
 *
 * --review writes a triptych per doubtful file — original | cut on magenta |
 * cut on the card void — plus a 2x zoom of its worst edge region.
 */

import sharp from "sharp";
import { readdir, mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "assets", "Daglings_NoBackground");

/** Doubt thresholds. A cut failing any one is listed for an eye. */
const DOUBT = { greyEdgeMax: 0.12, islandsMax: 0.004 };

const args = process.argv.slice(2);
const SRC = path.resolve(args[0] ?? "");
const reviewAt = args.indexOf("--review");
const REVIEW = reviewAt >= 0 ? path.resolve(args[reviewAt + 1]) : null;

// ------------------------------------------------------------- backdrops --

/** What the border is: "light" (a grey checker), "black", or null (neither). */
function classify(data, W, H, C) {
  let light = 0, black = 0, n = 0;
  const mins = [];
  const take = (x, y) => {
    const p = (y * W + x) * C;
    const r = data[p], g = data[p + 1], b = data[p + 2];
    const lo = Math.min(r, g, b), hi = Math.max(r, g, b);
    n++;
    if (hi <= 28) black++;
    else if (hi - lo <= 14 && lo >= 120) { light++; mins.push(lo); }
  };
  for (let x = 0; x < W; x++) { take(x, 0); take(x, H - 1); }
  for (let y = 0; y < H; y++) { take(0, y); take(W - 1, y); }
  if (light / n >= 0.6) {
    mins.sort((a, b) => a - b);
    const lo = mins[Math.floor(mins.length * 0.05)];
    const hi = mins[Math.floor(mins.length * 0.95)];
    // The band sits just under the darker checker tone, never above the shared default.
    return { kind: "light", band: { chromaMax: 14, brightMin: Math.min(185, lo - 10) }, tones: { lo, hi } };
  }
  if (black / n >= 0.6) return { kind: "black", tones: { lo: 0, hi: 28 } };
  return null;
}

/**
 * The light-checker cut. The same flood as scripts/lib/cut-backdrop.mjs, with a
 * stricter pocket rule. The library cuts an enclosed bright patch when it holds
 * BOTH checker tones; on these renders that took Codebra's white shaded body,
 * which holds both tones because it is shaded. Here a pocket goes only when it
 * ALTERNATES at the checker's own period — one cell over a full tone step away,
 * two cells over back again — which a painted checker does and shading does not
 * (measured: checker 0.5-0.85, Codebra's body 0.14).
 */
function cutChecker(data, info, band) {
  const { width: W, height: H, channels: C } = info;
  const lum = (i) => { const p = i * C; return Math.min(data[p], data[p + 1], data[p + 2]); };
  const isBackdrop = (i) => {
    const p = i * C;
    const lo = Math.min(data[p], data[p + 1], data[p + 2]);
    return Math.max(data[p], data[p + 1], data[p + 2]) - lo <= band.chromaMax && lo >= band.brightMin;
  };
  const bg = new Uint8Array(W * H);
  const stack = [];
  const push = (i) => { if (!bg[i] && isBackdrop(i)) { bg[i] = 1; stack.push(i); } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (stack.length) {
    const i = stack.pop();
    const x = i % W, y = (i / W) | 0;
    if (x > 0) push(i - 1);
    if (x < W - 1) push(i + 1);
    if (y > 0) push(i - W);
    if (y < H - 1) push(i + W);
  }
  const islands = restoreArt(data, info, bg, keepLargest(bg, W, H), "light", band);

  // The checker's cell size and tones, read off the border rows.
  const runs = [], vals = [];
  for (const y of [0, 1, 2, H - 3, H - 2, H - 1]) {
    let run = 0, prev = null;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!isBackdrop(i)) { prev = null; run = 0; continue; }
      const v = lum(i);
      vals.push(v);
      if (prev !== null && Math.abs(v - prev) > 12) { if (run >= 3) runs.push(run); run = 1; } else run++;
      prev = v;
    }
  }
  runs.sort((a, b) => a - b);
  vals.sort((a, b) => a - b);
  const cell = runs[Math.floor(runs.length / 2)] ?? 8;
  const step = vals[Math.floor(vals.length * 0.9)] - vals[Math.floor(vals.length * 0.1)];

  let pockets = 0, pocketPx = 0;
  const seen = new Uint8Array(W * H);
  for (let s0 = 0; s0 < W * H; s0++) {
    if (bg[s0] || seen[s0] || !isBackdrop(s0)) continue;
    const blob = [s0];
    seen[s0] = 1;
    for (let k = 0; k < blob.length; k++) {
      const i = blob[k];
      const x = i % W, y = (i / W) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
        if (j < 0 || seen[j] || bg[j] || !isBackdrop(j)) continue;
        seen[j] = 1;
        blob.push(j);
      }
    }
    if (blob.length < 64 || step < 12) continue;
    const inBlob = new Set(blob);
    let best = 0;
    for (const s of [cell - 1, cell, cell + 1, cell + 2, cell + 3].filter((v) => v >= 3)) {
      let n = 0, yes = 0;
      for (const i of blob) {
        const x = i % W, y = (i / W) | 0;
        let tested = false, hit = false;
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          const x2 = x + dx * 2 * s, y2 = y + dy * 2 * s;
          if (x2 >= W || y2 >= H) continue;
          const j1 = (y + dy * s) * W + x + dx * s, j2 = y2 * W + x2;
          if (!inBlob.has(j1) || !inBlob.has(j2)) continue;
          tested = true;
          if (Math.abs(lum(i) - lum(j1)) > 0.5 * step && Math.abs(lum(i) - lum(j2)) < 0.3 * step) hit = true;
        }
        if (tested) { n++; if (hit) yes++; }
      }
      if (n >= 32) best = Math.max(best, yes / n);
    }
    if (best < 0.4) continue;
    for (const i of blob) bg[i] = 1;
    pockets++;
    pocketPx += blob.length;
  }

  // The antialiased pale ring, exactly as the library cuts it.
  const fringe = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (bg[i]) continue;
      if (!((x > 0 && bg[i - 1]) || (x < W - 1 && bg[i + 1]) || (y > 0 && bg[i - W]) || (y < H - 1 && bg[i + W]))) continue;
      const p = i * C;
      const r = data[p], g = data[p + 1], b = data[p + 2];
      if (Math.min(r, g, b) >= 140 && Math.max(r, g, b) - Math.min(r, g, b) <= 40) fringe.push(i);
    }
  }
  for (const i of fringe) bg[i] = 1;
  return { bg, islands, pockets, pocketPx };
}

/** The black-backdrop flood: near-black connected to the border, then pockets. */
function cutBlack(data, info) {
  const { width: W, height: H, channels: C } = info;
  const isBlack = (i, max) => {
    const p = i * C;
    return Math.max(data[p], data[p + 1], data[p + 2]) <= max;
  };
  /* The backdrop is exact black (0-1). The creatures' own outlines and shadow
     fills run from 2 upward, so a flood looser than this walks along an
     outline into the body — at 24 it ate toughtilemk2_red whole. */
  const bg = new Uint8Array(W * H);
  const stack = [];
  const push = (i) => {
    if (bg[i] || !isBlack(i, 2)) return;
    bg[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (stack.length) {
    const i = stack.pop();
    const x = i % W, y = (i / W) | 0;
    if (x > 0) push(i - 1);
    if (x < W - 1) push(i + 1);
    if (y > 0) push(i - W);
    if (y < H - 1) push(i + W);
  }
  const islands = restoreArt(data, info, bg, keepLargest(bg, W, H), "black");
  /* An enclosed pocket (the gap between a leg and the body) is only backdrop
     when it is the backdrop's own black — (0,0,0) within a few levels — and big
     enough not to be a shadow the artist painted. */
  let pockets = 0, pocketPx = 0;
  const seen = new Uint8Array(W * H);
  for (let s = 0; s < W * H; s++) {
    if (bg[s] || seen[s] || !isBlack(s, 2)) continue;
    const blob = [s];
    seen[s] = 1;
    for (let k = 0; k < blob.length; k++) {
      const i = blob[k];
      const x = i % W, y = (i / W) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
        if (j < 0 || seen[j] || bg[j] || !isBlack(j, 2)) continue;
        seen[j] = 1;
        blob.push(j);
      }
    }
    if (blob.length < 1500) continue;
    for (const i of blob) bg[i] = 1;
    pockets++;
    pocketPx += blob.length;
  }
  return { bg, islands, pockets, pocketPx };
}

/**
 * The largest-component pass throws away droplets, sparks and bolts that float
 * free of the body — real artwork. Put back every dropped piece of a useful size
 * that does not look like backdrop: on a checker, a piece mostly of bright greys
 * is a scrap of checker; on black, a piece that is mostly near-black is noise.
 * Returns the pixels still dropped.
 */
function restoreArt(data, info, bg, dropped, kind, band) {
  const { width: W, height: H, channels: C } = info;
  if (!dropped.length) return 0;
  const cand = new Uint8Array(W * H);
  for (const i of dropped) cand[i] = 1;
  const seen = new Uint8Array(W * H);
  let still = 0;
  for (const s of dropped) {
    if (seen[s]) continue;
    const blob = [s];
    seen[s] = 1;
    for (let k = 0; k < blob.length; k++) {
      const i = blob[k];
      const x = i % W, y = (i / W) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
        if (j < 0 || seen[j] || !cand[j]) continue;
        seen[j] = 1;
        blob.push(j);
      }
    }
    let backdropLike = 0;
    for (const i of blob) {
      const p = i * C;
      const r = data[p], g = data[p + 1], b = data[p + 2];
      const lo = Math.min(r, g, b), hi = Math.max(r, g, b);
      if (kind === "light" ? hi - lo <= 24 && lo >= band.brightMin - 30 : hi <= 20) backdropLike++;
    }
    if (blob.length >= 150 && backdropLike / blob.length < 0.5) {
      for (const i of blob) bg[i] = 0;
    } else {
      still += blob.length;
    }
  }
  return still;
}

/** Drop every figure component but the largest; returns the dropped pixels. */
function keepLargest(bg, W, H) {
  const label = new Int32Array(W * H).fill(-1);
  let best = -1, bestSize = 0, next = 0;
  for (let s = 0; s < W * H; s++) {
    if (bg[s] || label[s] !== -1) continue;
    const id = next++;
    const q = [s];
    label[s] = id;
    let size = 0;
    while (q.length) {
      const i = q.pop();
      size++;
      const x = i % W, y = (i / W) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
        if (j < 0 || bg[j] || label[j] !== -1) continue;
        label[j] = id;
        q.push(j);
      }
    }
    if (size > bestSize) { bestSize = size; best = id; }
  }
  const dropped = [];
  for (let i = 0; i < W * H; i++) if (!bg[i] && label[i] !== best) { bg[i] = 1; dropped.push(i); }
  return dropped;
}

// ---------------------------------------------------------------- checks --

function edgeStats(data, info, bg, kind, tones) {
  const { width: W, height: H, channels: C } = info;
  let edge = 0, grey = 0;
  const cells = new Map();
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (bg[i]) continue;
      if (!(bg[i - 1] || bg[i + 1] || bg[i - W] || bg[i + W])) continue;
      edge++;
      const p = i * C;
      const r = data[p], g = data[p + 1], b = data[p + 2];
      const lo = Math.min(r, g, b), hi = Math.max(r, g, b);
      const close = kind === "light"
        ? hi - lo <= 24 && lo >= tones.lo - 45
        : hi <= 50;
      if (close) {
        grey++;
        const k = `${(x / 128) | 0},${(y / 128) | 0}`;
        cells.set(k, (cells.get(k) ?? 0) + 1);
      }
    }
  }
  let worst = null;
  for (const [k, v] of cells) if (!worst || v > worst.v) worst = { k, v };
  const [cx, cy] = worst ? worst.k.split(",").map(Number) : [0, 0];
  return { edge, greyEdge: edge ? grey / edge : 0, worst: { x: cx * 128 + 64, y: cy * 128 + 64 } };
}

// ------------------------------------------------------------------ main --

async function rgbaFrom(data, info, bg) {
  const { width: W, height: H, channels: C } = info;
  const out = Buffer.alloc(W * H * 4);
  const hard = Buffer.alloc(W * H);
  for (let i = 0; i < W * H; i++) {
    out[i * 4] = data[i * C];
    out[i * 4 + 1] = data[i * C + 1];
    out[i * 4 + 2] = data[i * C + 2];
    hard[i] = bg[i] ? 0 : 255;
  }
  /* Soften the edge INWARD only: min(hard, blurred). Blurring outward would
     lift backdrop pixels back to partial opacity and ring the figure in them. */
  /* extractChannel: sharp hands a blurred one-channel buffer back as THREE
     channels, and indexing that as one put every alpha value in the wrong
     place — the first cut shipped figures that were two-thirds see-through. */
  const soft = await sharp(hard, { raw: { width: W, height: H, channels: 1 } }).blur(0.7).extractChannel(0).raw().toBuffer();
  if (soft.length !== W * H) throw new Error(`soft alpha is ${soft.length} bytes, expected ${W * H}`);
  for (let i = 0; i < W * H; i++) out[i * 4 + 3] = Math.min(hard[i], soft[i]);
  return out;
}

async function main() {
  if (!args[0]) {
    console.error("usage: node scripts/intake-cut.mjs <source-dir> [--review <dir>]");
    process.exit(2);
  }
  const files = (await readdir(SRC)).filter((f) => /\.png$/.test(f)).sort();
  const report = [];
  for (const f of files) {
    const src = path.join(SRC, f);
    const meta = await sharp(src).metadata();
    if (meta.hasAlpha) continue;
    const { data, info } = await sharp(src).raw().toBuffer({ resolveWithObject: true });
    const { width: W, height: H, channels: C } = info;
    const cls = classify(data, W, H, C);
    if (!cls) {
      report.push({ file: f, kind: "unknown", doubtful: true, reasons: ["border is neither a light checker nor black — not cut"] });
      continue;
    }
    let bg, islands, pockets, pocketPx;
    if (cls.kind === "light") {
      ({ bg, islands, pockets, pocketPx } = cutChecker(data, info, cls.band));
    } else {
      ({ bg, islands, pockets, pocketPx } = cutBlack(data, info));
    }
    let figure = 0;
    for (let i = 0; i < W * H; i++) if (!bg[i]) figure++;
    const edge = edgeStats(data, info, bg, cls.kind, cls.tones);
    const rgba = await rgbaFrom(data, info, bg);
    await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(OUT, f));
    report.push({
      file: f, kind: cls.kind, band: cls.band ?? null, tones: cls.tones, W, H,
      figure: +(figure / (W * H)).toFixed(3),
      islands: +(islands / Math.max(1, figure)).toFixed(4),
      pockets, pocketPx,
      greyEdge: +edge.greyEdge.toFixed(3), worst: edge.worst,
    });
  }

  /* NO sibling comparison: the red renders in this intake are separate
     drawings (another pose, often another palette), not recolours of the blue,
     so their masks agreeing or not says nothing about either cut. */
  for (const r of report) {
    if (r.kind === "unknown") continue;
    const reasons = [];
    if (r.kind === "light" && r.greyEdge > DOUBT.greyEdgeMax) reasons.push(`${Math.round(r.greyEdge * 100)}% of the new edge is checker-grey — creature colour close to the backdrop`);
    if (r.islands > DOUBT.islandsMax) reasons.push(`${(r.islands * 100).toFixed(1)}% of the figure dropped as backdrop-like detached pieces`);
    if (r.kind === "black" && r.pockets) reasons.push(`${r.pockets} enclosed pure-black pocket(s) cut (${r.pocketPx}px) — backdrop, or a painted shadow?`);
    if (r.figure < 0.12 || r.figure > 0.9) reasons.push(`figure is ${Math.round(r.figure * 100)}% of the frame`);
    r.reasons = reasons;
    r.doubtful = reasons.length > 0;
  }

  if (REVIEW) {
    await mkdir(REVIEW, { recursive: true });
    for (const r of report.filter((x) => x.doubtful && x.kind !== "unknown")) await triptych(r);
  }
  await writeFile(path.join(ROOT, ".scratch", "intake-cut.json"), JSON.stringify(report, null, 1));
  const light = report.filter((r) => r.kind === "light").length;
  const black = report.filter((r) => r.kind === "black").length;
  console.log(`cut ${report.length}: ${light} light checker, ${black} black, ${report.filter((r) => r.kind === "unknown").length} unknown`);
  console.log(`doubtful ${report.filter((r) => r.doubtful).length}`);
  for (const r of report.filter((x) => x.doubtful)) console.log(`  ${r.file.padEnd(26)} ${r.reasons.join("; ")}`);
}

async function triptych(r) {
  const H0 = 420;
  const src = path.join(SRC, r.file);
  const cut = path.join(OUT, r.file);
  const w = Math.round((r.W / r.H) * H0);
  const panel = async (bgc) =>
    sharp({ create: { width: w, height: H0, channels: 4, background: bgc } })
      .composite([{ input: await sharp(cut).resize(w, H0).toBuffer() }])
      .png().toBuffer();
  const orig = await sharp(src).resize(w, H0).png().toBuffer();
  const mag = await panel("#ff00ff");
  const voidp = await panel("#0a0e16");
  // 2x zoom of the worst edge region, original beside cut-on-magenta
  const Z = 200;
  const left = Math.max(0, Math.min(r.W - Z, r.worst.x - Z / 2));
  const top = Math.max(0, Math.min(r.H - Z, r.worst.y - Z / 2));
  const zo = await sharp(src).extract({ left, top, width: Z, height: Z }).resize(H0, H0, { kernel: "nearest" }).png().toBuffer();
  const zcut = await sharp(cut).extract({ left, top, width: Z, height: Z }).resize(H0, H0, { kernel: "nearest" }).png().toBuffer();
  const zc = await sharp({ create: { width: H0, height: H0, channels: 4, background: "#ff00ff" } })
    .composite([{ input: zcut }]).png().toBuffer();
  const total = w * 3 + H0 * 2 + 5 * 8;
  await sharp({ create: { width: total, height: H0, channels: 4, background: "#222" } })
    .composite([
      { input: orig, left: 0, top: 0 },
      { input: mag, left: w + 8, top: 0 },
      { input: voidp, left: 2 * (w + 8), top: 0 },
      { input: zo, left: 3 * (w + 8), top: 0 },
      { input: zc, left: 3 * (w + 8) + H0 + 8, top: 0 },
    ])
    .png().toFile(path.join(REVIEW, r.file));
}

await main();
