/**
 * DAGLINGS — the whole art pipeline, in order, in one process.
 *
 *   node scripts/assets.mjs            regenerate every stale derivative   (npm run assets)
 *   node scripts/assets.mjs --check    list what is stale, exit 1 if any   (npm run assets:check)
 *   node scripts/assets.mjs --force    rebuild everything                  (npm run assets:force)
 *   node scripts/assets.mjs --check --json
 *                                      the same check as one JSON object on stdout, for
 *                                      tools/serve.py's /__assets.json and its startup line
 *
 * Every step is still runnable on its own (`node scripts/make-thumbs.mjs --check`).
 * Running them here, in one process, is what makes two things work:
 *
 *   - ONE HASH CACHE. A composite is an output of one step and an input of
 *     four more; hashed once, not five times. A full check reads ~480MB and
 *     takes a couple of seconds.
 *   - A CHECK SEES THE WHOLE CHAIN. --check writes nothing, so without help a
 *     changed cutout would report its three composites and stop there, because
 *     the crops and thumbs are still consistent with the composites on disk.
 *     Here a derivative built from a stale derivative is stale too ("upstream
 *     stale"), so the check lists what `npm run assets` will actually write.
 *
 * The rule itself is scripts/lib/freshness.mjs — one rule, in one place. The
 * dev server does not have its own copy: it runs this with --json.
 */

import { isMain, setAdopt, setPropagate, staleReport } from "./lib/freshness.mjs";

/** In dependency order: each step reads what the ones before it wrote. */
export const STEPS = [
  "composite-cards",
  "make-square",
  "make-thumbs",
  "make-silhouettes",
  "make-music",
  "cut-pack",
  "cut-deck",
  "cut-cardbacks",
  "cut-portraits",
  "cut-scene-cutouts",
  "make-og",
  "make-sfx-manifest",
];

export async function runAll({ check = false, force = false, adopt = false } = {}) {
  setPropagate(check);
  setAdopt(adopt);
  let stale = 0;
  for (const name of STEPS) {
    const step = await import(`./${name}.mjs`);
    stale += (await step.run({ check, force })) || 0;
  }
  return { stale, report: staleReport() };
}

if (isMain(import.meta.url)) {
  const argv = process.argv;
  const check = argv.includes("--check");
  const json = argv.includes("--json");
  const t0 = performance.now();
  if (json) {
    // stdout carries the JSON and nothing else; the steps' narration goes to stderr.
    const toErr = (...a) => process.stderr.write(a.join(" ") + "\n");
    console.log = toErr;
    console.warn = toErr;
  }
  const { report } = await runAll({ check, force: argv.includes("--force"), adopt: argv.includes("--adopt") });
  const ms = Math.round(performance.now() - t0);
  if (json) {
    process.stdout.write(
      JSON.stringify({ ok: report.length === 0, ms, stale: report.map((r) => `${r.path} — ${r.reason}`) }) + "\n"
    );
  } else if (check) {
    console.log(
      report.length
        ? `\n==> ${report.length} stale derivative(s) across the pipeline (${ms}ms). Run: npm run assets`
        : `\n==> every derivative is current (${ms}ms)`
    );
  }
  process.exitCode = check && report.length ? 1 : 0;
}
