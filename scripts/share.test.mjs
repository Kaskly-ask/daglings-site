/**
 * A SHARE IMAGE CANNOT CARRY A PRICE.
 *
 * docs/private/ops/RESEARCH_TCG_RETENTION.md rec 13 asks for one-tap images of a pull or a
 * binder page — Pokémon TCG Pocket's 490M+ shared showcase galleries are the
 * strongest single retention data point in the whole report — and attaches one
 * hard caution to it:
 *
 *   > "Share images must not show prices or 'worth'."
 *
 * The first item on the never-build list says the same thing more broadly: keep
 * the token price out of the game loop, never show "your collection is worth X".
 *
 * A share image is the one artefact this site produces that LEAVES it and keeps
 * existing. A price on a pack screen is a price somebody chose to look at; a price
 * on an image posted to a timeline is an advertisement for a collectible as an
 * investment, in front of an audience that did not ask. So this is the constraint
 * worth making structural rather than remembered, and this file is what makes it
 * structural.
 *
 * Three checks, in increasing strength:
 *
 *   1. The modules that draw images IMPORT NOTHING that knows what anything costs.
 *      No pricing, no ledger, no burn counter, no responsible-play history.
 *   2. No string in them looks like money.
 *   3. The call sites hand them nothing with a price in it either — a module with
 *      clean imports can still be passed a figure by its caller.
 *
 *   node scripts/share.test.mjs
 *
 * Part of `npm test`.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

let failures = 0;
function check(name, fn) {
  try {
    fn();
    console.log(`ok    ${name}`);
  } catch (e) {
    failures++;
    console.log(`FAIL  ${name}`);
    console.log(`        ${e.message.split("\n").join("\n        ")}`);
  }
}

const read = (rel) => readFileSync(new URL(rel, import.meta.url), "utf8");

/**
 * A line that is prose rather than code.
 *
 * COMMENTS ARE EXEMPT FROM EVERY SCAN IN THIS FILE, and they have to be: each of
 * these modules explains at length that it must not touch a price, and naming
 * `data/pricing.json` in order to say "this never reads it" is not reading it.
 * The first version of check 1 did not exempt them and failed on exactly that
 * sentence. Same approach as the rate scan in scripts/odds.test.mjs.
 */
const isComment = (line) => {
  const t = line.trim();
  return t.startsWith("//") || t.startsWith("*") || t.startsWith("/*");
};

/** A file with its comment lines blanked, for scanning. */
const code = (rel) =>
  read(rel)
    .split(/\r?\n/)
    .map((l) => (isComment(l) ? "" : l))
    .join("\n");

/** Modules whose whole job is producing an image that leaves the site. */
const DRAWERS = ["../js/share.js", "../scripts/make-og.mjs"];

/** Anything that knows a price, a balance or a spend. */
const MONEY_MODULES =
  /\/(pricing|stub-ledger|mint|burn|responsible)\.js|data\/pricing\.json|data\/chain\.json/;

/* ========================================================================== */
/* 1. The imports                                                             */
/* ========================================================================== */

check("nothing that draws a share image imports anything that knows a price", () => {
  for (const rel of DRAWERS) {
    const src = code(rel);
    const imports = [
      ...src.matchAll(/^\s*import\s[^;]*?from\s+["']([^"']+)["']/gm),
      ...src.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g),
    ].map((m) => m[1]);

    const bad = imports.filter((i) => MONEY_MODULES.test(i));
    assert.deepEqual(
      bad,
      [],
      `${rel.replace("../", "")} imports a module that knows what things cost: ${bad.join(", ")}`
    );

    /* And it does not read the price config off disk or over the network either,
       which would sidestep the import check entirely. */
    assert.ok(
      !/pricing\.json|chain\.json/.test(src),
      `${rel.replace("../", "")} reads a pricing or chain file directly`
    );
  }
});

/* ========================================================================== */
/* 2. The strings                                                             */
/* ========================================================================== */

