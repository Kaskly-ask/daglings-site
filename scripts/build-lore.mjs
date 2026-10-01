/**
 * Build data/lore.json from docs/private/story/DAGLINGS_LORE_PAGE.md.
 *
 * THE MARKDOWN IS THE COPY AND THIS IS A CONVERSION, NOT AN EDIT. Every
 * character of prose in the JSON comes out of the doc verbatim — the script
 * splits it into blocks and never touches a word. That is the whole reason it
 * exists: 28KB of final copy retyped by hand into JSON is 28KB of opportunity
 * to quietly reword something, and nobody would ever find it.
 *
 *   node scripts/build-lore.mjs [--check]
 *
 * `--check` rebuilds in memory and fails if data/lore.json has drifted, which
 * is what `npm test` runs. Edit the doc, run the script, commit both.
 *
 * SHAPE
 *
 *   { sections: [ { numeral, title, kind, intro, blocks: [id...] } ],
 *     blocks:   [ { id, title, text, audio } ] }
 *
 * Blocks are `{ id, title, text, audio }` and nothing else — plus
 * `provisional: true` on a catalogue entry whose id line says so
 * (`` `id: 036 · provisional` ``): a species the 2026-09 intake added that is
 * not final yet. The page tags it, as Daglabs does; promoting the species on
 * /dev/intake.html drops the word from the doc, and the flag with it. `audio` is null
 * for every block today; setting it to a path is the entire step that makes a
 * play button appear beside that block on the page (js/lore.js) — see
 * `.lore__play` there. Nothing else has to change.
 *
 * IDS ARE TAKEN FROM THE DOC, never invented. Catalogue entries use the roster
 * id — `001` … `035` — so the block, the card render and a future audio clip
 * all key off the same string, which is also the species' collection number.
 *
 * TEXT KEEPS ITS INLINE MARKDOWN: `**bold**` and `*italic*` only. The bold
 * lead-ins in "What we know" and "Open questions" are the structure of those
 * sections, not decoration, so stripping them would lose the shape of the
 * page. js/lore.js renders exactly those two and escapes everything else.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "docs/private/story/DAGLINGS_LORE_PAGE.md");
const OUT = path.join(ROOT, "data/lore.json");

/** Which of the five section layouts a section wants, from its blocks alone. */
function kindOf(ids) {
  if (ids.every((id) => /^\d{3}$/.test(id))) return "catalogue";
  if (ids.every((id) => id.startsWith("named-"))) return "named";
  if (ids.includes("open-questions")) return "questions";
  return "prose";
}

