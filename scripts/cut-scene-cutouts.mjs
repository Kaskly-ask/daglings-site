/**
 * Story Mode's scene art: source PNGs in, web-sized WebP and a manifest out.
 *
 *   node scripts/cut-scene-cutouts.mjs [--check] [--force]
 *
 * NAMED FOR SCENES ON PURPOSE. The card-compositing branch reads the same
 * creature cutouts (assets/Daglings_NoBackground/) for a different job and
 * owns its own script; this one only ever writes under assets/scene/ and
 * data/scene.json, so the two cannot overwrite each other's output.
 *
 * WHAT IT READS — every folder is a SLOT, and an empty or missing folder is
 * normal. The cutscene player falls back to what exists for anything absent,
 * so a new image is "drop the PNG in, run `npm run assets`" and nothing waits
 * on the art. docs/private/ops/AUDIT_CUTSCENES.md lists every slot by filename.
 *
 *   assets/Daglings_NoBackground/<species>_<blue|red>.png
 *       a creature standing in a scene as itself. TRIMMED to its silhouette,
 *       because a creature has to stand on the scene's floor and each source
 *       places its figure differently inside a 3:4 frame.
 *   assets/scene-src/poses/<species>_<pose>.png
 *       a creature doing something the card art cannot (a shell set down, a
 *       hammer mid-swing). Trimmed like a cutout.
 *   assets/scene-src/expressions/<duelist-id>_<expression>.png
 *       a duelist's face for a mood. NOT trimmed: it must register exactly on
 *       the neutral portrait (same 1086x1448 frame) or the swap jumps.
 *   assets/scene-src/stills/<name>.png
 *       a full-bleed backdrop (the notebook, the rig at night, Daglabs).
 *   assets/masterbackgroundimage/*_<blue|red>.png
 *       the master voids, used behind a duelist.
 *
 * THE COUNT IS WRITTEN DOWN NOWHERE. data/scene.json is generated from what
 * exists, and the site reads it rather than a species list — the roster will
 * grow well past 35 and a cutout that lands for species 60 appears in scenes
 * with no code change. Every URL in it carries a `?v=` content hash, the same
 * bargain assets/daglings/manifest.json makes with the service worker: a
 * changed file is a changed URL, so cache-first can never serve stale art.
 *
 * FRESHNESS is the same one rule as every other cut script
 * (scripts/lib/freshness.mjs): a derivative is current when the sources.json
 * beside it records its source's content hash and its slot's recipe, and both
 * still match. The manifest is current when it reads exactly as a build would
 * write it — computed here from the delivered files, compared as data — so a
 * deleted PNG is caught too, not just an edited one.
 */

import sharp from "sharp";
import fs from "node:fs";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { cutBackdrop, hasBakedBackdrop } from "./lib/cut-backdrop.mjs";
import { SIDECAR, commit, forget, isMain, jsonMatches, jsonText, judge, markStale, rel, save, writeIfChanged } from "./lib/freshness.mjs";
import { pool } from "./lib/pool.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "assets/scene");
const MANIFEST = path.join(ROOT, "data/scene.json");
const BACKDROP_LIB = path.join(ROOT, "scripts/lib/cut-backdrop.mjs");

/** Bump when the cutting code in this file changes, so every scene file is redone. */
const RECIPE = 1;

/**
 * The slots. `sizes` are the delivered long-edge-or-height pixels:
 *
 *   figures (cutouts, poses) by HEIGHT — 400 and 800. A creature stands at up
 *     to ~40vh in a scene: ~340 CSS px at 1440x900, ~200 on a phone. 2x the
 *     largest placement, the same multiple cut-portraits.mjs uses.
 *   expressions by WIDTH — 720, the cutscene portrait size. They replace the
 *     720w neutral portrait in place, so they are cut exactly like it.
 *   stills by WIDTH — 1600, voids 1080 (their source size). A full-screen backdrop under a scrim and
 *     a vignette; there is no 2x, because nothing in it is ever read closely.
 */
const SLOTS = [
  {
    kind: "creatures",
    dir: "assets/Daglings_NoBackground",
    re: /^([a-z0-9-]+)_(blue|red)\.png$/,
    trim: true,
    by: "height",
    sizes: [400, 800],
  },
  {
    kind: "poses",
    dir: "assets/scene-src/poses",
    re: /^([a-z0-9-]+)_([a-z0-9-]+)\.png$/,
    trim: true,
    by: "height",
    sizes: [400, 800],
  },
  {
    kind: "expressions",
    dir: "assets/scene-src/expressions",
    re: /^([a-z0-9-]+)_([a-z0-9-]+)\.png$/,
    trim: false,
    cut: true,
    by: "width",
    sizes: [720],
  },
  {
    kind: "stills",
    dir: "assets/scene-src/stills",
    re: /^([a-z0-9-]+)\.png$/,
    trim: false,
    opaque: true,
    by: "width",
    sizes: [1600],
  },
  {
    kind: "voids",
    dir: "assets/masterbackgroundimage",
    re: /^([a-z0-9_-]+)_(blue|red)\.png$/,
    trim: false,
    opaque: true,
    by: "width",
    /* 1080, not 1600: the masters are ~1100px square-ish renders, and cutting
       them larger would be upscaling a soft void for no gain. */
    sizes: [1080],
  },
];

