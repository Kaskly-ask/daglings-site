/**
 * DAGLINGS — social preview images.
 *
 * The site had NO og:image at all, on any page. A shared link rendered as a bare
 * title on every platform, which for a game whose strongest published retention
 * signal is display (Pokémon TCG Pocket's 490M+ shared showcase galleries) is a
 * plain miss. docs/private/ops/RESEARCH_TCG_RETENTION.md rec 13 asks for "an OG image per
 * card".
 *
 *     node scripts/make-og.mjs [--force] [--check]
 *
 * Writes:
 *     assets/og/daglings.png        the site card, used by every page today
 *     assets/og/<species-id>.png    one per species, 1200x630
 *
 * ==========================================================================
 * WHY THE PER-SPECIES IMAGES EXIST BEFORE ANYTHING SERVES THEM
 * ==========================================================================
 *
 * An `og:image` is a static meta tag, so a per-card preview needs a per-card URL,
 * and this site has none — Daglabs is one page with a grid on it. There is no
 * build step and `tools/serve.py` is a static file server, so a query string
 * cannot vary a meta tag.
 *
 * The two honest ways to close that, neither of which is in this commit:
 *
 *   1. Generate 35 tiny `card/<id>.html` files, each carrying its own OG tags and
 *      redirecting to `daglabs.html?species=<id>` — the pattern `roster.html`
 *      already uses to redirect without a server. It would need a `?species=`
 *      deep link on Daglabs, and 35 more entries in the precache list.
 *   2. Serve the tags from an edge function once there is a server.
 *
 * The images are generated now because they are the part that takes an art
 * pipeline, they are what either route would serve, and they are checkable. The
 * site card is wired up today.
 *
 * ==========================================================================
 * NOT ONE OF THEM CARRIES A PRICE.
 * ==========================================================================
 *
 * Rec 13's caution — "Share images must not show prices or 'worth'" — applies to
 * these as much as to the ones js/share.js draws in the browser. This script reads
 * `data/daglings.json` and nothing else: no `data/pricing.json`, no chain data.
 * There is no figure in scope for it to print. `scripts/share.test.mjs` asserts
 * the import list.
 *
 * A species is drawn with its name, type, class and width band. A band is a fact
 * about what the chain can catch, not a rarity tier and not a value.
 *
 * ==========================================================================
 * THE TYPE IS NOT CHAKRA PETCH, AND CANNOT BE FROM HERE.
 * ==========================================================================
 *
 * sharp rasterises SVG through librsvg, which resolves `font-family` against the
 * FONTS INSTALLED ON THE MACHINE and does not fetch web fonts. Chakra Petch and
 * IBM Plex Sans are loaded by the site from Google Fonts, so neither is installed,
 * and these render in whatever the system offers for the fallback stack — a
 * mono-ish grotesque on this machine.
 *
 * That is visible in the output and it is a deliberate acceptance rather than an
 * oversight. The alternatives are worse:
 *
 *   * Embedding the fonts as base64 `@font-face` in the SVG — librsvg's support
 *     for that is partial and version-dependent, so it would work here and not on
 *     somebody else's machine, silently.
 *   * Rendering through a headless browser, which means every art rebuild needs
 *     Edge and puppeteer. The whole asset pipeline is sharp today and that is
 *     worth keeping.
 *   * Committing the font files, which is a licence question and a repo-weight
 *     question for a preview image.
 *
 * The result is legible, on-palette and consistent across all 36 files. If the
 * brand face matters here later, the honest fix is to render these in the browser
 * check that already exists (`scripts/check-pwa.mjs` drives a real Edge) rather
 * than to make librsvg do something it half-does.
 */

