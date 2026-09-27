/**
 * DAGLINGS — where a creature cutout goes on a card frame.
 *
 * PURE, and imported by two things that must never disagree:
 *
 *   scripts/composite-cards.mjs  writes the real card art with it (node)
 *   dev/composites.js            draws the live preview with it (browser)
 *
 * So it imports nothing, touches no DOM and no filesystem, and holds no
 * state. If the preview and the real composite ever differ, the difference is
 * in how each DRAWS the numbers this returns, never in the numbers.
 *
 * ------------------------------------------------ THE DEFAULT: AS FRAMED --
 * The generator already framed each creature on its canvas, and that framing
 * is the one to keep. So by default a cutout is NOT refitted:
 *
 * FULL ART (blue, holo, red): the whole cutout canvas goes onto the 3:4
 *   background EDGE TO EDGE — scaled uniformly until it meets the frame on its
 *   binding axis (a 3:4 canvas fills it exactly; a squarer one sits in the
 *   middle), nothing trimmed, nothing measured. The creature lands exactly
 *   where the generator put it.
 *
 * WINDOWED: on the 4:4 window master, the creature's TRIMMED BODY (every
 *   pixel at or over ALPHA_MIN — spray included, so nothing at all crosses)
 *   is scaled, aspect kept, to the height of the window the card shows
 *   (WINDOW_BAND): its top touches the window's top edge and its bottom the
 *   window's bottom edge, so no part of it sits under the text box. It is
 *   centred left-right so the gaps either side are equal.
 *
 * No centroid, no safe area, no fade. A cut side that ends up INSIDE the
 * frame — in the window, any render cut at its left or right, since the body
 * is sized by height — is reported in `exposed` and shows as a straight
 * line. The fix is `"art_feather": true` to fade it, a correction, or a
 * fresh cutout.
 *
 * A species flagged `"art_fit": "mass"` in data/daglings.json uses the older
 * machinery below instead, in every layout: one target size by mass box,
 * safe area, centre of mass, cut-side shift and fade. Nothing uses it by
 * default; it is kept for a render whose framing is beyond a correction.
 *
 * ----------------------------------- "art_fit": "mass" — THE TARGET, AND WHY --
 * The roster must read as ONE consistent size. So a creature is not fitted
 * by its bounding box (a spray of sparks or a sliced-off pipe makes the box
 * huge and the creature tiny, or the reverse) but by its VISIBLE MASS: the
 * box holding the central 96% of its alpha (MASS_TRIM off each end, per
 * axis), which ignores stray sparks and thin spikes.
 *
 * SIZE: the mass box is scaled so its width is TARGET_FILL (75%) of the
 * card's visible width — but never so large that the mass box leaves the
 * layout's SAFE AREA, which keeps it clear of the name bar and the chip zone
 * with a margin of void on every side. In full art the safe area is short
 * (the chips own the bottom 30%), so most creatures are sized by HEIGHT to
 * the same safe band, and that is what makes them read as one size.
 *
 * POSITION: the creature's CENTRE OF MASS — the centroid of its pixels,
 * weighted by alpha — goes on the safe area's centre, both axes. Then it is
 * clamped so the mass box stays inside the safe area and the whole figure
 * stays on the card. Not the box's centre: a tail or a claw stretches the box
 * without moving the body.
 *
 * ------------------------------------------------------- CUT-EDGE FIGURES --
 * Some renders run off their own canvas (a claw, a pipe, a post sliced flat by
 * the render's frame); `cut` says which sides of the SOURCE canvas the figure
 * touches with a solid run (composite-cards.mjs measures it, CUT_SIDE_MIN).
 * They are sized to the SAME target as everything else — never grown to bleed:
 * a creature spilling off the card is worse than a small shift.
 *
 *   1. The CUT_EXCLUDE (10%) of the box next to each cut side is left out of
 *      the centre of mass, so the stump against the cut does not drag the
 *      "middle" toward it.
 *   2. The figure may SHIFT TOWARD its cut side, by at most CUT_SHIFT_MAX of
 *      the frame, so the cut edge can reach and TOUCH the frame edge — no
 *      straight line floating in the void. It never goes past the frame edge
 *      (nothing spills off the card) and it is never shoved further across.
 *   3. If the cut edge is still inside the frame after that shift, it is
 *      FEATHERED: alpha fades to nothing over CUT_FEATHER of the figure next
 *      to that side, so the slice reads as the creature fading into the void
 *      rather than as a hard straight edge. `pos.feather` says which sides.
 *
 * The same applies to every cut side independently: two opposite cuts (a pipe
 * running off both sides) are feathered at both ends; adjacent cuts each on
 * their own axis; all four is a render that was never a cutout, and it comes
 * out vignetted — those want a fresh cutout.
 *
 * ---------------------------------------------------------- CORRECTIONS --
 * OPTIONAL, default 1 and [0, 0]. A species is corrected only where its
 * generator framing does not read right on the card: `art_scale` /
 * `art_offset` (and `window_*` for the square, `red_*` for the red, each
 * `red_*` falling back to `art_*`, `window_*` defaulting on their own). The scale multiplies the size about the frame's
 * centre; the offset (fractions of the frame, +x right, +y down) moves the
 * finished placement — both AFTER the rules above, whichever fit is in use.
 */

