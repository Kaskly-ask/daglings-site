#!/usr/bin/env node
/**
 * Music: assets/BattleMusic/<id>.mp3 -> assets/music/<id>.m4a + <id>.ogg, each
 * a SEAMLESS LOOP, plus assets/music/manifest.json.
 *
 *   node scripts/make-music.mjs [--check] [--force]
 *
 * WHY A TRACK IS REBUILT RATHER THAN LOOPED AS DELIVERED. Every source arrives as
 * a song: an intro that builds and an ending that fades out over its last 3-6 s.
 * Looped as-is, the music dips to silence and jumps back to a quiet intro every
 * few minutes. So each track is cut to a LOOP BODY [S, E) chosen where the music
 * at E sounds like the music at S, and the seam is overlap-added:
 *
 *   out = crossfade(x[E .. E+C), x[S .. S+C))  +  x[S+C .. E)
 *
 * The file's last sample is x[E-1] and its first is (nearly) x[E] — sample-
 * continuous — and over C seconds it crossfades into the loop's own start.
 *
 * CHOOSING S AND E. Features at 100 frames a second — loudness, high-band
 * loudness and onset strength, each z-scored — and a 4 s window after each
 * candidate S is cross-correlated against every E between the end of the intro
 * and the start of the fade-out. Matching the onset pattern lines the beats up.
 * The pair is then refined to the sample by correlating raw waveform.
 *
 * WHAT IS CHECKED, and what is not. The seam is checked by numbers (the
 * waveform correlation at the join, the loudness either side of it, the size of
 * the sample step) and drawn as an image (docs/private/ops/music-seams/<id>.png:
 * the delivered file's own end->start join above, the built loop's below). It
 * has NOT been listened to: nothing here can hear. Those numbers say the join is
 * level and continuous; only an ear says it is musical.
 *
 * Sources and roles: assets/BattleMusic/playlists.json (hand-edited). Freshness
 * is scripts/lib/freshness.mjs: a track is current when its record holds the
 * source's content hash and this RECIPE.
 */

import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, mkdirSync, existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import ffmpeg from "ffmpeg-static";
import { ROOT, commit, hashFile, isMain, judge, jsonMatches, jsonText, rel, save, writeIfChanged } from "./lib/freshness.mjs";

const SRC = path.join(ROOT, "assets", "BattleMusic");
const OUT = path.join(ROOT, "assets", "music");
const SEAMS = path.join(ROOT, "docs", "private", "ops", "music-seams");
const PLAYLISTS = path.join(SRC, "playlists.json");

/** Bump when the code below changes what it writes. */
const RECIPE = 3;
const RATE = 48000;
/** The seam's crossfade, seconds. Long enough to hide a timbre change, short enough to keep a downbeat crisp. */
const XFADE = 1.0;
/** Encoders: AAC for Safari and everyone, Vorbis for a browser without AAC. */
const AAC = ["-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart"];
const OGG = ["-c:a", "libvorbis", "-q:a", "4"];
/** The shortest loop allowed: a minute, so a duel hears a piece, not a riff. */
const MIN_LOOP_S = 60;
/** Score charged per dB of level difference across the seam (see findLoop). */
const LEVEL_COST = 0.06;

// ------------------------------------------------------------------ audio --

function decode(file, rate, channels) {
  const r = spawnSync(ffmpeg, ["-v", "error", "-i", file, "-map", "0:a", "-ac", String(channels), "-ar", String(rate), "-f", "f32le", "-"], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`ffmpeg could not decode ${file}: ${r.stderr}`);
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.byteLength));
}

function encode(pcm, args, dst) {
  const r = spawnSync(ffmpeg, ["-v", "error", "-y", "-f", "f32le", "-ar", String(RATE), "-ac", "2", "-i", "-", ...args, dst], { input: Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength), maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`ffmpeg could not encode ${dst}: ${r.stderr}`);
}

// --------------------------------------------------------------- features --

const FPS = 100;

/** Per-frame features of a mono signal: [loudness, high-band loudness, onset], z-scored. */
function features(mono, rate) {
  const hop = Math.round(rate / FPS);
  const n = Math.floor(mono.length / hop);
  const L = new Float32Array(n), H = new Float32Array(n), O = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    let s = 0, h = 0;
    for (let i = f * hop, e = i + hop; i < e; i++) {
      const x = mono[i];
      s += x * x;
      const d = x - (i ? mono[i - 1] : 0);
      h += d * d;
    }
    L[f] = Math.log(s / hop + 1e-9);
    H[f] = Math.log(h / hop + 1e-9);
    O[f] = f ? Math.max(0, L[f] - L[f - 1]) : 0;
  }
  for (const a of [L, H, O]) {
    let m = 0; for (const v of a) m += v; m /= a.length;
    let v2 = 0; for (const v of a) v2 += (v - m) ** 2; const sd = Math.sqrt(v2 / a.length) || 1;
    for (let i = 0; i < a.length; i++) a[i] = (a[i] - m) / sd;
  }
  return { L, H, O, n };
}

