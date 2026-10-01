/**
 * DAGLINGS — card art composited from cutouts.
 *
 *     node scripts/composite-cards.mjs [--check] [--force] [--only <id>]
 *
 * --only <id> rebuilds that one species's stale composites and leaves every
 * other species exactly as it was — its files AND its recorded keys, so a
 * species that is stale stays reported stale. The dev server's placement tool
 * uses it after a Save.
 *
 * THE CUTOUTS ARE THE SOURCE OF TRUTH FOR CARD ART. Every creature arrives as a
 * figure with real transparency in assets/Daglings_NoBackground/, named
 * `<species id>_blue.png` and, when a red render exists, `<species id>_red.png`.
 * This places each one on the master void and writes the three pieces of art a
 * card can ask for:
 *
 *   full-art blue  cutout _blue on cardbackground_3x4_blue   -> assets/daglings/<id>_blue.png
 *   windowed blue  cutout _blue on card_background_4x4_blue  -> assets/daglings/square/<id>_blue.png
 *   full-art red   cutout _red  on cardbackground_3x4_red    -> assets/daglings/<id>_red.png
 *
 * Those are the paths js/card.js already reads, so the card needs no change and
 * make-square / make-thumbs (which run AFTER this) make their crops, thumbs and
 * manifest hashes from the composites. There is no windowed red: red is always
 * full-art (DAGLINGS_CARD_SPEC §1). Gold and purple are grades over the red in
 * CSS, so they need nothing from here.
 *
 * NOTHING HERE KNOWS THE ROSTER. Cutouts are found by globbing and matched to
 * species by id through data/daglings.json. A cutout with no species entry is a
 * warning, not a crash; a species with no cutout keeps whatever art it has,
 * untouched. Adding a creature is: drop the cutout in, add the JSON entry, run
 * `npm run assets`.
 *
 * ---------------------------------------------------------------- AUTO-RED --
 * A RED IS THE RED-BLOCK VARIANT, IN WHATEVER PALETTE THE ARTIST DELIVERED. A
 * Dagling freed from a red block comes up different — its own colours, sometimes
 * its own markings — not necessarily red and never inverted by rule; the red
 * void is what marks it (DAGLINGS_LORE.md §6). So a delivered `<id>_red.png`
 * cutout is composited exactly as it arrives. NOTHING HERE RECOLOURS IT; the
 * plan below throws if a hue move is ever asked of a delivered red.
 *
 * A species with a blue cutout and NO red one still gets a red card, derived
 * from the blue cutout by a hue mirror (`autoRed` below). It is a PLACEHOLDER,
 * not a design: there so a red pull never shows a blue creature under a RED ART
 * MISSING banner. Every one is flagged "auto-red" on its entry and listed in
 * the manifest's `needsRealArt.red`; drop a real `_red.png` cutout in and it
 * replaces the derivation on the next run.
 *
 * ---------------------------------------------------------------- PLACEMENT --
 * The placement math is in scripts/lib/placement.mjs, which the dev preview
 * (dev/composites.js) imports too, so the live preview draws with the same
 * numbers this writes with. Its header is the full rule; in short:
 *
 * DEFAULT: THE CUTOUT AS THE GENERATOR FRAMED IT. Full art puts the whole
 * cutout canvas on the 3:4 background edge to edge — uniform scale, no trim,
 * no refit — so the creature sits exactly where the render put it. The
 * windowed art stands the creature's whole trimmed body on the 4:4 window
 * master, scaled to the height of the window the card shows — top edge to
 * bottom edge, so nothing reaches the text box — and centred left-right.
 * No centroid, no safe area, no edge fade. A cut side that lands inside the
 * frame is warned about, not hidden.
 *
 * THEN EVERY SPECIES IS JUDGED BY EYE on the rendered card, and corrected
 * only where its generator framing does not read right. Per species, in
 * data/daglings.json, and only where needed:
 *
 *   "art_scale":  1        multiplies the size about the frame's centre
 *   "art_offset": [0, 0]   moves it, as fractions of the frame's width and
 *                          height; +x right, +y down
 *   "window_scale", "window_offset"
 *                          the windowed (square) art only; absent = 1, [0, 0]
 *                          (NOT art_*: the window's fit is its own)
 *   "red_scale", "red_offset"
 *                          the red only, for a `_red` cutout framed differently
 *                          from the blue on its canvas; absent = art_*
 *   "art_feather": true    fade a cut side that a correction leaves inside
 *                          the frame, rather than show it as a line
 *   "art_fit": "mass"      the older fit, for a render beyond a correction:
 *                          mass box to one target size inside a safe area,
 *                          centre of mass centred, cut sides shifted and faded
 *
 * Each composite's trimmed body is measured back off its pixels and recorded
 * (`measured`), which is what the contact sheet's windowed check compares
 * with the card's window.
 *
 * Edit them by hand or with the dev tool at /dev/composites.html, which saves
 * through tools/serve.py and re-runs this with --only.
 *
 * "crop_y" is a different thing and still works: it frames the sq/ CROP that
 * make-square.mjs cuts from the portrait, which is only ever a fallback for a
 * species with no square/ art. A composited species always has square/ art.
 *
 * Each cutout's source size, trimmed box, cut sides and centre of mass are
 * recorded in composites.json (`source`), which is what the preview needs to
 * place it exactly as this does.
 *
 * ---------------------------------------------------------------- FRESHNESS --
 * The one rule in scripts/lib/freshness.mjs, which every art script uses. A
 * composite is current when the sources.json beside it (assets/daglings/ and
 * assets/daglings/square/) records the content hashes of its cutout, its
 * master and scripts/lib/placement.mjs, plus its recipe — RECIPE, the layout,
 * the species' effective placement, auto-red and the frame size — and all of
 * them still match. So editing a species' art_scale marks exactly that
 * species stale, and a flavor-text edit marks nothing. No mtime is consulted:
 * a fresh clone is exactly as current as the tree it was cloned from.
 * assets/daglings/composites.json is the manifest the preview page reads; it
 * is compared as data. --check is the same code path as a real run; it just
 * stops before writing.
 *
 * ---------------------------------------------------------------- BEFORE ------
 * A composite overwrites art that existed before it. The first time a species
 * is composited, whatever the card was showing is saved as a 540px WebP under
 * assets/daglings/precomposite/ so the preview can put old and new side by
 * side. Written once, never overwritten, never precached, never linked from the
 * site; delete the folder whenever the comparison stops being useful.
 */

