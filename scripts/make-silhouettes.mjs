#!/usr/bin/env node
/**
 * Silhouettes for cutscenes and the intro: assets/daglings/silhouettes/<id>.png
 *
 * One per species that has a blue CUTOUT (assets/Daglings_NoBackground/<id>_blue.png),
 * made from the cutout's own alpha — black ink, the figure's exact shape — and
 * trimmed to the figure, so a scene can stand it wherever it likes without first
 * finding it inside a canvas of air. Height is capped at MAX_H; the width follows.
 *
 * WHY NOT THE CARD SILHOUETTE. `.dc-card--silhouette` blacks out a card's art
 * inside the card's frame, and has to threshold an opaque composite to do it
 * (CLAUDE.md, "A card back may never say which card it is"). A scene wants the
 * shape alone, on nothing, with a real alpha edge — which only the cutout has.
 *
 * INDEX: assets/daglings/silhouettes/index.json lists the ids that have one,
 * in roster order, and each file's URL with a content `?v=` — art is cached
 * by URL (sw.js), so a redrawn silhouette needs a new one. The cutscene system and /dev/silhouettes.html read it rather
 * than requesting a file and catching the 404 (the click harness fails on any
 * same-origin 404, and it should). An aggregate, so it has no sidecar record:
 * it is compared with the exact text a build would write.
 *
 * FRESHNESS is scripts/lib/freshness.mjs: a silhouette is current when its
 * sidecar records the cutout's content hash and this RECIPE. A species with no
 * cutout (Gravern) gets none, and the scene system falls back to the card.
 */

import sharp from "sharp";
import { readFileSync, mkdirSync, existsSync } from "node:fs";
import path from "node:path";
import { ROOT, commit, hashFile, isMain, judge, jsonMatches, jsonText, rel, save, writeIfChanged } from "./lib/freshness.mjs";

const CUTOUTS = path.join(ROOT, "assets", "Daglings_NoBackground");
const OUT = path.join(ROOT, "assets", "daglings", "silhouettes");
const DATA = path.join(ROOT, "data", "daglings.json");

/** Bump when the code below changes what it writes. */
const RECIPE = 1;
/** Tall enough for a full-height cutscene stage at 2x; the file is flat black. */
const MAX_H = 900;
/** Alpha at or above this is ink — the same floor placement.mjs measures with. */
const INK = 16;

export async function run({ check = false, force = false } = {}) {
  const roster = JSON.parse(readFileSync(DATA, "utf8"));
  const list = Array.isArray(roster) ? roster : roster.species ?? [];
  if (!check) mkdirSync(OUT, { recursive: true });

  let made = 0;
  let skipped = 0;
  const report = [];
  const ids = [];

  for (const sp of list) {
    const src = path.join(CUTOUTS, `${sp.id}_blue.png`);
    if (!existsSync(src)) continue;
    ids.push(sp.id);
    const dst = path.join(OUT, `${sp.id}.png`);
    const verdict = judge(dst, { by: "make-silhouettes", inputs: [src], recipe: { RECIPE, MAX_H, INK } });
    if (!force && verdict.fresh) {
      skipped++;
      continue;
    }
    if (check) {
      made++;
      report.push(`  STALE  ${rel(dst)}  (${verdict.reason})`);
      continue;
    }

    const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width: W, height: H } = info;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    const out = Buffer.alloc(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      const a = data[i * 4 + 3];
      out[i * 4 + 3] = a; // RGB stays 0: black ink, the cutout's own edge
      if (a >= INK) {
        const x = i % W, y = (i / W) | 0;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    if (x1 < 0) {
      report.push(`  SKIP   ${sp.id}: the cutout is empty`);
      continue;
    }
    const box = { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
    await sharp(out, { raw: { width: W, height: H, channels: 4 } })
      .extract(box)
      .resize({ height: Math.min(MAX_H, box.height), withoutEnlargement: true })
      .png({ compressionLevel: 9, palette: false })
      .toFile(dst);
    commit(dst, verdict.want);
    made++;
    report.push(`  ${sp.id.padEnd(18)} ${box.width}x${box.height}`);
  }

  const index = path.join(OUT, "index.json");
  /* The URL each file is served at, versioned by its content. Read after the
     loop, so a silhouette written this run is hashed as written. */
  const files = {};
  for (const id of ids) {
    const f = path.join(OUT, `${id}.png`);
    const h = check && !existsSync(f) ? null : hashFile(f);
    files[id] = `assets/daglings/silhouettes/${id}.png${h ? `?v=${h.slice(0, 10)}` : ""}`;
  }
  const want = { ids, files };
  if (!jsonMatches(index, want)) {
    if (check) {
      made++;
      report.push(`  STALE  ${rel(index)}  (the list of silhouettes changed)`);
    } else {
      writeIfChanged(index, jsonText(want));
    }
  }

  console.log("silhouettes -> assets/daglings/silhouettes/");
  if (report.length) console.log(report.join("\n"));
  console.log(check ? `  ${made} stale, ${skipped} up to date` : `  ${made} written, ${skipped} up to date`);
  if (!check) save();
  return check ? made : 0;
}

if (isMain(import.meta.url)) {
  const argv = process.argv;
  process.exitCode = (await run({ check: argv.includes("--check"), force: argv.includes("--force") })) ? 1 : 0;
}
