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
 * ------------------------------------------------------------ THE DEFAULT --
 * SIZE comes from the trimmed alpha bounding box: the largest size at which
 * the box fits the layout's art area (ART_AREA), aspect intact.
 *
 * POSITION comes from the creature's CENTRE OF MASS: the centroid of its
 * pixels weighted by alpha (`centroidOf`), put on the art area's centre on
 * both axes. Not the box's centre — a tail spike, a claw or a spray of sparks
 * stretches the box without moving the creature, so a centred box puts the
 * body off to one side. There is no floor: nothing is stood on the bottom of
 * the box.
 *
 * THE DEFAULT IS A STARTING POINT. Every species is then judged by eye on
 * the rendered card and corrected where it does not read as centred and well
 * framed: per-species `art_scale` / `art_offset` (and `window_*` for the
 * square, `red_*` for the red, each falling back to `art_*`) are CORRECTIONS
 * on top of the default — the scale multiplies the default size, the offset
 * moves the finished placement, as fractions of the frame.
 *
 * ------------------------------------------------------- CUT-EDGE FIGURES --
 * Some renders run off their own canvas: a claw, a pipe, a post sliced flat by
 * the render's frame. `cut` says which sides of the SOURCE canvas the figure
 * touches with a solid run (composite-cards.mjs measures it, CUT_SIDE_MIN).
 *
 * 1. THE CENTROID IGNORES THE CUT. The CUT_EXCLUDE (10%) of the box nearest
 *    each cut side is left out of the centroid. The cut side is where the
 *    creature was sliced off, so the pixels piled against it are the stump of
 *    something that continues off-canvas; weighting them drags the "middle"
 *    toward the cut, which is the direction centring then shoves the body
 *    away from.
 *
 * 2. CENTRING WINS, UNLESS IT WOULD SHOW THE CUT. A cut side must never land
 *    inside the frame — the straight line would sit mid-card. Where centring
 *    the centroid leaves a cut side inside, in this order:
 *
 *    a. GROW about the centroid until the cut side reaches the frame edge plus
 *       BLEED. The centroid stays centred; the creature just gets bigger, which
 *       is the render's own full-bleed framing coming back (the art these
 *       renders were drawn as). Growth stops where the figure would be bigger
 *       than the frame on an axis with an UNCUT side — growing never crops an
 *       uncut side.
 *
 *    b. If growth hit that limit and the cut side is still inside, SLIDE the
 *       figure toward the cut by exactly the remaining gap, so the cut side is
 *       flush with (just past) the frame edge. This is the one case where the
 *       creature ends up off-centre, and it is the smallest move that hides
 *       the cut. The typical case is a 3:4 figure cut on its right in the
 *       square window: centring it and hiding the cut would need it taller
 *       than the window. The preview shows the centroid crosshair so these
 *       are visible.
 *
 *    Two OPPOSITE cut sides: the figure is first made at least as big as the
 *    frame between them (plus bleed each side), then positioned by its
 *    centroid and slid only if that exposed one of them. ADJACENT cuts (right
 *    + bottom) are just each axis on its own. ALL FOUR: it covers the frame.
 *
 * 3. AN UNCUT SIDE NEVER LEAVES THE FRAME — while the figure fits it. If
 *    centring the centroid pushes an uncut side past the frame edge (a
 *    creature whose mass sits near one end of its box), the figure is CLAMPED
 *    — slid back until that side is on the frame edge — rather than shrunk.
 *    Its size is still the box's fit; only the position gives. A figure
 *    BIGGER than the frame on an axis (only ever because two opposite cuts on
 *    the other axis forced a span — Huskrit in the square — or because a
 *    correction scaled it up) cannot keep both ends in; there the centroid
 *    stays centred and only its cut sides are held hidden, because holding
 *    one uncut end in would crop the other end by the whole overhang. If a
 *    correction shrinks a figure below the span its two opposite cuts need,
 *    it is centred on the frame and the cuts show — the correction asked for it.
 *
 * Steps 2b and 3 are one operation: each axis has an interval of positions
 * that keeps every cut side hidden and every uncut side inside the frame, and
 * the centred position is projected onto it.
 *
 * The size is decided first (fit, span, growth, then the correction scale),
 * and only then the position — so a correction scale on a cut figure keeps
 * its cut hidden, and only an offset can move it past what the rules allow.
 */