/** Loudness in dB, smoothed over `win` frames. */
function smoothDb(mono, rate, win) {
  const hop = Math.round(rate / FPS);
  const n = Math.floor(mono.length / hop);
  const p = new Float64Array(n);
  for (let f = 0; f < n; f++) { let s = 0; for (let i = f * hop; i < (f + 1) * hop; i++) s += mono[i] * mono[i]; p[f] = s / hop; }
  const out = new Float32Array(n);
  let acc = 0;
  for (let f = 0; f < n; f++) {
    acc += p[f];
    if (f >= win) acc -= p[f - win];
    out[f] = 10 * Math.log10(acc / Math.min(f + 1, win) + 1e-12);
  }
  return out;
}

/** Pearson correlation of feature windows starting at a and b, `len` frames. */
function ncc(F, a, b, len) {
  let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, k = 0;
  for (const A of [F.L, F.H, F.O]) {
    for (let i = 0; i < len; i++) {
      const x = A[a + i], y = A[b + i];
      sa += x; sb += y; saa += x * x; sbb += y * y; sab += x * y; k++;
    }
  }
  const cov = sab - (sa * sb) / k;
  const den = Math.sqrt((saa - (sa * sa) / k) * (sbb - (sb * sb) / k)) || 1e-9;
  return cov / den;
}

/** Find the loop [S, E) in frames. */
function findLoop(mono) {
  const F = features(mono, RATE);
  const db = smoothDb(mono, RATE, FPS); // 1 s
  const sorted = [...db].sort((a, b) => a - b);
  const median = sorted[sorted.length >> 1];
  const loud = (f) => db[f] >= median - 4;
  let first = 0; while (first < F.n && !loud(first)) first++;
  let last = F.n - 1; while (last > 0 && !loud(last)) last--;
  // The fade starts where the smoothed level last sits near the median.
  const xf = Math.round(XFADE * FPS);
  const WIN = 4 * FPS;
  const eHi = last - xf - WIN; // room for the crossfade tail and the window after E
  const eLo = Math.max(first + MIN_LOOP_S * FPS, eHi - 45 * FPS);
  const sLo = first, sHi = Math.min(first + 40 * FPS, eLo - MIN_LOOP_S * FPS);
  if (eHi <= eLo || sHi <= sLo) throw new Error("track too short for a loop of " + MIN_LOOP_S + " s");
  /* SHAPE AND LEVEL. The correlation is of z-scored features, so it matches the
     rhythm and the timbre and is blind to absolute loudness — the first build
     found good rhythmic matches that stepped 4 dB down at the join. So the
     score also charges LEVEL_COST per dB between what is heard either side of
     the seam: the 2 s BEFORE E, and the 2 s after S. */
  const lvl = smoothDb(mono, RATE, 2 * FPS); // value at f = mean of the 2 s ending at f
  const after = (f) => lvl[Math.min(lvl.length - 1, f + 2 * FPS)];
  const before = (f) => lvl[f];
  const score = (s, e) => ncc(F, s, e, WIN) - LEVEL_COST * Math.abs(after(s) - before(e));
  let best = { score: -9, s: sLo, e: eHi };
  for (let s = sLo; s <= sHi; s += 25) {
    for (let e = eLo; e <= eHi; e++) {
      const c = score(s, e);
      if (c > best.score) best = { score: c, s, e };
    }
  }
  // Refine S at frame resolution around the coarse best.
  for (let s = Math.max(sLo, best.s - 25); s <= Math.min(sHi, best.s + 25); s++) {
    for (let e = Math.max(eLo, best.e - 30); e <= Math.min(eHi, best.e + 30); e++) {
      const c = score(s, e);
      if (c > best.score) best = { score: c, s, e };
    }
  }
  return { ...best, ncc: ncc(F, best.s, best.e, WIN), levelDiff: after(best.s) - before(best.e), first, last, median };
}