/**
 * The SAFE AREA per layout, as fractions of the frame: what the mass box must
 * stay inside, and what the centre of mass is centred in.
 *
 * FULL ART: the 5:7 card shows x 0.024–0.976 of the 3:4 art; the name bar
 * covers the top ~11% and the chips start at 0.70. The area keeps a margin of
 * void inside all of those.
 *
 * WINDOWED: nothing overlaps the square, so only the void margin.
 */
export const ART_AREA = {
  full: { left: 0.08, right: 0.92, top: 0.135, bottom: 0.675 },
  window: { left: 0.1, right: 0.9, top: 0.1, bottom: 0.9 },
};

/** The width of the card each layout actually shows, as fractions of the frame. */
export const VISIBLE_WIDTH = { full: 0.952, window: 1 };

/** Target: the mass box's width as a share of the visible width. */
export const TARGET_FILL = 0.75;

/** The share of alpha trimmed off each end of each axis to get the mass box. */
export const MASS_TRIM = 0.02;

/** The share of the box, next to each cut side, left out of the centroid. */
export const CUT_EXCLUDE = 0.1;

/** How far a cut figure may shift toward its cut side, as a share of the frame. */
export const CUT_SHIFT_MAX = 0.06;

/** Over how much of the figure (share of its size on that axis) a floating cut is faded. */
export const CUT_FEATHER = 0.1;

/** Alpha at or above this counts as the figure (the trim threshold). */
export const ALPHA_MIN = 16;

/** A soft contact shadow under the figure's feet (skipped when the bottom is cut). */
export const SHADOW = { opacity: 0.55, width: 0.62, height: 0.07 };

/**
 * THE WINDOW THE CARD ACTUALLY SHOWS, as fractions of the square's height.
 * css/card.css: the art window's inner box is 98.06 x 89.58cqw (.dc-window
 * less its trim) and the 1:1 art is object-fit: cover at object-position
 * 50% 45% — so the card shows the full width and only this band of the
 * height. Below `bottom` is the text box. Derived from that CSS, not chosen:
 * change the window there and recompute here.
 *   band height = 89.58 / 98.06 = 0.9135;  top = (1 - 0.9135) * 0.45 = 0.0389
 */
export const WINDOW_BAND = { top: 0.0389, bottom: 0.9524 };

/** The fits a species may name with "art_fit"; the first is the default. */
export const FITS = ["frame", "mass"];

/** Frame sizes in pixels — each master's native size. */
export const FRAME = { full: [1086, 1448], window: [1254, 1254] };

/** Sane bounds for a correction; the dev server enforces the same numbers. */
export const LIMITS = { scale: [0.3, 3], offset: [-1, 1] };

const num = (v, d) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const pair = (v, d) =>
  Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number" && Number.isFinite(n)) ? v : d;

/**
 * The per-species correction keys, by layout.
 *
 * `red_*` fall back to `art_*`, key by key: red is the same full-art framing,
 * so it takes the same correction unless a `_red` cutout is a different
 * render, framed differently on its canvas.
 *
 * `window_*` do NOT fall back: they default to 1 and [0, 0] on their own. The
 * windowed fit (body to the window's height) does not start from the full-art
 * framing, so a full-art correction — a lift to clear the chip zone — means
 * nothing there, and inheriting it would push the body out of the window.
 */
export const CORRECTION_KEYS = {
  full: ["art_scale", "art_offset"],
  window: ["window_scale", "window_offset"],
  red: ["red_scale", "red_offset"],
};

/**
 * The effective correction for one layout, fallbacks applied.
 * @param {object} species  a data/daglings.json entry (or any object with the keys)
 * @param {"full"|"window"|"red"} layout
 */