import sharp from "sharp";
import { mkdir, readFile, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { commit, isMain, judge, save } from "./lib/freshness.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ART = path.join(ROOT, "assets", "daglings");
const OUT = path.join(ROOT, "assets", "og");
const DATA = path.join(ROOT, "data", "daglings.json");

/** The OG standard. Every platform crops to about this. */
const W = 1200;
const H = 630;

const VOID = "#0a0e16";
const TEAL = "#49e0c0";
const INK = "#eef3fb";

const TYPE_COLOUR = {
  Heat: "#ff6a3d",
  Root: "#6fe06a",
  Ground: "#d9a441",
  Surge: "#ffd23f",
  Coolant: "#3fd9ff",
};

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

/** Escape for XML text content — a species name is data, not markup. */
const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * The block field, as a deterministic still.
 *
 * SEEDED PER SPECIES so a regenerated image is byte-identical to the last one.
 * `Math.random()` here would change all 36 files on every run, which makes every
 * rebuild a 36-file diff and breaks the freshness check's whole point.
 */
function blocks(seed) {
  let s = seed >>> 0 || 1;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  let out = "";
  for (let i = 0; i < 70; i++) {
    const size = (3 + rnd() * 12).toFixed(1);
    const x = (rnd() * W).toFixed(1);
    const y = (rnd() * H).toFixed(1);
    const a = (0.05 + rnd() * 0.16).toFixed(3);
    out += `<rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${TEAL}" opacity="${a}"/>`;
  }
  return out;
}

/** The ground every card shares: void, blocks, a bloom. */
const ground = (seed) => `
  <rect width="${W}" height="${H}" fill="${VOID}"/>
  ${blocks(seed)}
  <radialGradient id="bloom" cx="0.62" cy="0.5" r="0.7">
    <stop offset="0" stop-color="${TEAL}" stop-opacity="0.12"/>
    <stop offset="1" stop-color="${TEAL}" stop-opacity="0"/>
  </radialGradient>
  <rect width="${W}" height="${H}" fill="url(#bloom)"/>
`;

/** Letter-spaced small caps, which SVG can do and canvas cannot. */
const kicker = (text, x, y, colour = TEAL) => `
  <text x="${x}" y="${y}" fill="${colour}"
        font-family="IBM Plex Sans, system-ui, sans-serif" font-size="20"
        font-weight="600" letter-spacing="5">${esc(text.toUpperCase())}</text>
`;

function siteSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    ${ground(20260925)}
    ${kicker("DAGnight · Kaspa L1", 72, 96)}
    <text x="72" y="210" fill="${INK}" font-family="Chakra Petch, system-ui, sans-serif"
          font-size="96" font-weight="700">Enter the</text>
    <text x="72" y="310" fill="${INK}" font-family="Chakra Petch, system-ui, sans-serif"
          font-size="96" font-weight="700">DAGnight.</text>
    <text x="72" y="400" fill="rgba(238,243,251,0.72)"
          font-family="IBM Plex Sans, system-ui, sans-serif" font-size="30">
      Creature cards mined out of the Kaspa blockDAG.
    </text>
    <text x="72" y="452" fill="rgba(238,243,251,0.46)"
          font-family="IBM Plex Sans, system-ui, sans-serif" font-size="26">
      Duel to unlock lore. Packs are optional.
    </text>
    ${kicker("daglings.com", 72, H - 64, "rgba(238,243,251,0.38)")}
  </svg>`;
}

function speciesSvg(sp, number) {
  const colour = TYPE_COLOUR[sp.type] ?? TEAL;
  // A provisional species may have no type yet (data/daglings.json "type": null).
  const typeText = sp.type ?? "Untyped";
  const classes = Array.isArray(sp.classes)
    ? sp.classes.join(" · ")
    : sp.class ?? "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    ${ground(number * 7919 + 13)}
    ${kicker(`Daglabs · #${String(number).padStart(3, "0")}`, 72, 92)}
    <text x="72" y="196" fill="${INK}" font-family="Chakra Petch, system-ui, sans-serif"
          font-size="84" font-weight="700">${esc(sp.name)}</text>
    <rect x="72" y="232" width="${Math.min(360, 14 + typeText.length * 22)}" height="44"
          fill="${colour}" opacity="0.16"/>
    <text x="90" y="263" fill="${colour}"
          font-family="IBM Plex Sans, system-ui, sans-serif" font-size="24"
          font-weight="600" letter-spacing="3">${esc(typeText.toUpperCase())}</text>
    <text x="72" y="330" fill="rgba(238,243,251,0.62)"
          font-family="IBM Plex Sans, system-ui, sans-serif" font-size="26">${esc(classes)}</text>
    <text x="72" y="382" fill="rgba(238,243,251,0.62)"
          font-family="IBM Plex Sans, system-ui, sans-serif" font-size="26">
      Surfaces from blocks ${sp.band.min} to ${sp.band.max} wide
    </text>
    ${kicker("daglings.com", 72, H - 64, "rgba(238,243,251,0.38)")}
  </svg>`;
}

/**
 * Compose one image: the SVG ground, with the creature's art composited over the
 * right-hand side where there is one.
 */
async function build(outFile, svg, artFile) {
  const layers = [];
  if (artFile && (await exists(artFile))) {
    /* Cover-fitted into a square on the right. The art is creature AND void baked
       into one opaque PNG with no alpha (see CLAUDE.md on the silhouette), so it
       cannot be feathered into the background — it goes in as a panel with a
       hairline, which is honest about being a picture in a frame. */
    const box = 420;
    const creature = await sharp(artFile)
      .resize(box, box, { fit: "cover", position: "top" })
      .toBuffer();
    layers.push({ input: creature, left: W - box - 72, top: Math.round((H - box) / 2) });
  }

  const img = sharp(Buffer.from(svg)).png();
  const out = layers.length ? img.composite(layers) : img;
  await writeFile(outFile, await out.toBuffer());
}

/* -------------------------------------------------------------------- run -- */

/* FRESHNESS (scripts/lib/freshness.mjs). These images are mostly this script's
   own drawing code, so the script's text is an input to every one of them — an
   edit here redraws all 36, as it always has. Beyond that, a species card is
   built from its blue art's bytes and the fields it prints: name, type, class,
   band and collection number. Not the whole data file: a flavor edit or a
   placement tweak in data/daglings.json changes no share card, so it restales
   none. */
const scriptFile = fileURLToPath(import.meta.url);

const printed = (sp, number) => ({
  id: sp.id,
  name: sp.name,
  type: sp.type,
  class: sp.class ?? null,
  classes: sp.classes ?? null,
  band: sp.band,
  number,
});

export async function run({ check = false, force = false } = {}) {
  const species = JSON.parse(await readFile(DATA, "utf8"));
  if (!check) await mkdir(OUT, { recursive: true });

  let made = 0;
  let skipped = 0;
  const stale = [];

  /* The site card. It has no source but the script. */
  const siteOut = path.join(OUT, "daglings.png");
  const site = judge(siteOut, { by: "make-og", inputs: [scriptFile], recipe: { card: "site" } });
  if (force || !site.fresh) {
    if (check) stale.push(`og/daglings.png  (${site.reason})`);
    else {
      await build(siteOut, siteSvg(), null);
      commit(siteOut, site.want);
      made++;
    }
  } else skipped++;

  for (let i = 0; i < species.length; i++) {
    const sp = species[i];
    const number = i + 1;
    const out = path.join(OUT, `${sp.id}.png`);
    const art = path.join(ART, `${sp.id}_blue.png`);
    const hasArt = await exists(art);
    const v = judge(out, {
      by: "make-og",
      inputs: hasArt ? [scriptFile, art] : [scriptFile],
      recipe: printed(sp, number),
    });

    if (!force && v.fresh) {
      skipped++;
      continue;
    }
    if (check) {
      stale.push(`og/${sp.id}.png  (${v.reason})`);
      continue;
    }
    await build(out, speciesSvg(sp, number), art);
    commit(out, v.want);
    made++;
  }

  if (check) {
    if (stale.length) {
      console.log(`make-og: ${stale.length} stale — run \`npm run og\``);
      for (const s of stale.slice(0, 10)) console.log(`  ${s}`);
      return stale.length;
    }
    console.log(`make-og: ${skipped} up to date`);
    return 0;
  }
  save();
  console.log(`make-og: ${made} written, ${skipped} up to date  ->  assets/og/`);
  return 0;
}

if (isMain(import.meta.url)) {
  const argv = process.argv;
  process.exitCode = (await run({ check: argv.includes("--check"), force: argv.includes("--force") })) ? 1 : 0;
}