function build() {
  const md = fs.readFileSync(SRC, "utf8");
  const lines = md.split(/\r?\n/);

  const sections = [];
  const blocks = [];

  let section = null;   // the section being filled
  let block = null;     // the block being filled, if any
  let buf = [];         // paragraph lines for whatever is open

  /* Paragraphs, joined with a blank line between them. Trailing and leading
     blanks go; everything inside is the doc's own. */
  const flush = () => {
    const text = buf
      .join("\n")
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean)
      .join("\n\n");
    buf = [];
    return text;
  };

  const closeBlock = () => {
    if (!block) return;
    block.text = flush();
    blocks.push(block);
    section.blocks.push(block.id);
    block = null;
  };

  const closeSection = () => {
    if (!section) return;
    closeBlock();
    // Anything left in the buffer before the first sub-heading is the
    // section's own standfirst (sections III and IV have one).
    const rest = flush();
    if (rest && !section.intro) section.intro = rest;
    sections.push(section);
    section = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // `id: xxx` on its own line names the block the previous heading opened.
    const id = line.match(/^`id:\s*([A-Za-z0-9-]+)(\s*·\s*provisional)?`\s*$/);
    if (id) {
      if (block) {
        block.id = id[1];
        if (id[2]) block.provisional = true;
      }
      buf = []; // anything before the id line was the heading, not prose
      continue;
    }

    const h2 = line.match(/^##\s+(?:([IVX]+)\.\s*)?(.+?)\s*$/);
    if (h2) {
      closeSection();
      section = { numeral: h2[1] ?? null, title: h2[2], kind: null, intro: null, blocks: [] };
      // A section with its own `id:` becomes a single block titled after it.
      block = { id: null, title: h2[2], text: "", audio: null };
      continue;
    }

    const h3 = line.match(/^###\s+(.+?)\s*$/);
    if (h3) {
      // The first sub-heading ends the section's standfirst, and ends the
      // section-level block if that heading never claimed an id.
      if (block && !block.id) {
        const rest = flush();
        if (rest && !section.intro) section.intro = rest;
        block = null;
      } else {
        closeBlock();
      }
      block = { id: null, title: h3[1], text: "", audio: null };
      continue;
    }

    if (/^---\s*$/.test(line)) continue;   // the doc's rules between sections
    if (/^#\s/.test(line)) { section = null; block = null; buf = []; continue; } // title
    if (!section) continue;                 // the doc's own preamble
    buf.push(line);
  }
  closeSection();

  for (const s of sections) s.kind = kindOf(s.blocks);

  return {
    _comment:
      "GENERATED by scripts/build-lore.mjs from docs/private/story/DAGLINGS_LORE_PAGE.md. " +
      "Do not hand-edit — the markdown is the copy. Set a block's `audio` to a " +
      "path to make its play button appear on lore.html; nothing else changes.",
    sections,
    blocks,
  };
}

const built = build();
const json = JSON.stringify(built, null, 2) + "\n";

if (process.argv.includes("--check")) {
  let have = null;
  try {
    have = fs.readFileSync(OUT, "utf8");
  } catch {
    console.error("lore: data/lore.json is missing. Run: npm run lore");
    process.exit(1);
  }
  /* COMPARE NORMALISED, NOT BYTE-FOR-BYTE. This repo is worked on with git's
     `core.autocrlf=true`, so a file committed with LF comes back out of a
     checkout with CRLF — and a byte-exact check then reports drift on a file
     nobody has touched. It did exactly that on the first merge to main, on
     content that was identical. Line endings are the one difference that
     cannot mean the copy changed, because the doc is read with a `/\r?\n/`
     split before any of it reaches the JSON. */
  const lf = (s) => s.replace(/\r\n/g, "\n");
  if (lf(have) !== lf(json)) {
    console.error(
      "lore: data/lore.json has drifted from docs/private/story/DAGLINGS_LORE_PAGE.md.\n" +
        "      Run: npm run lore"
    );
    process.exit(1);
  }
  console.log(
    `lore ok — ${built.sections.length} sections, ${built.blocks.length} blocks, ` +
      `in step with the doc`
  );
  process.exit(0);
}

/* AUDIO SURVIVES A REBUILD. The doc has no audio in it, so a plain rebuild
   would null out every path somebody had filled in. Carry the existing ones
   across by id instead. */
try {
  const prev = JSON.parse(fs.readFileSync(OUT, "utf8"));
  const had = new Map((prev.blocks ?? []).map((b) => [b.id, b.audio]));
  let kept = 0;
  for (const b of built.blocks) {
    const a = had.get(b.id);
    if (a) { b.audio = a; kept++; }
  }
  if (kept) console.log(`carried ${kept} audio path(s) across the rebuild`);
} catch {
  /* No previous file. Nothing to carry. */
}

fs.writeFileSync(OUT, JSON.stringify(built, null, 2) + "\n");
console.log(
  `wrote data/lore.json — ${built.sections.length} sections, ${built.blocks.length} blocks`
);
for (const s of built.sections) {
  console.log(`  ${String(s.numeral).padEnd(4)} ${s.title.padEnd(20)} ${s.kind.padEnd(10)} ${s.blocks.length} block(s)${s.intro ? "  +intro" : ""}`);
}