export function correctionFor(species, layout) {
  const scale = num(species.art_scale, 1);
  const offset = pair(species.art_offset, [0, 0]);
  const fit = FITS.includes(species.art_fit) ? species.art_fit : FITS[0];
  const flags = { fit, feather: species.art_feather === true };
  if (layout === "window") {
    return { scale: num(species.window_scale, 1), offset: pair(species.window_offset, [0, 0]), ...flags };
  }
  if (layout === "red") {
    return { scale: num(species.red_scale, scale), offset: pair(species.red_offset, offset), ...flags };
  }
  return { scale, offset, ...flags };
}

/**
 * Trimmed box, mass box and alpha-weighted centroids of a raw pixel buffer.
 *
 * @param {Uint8Array|Uint8ClampedArray|Buffer} data  raw pixels, alpha in the LAST channel
 * @param {number} W
 * @param {number} H
 * @param {number} C  channels per pixel (4 for RGBA; ImageData is always 4)
 * @param {{left?:boolean,right?:boolean,top?:boolean,bottom?:boolean}} cut
 * @returns {{ box, mass, centroid, centre } | null}  source px. `box` is every
 *   pixel at or over ALPHA_MIN; `mass` holds the central share of the alpha
 *   (MASS_TRIM off each end of each axis); `centroid` is over every pixel;
 *   `centre` leaves out CUT_EXCLUDE of the box next to each cut side and is
 *   what placement uses. null when nothing is opaque.
 */
export function measure(data, W, H, C, cut = {}) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  const colSum = new Float64Array(W);
  const rowSum = new Float64Array(H);
  for (let y = 0; y < H; y++) {
    const row = y * W * C + (C - 1);
    for (let x = 0; x < W; x++) {
      const a = data[row + x * C];
      if (a >= ALPHA_MIN) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        colSum[x] += a;
        rowSum[y] += a;
      }
    }
  }
  if (x1 < 0) return null;
  const box = { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };

  const span = (sums, lo, hi) => {
    let total = 0;
    for (let i = lo; i <= hi; i++) total += sums[i];
    let acc = 0;
    let a = lo;
    for (let i = lo; i <= hi; i++) {
      acc += sums[i];
      if (acc >= total * MASS_TRIM) {
        a = i;
        break;
      }
    }
    acc = 0;
    let b = hi;
    for (let i = hi; i >= lo; i--) {
      acc += sums[i];
      if (acc >= total * MASS_TRIM) {
        b = i;
        break;
      }
    }
    return [a, b + 1];
  };
  const [mx0, mx1] = span(colSum, x0, x1);
  const [my0, my1] = span(rowSum, y0, y1);
  const mass = { left: mx0, top: my0, width: mx1 - mx0, height: my1 - my0 };

  // The kept window for the cut-adjusted centre.
  const ex = Math.round(box.width * CUT_EXCLUDE);
  const ey = Math.round(box.height * CUT_EXCLUDE);
  const kx0 = cut.left ? x0 + ex : x0;
  const kx1 = cut.right ? x1 - ex : x1;
  const ky0 = cut.top ? y0 + ey : y0;
  const ky1 = cut.bottom ? y1 - ey : y1;

  let sa = 0, sx = 0, sy = 0, ka = 0, kx = 0, ky = 0;
  for (let y = y0; y <= y1; y++) {
    const row = y * W * C + (C - 1);
    const keepRow = y >= ky0 && y <= ky1;
    for (let x = x0; x <= x1; x++) {
      const a = data[row + x * C];
      if (a < ALPHA_MIN) continue;
      sa += a;
      sx += a * x;
      sy += a * y;
      if (keepRow && x >= kx0 && x <= kx1) {
        ka += a;
        kx += a * x;
        ky += a * y;
      }
    }
  }
  const r = (v) => Math.round(v * 10) / 10;
  const centroid = { x: r(sx / sa + 0.5), y: r(sy / sa + 0.5) };
  const centre = ka > 0 ? { x: r(kx / ka + 0.5), y: r(ky / ka + 0.5) } : centroid;
  return { box, mass, centroid, centre };
}

/**
 * Where the trimmed figure goes: the species's fit, then its correction.
 *
 * @param {{size, box, mass, centre}} src  measure()'s result plus the canvas size
 * @returns {{ w, h, x, y, s, cx, cy, ax, ay, mass, feather, exposed }}
 *   The figure (its trimmed box) on the frame, px: size and top-left; a
 *   crosshair pair for the preview (cx, cy — what was aimed — and ax, ay —
 *   where it was aimed at); its mass box on the frame; the cut sides to fade
 *   (`feather`) and the cut sides left inside the frame (`exposed`).
 */