import sharp from "sharp";
import { readFile, readdir, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ALPHA_MIN,
  ART_AREA,
  CUT_EXCLUDE,
  CUT_FEATHER,
  CUT_SHIFT_MAX,
  FRAME,
  MASS_TRIM,
  SHADOW,
  TARGET_FILL,
  VISIBLE_WIDTH,
  WINDOW_BAND,
  correctionFor,
  featherAt,
  measure,
  place,
  shadowFor,
} from "./lib/placement.mjs";
import { commit, isMain, jsonMatches, jsonText, judge, markStale, save, writeIfChanged } from "./lib/freshness.mjs";
import { pool } from "./lib/pool.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CUTOUTS = path.join(ROOT, "assets", "Daglings_NoBackground");
const MASTERS = path.join(ROOT, "assets", "masterbackgroundimage");
const ART = path.join(ROOT, "assets", "daglings");
const BEFORE = path.join(ART, "precomposite");
const MANIFEST = path.join(ART, "composites.json");
const PLACEMENT_LIB = path.join(ROOT, "scripts", "lib", "placement.mjs");
const DATA = path.join(ROOT, "data", "daglings.json");

/**
 * Bump when the compositing CODE in this file changes, so every composite is
 * rebuilt. The placement math needs no bump: scripts/lib/placement.mjs is an
 * input of every composite, so editing it restales everything by itself.
 */
const RECIPE = 7;

/** Alpha sanity. A cutout must actually be cut out. */
const ALPHA = { clear: ALPHA_MIN, minClearFraction: 0.05, minBorderClear: 0.5 };

/**
 * A side of the source canvas the figure runs off: its longest unbroken run of
 * opaque border pixels, as a fraction of that side. 1.5% is a claw or a spout
 * sliced flat by the render's own frame — visible as a straight line if the
 * figure were placed with air around it. Below that it is a speck of spark or
 * spray touching the edge, which nobody can see is cut.
 */
const CUT_SIDE_MIN = 0.015;

const LAYOUTS = {
  full: { master: "cardbackground_3x4_blue.png", out: (f) => f, size: FRAME.full },
  window: { master: "card_background_4x4_blue.png", out: (f) => `square/${f}`, size: FRAME.window },
  red: { master: "cardbackground_3x4_red.png", out: (f) => f, size: FRAME.full, fit: "full" },
};