check("no string in a share drawer looks like money", () => {
  /* A dollar sign in a template, a KAS figure, or a valuation word. `$` alone is
     everywhere in template literals, so it is matched only where it is followed by
     a digit or a currency-shaped expression. */
  const MONEY = [
    [/\$\{?\s*\d/, "a dollar amount"],
    [/\$\$?\{[^}]*(usd|price|cost|kas)\b/i, "a dollar sign in front of a price"],
    [/\bKAS\b/, "a KAS figure"],
    [/\bworth\b/i, "a valuation"],
    [/\b(usd|fiat)\b/i, "a currency"],
    [/\bburn(ed)?\b/i, "the burn total"],
  ];

  const offenders = [];
  for (const rel of DRAWERS) {
    read(rel)
      .split(/\r?\n/)
      .forEach((line, i) => {
        if (isComment(line)) return;
        for (const [re, why] of MONEY) {
          if (re.test(line)) {
            offenders.push(`${rel.replace("../", "")}:${i + 1}  [${why}]  ${line.trim()}`);
            break;
          }
        }
      });
  }
  assert.deepEqual(
    offenders,
    [],
    "a share image drawer contains something that reads as money:\n  " + offenders.join("\n  ")
  );
});

/* ========================================================================== */
/* 3. The call sites                                                          */
/* ========================================================================== */

/* A drawer with clean imports can still be handed a price by whoever calls it.
   These are the two calls that exist, and what they pass is checked by name —
   because "cards, held, total, titles" is the whole allowed vocabulary and
   anything else arriving here is the thing this file exists to stop. */
check("the call sites hand the drawers nothing but cards and counts", () => {
  const CALLS = [
    ["../js/open.js", "drawPull"],
    ["../js/daglabs.js", "drawBinder"],
  ];

  /* What a drawer may be given. A card's own printed facts, and counts of
     species. Not a figure, not a quote, not a total. */
  const ALLOWED = new Set([
    "cards", "seed", "held", "total", "titles",
    "name", "finish", "level", "atk", "def", "art",
    "filename", "title", "text",
  ]);

  for (const [rel, fn] of CALLS) {
    const src = read(rel);
    assert.ok(src.includes(fn), `${rel.replace("../", "")} should call ${fn}`);

    /* The object literal passed to the drawer, read as a block of source. Crude,
       and it does not need to be clever: what it is looking for is a KEY that
       should not be there. */
    const at = src.indexOf(`${fn}({`);
    assert.ok(at >= 0, `${rel.replace("../", "")}: could not find the ${fn} call`);
    const block = src.slice(at, at + 900);

    const keys = [...block.matchAll(/^\s{2,}([a-zA-Z_][\w]*)\s*:/gm)].map((m) => m[1]);
    const bad = keys.filter((k) => !ALLOWED.has(k));
    assert.deepEqual(
      bad,
      [],
      `${rel.replace("../", "")} passes ${fn} something outside the allowed vocabulary: ${bad.join(", ")}`
    );
  }
});

/* ========================================================================== */
/* 4. The captions                                                            */
/* ========================================================================== */

/* `handOver` takes a `text` that rides along to the native share sheet, and it
   ends up in the post rather than in the image — which is exactly where a price
   would do the damage the caution is about, and exactly where the image checks
   above would not see it. */
check("the share captions carry no price either", () => {
  const MONEY = /\$\d|\bKAS\b|\bworth\b|\bpaid\b|\bcost\b/i;
  for (const rel of ["../js/open.js", "../js/daglabs.js"]) {
    const src = read(rel);
    const at = src.indexOf("handOver(");
    assert.ok(at >= 0, `${rel.replace("../", "")}: no handOver call`);
    const block = src.slice(at, at + 700);
    const text = block.match(/text:\s*([\s\S]*?)\n\s*\}\)/);
    assert.ok(text, `${rel.replace("../", "")}: could not read the caption`);
    assert.ok(
      !MONEY.test(text[1]),
      `${rel.replace("../", "")}: the share caption mentions money — ${text[1].trim()}`
    );
  }
});

/* ========================================================================== */
/* 5. The social previews are wired up                                        */
/* ========================================================================== */

/* The site had no og:image at all on any page, which for a game whose strongest
   retention signal is display is a plain miss — a shared link rendered as a bare
   title everywhere. */
check("every page has a social preview, with an absolute image url", () => {
  const PAGES = [
    "../index.html", "../daglabs.html", "../shop.html", "../trade.html",
    "../deck.html", "../battle.html", "../rules.html", "../lore.html",
  ];
  for (const rel of PAGES) {
    const src = read(rel);
    const name = rel.replace("../", "");
    for (const tag of ["og:title", "og:description", "og:image", "twitter:card"]) {
      assert.ok(src.includes(tag), `${name} has no ${tag}`);
    }
    /* ABSOLUTE, because every scraper requires one and a relative path yields no
       preview at all — silently, which is the worst way for this to be wrong. */
    const img = src.match(/property="og:image"\s+content="([^"]+)"/);
    assert.ok(img, `${name}: no og:image content`);
    assert.ok(
      /^https?:\/\//.test(img[1]),
      `${name}: og:image is relative (${img[1]}) — scrapers will show nothing`
    );
  }
});

console.log(
  failures
    ? `\nshare: ${failures} check(s) failed`
    : `\nshare: all checks passed — a share image cannot carry a price`
);
process.exit(failures ? 1 : 0);
