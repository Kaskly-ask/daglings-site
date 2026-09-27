/**
 * DAGLINGS — the one freshness rule for every generated art file.
 *
 *   A DERIVATIVE IS FRESH IFF THE SIDECAR BESIDE IT RECORDS THE CONTENT HASHES
 *   OF EXACTLY THE INPUTS THAT PRODUCED IT, AND THOSE HASHES MATCH THE INPUTS
 *   NOW — and the derivative itself still hashes to what was written.
 *
 * It used to be mtime: "stale when the source is newer". That is wrong on every
 * machine but the one that ran the build. A clone, a new worktree or a CI
 * checkout stamps every file with the moment git wrote it, in whatever order
 * git wrote them, so a source can come out "newer" than a derivative that was
 * made from it byte for byte — and a fresh worktree reported 100+ stale files
 * that were not. The reverse also held: an edit to a source that was then
 * checked out under an older timestamp was invisible. Content does not have
 * that problem. Timestamps are never consulted here, not even as a shortcut.
 *
 * ------------------------------------------------------------------- FORMAT --
 * One `sources.json` per output directory, keyed by file name:
 *
 *   "carapip_blue.png": {
 *     "by": "composite-cards",                       the step that wrote it
 *     "hash": "<16 hex>",                            the derivative's own bytes
 *     "inputs": { "assets/…/carapip_blue.png": "<16 hex>", … },
 *     "recipe": { … }                                everything else it depends on
 *   }
 *
 * `inputs` are files, by repo-relative path. `recipe` is plain JSON: a step's
 * RECIPE version, its sizes and qualities, and the data fields that shape the
 * output (a species' placement, its crop_y, its name on a share card) — the
 * fields, not data/daglings.json's bytes, so a flavor-text edit restales
 * nothing and an art_scale edit restales exactly that species.
 *
 * Text inputs (.json/.mjs/.js/…) hash with CRLF folded to LF: this repo is
 * checked out with core.autocrlf, and a line ending is not a change.
 *
 * Aggregate files that list many derivatives (assets/daglings/manifest.json,
 * composites.json, data/cardbacks.json, data/scene.json) have no record: their
 * step computes what they should contain and compares it with what is there,
 * as data. That is already content-based and needs nothing more.
 *
 * ------------------------------------------------------------ CHECK = BUILD --
 * Every step asks `judge()` the same question whether it is about to write or
 * only reporting (--check), so the check can never disagree with the build.
 * In a whole-pipeline check (scripts/assets.mjs --check) a derivative whose
 * input is itself a stale derivative is reported too ("upstream stale"): the
 * check stops before writing, so without that it would only ever see the first
 * link of a chain.
 */

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const SIDECAR = "sources.json";

const TEXT = /\.(json|mjs|js|css|html|md|txt|svg|py)$/i;

/** Repo-relative, forward slashes: the form every record stores. */
export const rel = (abs) => path.relative(ROOT, abs).split(path.sep).join("/");

// ------------------------------------------------------------------ hashing --

const hashCache = new Map();

/** A file's content hash, cached for the life of the process. Null if absent. */
export function hashFile(abs) {
  if (hashCache.has(abs)) return hashCache.get(abs);
  let h = null;
  try {
    let buf = fs.readFileSync(abs);
    if (TEXT.test(abs)) buf = Buffer.from(buf.toString("utf8").replace(/\r\n/g, "\n"), "utf8");
    h = createHash("sha1").update(buf).digest("hex").slice(0, 16);
  } catch {
    h = null;
  }
  hashCache.set(abs, h);
  return h;
}

