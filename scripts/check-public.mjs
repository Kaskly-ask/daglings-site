/**
 * DAGLINGS — PUBLIC.md is complete, and .gitattributes agrees with it.
 *
 *     node scripts/check-public.mjs        (part of npm test)
 *
 * Three things fail it:
 *   1. a tracked file that no line of PUBLIC.md covers — a new file has to be
 *      classified before it can land, or it is public by accident;
 *   2. a line of PUBLIC.md that covers nothing — a classification of a file
 *      that is gone, which is how the list rots;
 *   3. a file whose heading and `export-ignore` disagree — PRIVATE-* must be
 *      left out of a `git archive` mirror, PUBLIC must be in it, except the
 *      lines marked "(not in the mirror)".
 *
 * A line is "- `path`", and a path ending in "/" covers every file under it;
 * the most specific line wins.
 */

import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const ROOT = new URL("..", import.meta.url);
const sh = (cmd, input) => execSync(cmd, { cwd: ROOT, encoding: "utf8", input, maxBuffer: 1 << 26 });

const entries = [];
let heading = null;
for (const line of readFileSync(new URL("PUBLIC.md", ROOT), "utf8").split(/\r?\n/)) {
  const h = line.match(/^## (PUBLIC|PRIVATE-STORY|PRIVATE-OPS)\s*$/);
  if (h) { heading = h[1]; continue; }
  if (/^## /.test(line)) { heading = null; continue; }
  const m = heading && line.match(/^- `([^`]+)`(.*)$/);
  if (m) entries.push({ path: m[1], heading, outOfMirror: /\(not in the mirror\)/.test(m[2]), used: 0 });
}

const files = sh("git ls-files").trim().split("\n");
const ignored = new Set(
  sh("git check-attr --stdin export-ignore", files.join("\n"))
    .trim().split("\n")
    .filter((l) => l.endsWith(": export-ignore: set"))
    .map((l) => l.slice(0, l.indexOf(": export-ignore:")))
);

const problems = [];
for (const f of files) {
  const matches = entries.filter((e) => (e.path.endsWith("/") ? f.startsWith(e.path) : f === e.path));
  if (!matches.length) { problems.push(`not classified in PUBLIC.md: ${f}`); continue; }
  const e = matches.sort((a, b) => b.path.length - a.path.length)[0];
  e.used++;
  const wantIgnored = e.heading !== "PUBLIC" || e.outOfMirror;
  if (wantIgnored !== ignored.has(f)) {
    problems.push(`${f}: PUBLIC.md says ${e.heading}${e.outOfMirror ? " (not in the mirror)" : ""}, ` +
      `but .gitattributes ${ignored.has(f) ? "leaves it OUT of" : "puts it IN"} a git-archive mirror`);
  }
}
for (const e of entries) if (!e.used) problems.push(`PUBLIC.md lists \`${e.path}\`, which matches no tracked file`);

if (problems.length) {
  console.error(`check-public: ${problems.length} problem(s)\n` + problems.map((p) => `  ✗ ${p}`).join("\n"));
  process.exit(1);
}
const count = (h) => files.filter((f) => entries.filter((e) => (e.path.endsWith("/") ? f.startsWith(e.path) : f === e.path)).sort((a, b) => b.path.length - a.path.length)[0]?.heading === h).length;
console.log(`check-public ok — ${files.length} files: ${count("PUBLIC")} public, ${count("PRIVATE-STORY")} story, ${count("PRIVATE-OPS")} ops; a mirror carries ${files.length - ignored.size}`);