/** Sample-precise E for a given S: correlate raw waveform within +-10 ms. */
function refineSamples(mono, S, E) {
  const win = Math.round(0.05 * RATE), span = Math.round(0.01 * RATE);
  let best = { lag: 0, c: -2 };
  for (let lag = -span; lag <= span; lag++) {
    let sab = 0, saa = 0, sbb = 0;
    for (let i = 0; i < win; i++) {
      const a = mono[S + i], b = mono[E + lag + i];
      sab += a * b; saa += a * a; sbb += b * b;
    }
    const c = sab / (Math.sqrt(saa * sbb) || 1e-9);
    if (c > best.c) best = { lag, c };
  }
  return { E: E + best.lag, waveCorr: best.c };
}

/** Build the looping stereo PCM from the decoded stereo source. */
function buildLoop(st, S, E) {
  const C = Math.round(XFADE * RATE);
  const n = E - S;
  const out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    for (let ch = 0; ch < 2; ch++) {
      const head = st[(S + i) * 2 + ch];
      if (i < C) {
        // Equal-power: the tail (continuing from E) fades out as the head fades in.
        const t = i / C;
        const fi = Math.sin((t * Math.PI) / 2), fo = Math.cos((t * Math.PI) / 2);
        out[i * 2 + ch] = head * fi + st[(E + i) * 2 + ch] * fo;
      } else {
        out[i * 2 + ch] = head;
      }
    }
  }
  return out;
}

// ------------------------------------------------------------ seam report --

const rmsDb = (a, from, to, stride = 1, off = 0) => {
  let s = 0, k = 0;
  for (let i = from; i < to; i++) { const x = a[i * stride + off]; s += x * x; k++; }
  return 10 * Math.log10(s / Math.max(1, k) + 1e-12);
};

/** Loudness 1 s before vs 1 s after a wrap, and the sample step at it. */
function seamNumbers(st, frames) {
  const one = RATE;
  const before = rmsDb(st, frames - one, frames, 2, 0);
  const after = rmsDb(st, 0, one, 2, 0);
  const step = Math.max(Math.abs(st[(frames - 1) * 2] - st[0]), Math.abs(st[(frames - 1) * 2 + 1] - st[1]));
  return { beforeDb: +before.toFixed(1), afterDb: +after.toFixed(1), jumpDb: +(after - before).toFixed(1), sampleStep: +step.toFixed(4) };
}