/** Every source a slot holds, as { file, key, sub }. */
function sourcesOf(slot) {
  const dir = path.join(ROOT, slot.dir);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .map((file) => ({ file, m: file.match(slot.re) }))
    .filter((x) => x.m)
    .map(({ file, m }) => ({ file, key: m[1], sub: m[2] ?? null }))
    .sort((a, b) => a.file.localeCompare(b.file));
}

const stem = (file) => path.basename(file, ".png");
const outFor = (slot, file, size) => path.join(OUT, slot.kind, `${stem(file)}-${size}.webp`);
/** What one delivered size is built from (scripts/lib/freshness.mjs). The
    checker cut is shared code, so it is an input wherever a slot uses it. */
const specFor = (slot, s, size) => ({
  by: "cut-scene-cutouts",
  inputs: [path.join(ROOT, slot.dir, s.file), ...(slot.cut ? [BACKDROP_LIB] : [])],
  recipe: { RECIPE, kind: slot.kind, trim: slot.trim, cut: !!slot.cut, opaque: !!slot.opaque, by: slot.by, size },
});

/** Every stale delivered file, and the manifest if it would change. Same code
    path as a build: the manifest is compared against what build() would write. */
async function staleList() {
  const stale = [];
  for (const slot of SLOTS) {
    for (const s of sourcesOf(slot)) {
      for (const size of slot.sizes) {
        const out = outFor(slot, s.file, size);
        const v = judge(out, specFor(slot, s, size));
        if (!v.fresh) stale.push(`${rel(out)}  (${v.reason})`);
      }
    }
  }
  if (!jsonMatches(MANIFEST, await manifestFor())) {
    stale.push(`${rel(MANIFEST)}  (does not match the delivered files)`);
    markStale(rel(MANIFEST), "does not match the delivered files");
  }
  return stale;
}

/** RGBA pixels of a source, with a baked checkerboard cut out if it has one. */
async function pixels(src, { cut }) {
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H, channels: C } = info;
  if (!cut) return { data, W, H };
  // Ask the ORIGINAL, as cut-portraits.mjs does: ensureAlpha fabricates an
  // opaque channel for a three-channel file.
  const raw = await sharp(src).raw().toBuffer({ resolveWithObject: true });
  if (!hasBakedBackdrop(raw.data, raw.info).baked) return { data, W, H };
  const { bg } = cutBackdrop(data, info);
  const rgba = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    rgba[i * 4] = data[i * C];
    rgba[i * 4 + 1] = data[i * C + 1];
    rgba[i * 4 + 2] = data[i * C + 2];
    rgba[i * 4 + 3] = bg[i] ? 0 : data[i * C + 3];
  }
  return { data: rgba, W, H };
}

/**
 * The bounding box of everything opaque enough to be the figure. A threshold
 * of 24, not 1: these renders carry a faint glow halo that is technically
 * non-transparent for a long way out, and trimming to it leaves the creature
 * floating in a margin it does not look like it has.
 */
function inkBox(data, W, H) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * 4 + 3] > 24) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return { left: 0, top: 0, width: W, height: H };
  const pad = Math.round(Math.max(W, H) * 0.01);
  const left = Math.max(0, x0 - pad);
  const top = Math.max(0, y0 - pad);
  return {
    left,
    top,
    width: Math.min(W, x1 + pad + 1) - left,
    height: Math.min(H, y1 + pad + 1) - top,
  };
}

const hash = (file) => crypto.createHash("sha1").update(fs.readFileSync(file)).digest("hex").slice(0, 10);

async function cutOne(slot, s) {
  const src = path.join(ROOT, slot.dir, s.file);
  fs.mkdirSync(path.join(OUT, slot.kind), { recursive: true });
  const { data, W, H } = await pixels(src, { cut: !!slot.cut });
  let img = sharp(data, { raw: { width: W, height: H, channels: 4 } });
  let w = W, h = H;
  if (slot.trim) {
    const box = inkBox(data, W, H);
    img = sharp(await img.extract(box).png().toBuffer());
    w = box.width;
    h = box.height;
  }
  const files = {};
  for (const size of slot.sizes) {
    const out = outFor(slot, s.file, size);
    const tw = slot.by === "height" ? Math.round((size * w) / h) : size;
    const th = slot.by === "height" ? size : Math.round((size * h) / w);
    let pipe = img.clone().resize(tw, th, { kernel: "lanczos3", fit: "fill" });
    if (slot.opaque) pipe = pipe.flatten({ background: "#05080e" }).webp({ quality: 78, effort: 6 });
    else pipe = pipe.webp({ quality: 84, alphaQuality: 90, effort: 6 });
    await pipe.toFile(out);
    files[size] = out;
  }
  return { w, h, files };
}