/**
 * The art area per layout, as fractions of the frame — what "centred" is
 * centred in, and what the bounding box is fitted to.
 *
 * FULL ART: the 5:7 card covers this 3:4 art, trimming ~2.4% off each side, so
 * 3% clears the trim; the name bar is the top ~11% and the chips own the
 * bottom 30%, but they are translucent, so the area runs from under the name
 * bar's top edge to a little way into the chips rather than stopping at 0.70
 * (a creature squeezed into the top 70% reads small and high). Its centre is
 * at 0.45 of the height.
 *
 * WINDOWED: nothing overlaps the square window, so the area is nearly all of
 * it, centred on the frame.
 */
export const ART_AREA = {
  full: { left: 0.03, right: 0.97, top: 0.06, bottom: 0.84 },
  window: { left: 0.03, right: 0.97, top: 0.045, bottom: 0.955 },
};

/** How far past the frame edge a cut side is pushed, as a fraction of it. */
export const BLEED = 0.012;

/** The share of the box, next to each cut side, left out of the centroid. */
export const CUT_EXCLUDE = 0.1;

/** Alpha at or above this counts as the figure (the trim threshold). */
export const ALPHA_MIN = 16;

/** A soft contact shadow under the figure's feet (skipped when the bottom is cut). */
export const SHADOW = { opacity: 0.55, width: 0.62, height: 0.07 };

/** Frame sizes in pixels — each master's native size. */
export const FRAME = { full: [1086, 1448], window: [1254, 1254] };

/** Sane bounds for a correction; the dev server enforces the same numbers. */
export const LIMITS = { scale: [0.3, 3], offset: [-1, 1] };

const num = (v, d) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const pair = (v, d) =>
  Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number" && Number.isFinite(n)) ? v : d;

/**
 * The per-species correction keys, by layout. `window_*` and `red_*` fall
 * back to `art_*`, key by key, so they are written only where a layout needs
 * something different — the window because a square frames a 3:4 figure
 * differently, the red because a species's `_red` cutout can be a different
 * render, framed differently on its canvas.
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
  if (layout === "window" || layout === "red") {
    const [sk, ok] = CORRECTION_KEYS[layout];
    return { scale: num(species[sk], scale), offset: pair(species[ok], offset) };
  }
  return { scale, offset };
}

/**
 * Trimmed box and alpha-weighted centroids of a raw pixel buffer.
 *
 * @param {Uint8Array|Uint8ClampedArray|Buffer} data  raw pixels, alpha in the LAST channel
 * @param {number} W
 * @param {number} H
 * @param {number} C  channels per pixel (4 for RGBA; ImageData is always 4)
 * @param {{left?:boolean,right?:boolean,top?:boolean,bottom?:boolean}} cut
 * @returns {{ box: {left:number,top:number,width:number,height:number},
 *             centroid: {x:number,y:number}, centre: {x:number,y:number} } | null}
 *   `centroid` is over every pixel; `centre` leaves out CUT_EXCLUDE of the box
 *   next to each cut side and is what placement uses. Source pixel coordinates
 *   (pixel centres). null when nothing is opaque.
 */
export function measure(data, W, H, C, cut = {}) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    const row = y * W * C + (C - 1);
    for (let x = 0; x < W; x++) {
      if (data[row + x * C] >= ALPHA_MIN) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const box = { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };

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
  return { box, centroid, centre };
}

/**
 * Where the trimmed figure goes.
 *
 * @param {{left:number,top:number,width:number,height:number}} box  alpha bounding box, source px
 * @param {{x:number,y:number}} centre  the cut-adjusted centroid, source px (measure().centre)
 * @param {{left?:boolean,right?:boolean,top?:boolean,bottom?:boolean}} cut
 * @param {{left:number,right:number,top:number,bottom:number}} area  ART_AREA[layout]
 * @param {{scale:number, offset:[number,number]}} correction
 * @param {number} FW  frame width, px
 * @param {number} FH  frame height, px
 * @returns {{ w:number, h:number, x:number, y:number, s:number,
 *             cx:number, cy:number, ax:number, ay:number, slid:string[] }}
 *   the figure's size and top-left on the frame (px, rounded; may overhang);
 *   where its centre of mass landed (cx, cy) and the art area's centre
 *   (ax, ay), for the preview's crosshairs; and which cut sides had to be
 *   slid flush because growth could not reach them.
 */