/** A waveform of the 3 s either side of a wrap, min/max per column, seam marked. */
async function seamImage(st, frames, label) {
  const W = 1200, H = 160, sec = 3, total = sec * 2 * RATE;
  const cols = [];
  for (let x = 0; x < W; x++) {
    const a = Math.floor((x / W) * total), b = Math.floor(((x + 1) / W) * total);
    let lo = 1, hi = -1;
    for (let j = a; j < b; j++) {
      const idx = j < sec * RATE ? frames - sec * RATE + j : j - sec * RATE;
      const v = (st[idx * 2] + st[idx * 2 + 1]) / 2;
      if (v < lo) lo = v; if (v > hi) hi = v;
    }
    cols.push([lo, hi]);
  }
  const y = (v) => (H / 2 - v * (H / 2 - 6)).toFixed(1);
  const bars = cols.map(([lo, hi], x) => `<line x1="${x}" x2="${x}" y1="${y(hi)}" y2="${y(lo)}" />`).join("");
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H + 22}">
    <rect width="100%" height="100%" fill="#0a0e16"/>
    <g stroke="#5ff2d0" stroke-width="1">${bars}</g>
    <line x1="${W / 2}" x2="${W / 2}" y1="0" y2="${H}" stroke="#ff3b3b" stroke-width="2"/>
    <text x="6" y="${H + 16}" fill="#d8e2ee" font-family="sans-serif" font-size="13">${label} — 3 s before | seam | 3 s after</text>
  </svg>`);
}

// ------------------------------------------------------------------- run --

export async function run({ check = false, force = false } = {}) {
  const lists = JSON.parse(readFileSync(PLAYLISTS, "utf8"));
  if (!check) { mkdirSync(OUT, { recursive: true }); mkdirSync(SEAMS, { recursive: true }); }
  const ids = Object.keys(lists.tracks);
  let made = 0, skipped = 0;
  const report = [];
  const loops = {};
  const prevManifest = existsSync(path.join(OUT, "manifest.json"))
    ? JSON.parse(readFileSync(path.join(OUT, "manifest.json"), "utf8")) : { tracks: {} };

  for (const id of ids) {
    const src = path.join(SRC, `${id}.mp3`);
    if (!existsSync(src)) throw new Error(`playlists.json names ${id}, but ${rel(src)} is missing`);
    const outs = { m4a: path.join(OUT, `${id}.m4a`), ogg: path.join(OUT, `${id}.ogg`), seam: path.join(SEAMS, `${id}.png`) };
    const spec = (kind) => ({ by: "make-music", inputs: [src], recipe: { RECIPE, RATE, XFADE, MIN_LOOP_S, LEVEL_COST, kind, enc: kind === "m4a" ? AAC : kind === "ogg" ? OGG : "png" } });
    const verdicts = Object.fromEntries(Object.entries(outs).map(([k, f]) => [k, judge(f, spec(k))]));
    const fresh = !force && Object.values(verdicts).every((v) => v.fresh) && prevManifest.tracks?.[id]?.loop;
    if (fresh) { skipped++; loops[id] = prevManifest.tracks[id].loop; continue; }
    if (check) {
      made++;
      for (const [k, v] of Object.entries(verdicts)) if (!v.fresh) report.push(`  STALE  ${rel(outs[k])}  (${v.reason})`);
      continue;
    }

    const st = decode(src, RATE, 2);
    const mono = new Float32Array(st.length / 2);
    for (let i = 0; i < mono.length; i++) mono[i] = (st[i * 2] + st[i * 2 + 1]) / 2;
    const L = findLoop(mono);
    const hop = RATE / FPS;
    const S = L.s * hop;
    const { E, waveCorr } = refineSamples(mono, S, L.e * hop);
    const loop = buildLoop(st, S, E);
    const frames = loop.length / 2;
    const before = seamNumbers(st, st.length / 2);
    const after = seamNumbers(loop, frames);

    encode(loop, AAC, outs.m4a); commit(outs.m4a, verdicts.m4a.want);
    encode(loop, OGG, outs.ogg); commit(outs.ogg, verdicts.ogg.want);
    const top = await sharp(await seamImage(st, st.length / 2, "AS DELIVERED: end -> start")).png().toBuffer();
    const bottom = await sharp(await seamImage(loop, frames, "BUILT LOOP: end -> start")).png().toBuffer();
    await sharp({ create: { width: 1200, height: 2 * 182 + 8, channels: 3, background: "#000" } })
      .composite([{ input: top, top: 0, left: 0 }, { input: bottom, top: 190, left: 0 }]).png().toFile(outs.seam);
    commit(outs.seam, verdicts.seam.want);

    loops[id] = {
      start: +(S / RATE).toFixed(3), end: +(E / RATE).toFixed(3), seconds: +(frames / RATE).toFixed(3),
      crossfade: XFADE, matchScore: +L.ncc.toFixed(3), levelDiffDb: +L.levelDiff.toFixed(1), waveCorr: +waveCorr.toFixed(3),
      seamDelivered: before, seamBuilt: after,
    };
    made++;
    report.push(`  ${id.padEnd(20)} loop ${loops[id].start}s -> ${loops[id].end}s (${loops[id].seconds}s)  match ${loops[id].matchScore}  wave ${loops[id].waveCorr}\n` +
      `${" ".repeat(22)}seam as delivered ${before.beforeDb} -> ${before.afterDb} dB (step ${before.sampleStep}); built ${after.beforeDb} -> ${after.afterDb} dB (step ${after.sampleStep})`);
  }

  // The manifest: every track's URLs with a content ?v=, its loop, and the roles.
  const url = (f) => `${rel(f)}?v=${(hashFile(f) ?? "").slice(0, 10)}`;
  const manifest = {
    about: "Written by scripts/make-music.mjs from assets/BattleMusic/playlists.json. Do not edit by hand.",
    tracks: Object.fromEntries(ids.map((id) => [id, {
      title: lists.tracks[id].title,
      m4a: existsSync(path.join(OUT, `${id}.m4a`)) ? url(path.join(OUT, `${id}.m4a`)) : null,
      ogg: existsSync(path.join(OUT, `${id}.ogg`)) ? url(path.join(OUT, `${id}.ogg`)) : null,
      loop: loops[id] ?? prevManifest.tracks?.[id]?.loop ?? null,
    }])),
    battle: lists.battle,
    menu: lists.menu,
    duelists: lists.duelists,
  };
  const mf = path.join(OUT, "manifest.json");
  if (!jsonMatches(mf, manifest)) {
    if (check) { made++; report.push(`  STALE  ${rel(mf)}`); }
    else writeIfChanged(mf, jsonText(manifest));
  }

  console.log("music -> assets/music/");
  if (report.length) console.log(report.join("\n"));
  console.log(check ? `  ${made} stale, ${skipped} up to date` : `  ${made} written, ${skipped} up to date`);
  if (!check) save();
  return check ? made : 0;
}

if (isMain(import.meta.url)) {
  const argv = process.argv;
  process.exitCode = (await run({ check: argv.includes("--check"), force: argv.includes("--force") })) ? 1 : 0;
}