const BEFORE_WIDTH = 540;

// ---------------------------------------------------------------- helpers --

/** Same resolution as js/card.js artFile(): the one filename rule. */
function artFile(species, variant) {
  const art = species.art;
  if (art && typeof art === "object") return art[variant] ?? `${species.id}_${variant}.png`;
  if (typeof art === "string" && art.includes(".")) {
    return art.replace(/_(?:blue|red)(\.\w+)$/i, `_${variant}$1`);
  }
  return `${art ?? species.id}_${variant}.png`;
}

async function exists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

// ------------------------------------------------------------ alpha check --

/**
 * Does this file really have transparency, or is it an RGBA container around
 * an opaque picture (or a baked checkerboard)? Asks the ORIGINAL channels —
 * ensureAlpha would fabricate an opaque channel and make every file pass.
 */
async function alphaReport(file) {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H, channels: C } = info;
  if (C !== 4 && C !== 2) {
    return { ok: false, reason: `${C} channels, no alpha at all`, W, H };
  }
  const a = (x, y) => data[(y * W + x) * C + (C - 1)];
  let clear = 0;
  for (let i = 0; i < W * H; i++) if (data[i * C + (C - 1)] < ALPHA.clear) clear++;
  let border = 0;
  let borderClear = 0;
  const longestRun = (n, at) => {
    let run = 0;
    let best = 0;
    for (let i = 0; i < n; i++) {
      const v = at(i);
      border++;
      if (v < ALPHA.clear) borderClear++;
      run = v > 128 ? run + 1 : 0;
      if (run > best) best = run;
    }
    return best;
  };
  const side = {
    top: longestRun(W, (x) => a(x, 0)),
    bottom: longestRun(W, (x) => a(x, H - 1)),
    left: longestRun(H, (y) => a(0, y)),
    right: longestRun(H, (y) => a(W - 1, y)),
  };
  const clearFraction = clear / (W * H);
  const borderFraction = borderClear / border;
  const corners = [a(0, 0), a(W - 1, 0), a(0, H - 1), a(W - 1, H - 1)];
  const cut = {
    top: side.top / W >= CUT_SIDE_MIN,
    bottom: side.bottom / W >= CUT_SIDE_MIN,
    left: side.left / H >= CUT_SIDE_MIN,
    right: side.right / H >= CUT_SIDE_MIN,
  };
  /* The trimmed box and the centre of mass (placement.mjs), from the same
     channel. Auto-red moves hue only, so a derived red measures the same. */
  const m = measure(data, W, H, C, cut);
  let reason = null;
  if (clearFraction < ALPHA.minClearFraction) {
    reason = `only ${(clearFraction * 100).toFixed(1)}% of pixels are transparent`;
  } else if (borderFraction < ALPHA.minBorderClear) {
    reason = `only ${(borderFraction * 100).toFixed(0)}% of the border is transparent`;
  } else if (!m) {
    reason = "fully transparent";
  }
  return { ok: !reason, reason, W, H, clearFraction, borderFraction, corners, cut, box: m?.box, mass: m?.mass, centroid: m?.centroid, centre: m?.centre };
}

// --------------------------------------------------------------- auto-red --

/**
 * A first-pass red creature from a blue cutout.
 *
 * NOT a photo negative. Inverting lightness turns every black outline white and
 * every highlight into a hole, and these are ink-outlined illustrations — the
 * outline is most of what makes them read. So lightness is KEPT and only hue
 * moves, and it moves by MIRROR rather than rotation:
 *
 *     h' = 200° − h
 *
 * which swaps the two ends that matter: blue/cyan (185–215°) lands on crimson
 * and red-orange (345–15°), and any red already on the creature (Coaxolotl's
 * fins) goes to blue — exactly what the hand-made reds do. Its fixed points are
 * 100° and 280°, so yellow-green and violet barely move.
 *
 * Orange, brown, gold and tan (12–70°) are PROTECTED: the hand-made reds keep
 * them (Clatter's bands, Galvin's rivets, Brontle's antlers), and mirroring
 * them would turn every claw, bone, pelt and lava crack teal. The first pass
 * protected only 25–70° and it was wrong in an instructive way: fire and fur
 * sit at 15–25°, inside the ramp, and a PARTIAL hue move travels round the
 * wheel through green — Kindling came out with green lava. So the band is
 * wide, its ramp is short (6°), and inside the ramp the mirrored colour is
 * BLENDED with the original in RGB rather than reached by turning the hue.
 * Near-grey pixels barely change either way, because hue at low saturation is
 * invisible — blacks, whites and steel stay put for free.
 *
 * Mirrored reds come out a touch dark next to the blues they replace (the eye
 * reads red at equal HSL lightness as heavier), so the moved pixels get a small
 * saturation and lightness lift, scaled by how far they moved.
 */