/** JSON with sorted keys, so a recipe compares by meaning, not by key order. */
export function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v)
      .filter((k) => v[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}

// ----------------------------------------------------------------- sidecars --

const sidecars = new Map(); // dir -> { files, dirty }

function sidecar(dir) {
  if (!sidecars.has(dir)) {
    let files = {};
    try {
      files = JSON.parse(fs.readFileSync(path.join(dir, SIDECAR), "utf8")).files ?? {};
    } catch {
      /* none yet: every derivative in this directory is unrecorded, so stale */
    }
    sidecars.set(dir, { files, dirty: false });
  }
  return sidecars.get(dir);
}

/** What the sidecar says produced this file, or null. */
export function record(outAbs) {
  return sidecar(path.dirname(outAbs)).files[path.basename(outAbs)] ?? null;
}

// ----------------------------------------------------------------- the rule --

let propagate = false;
let adopt = false;
const pending = new Map(); // rel path -> reason, for derivatives judged stale this run
const reported = []; // { path, reason } in the order found, for scripts/assets.mjs

/** Whole-pipeline check: a derivative of a stale derivative is stale too. */
export function setPropagate(on) {
  propagate = !!on;
}

/**
 * BOOTSTRAP ONLY (scripts/assets.mjs --adopt). A derivative that exists but has
 * NO record is recorded as built from its current inputs instead of being
 * rebuilt. It is how the committed art got its first sidecars, after being
 * proved current by regenerating it elsewhere; it never overrides a record that
 * disagrees, so it cannot hide a real change.
 */
export function setAdopt(on) {
  adopt = !!on;
}

/** The record this derivative SHOULD have, given its inputs and recipe now. */
function want(by, inputs, recipe) {
  const ins = {};
  for (const abs of [...inputs].sort()) ins[rel(abs)] = hashFile(abs);
  return { by, inputs: ins, recipe: recipe ?? null };
}

/**
 * Is `outAbs` fresh? `spec` is { by, inputs: [abs paths], recipe }.
 * Returns { fresh, reason, want } — `want` is what commit() will record.
 * A stale answer is remembered for the pipeline report and for propagation.
 */
export function judge(outAbs, spec) {
  const w = want(spec.by, spec.inputs, spec.recipe);
  const reason = staleReason(outAbs, w);
  if (reason === "no record" && adopt) {
    commit(outAbs, w);
    return { fresh: true, reason: null, want: w };
  }
  if (reason) {
    pending.set(rel(outAbs), reason);
    return { fresh: false, reason, want: w };
  }
  return { fresh: true, reason: null, want: w };
}

function staleReason(outAbs, w) {
  if (!fs.existsSync(outAbs)) return "missing";
  for (const [p, h] of Object.entries(w.inputs)) {
    if (h === null) return `input missing: ${p}`;
  }
  if (propagate) {
    for (const p of Object.keys(w.inputs)) {
      if (pending.has(p)) return `upstream stale: ${p}`;
    }
  }
  const r = record(outAbs);
  if (!r) return "no record";
  if (r.hash !== hashFile(outAbs)) return "changed since it was built";
  const was = r.inputs ?? {};
  for (const p of new Set([...Object.keys(was), ...Object.keys(w.inputs)])) {
    if (!(p in w.inputs)) return `no longer built from ${p}`;
    if (!(p in was)) return `now built from ${p}`;
    if (was[p] !== w.inputs[p]) return `input changed: ${p}`;
  }
  if (canonical(r.recipe) !== canonical(w.recipe)) return "recipe changed";
  return null;
}

/** Call AFTER the derivative is written: records what it was built from. */
export function commit(outAbs, w) {
  hashCache.delete(outAbs);
  const sc = sidecar(path.dirname(outAbs));
  sc.files[path.basename(outAbs)] = { by: w.by, hash: hashFile(outAbs), inputs: w.inputs, recipe: w.recipe };
  sc.dirty = true;
  pending.delete(rel(outAbs));
}

/** A derivative that was deleted (its source is gone). */
export function forget(outAbs) {
  hashCache.delete(outAbs);
  const sc = sidecar(path.dirname(outAbs));
  if (sc.files[path.basename(outAbs)]) {
    delete sc.files[path.basename(outAbs)];
    sc.dirty = true;
  }
}

/** For aggregates and other checks that are not a single derivative. */
export function markStale(relPath, reason) {
  pending.set(relPath, reason);
}

/** Is this repo path a derivative judged stale in this run? */
export const isPending = (relPath) => propagate && pending.has(relPath);

/** Every stale thing found so far, for scripts/assets.mjs. */
export function staleReport() {
  return [...pending].map(([p, reason]) => ({ path: p, reason }));
}

/**
 * Write every changed sidecar. Each is written whole to a temp file and
 * renamed over the old one, so a crash leaves the old record or the new one,
 * never half of each — and the record is only ever written after the
 * derivative it describes, so a crash in between leaves a derivative whose
 * hash no record matches: stale, which is the safe direction. Records whose
 * file no longer exists are dropped. A sidecar whose content did not change is
 * not touched, so a run over a current tree writes nothing at all.
 */
const ABOUT =
  "Written by scripts/lib/freshness.mjs. What each derivative in this folder was built from: " +
  "the content hashes of its inputs, its recipe, and its own hash. It is current iff all of " +
  "them still match. Do not edit by hand; run npm run assets.";

export function save() {
  for (const [dir, sc] of sidecars) {
    if (!sc.dirty) continue;
    const names = Object.keys(sc.files)
      .sort()
      .filter((name) => fs.existsSync(path.join(dir, name)));
    /* One line per derivative, so a rebuild's diff is one line per file. */
    const text =
      "{\n" +
      `  "about": ${JSON.stringify(ABOUT)},\n` +
      '  "files": {\n' +
      names.map((n) => `    ${JSON.stringify(n)}: ${JSON.stringify(sc.files[n])}`).join(",\n") +
      (names.length ? "\n" : "") +
      "  }\n}\n";
    writeIfChanged(path.join(dir, SIDECAR), text);
    sc.dirty = false;
  }
}

/**
 * Write a generated text file only if its text differs (CRLF folded to LF),
 * atomically. Returns true if it wrote. A CRLF checkout of an unchanged file
 * compares equal, so it is left alone.
 */
export function writeIfChanged(abs, text) {
  let old = null;
  try {
    old = fs.readFileSync(abs, "utf8").replace(/\r\n/g, "\n");
  } catch {
    /* absent */
  }
  if (old === text) return false;
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs + ".tmp", text);
  fs.renameSync(abs + ".tmp", abs);
  hashCache.delete(abs);
  return true;
}

/** How every generated JSON file here is written. */
export const jsonText = (value) => JSON.stringify(value, null, 2) + "\n";

/**
 * Would writing `value` to `abs` change it? The same comparison writeIfChanged
 * makes — text, with CRLF folded — so a check that passes is a build that
 * writes nothing, not merely one that writes something equivalent.
 */
export function jsonMatches(abs, value) {
  try {
    return fs.readFileSync(abs, "utf8").replace(/\r\n/g, "\n") === jsonText(value);
  } catch {
    return false;
  }
}

/** True when this module file is the process entry point. */
export const isMain = (metaUrl) => {
  try {
    return path.resolve(process.argv[1] ?? "") === fileURLToPath(metaUrl);
  } catch {
    return false;
  }
};
