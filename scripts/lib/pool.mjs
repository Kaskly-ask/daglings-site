/**
 * DAGLINGS — run the asset pipeline's per-file work a few at a time.
 *
 * Each step's per-file work is independent — one cutout, one thumbnail, one
 * share card, each written to its own path — and was run strictly one after
 * another. libvips threads inside one image, but a PNG decode and encode is
 * mostly single-threaded zlib, so one-at-a-time left most cores idle: a forced
 * rebuild was ~6 minutes at 35 species and would be ~25 at 150 (HANDOFF §38).
 *
 * WHY THIS IS SAFE, and what would stop it being so:
 *
 *   - Every job writes its own output path. No two jobs share a file.
 *   - Freshness records are an in-memory map keyed by file name and saved
 *     SORTED (lib/freshness.mjs save()), so the order jobs finish in cannot
 *     reach a sources.json. commit() is synchronous, so it cannot interleave.
 *   - sharp's encoders are deterministic, so the bytes do not depend on what
 *     ran beside them. Proved by a forced parallel rebuild reproducing every
 *     committed derivative byte for byte.
 *   - Results come back IN INPUT ORDER, so anything a step prints from them is
 *     printed in the order it always was.
 *
 * The cap is `ASSET_JOBS` (default 4). Memory is the reason for a cap at all:
 * a decoded cutout is ~6MB raw and the compositor holds a few buffers per job.
 * `ASSET_JOBS=1` is the old serial behaviour exactly.
 */

import os from "node:os";

export const JOBS = Math.max(
  1,
  Number(process.env.ASSET_JOBS) || Math.min(4, os.availableParallelism?.() ?? os.cpus().length)
);

/**
 * @template T, R
 * @param {T[]} items
 * @param {(item: T, index: number) => Promise<R>} fn
 * @param {number} [jobs]
 * @returns {Promise<R[]>} in the order of `items`
 */
export async function pool(items, fn, jobs = JOBS) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(jobs, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    })
  );
  return out;
}