/** The manifest entry for one cut source: URLs with content hashes, and shape.
    The shape is read off the LARGEST DELIVERED file, never the trim box. A
    fresh run has only the file, so a build that used the box and a run that
    used the 400px file wrote different aspects for the same art (0.7512 and
    0.75) — the committed manifest was a mix of both, and a check that compares
    the manifest as data would have disagreed with the build for ever. */
async function entryFor(slot, s) {
  const largest = outFor(slot, s.file, slot.sizes[slot.sizes.length - 1]);
  const meta = await sharp(largest).metadata();
  const e = { aspect: +(meta.width / meta.height).toFixed(4) };
  for (const size of slot.sizes) {
    const out = outFor(slot, s.file, size);
    e[`w${size}`] = `${rel(out)}?v=${hash(out)}`;
  }
  // `by` tells the page what the number means (a height for figures).
  e.by = slot.by;
  return e;
}

/** data/scene.json as it should read for the files delivered now. A source
    whose files are missing is left out (a check reports the files). */
async function manifestFor() {
  const man = {
    _comment:
      "GENERATED by scripts/cut-scene-cutouts.mjs. Do not hand-edit. The cutscene " +
      "player reads this rather than a species list: drop a PNG into a slot folder " +
      "(see docs/private/ops/AUDIT_CUTSCENES.md) and run `npm run assets`.",
    _sources: [],
    creatures: {},
    poses: {},
    expressions: {},
    stills: {},
    voids: {},
  };
  for (const slot of SLOTS) {
    for (const s of sourcesOf(slot)) {
      man._sources.push(`${slot.kind}/${s.file}`);
      if (!slot.sizes.every((size) => fs.existsSync(outFor(slot, s.file, size)))) continue;
      const entry = await entryFor(slot, s);
      const bucket = man[slot.kind];
      if (slot.kind === "stills") bucket[s.key] = entry;
      else (bucket[s.key] ??= {})[s.sub] = entry;
    }
  }
  return man;
}

async function build({ force }) {
  let written = 0;
  let bytes = 0;
  /* Each source writes only its own files, so they are cut a few at a time
     (lib/pool.mjs) and the lines printed after, in slot and file order. */
  const work = [];
  for (const slot of SLOTS) {
    for (const s of sourcesOf(slot)) {
      const judged = slot.sizes.map((size) => {
        const out = outFor(slot, s.file, size);
        return { out, ...judge(out, specFor(slot, s, size)) };
      });
      if (!force && judged.every((v) => v.fresh)) continue;
      work.push({ slot, s, judged });
    }
  }
  await pool(work, async ({ slot, s, judged }) => {
    await cutOne(slot, s);
    for (const v of judged) commit(v.out, v.want);
  });
  for (const { slot, s } of work) {
    written += slot.sizes.length;
    for (const size of slot.sizes) bytes += fs.statSync(outFor(slot, s.file, size)).size;
    console.log(`  ${slot.kind.padEnd(11)} ${s.file}`);
  }
  /* A source that was deleted leaves its WebPs behind; sweep them, so the
     folder is always exactly what the manifest says and nothing unlisted is
     deployed. The sidecar is the one other file that lives there. */
  for (const slot of SLOTS) {
    const dir = path.join(OUT, slot.kind);
    if (!fs.existsSync(dir)) continue;
    const keep = new Set(sourcesOf(slot).flatMap((s) => slot.sizes.map((n) => path.basename(outFor(slot, s.file, n)))));
    keep.add(SIDECAR);
    for (const f of fs.readdirSync(dir)) {
      if (!keep.has(f)) {
        fs.rmSync(path.join(dir, f));
        forget(path.join(dir, f));
        console.log(`  removed     ${slot.kind}/${f} (its source is gone)`);
      }
    }
  }
  save();
  const man = await manifestFor();
  const wrote = writeIfChanged(MANIFEST, jsonText(man));
  const n = man._sources.length;
  console.log(
    `scene art: ${n} source(s), ${written} file(s) written` +
      (written ? ` (${(bytes / 1024).toFixed(0)}KB)` : "") +
      (wrote ? ` -> ${rel(MANIFEST)}` : `, ${rel(MANIFEST)} unchanged`)
  );
}

export async function run({ check = false, force = false } = {}) {
  if (check) {
    const stale = await staleList();
    console.log(
      stale.length
        ? `scene art  STALE\n${stale.map((s) => `  ${s}`).join("\n")}\n\n` +
            `${stale.length} stale derivative(s). Run: npm run assets`
        : "scene art  up to date"
    );
    return stale.length ? 1 : 0;
  }
  if (!force && !(await staleList()).length) {
    console.log("scene art  up to date (--force to re-cut)");
    return 0;
  }
  await build({ force });
  return 0;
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