export function place(box, centre, cut, area, correction, FW, FH) {
  const axes = [
    {
      F: FW, lo: area.left, hi: area.right, start: box.left, size: box.width, c: centre.x,
      cutLo: !!cut.left, cutHi: !!cut.right, names: ["left", "right"],
    },
    {
      F: FH, lo: area.top, hi: area.bottom, start: box.top, size: box.height, c: centre.y,
      cutLo: !!cut.top, cutHi: !!cut.bottom, names: ["top", "bottom"],
    },
  ];
  for (const a of axes) {
    a.target = ((a.lo + a.hi) / 2) * a.F; // where the centroid goes
    a.dLo = a.c - a.start; // centroid to the box's low side, source px
    a.dHi = a.start + a.size - a.c; // centroid to its high side
  }

  // 1. Fit the box into the art area.
  let s = Math.min(...axes.map((a) => ((a.hi - a.lo) * a.F) / a.size));

  // 2. An axis cut on both sides is at least spanned.
  for (const a of axes) {
    if (a.cutLo && a.cutHi) s = Math.max(s, (a.F * (1 + 2 * BLEED)) / a.size);
  }

  /* 3a. Grow about the centroid until every cut side is off the frame, but
         never past the size at which an axis with an uncut side would be
         bigger than the frame (overhang past a CUT side is harmless, so that
         side's bleed is allowed). */
  let need = s;
  for (const a of axes) {
    if (a.cutLo) need = Math.max(need, (a.target + BLEED * a.F) / a.dLo);
    if (a.cutHi) need = Math.max(need, (a.F * (1 + BLEED) - a.target) / a.dHi);
  }
  let cap = Infinity;
  for (const a of axes) {
    if (a.cutLo && a.cutHi) continue;
    const bleeds = (a.cutLo ? 1 : 0) + (a.cutHi ? 1 : 0);
    cap = Math.min(cap, (a.F * (1 + bleeds * BLEED)) / a.size);
  }
  if (need > s) s = Math.max(s, Math.min(need, cap));

  // 4. The correction multiplies the default size.
  s *= num(correction?.scale, 1);

  /* 5. Position: the centroid on the art area's centre, projected onto the
        positions that hide every cut side and keep every uncut side inside. */
  const slid = [];
  const place1 = (a) => {
    const size = Math.round(a.size * s);
    const want = a.target - a.dLo * s; // the figure's low edge, centred
    // Uncut sides are held inside the frame only while the figure fits it.
    const holdUncut = size <= a.F;
    const cutLoMax = -BLEED * a.F; // low cut side hidden: p <= this
    const cutHiMin = a.F * (1 + BLEED) - size; // high cut side hidden: p >= this
    let min = -Infinity;
    let max = Infinity;
    if (a.cutLo) max = Math.min(max, cutLoMax);
    else if (holdUncut) min = Math.max(min, 0);
    if (a.cutHi) min = Math.max(min, cutHiMin);
    else if (holdUncut) max = Math.min(max, a.F - size);
    let p;
    if (min > max) p = (a.F - size) / 2; // nothing satisfies both: centre on the frame
    else p = Math.min(Math.max(want, min), max);
    // Name a cut side the figure had to be slid to, for the preview and the log.
    if (a.cutHi && p > want + 0.5 && Math.abs(p - cutHiMin) < 0.5) slid.push(a.names[1]);
    if (a.cutLo && p < want - 0.5 && Math.abs(p - cutLoMax) < 0.5) slid.push(a.names[0]);
    return { size, p };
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
    cx: x + axes[0].dLo * s,
    cy: y + axes[1].dLo * s,
    ax: axes[0].target,
    ay: axes[1].target,
    slid,
  };
}

/**
 * The contact shadow's ellipse for a placed figure, px. Centre, radii, blur.
 * Returns null when the figure's bottom is cut (its feet are off the canvas).
 */
export function shadowFor(pos, cut) {
  if (cut.bottom) return null;
  const rx = Math.max(4, Math.round(pos.w * SHADOW.width) / 2);
  const ry = Math.max(2, Math.round(pos.w * SHADOW.height) / 2);
  return {
    cx: pos.cx,
    cy: pos.y + pos.h - ry * 0.3,
    rx,
    ry,
    blur: Math.max(1, ry * 2 * 0.35),
    opacity: SHADOW.opacity,
  };
}
