/**
 * DAGLINGS — the geometry of a booster's tear: the ragged line the strip parts
 * along, and the clip-path polygons that cut the pack, the strip's torn
 * segments and the part still sealed.
 *
 * Pure: points in, CSS polygon strings out. Split out of js/open.js, which
 * drives the animation and is the only caller.
 */

import { TEAR_Y } from "./pack.js";
import { lcg } from "./lcg.js";

/**
 * The ragged boundary between the strip and the pack, as points in percent.
 *
 * Torn film does not part on a straight line, so the boundary wanders either
 * side of the guide. The jitter is deterministic per pack so the tear does not
 * reshuffle between beats — the second rip has to continue the first one's
 * edge, not draw a new one.
 */
export function tearPoints(progress, seed = 7) {
  const pts = [];
  const steps = 48;
  const rnd = lcg(seed);
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * 100;
    const torn = x <= progress * 100;
    // Untorn film sits exactly on the guide; torn film wanders.
    const j = torn ? (rnd() - 0.5) * 2.4 : (rnd() - 0.5) * 0.12;
    pts.push([x, TEAR_Y + j]);
  }
  return pts;
}

const fmt = (pts) =>
  pts.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(", ");

/* The pack, below the tear line: everything that never comes away. */
export const belowPolygon = (pts) => `polygon(${fmt(pts)}, 100% 100%, 0% 100%)`;

/**
 * The tear line's height at an arbitrary x, interpolated between samples.
 *
 * THIS IS WHAT KEEPS THE SEAM SHUT. The line is sampled at 48 points, roughly
 * every 2% of the width, and segment boundaries almost never land on one.
 * Clipping each piece to the nearest sample leaves a sliver of unpainted pack
 * up to 2% wide at every join — which is exactly what made the strip read as
 * separate pieces. Every boundary is now cut at an interpolated point ON the
 * same polyline, so adjacent pieces share an identical edge: zero gap, zero
 * overlap, whatever the angles do.
 */
function yAt(pts, x) {
  for (let i = 1; i < pts.length; i++) {
    if (pts[i][0] >= x) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const t = (x - x0) / (x1 - x0 || 1);
      return y0 + (y1 - y0) * t;
    }
  }
  return pts[pts.length - 1][1];
}

/* One segment of the strip: above the tear line, between two x boundaries. */
export const segPolygon = (pts, lo, hi) => {
  const l = lo * 100;
  const h = hi * 100;
  if (h - l < 0.01) return "polygon(0% 0%, 0% 0%, 0% 0%)";
  const chain = [
    [l, yAt(pts, l)],
    ...pts.filter(([x]) => x > l && x < h),
    [h, yAt(pts, h)],
  ];
  return `polygon(${l.toFixed(2)}% 0%, ${h.toFixed(2)}% 0%, ${fmt([...chain].reverse())})`;
};

/* The part of the strip still stuck down, from the tear-front to the right
   edge. It never moves — it is the reference the curl is measured against. */
export const sealedPolygon = (pts, f) => {
  const fx = f * 100;
  if (fx > 99.99) return "polygon(0% 0%, 0% 0%, 0% 0%)";
  const chain = [[fx, yAt(pts, fx)], ...pts.filter(([x]) => x > fx)];
  return `polygon(${fx.toFixed(2)}% 0%, 100% 0%, ${fmt([...chain].reverse())})`;
};
