/**
 * The campaign duelists' portraits: source PNG in, served WebP out.
 *
 *   node scripts/cut-portraits.mjs [--check] [--force]
 *
 * TWO THINGS ARRIVED IN THE FOLDER AND ONLY ONE OF THEM IS A PNG WITH ALPHA.
 * Eight of the ten came back from the renderer with real transparency; two —
 * Marrow Vey and Odile Rask — came back as three-channel images with the
 * transparency CHECKERBOARD flattened into them as ordinary pixels. So the
 * first thing this does is ask each file which it is (`hasBakedBackdrop`) and
 * cut the checker out of the ones that need it, rather than assuming either way
 * and silently mangling half the cast.
 *
 * THE FRAME IS NOT TRIMMED TO THE SILHOUETTE, which is the one place this
 * departs from cut-deck.mjs and cut-pack.mjs. Those are single objects and want
 * to fill their box. These are ten portraits shown in a row, and all ten arrive
 * at the same 1086x1448 with the figure composed inside it — so the framing is
 * already consistent, and trimming each to its own silhouette would destroy
 * exactly that: ten heads at ten different heights in a grid that is supposed
 * to read as a ladder.
 *
 * THE SITE COMPOSITES THE BACKGROUND, NOT THE IMAGE. Halloran's red void,
 * Seraphine's gold frame and everyone else's blue one are CSS on the slot, so
 * the cut-out figure is the only thing in the file. That is why the background
 * variant is a field in data/campaign.json and not a second render — and it is
 * what makes the same portrait usable on the ladder tile, in the cutscene and
 * on the battle HUD without three versions of it.
 *
 * SIZES. Two, matching the two places a portrait is drawn:
 *   360  the ladder tile and the battle HUD. The tile is at most ~180 CSS px.
 *   720  the cutscene, where the portrait stands at up to ~360 CSS px.
 * Both are 2x their largest placement. There is no 3x — these are flat
 * illustrations with large simple shapes, and the third multiple costs real
 * bytes on a phone to sharpen an edge nobody is looking at.
 */

import sharp from "sharp";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { cutBackdrop, hasBakedBackdrop } from "./lib/cut-backdrop.mjs";
import { commit, isMain, judge, rel, save } from "./lib/freshness.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "assets/NpcDuelests");
/* The checker cut is code in a shared lib; editing it can change a portrait,
   so it is an input like the render is (a baked render goes through it). */
const BACKDROP_LIB = path.join(ROOT, "scripts/lib/cut-backdrop.mjs");

/** Bump when the cutting code in this file changes, so every portrait is redone. */
const RECIPE = 1;

/** The encoder settings, recorded in each output's recipe. */
const WEBP = { quality: 88, alphaQuality: 92, effort: 6 };

/** The delivered widths. Referenced by js/campaign.js — keep them in step. */
export const SIZES = [360, 720];

const sources = () =>
  fs
    .readdirSync(DIR)
    .filter((f) => f.toLowerCase().endsWith(".png"))
    .sort();

/** `LabTech_Pell.png` at 360 -> `LabTech_Pell-360.webp`, beside the source. */
const outFor = (src, w) => path.join(DIR, `${path.basename(src, ".png")}-${w}.webp`);

/** What one delivered size is built from (scripts/lib/freshness.mjs). */
const specFor = (file, w) => ({
  by: "cut-portraits",
  inputs: [path.join(DIR, file), BACKDROP_LIB],
  recipe: { RECIPE, width: w, webp: WEBP },
});

/** Every derivative whose recorded inputs no longer match, or that is missing. */
function staleList() {
  const stale = [];
  for (const f of sources()) {
    for (const w of SIZES) {
      const out = outFor(f, w);
      const v = judge(out, specFor(f, w));
      if (!v.fresh) stale.push({ file: f, out, want: v.want, line: `${rel(out)}  (${v.reason})` });
    }
  }
  return stale;
}

async function cutOne(file) {
  const src = path.join(DIR, file);
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H, channels: C } = info;

  /* Ask the ORIGINAL, not the ensureAlpha copy: ensureAlpha fabricates an
     opaque channel for a three-channel file, which would make every baked
     render look like it already had alpha. */
  const raw = await sharp(src).raw().toBuffer({ resolveWithObject: true });
  const probe = hasBakedBackdrop(raw.data, raw.info);

  const rgba = Buffer.alloc(W * H * 4);
  let note;
  if (probe.baked) {
    const { bg, cutPx, islands, fringe, components, pockets, pocketPx } = cutBackdrop(data, info);
    for (let i = 0; i < W * H; i++) {
      const p = i * C;
      rgba[i * 4] = data[p];
      rgba[i * 4 + 1] = data[p + 1];
      rgba[i * 4 + 2] = data[p + 2];
      rgba[i * 4 + 3] = bg[i] ? 0 : data[p + 3];
    }
    note =
      `cut  ${((cutPx / (W * H)) * 100).toFixed(1)}% backdrop, ` +
      `${components} island(s) dropped (${islands}px), ` +
      `${pockets} enclosed pocket(s) (${pocketPx}px), ${fringe}px fringe`;
  } else {
    data.copy(rgba);
    note = `alpha (${(probe.clear * 100).toFixed(0)}% of the border already clear)`;
  }

  const base = sharp(rgba, { raw: { width: W, height: H, channels: 4 } });
  const written = [];
  for (const w of SIZES) {
    const out = outFor(file, w);
    await base
      .clone()
      .resize(w, Math.round((w * H) / W), { kernel: "lanczos3", fit: "fill" })
      .webp(WEBP)
      .toFile(out);
    commit(out, judge(out, specFor(file, w)).want);
    written.push(`${w}w ${(fs.statSync(out).size / 1024).toFixed(0)}KB`);
  }
  console.log(`  ${file.padEnd(34)} ${note}\n    -> ${written.join("   ")}`);
  return written;
}

export async function run({ check = false, force = false } = {}) {
  const checkOnly = check;

  if (!fs.existsSync(DIR)) {
    console.log("portraits  no assets/NpcDuelests — nothing to do");
    return 0;
  }

  const stale = staleList();
  if (checkOnly || !force) {
    if (checkOnly) {
      console.log(
        stale.length
          ? `portraits  STALE\n${stale.map((s) => `  ${s.line}`).join("\n")}\n\n` +
              `${stale.length} stale derivative(s). Run: npm run assets`
          : `portraits  up to date (${sources().length} duelists x ${SIZES.length} sizes)`
      );
      return stale.length ? 1 : 0;
    }
    if (!stale.length) {
      console.log("portraits  up to date (--force to re-cut)");
      return 0;
    }
  }

  /* Only the sources with a stale size are re-cut (all of them with --force). */
  const files = force ? sources() : [...new Set(stale.map((s) => s.file))];
  console.log(`portraits: ${files.length} source PNG(s) -> ${SIZES.join(", ")}px WebP\n`);
  let total = 0;
  for (const f of files) {
    await cutOne(f);
    for (const w of SIZES) total += fs.statSync(outFor(f, w)).size;
  }
  save();
  console.log(`\nwrote ${files.length * SIZES.length} files, ${(total / 1024).toFixed(0)}KB total`);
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