function autoRed(data, channels) {
  const out = Buffer.from(data);
  for (let i = 0; i < out.length; i += channels) {
    const r = out[i] / 255;
    const g = out[i + 1] / 255;
    const b = out[i + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const d = max - min;
    if (d < 1e-4) continue;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h;
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;

    // Protection weight: 0 inside the gold band, 1 outside, 12° ramps.
    const gold = (lo, hi, ramp) => {
      if (h >= lo && h <= hi) return 0;
      const dist = h < lo ? lo - h : h - hi;
      return Math.min(1, dist / ramp);
    };
    const w = gold(12, 70, 6);
    if (w === 0) continue;

    /* The full mirror, then a blend by w in RGB. NOT a partial hue move: that
       travels round the wheel, so a pixel 30% of the way from orange to cyan
       passes through magenta and violet — the ramp came out as a rainbow
       fringe on Scalder's fins. An RGB blend of the two ends just mutes. */
    const nh = (((200 - h) % 360) + 360) % 360;
    let delta = Math.abs(nh - h);
    if (delta > 180) delta = 360 - delta;
    const moved = delta / 180; // 0..1, how far round the wheel it went
    const ns = Math.min(1, s * (1 + 0.12 * moved));
    const nl = Math.min(1, l * (1 + 0.08 * moved));

    // HSL -> RGB
    const q = nl < 0.5 ? nl * (1 + ns) : nl + ns - nl * ns;
    const p = 2 * nl - q;
    const hk = nh / 360;
    const ch = (t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    out[i] = Math.round((r + (ch(hk + 1 / 3) - r) * w) * 255);
    out[i + 1] = Math.round((g + (ch(hk) - g) * w) * 255);
    out[i + 2] = Math.round((b + (ch(hk - 1 / 3) - b) * w) * 255);
  }
  return out;
}

// --------------------------------------------------------------- compositing --

/** Crop an overhanging layer to the frame; sharp will not composite past it. */
async function clipped(buf, w, h, x, y, FW, FH) {
  const left = Math.max(0, -x);
  const top = Math.max(0, -y);
  const right = Math.min(w, FW - x);
  const bottom = Math.min(h, FH - y);
  if (right <= left || bottom <= top) return null;
  const input = await sharp(buf, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left, top, width: right - left, height: bottom - top })
    .png()
    .toBuffer();
  return { input, left: x + left, top: y + top };
}

async function contactShadow(pos, cut, FW, FH) {
  const e = shadowFor(pos, cut);
  if (!e) return null;
  const pad = Math.round(e.ry * 3);
  const W = Math.round(e.rx * 2 + pad * 2);
  const H = Math.round(e.ry * 2 + pad * 2);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">` +
    `<ellipse cx="${W / 2}" cy="${H / 2}" rx="${e.rx}" ry="${e.ry}" fill="black" fill-opacity="${e.opacity}"/></svg>`;
  const buf = await sharp(Buffer.from(svg)).blur(e.blur).ensureAlpha().raw().toBuffer();
  return clipped(buf, W, H, Math.round(e.cx - W / 2), Math.round(e.cy - H / 2), FW, FH);
}

/**
 * One composite. `cutout` is { data, info, box, cut } of the (possibly
 * auto-red) figure; returns nothing, writes `dst`.
 */
async function composite(cutout, layoutKey, placement, dst) {
  const layout = LAYOUTS[layoutKey];
  const [FW, FH] = layout.size;
  const pos = place(cutout, cutout.cut, layout.fit ?? layoutKey, placement);

  const figure = await sharp(cutout.data, { raw: { width: cutout.info.width, height: cutout.info.height, channels: 4 } })
    .extract(cutout.box)
    .resize(pos.w, pos.h, { kernel: "lanczos3", fit: "fill" })
    .raw()
    .toBuffer();
  // A cut side left inside the frame fades out instead of ending in a line.
  if (pos.feather.length) {
    for (let py = 0; py < pos.h; py++) {
      for (let px = 0; px < pos.w; px++) {
        const k = featherAt(px, py, pos);
        if (k < 1) {
          const i = (py * pos.w + px) * 4 + 3;
          figure[i] = Math.round(figure[i] * k);
        }
      }
    }
  }

  /* Measured back off the pixels as written, not taken from place(): where the
     figure's trimmed body actually landed, as fractions of the frame. The
     contact sheet checks the windowed card against these. */
  const m = measure(figure, pos.w, pos.h, 4);
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  pos.measured = m && {
    left: r4((pos.x + m.box.left) / FW),
    right: r4((pos.x + m.box.left + m.box.width) / FW),
    top: r4((pos.y + m.box.top) / FH),
    bottom: r4((pos.y + m.box.top + m.box.height) / FH),
  };

  const layers = [];
  const shadow = await contactShadow(pos, cutout.cut, FW, FH);
  if (shadow) layers.push(shadow);
  const fig = await clipped(figure, pos.w, pos.h, pos.x, pos.y, FW, FH);
  if (fig) layers.push(fig);

  await sharp(path.join(MASTERS, layout.master))
    .resize(FW, FH, { fit: "cover" })
    .composite(layers)
    .removeAlpha()
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toFile(dst);
  return pos;
}

async function loadCutout(file, report, red = false) {
  const { data, info: raw } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = red ? autoRed(data, 4) : data;
  return { data: px, info: raw, size: [raw.width, raw.height], box: report.box, mass: report.mass, centre: report.centre, cut: report.cut };
}


// ------------------------------------------------------------------- plan --

const rel = (p) => path.relative(ROOT, p).split(path.sep).join("/");

/**
 * Has this script ever written this species' `layout` composite, as opposed to
 * art that was here before it? `measured` is recorded only when a composite is
 * actually written, so last run's composites.json answers it — from what the
 * pipeline MADE, not from the freshness records, which say only whether it is
 * current.
 */
const builtBefore = (prev, layout) => prev?.status === "composited" && !!prev?.measured?.[layout];

/** Returns the stale count with check, else 0. */
export async function run({ check = false, force = false, only = null } = {}) {
  const checkOnly = check;
  const rawData = JSON.parse(await readFile(DATA, "utf8"));
  const species = Array.isArray(rawData) ? rawData : rawData.species ?? [];
  const byId = new Map(species.map((s, i) => [s.id, { s, number: i + 1 }]));

  let previous = {};
  try {
    previous = JSON.parse(await readFile(MANIFEST, "utf8"));
  } catch {
    /* first run, or deleted: everything is stale and nothing has a "before" yet */
  }
  const prevById = new Map((previous.species ?? []).map((e) => [e.id, e]));

  const warnings = [];
  const warn = (m) => warnings.push(m);

  /* Discover. Anything that is not exactly `<id>_<blue|red>.png` in lowercase
     is named, not guessed at — a capitalised file works on Windows and 404s on
     a real server, and the rule for that is to rename it, not to accommodate. */
  const cutouts = new Map(); // id -> { blue?: path, red?: path }
  let cutoutFiles = [];
  try {
    cutoutFiles = (await readdir(CUTOUTS)).filter((f) => /\.png$/i.test(f)).sort();
  } catch {
    console.log("composites  no assets/Daglings_NoBackground — nothing to do");
    return 0;
  }
  for (const f of cutoutFiles) {
    const m = f.match(/^([a-z0-9-]+)_(blue|red)\.png$/);
    if (!m) {
      warn(`${f}: not named <species id>_blue.png / _red.png in lowercase — ignored`);
      continue;
    }
    const [, id, variant] = m;
    if (!cutouts.has(id)) cutouts.set(id, {});
    cutouts.get(id)[variant] = path.join(CUTOUTS, f);
  }

  const orphans = [...cutouts.keys()].filter((id) => !byId.has(id)).sort();
  for (const id of orphans) {
    warn(`${id}: cutout(s) with no species entry in data/daglings.json — skipped`);
  }

  /* The alpha check, on every cutout. A failure is loud and that FILE is not
     composited: a failed blue leaves the species on its old art, a failed red
     falls back to auto-red from the blue. */
  const alpha = {};
  const alphaFailures = [];
  /* Decoded a few at a time: most of this is libvips decoding PNGs on its own
     threads, which one-at-a-time left idle. Results are used in name order, so
     the report and the warnings do not depend on which decode finished first. */
  const reports = new Map();
  const queue = [...cutouts].sort().flatMap(([, files]) => [files.blue, files.red].filter(Boolean));
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (queue.length) {
        const file = queue.shift();
        reports.set(file, await alphaReport(file));
      }
    })
  );
  for (const [, files] of [...cutouts].sort()) {
    for (const variant of ["blue", "red"]) {
      const file = files[variant];
      if (!file) continue;
      const r = reports.get(file);
      alpha[path.basename(file)] = r;
      if (!r.ok) {
        alphaFailures.push(path.basename(file));
        warn(`${path.basename(file)}: NO USABLE ALPHA — ${r.reason}. Not composited.`);
        delete files[variant];
      }
    }
  }

  const jobs = [];
  const entries = [];
  for (const [id, { s, number }] of byId) {
    const files = cutouts.get(id) ?? {};
    const blueFile = artFile(s, "blue");
    const redFile = artFile(s, "red");
    const prev = prevById.get(id);

    if (!files.blue) {
      if (files.red) warn(`${id}: a red cutout but no blue one — the species keeps its old art`);
      entries.push({
        id,
        number,
        name: s.name,
        status: "old-art",
        red: (await exists(path.join(ART, redFile))) ? "old-art" : "none",
        art: { full: `assets/daglings/${blueFile}`, red: `assets/daglings/${redFile}` },
      });
      continue;
    }

    const blueReport = alpha[path.basename(files.blue)];
    const redReport = files.red ? alpha[path.basename(files.red)] : blueReport;
    const cut = blueReport.cut;
    const sides = (c) => Object.keys(c).filter((k) => c[k]);
    const source = (r) => ({
      size: [r.W, r.H],
      box: r.box,
      mass: r.mass, // the central share of the alpha: what the size target is set by
      cut: sides(r.cut),
      centroid: r.centroid, // every opaque pixel, alpha-weighted
      centre: r.centre, // the same, less CUT_EXCLUDE of the box by each cut side: what placement uses
    });

    /* AUTO-RED FILLS A GAP; IT NEVER REPLACES A RED SOMEBODY MADE. A species
       whose red portrait already exists, and was not written by this script
       (never measured by it), has a hand-made red render — and a hue-mirrored guess
       is not an upgrade on that. It keeps it, flagged "kept" so the preview
       shows it and so nobody mistakes it for a composite. A `_red.png` cutout
       replaces it on the next run, as it would anything else. */
    const handMadeRed =
      !files.red && !builtBefore(prev, "red") && (await exists(path.join(ART, redFile)));
    const entry = {
      id,
      number,
      name: s.name,
      status: "composited",
      red: files.red ? "cutout" : handMadeRed ? "kept" : "auto-red",
      cutouts: { blue: rel(files.blue), red: files.red ? rel(files.red) : null },
      cutSides: sides(cut),
      /* What the preview needs to place this species exactly as below: each
         cutout's size, trimmed box and cut sides. An auto-red has the blue's. */
      source: { blue: source(blueReport), red: source(redReport) },
      placement: { full: correctionFor(s, "full"), window: correctionFor(s, "window"), red: correctionFor(s, "red") },
      art: {},
      measured: {},
      before: {},
    };

    const plan = [
      { layout: "full", src: files.blue, auto: false, report: blueReport, file: blueFile },
      { layout: "window", src: files.blue, auto: false, report: blueReport, file: blueFile },
      { layout: "red", src: files.red ?? files.blue, auto: !files.red, report: redReport, file: redFile },
    ].filter((p) => !(p.layout === "red" && handMadeRed));
    // The rule in the header, enforced: a delivered red is never recoloured.
    if (plan.some((p) => p.auto && p.src !== files.blue)) {
      throw new Error(`${id}: a hue move was planned on a delivered _red cutout — never recolour a delivered red`);
    }
    if (handMadeRed) entry.art.red = `assets/daglings/${redFile}`;
    for (const p of plan) {
      const layout = LAYOUTS[p.layout];
      const master = path.join(MASTERS, layout.master);
      const dst = path.join(ART, layout.out(p.file));
      const placement = correctionFor(s, p.layout);
      const verdict = judge(dst, {
        by: "composite-cards",
        inputs: [p.src, master, PLACEMENT_LIB],
        recipe: { RECIPE, layout: p.layout, placement, auto: p.auto, size: layout.size },
      });

      entry.art[p.layout] = rel(dst);

      /* What the card showed before its first composite. The window's "before"
         is the generated square if there was one, else the sq/ crop the card
         fell back to; a red that never existed has no before (the card showed
         the blue art under a RED ART MISSING banner). */
      const beforeOut = path.join(BEFORE, layout.out(p.file).replace(/\.png$/, ".webp"));
      let beforeSrc = null;
      if (!builtBefore(prev, p.layout)) {
        if (p.layout === "window") {
          const sq = path.join(ART, "square", p.file);
          const crop = path.join(ART, "sq", p.file);
          beforeSrc = (await exists(sq)) ? sq : (await exists(crop)) ? crop : null;
        } else if (await exists(dst)) {
          beforeSrc = dst;
        }
      }
      entry.before[p.layout] =
        prev?.before?.[p.layout] ?? ((await exists(beforeOut)) || beforeSrc ? rel(beforeOut) : null);

      const stale = force || !verdict.fresh;
      /* --only: another species's stale composite is not rebuilt, so its record
         is not touched and it stays reported stale. Recording the new inputs
         without the new file would hide it from assets:check for good. */
      const skipped = stale && only && id !== only;
      entry.measured[p.layout] = prev?.measured?.[p.layout] ?? null;
      /* A cut side left inside the frame shows as a straight line. Nothing fades
         it by default; say so, so it gets a correction or "art_feather". */
      const where = place({ ...p.report, size: [p.report.W, p.report.H] }, p.report.cut, layout.fit ?? p.layout, placement);
      const shown = where.exposed.filter((side) => !where.feather.includes(side));
      if (shown.length) warn(`${id} ${p.layout}: cut side inside the frame, shows as a line: ${shown.join(", ")}`);
      if (stale && !skipped) jobs.push({ ...p, id, entry, dst, placement, beforeSrc, beforeOut, verdict });
    }
    entries.push(entry);
  }

  if (only && !entries.some((e) => e.id === only && e.status === "composited")) {
    throw new UsageError(`composites  --only ${only}: no composited species with that id`);
  }

  const manifest = {
    about:
      "Written by scripts/composite-cards.mjs. Which species' card art is composited from a " +
      "cutout, which reds are auto-red, and where each body landed. What each composite was " +
      "built from is in sources.json beside it. Read by dev/composites.html. Do not edit by hand.",
    recipe: RECIPE,
    defaults: {
      area: ART_AREA,
      visibleWidth: VISIBLE_WIDTH,
      targetFill: TARGET_FILL,
      massTrim: MASS_TRIM,
      cutExclude: CUT_EXCLUDE,
      cutShiftMax: CUT_SHIFT_MAX,
      cutFeather: CUT_FEATHER,
      fit: "frame",
      windowBand: WINDOW_BAND,
      frame: FRAME,
      art_scale: 1,
      art_offset: [0, 0],
      window_scale: 1,
      window_offset: [0, 0],
      red_scale: "art_scale",
      red_offset: "art_offset",
      shadow: SHADOW,
    },
    alpha: Object.fromEntries(
      Object.entries(alpha)
        .sort()
        .map(([f, r]) => [
          f,
          r.ok
            ? { ok: true, clear: +r.clearFraction.toFixed(3), borderClear: +r.borderFraction.toFixed(3) }
            : { ok: false, reason: r.reason },
        ])
    ),
    alphaFailures,
    orphans,
    /* Placeholders that stand in for art nobody has delivered yet. An auto-red is
       the blue cutout hue-flipped; the real red-block variant replaces it. */
    needsRealArt: {
      red: entries.filter((e) => e.red === "auto-red").map((e) => e.id),
      about: "auto-red: no _red cutout was delivered, so the red card shows the blue cutout hue-flipped as a placeholder. Needs the real red-block variant.",
    },
    species: entries,
  };
  const manifestText = () => jsonText(manifest);

  // ------------------------------------------------------------------ report --

  function summary() {
    const comp = entries.filter((e) => e.status === "composited");
    const auto = comp.filter((e) => e.red === "auto-red");
    const kept = comp.filter((e) => e.red === "kept");
    const old = entries.filter((e) => e.status === "old-art");
    const names = (l) => l.map((e) => e.id).join(", ") || "-";
    console.log(`\n  composited  ${comp.length}   ${names(comp)}`);
    console.log(`  auto-red    ${auto.length}   ${names(auto)}   (placeholders — need real red-block art)`);
    if (kept.length) console.log(`  red kept    ${kept.length}   ${names(kept)}   (hand-made red, no _red cutout)`);
    console.log(`  old art     ${old.length}   ${names(old)}`);
    console.log(
      alphaFailures.length
        ? `  NO ALPHA    ${alphaFailures.length}   ${alphaFailures.join(", ")}`
        : `  alpha       all ${Object.keys(alpha).length} cutouts have real transparency`
    );
    if (orphans.length) console.log(`  orphans     ${orphans.length}   ${orphans.join(", ")}`);
    for (const w of warnings) console.warn(`  !! ${w}`);
  }

  console.log(`composites  ${cutoutFiles.length} cutout(s) -> assets/daglings/ (full, square/, red)`);

  if (checkOnly) {
    for (const j of jobs) console.log(`  STALE  ${rel(j.dst)}  (${j.verdict.reason})`);
    /* Compared as data, not text: with core.autocrlf a Windows checkout hands
       back CRLF, and a byte comparison would call a current manifest stale. */
    const drift = jsonMatches(MANIFEST, manifest) ? 0 : 1;
    if (drift) {
      console.log(`  STALE  ${rel(MANIFEST)}`);
      markStale(rel(MANIFEST), "does not match what the composites say");
    }
    const stale = jobs.length + drift;
    summary();
    console.log(stale ? `\n${stale} stale composite(s). Run: npm run assets` : "\nAll composites current.");
    return stale;
  }

  await mkdir(path.join(ART, "square"), { recursive: true });

  /* The jobs that share a decoded figure (one cutout, one auto-red flag) run
     together, in order, holding it once — a decoded cutout is ~6MB raw. The
     groups run a few at a time (lib/pool.mjs), so a few figures are in memory
     rather than one. Lines are printed after, in job order. */
  const groups = new Map();
  for (const j of jobs) {
    const k = `${j.src}|${j.auto}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(j);
  }
  const printed = await pool([...groups.values()], async (group) => {
    let fig = null;
    const lines = [];
    for (const j of group) {
      if (j.beforeSrc && !(await exists(j.beforeOut))) {
        await mkdir(path.dirname(j.beforeOut), { recursive: true });
        await sharp(j.beforeSrc)
          .resize({ width: BEFORE_WIDTH, withoutEnlargement: true })
          .webp({ quality: 80 })
          .toFile(j.beforeOut);
      }
      fig ??= await loadCutout(j.src, j.report, j.auto);
      const pos = await composite(fig, j.layout, j.placement, j.dst);
      commit(j.dst, j.verdict.want);
      j.entry.measured[j.layout] = pos.measured;
      lines.push([
        jobs.indexOf(j),
        `  ${rel(j.dst).padEnd(40)} ${j.auto ? "auto-red " : ""}x${pos.s.toFixed(3)} ` +
          `at ${pos.x},${pos.y} ${pos.w}x${pos.h}` +
          (pos.feather.length ? `  feathered: ${pos.feather.join(", ")}` : ""),
      ]);
    }
    return lines;
  });
  for (const [, line] of printed.flat().sort((a, b) => a[0] - b[0])) console.log(line);
  if (!jobs.length) console.log("  all composites up to date (--force to rebuild)");

  save();
  writeIfChanged(MANIFEST, manifestText());
  summary();
  return 0;
}

class UsageError extends Error {}

if (isMain(import.meta.url)) {
  const argv = process.argv;
  const onlyAt = argv.indexOf("--only");
  const only = onlyAt >= 0 ? argv[onlyAt + 1] : null;
  if (onlyAt >= 0 && !/^[a-z0-9-]+$/.test(only ?? "")) {
    console.error("composites  --only needs a species id");
    process.exit(2);
  }
  try {
    process.exitCode = (await run({ check: argv.includes("--check"), force: argv.includes("--force"), only })) ? 1 : 0;
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    console.error(e.message);
    process.exitCode = 2;
  }
}
