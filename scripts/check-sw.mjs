/**
 * DAGLINGS — is the service worker's precache list still the site?
 *
 *   node scripts/check-sw.mjs
 *
 * A precache list is a hardcoded copy of the file tree, and hardcoded copies
 * drift. The failure is quiet and nasty: the app installs, looks fine online,
 * and is missing a page or a stylesheet the first time someone opens it in a
 * tunnel. Nothing in the browser tells you.
 *
 * So this walks the real tree and compares. It fails on files that exist and
 * are not precached, and warns on entries that are precached and no longer
 * exist (harmless at runtime — sw.js caches entries one at a time and
 * tolerates a 404 — but a sign the list is rotting).
 *
 * Deliberately NOT checked: art. assets/daglings is ~86MB and is cached on
 * first view by design, not precached. And dev/, which holds dev-only tools
 * (the composite preview) that must stay OUT of the installed app — they gate
 * on /__assets.json and would be dead weight in a precache.
 */

import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

/** Directories whose contents belong in the shell, and what counts there. */
const WATCH = [
  { dir: ".", exts: [".html"], recurse: false },
  { dir: "css", exts: [".css"], recurse: false },
  { dir: "js", exts: [".js"], recurse: false },
];

/* Not part of the installed app: scratch files, and the audit harness. */
const IGNORE = /^__tmp|^\./;

async function listFiles({ dir, exts, recurse }) {
  const abs = path.join(ROOT, dir);
  const entries = await readdir(abs, { withFileTypes: true });
  const out = [];
  for (const e of entries) {
    if (IGNORE.test(e.name)) continue;
    if (e.isDirectory()) {
      if (recurse) out.push(...(await listFiles({ dir: path.join(dir, e.name), exts, recurse })));
      continue;
    }
    if (!exts.includes(path.extname(e.name))) continue;
    out.push(dir === "." ? `./${e.name}` : `./${dir}/${e.name}`);
  }
  return out;
}

const sw = await readFile(path.join(ROOT, "sw.js"), "utf8");
const block = sw.match(/const SHELL_FILES = \[([\s\S]*?)\];/);
if (!block) {
  console.error("check-sw: could not find SHELL_FILES in sw.js");
  process.exit(1);
}
const listed = new Set([...block[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]));

const onDisk = [];
for (const w of WATCH) onDisk.push(...(await listFiles(w)));

const missing = onDisk.filter((f) => !listed.has(f)).sort();
// "./" and the manifest and the icons are listed on purpose and have no
// counterpart in the three watched directories.
const extra = [...listed]
  .filter((f) => /\.(html|css|js)$/.test(f) && !onDisk.includes(f))
  .sort();

for (const f of extra) console.warn(`  stale (listed, not on disk): ${f}`);
for (const f of missing) console.error(`  MISSING from precache: ${f}`);

if (missing.length) {
  console.error(
    `\ncheck-sw: ${missing.length} file(s) exist but are not in SHELL_FILES in sw.js.` +
      `\nAdd them, or the installed app is incomplete offline.`
  );
  process.exit(1);
}
console.log(
  `check-sw ok — ${onDisk.length} shell files, all precached` +
    (extra.length ? `, ${extra.length} stale entry/entries (warned above)` : "")
);
