#!/usr/bin/env node
/**
 * Build docs/private/story/ROSTER_EXPORT.txt from data/daglings.json.
 *
 *   node scripts/build-roster-export.mjs [--check]
 *
 * The export is the roster as plain text — number, name, type, classes, band,
 * line, flavor — for reading and pasting outside the site. It used to be typed
 * by hand, and the 2026-09 sweep found three of its flavors older than the
 * data's. Now it is a conversion, and `--check` (in `npm test`) fails when it
 * has drifted, the same rule the lore page and the campaign script follow.
 *
 * A PROVISIONAL species (the 2026-09 intake) is listed like any other, marked
 * so; a blank type prints as "(none yet)".
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "data", "daglings.json");
const OUT = path.join(ROOT, "docs", "private", "story", "ROSTER_EXPORT.txt");

export function build(roster) {
  const byId = new Map(roster.map((s) => [s.id, s]));
  const nameOf = (id) => byId.get(id)?.name ?? id;
  const blocks = roster.map((s, i) => {
    const classes = (Array.isArray(s.classes) ? s.classes : s.class ? [s.class] : []).join(", ") || "(none yet)";
    let line;
    if (!s.evolves_from && !s.evolves_to) line = "STANDALONE (no evolution line)";
    else if (!s.evolves_from) line = `BASE  -> into ${nameOf(s.evolves_to)}`;
    else if (!s.evolves_to) line = `FINAL  <- from ${nameOf(s.evolves_from)}`;
    else line = `MID  <- from ${nameOf(s.evolves_from)}  -> into ${nameOf(s.evolves_to)}`;
    return [
      `${String(i + 1).padStart(3, "0")}  ${s.name}${s.provisional ? "  [PROVISIONAL]" : ""}`,
      `     Type: ${s.type ?? "(none yet)"}   Classes: ${classes}`,
      `     Width band: ${s.band.min}-${s.band.max}`,
      `     Line: ${line}`,
      `     Flavor: ${s.flavor}`,
    ].join("\n");
  });
  return blocks.join("\n\n") + "\n";
}

const norm = (t) => t.replace(/\r\n/g, "\n");

const roster = JSON.parse(fs.readFileSync(DATA, "utf8"));
const text = build(Array.isArray(roster) ? roster : roster.species);
if (process.argv.includes("--check")) {
  const have = fs.existsSync(OUT) ? norm(fs.readFileSync(OUT, "utf8")) : "";
  if (have !== text) {
    console.error("ROSTER_EXPORT.txt has drifted from data/daglings.json — run: node scripts/build-roster-export.mjs");
    process.exit(1);
  }
  console.log(`roster export: ok (${text.split("\n\n").length} species)`);
} else {
  fs.writeFileSync(OUT, text);
  console.log(`wrote ${path.relative(ROOT, OUT)}`);
}