export function place(src, cut, layout, correction) {
  return correction?.fit === "mass"
    ? fitMass(src, cut, layout, correction)
    : frameAsGenerated(src, cut, layout, correction);
}

/**
 * THE DEFAULT: the cutout canvas as the generator framed it (see the header).
 * Full art: edge to edge on the frame. Window: the trimmed body fitted to the
 * card's window height exactly, centred left-right.
 */
export function frameAsGenerated(src, cut, layout, correction) {
  const { box, mass } = src;
  const [W, H] = src.size;
  const [FW, FH] = FRAME[layout];
  const [PW, PH] = FRAME.full;

  // The full-art framing: uniform, edge to edge on the binding axis.
  const sFull = Math.min(PW / W, PH / H);
  // The window takes that framing at the same scale relative to its width.
  let s = layout === "window" ? (sFull * FW) / PW : sFull;
  let x0 = (FW - W * s) / 2;
  let y0 = (FH - H * s) / 2;
  const ax = FW / 2;
  let ay = FH / 2;
  const aim = layout === "window"
    ? { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    : src.centre;

  if (layout === "window") {
    // The trimmed body, top to bottom of the window the card shows, exactly;
    // centred left-right so the gaps either side are equal.
    const top = WINDOW_BAND.top * FH;
    const bottom = WINDOW_BAND.bottom * FH;
    s = (bottom - top) / box.height;
    y0 = top - box.top * s;
    x0 = FW / 2 - aim.x * s;
    ay = (top + bottom) / 2;
  }

  // Correction: scale about the frame's centre, then the offset.
  const k = num(correction?.scale, 1);
  const off = pair(correction?.offset, [0, 0]);
  x0 = FW / 2 + (x0 - FW / 2) * k + off[0] * FW;
  y0 = FH / 2 + (y0 - FH / 2) * k + off[1] * FH;
  s *= k;

  // A cut side is hidden only while the canvas edge is at or past the frame edge.
  const tol = 0.004 * FW;
  const exposed = [];
  if (cut.left && x0 > tol) exposed.push("left");
  if (cut.right && x0 + W * s < FW - tol) exposed.push("right");
  // In the window the card shows only WINDOW_BAND of the height, so a cut on
  // its top or bottom edge is out of sight there.
  const shownTop = layout === "window" ? WINDOW_BAND.top * FH : 0;
  const shownBottom = layout === "window" ? WINDOW_BAND.bottom * FH : FH;
  if (cut.top && y0 > shownTop + tol) exposed.push("top");
  if (cut.bottom && y0 + H * s < shownBottom - tol) exposed.push("bottom");

  return {
    w: Math.round(box.width * s),
    h: Math.round(box.height * s),
    x: Math.round(x0 + box.left * s),
    y: Math.round(y0 + box.top * s),
    s,
    cx: x0 + aim.x * s,
    cy: y0 + aim.y * s,
    ax: FW / 2 + (ax - FW / 2) * k + off[0] * FW,
    ay: FH / 2 + (ay - FH / 2) * k + off[1] * FH,
    mass: {
      left: x0 + mass.left * s,
      top: y0 + mass.top * s,
      right: x0 + (mass.left + mass.width) * s,
      bottom: y0 + (mass.top + mass.height) * s,
    },
    feather: correction?.feather ? exposed : [],
    exposed,
  };
}

/**
 * "art_fit": "mass" — the older machinery, for a flagged species only.
 *
 * @param {{box, mass, centre}} src  measure()'s result for the cutout (source px)
 * @param {{left?:boolean,right?:boolean,top?:boolean,bottom?:boolean}} cut
 * @param {"full"|"window"} layout
 * @param {{scale:number, offset:[number,number]}} correction
 * @returns {{ w, h, x, y, s, cx, cy, ax, ay, mass, feather }}
 *   The figure (its trimmed box) on the frame, px, rounded: size, top-left;
 *   where its centre of mass landed (cx, cy) and the safe area's centre
 *   (ax, ay), for the preview's crosshairs; its mass box on the frame; and
 *   `feather` — the cut sides left inside the frame, to be faded.
 */
export function fitMass(src, cut, layout, correction) {
  const { box, mass, centre } = src;
  const [FW, FH] = FRAME[layout];
  const area = ART_AREA[layout];
  const axes = [
    {
      F: FW, lo: area.left * FW, hi: area.right * FW, start: box.left, size: box.width,
      mStart: mass.left, mSize: mass.width, c: centre.x, cutLo: !!cut.left, cutHi: !!cut.right,
      names: ["left", "right"],
    },
    {
      F: FH, lo: area.top * FH, hi: area.bottom * FH, start: box.top, size: box.height,
      mStart: mass.top, mSize: mass.height, c: centre.y, cutLo: !!cut.top, cutHi: !!cut.bottom,
      names: ["top", "bottom"],
    },
  ];

  // SIZE: the mass box's width at the target, capped by the safe area.
  let s = (TARGET_FILL * VISIBLE_WIDTH[layout] * FW) / mass.width;
  for (const a of axes) s = Math.min(s, (a.hi - a.lo) / a.mSize);
  s *= num(correction?.scale, 1);

  const feather = [];
  const place1 = (a) => {
    const size = Math.round(a.size * s);
    const dLo = (a.c - a.start) * s; // centre of mass from the figure's low edge
    const mLo = (a.mStart - a.start) * s; // mass box from the figure's low edge
    const mHi = mLo + a.mSize * s;
    let want = (a.lo + a.hi) / 2 - dLo; // centre of mass on the safe area's centre

    // A cut side may shift toward the frame edge it was cut at, capped.
    const shiftCap = CUT_SHIFT_MAX * a.F;
    if (a.cutHi && !a.cutLo) want += Math.min(shiftCap, Math.max(0, a.F - (want + size)));
    if (a.cutLo && !a.cutHi) want -= Math.min(shiftCap, Math.max(0, want));

    // Keep the mass box in the safe area (while it fits), then the whole
    // figure on the card (while it fits) — the card edge wins.
    let p = want;
    if (mHi - mLo <= a.hi - a.lo + 0.5) p = Math.min(Math.max(p, a.lo - mLo), a.hi - mHi);
    if (size <= a.F) p = Math.min(Math.max(p, 0), a.F - size);
    else p = (a.F - size) / 2;

    // A cut side left inside the frame gets faded rather than shown as a line.
    const tol = 0.004 * a.F;
    if (a.cutLo && p > tol) feather.push(a.names[0]);
    if (a.cutHi && p + size < a.F - tol) feather.push(a.names[1]);
    return { size, p, dLo, mLo, mHi };
  };
  const X = place1(axes[0]);
  const Y = place1(axes[1]);

  const off = pair(correction?.offset, [0, 0]);
  const x = Math.round(X.p + off[0] * FW);
  const y = Math.round(Y.p + off[1] * FH);
  return {
    w: X.size,
    h: Y.size,
    x,
    y,
    s,
    cx: x + X.dLo,
    cy: y + Y.dLo,
    ax: (axes[0].lo + axes[0].hi) / 2,
    ay: (axes[1].lo + axes[1].hi) / 2,
    mass: { left: x + X.mLo, top: y + Y.mLo, right: x + X.mHi, bottom: y + Y.mHi },
    feather,
    exposed: [],
  };
}

/**
 * The alpha multiplier for one pixel of the PLACED figure (0..w-1, 0..h-1),
 * given `pos.feather`: a linear fade to nothing over CUT_FEATHER of the size,
 * per feathered side, multiplied together. 1 everywhere else.
 */
export function featherAt(px, py, pos) {
  let k = 1;
  const fx = Math.max(1, pos.w * CUT_FEATHER);
  const fy = Math.max(1, pos.h * CUT_FEATHER);
  for (const side of pos.feather) {
    const d = side === "left" ? px : side === "right" ? pos.w - 1 - px : side === "top" ? py : pos.h - 1 - py;
    const f = side === "left" || side === "right" ? fx : fy;
    if (d < f) k *= d / f;
  }
  return k;
}

/**
 * The contact shadow's ellipse for a placed figure, px, under its MASS (not
 * its box, which may end in spray). null when the figure's bottom is cut.
 */
export function shadowFor(pos, cut) {
  if (cut.bottom) return null;
  const mw = pos.mass.right - pos.mass.left;
  const rx = Math.max(4, Math.round(mw * SHADOW.width) / 2);
  const ry = Math.max(2, Math.round(mw * SHADOW.height) / 2);
  return {
    cx: pos.cx,
    cy: pos.mass.bottom - ry * 0.3,
    rx,
    ry,
    blur: Math.max(1, ry * 2 * 0.35),
    opacity: SHADOW.opacity,
  };
}
