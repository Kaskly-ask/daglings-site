/**
 * Cut a baked-in transparency checkerboard out of a render.
 *
 * Three renders on this site already do this — the pack, the deck stack and the
 * card backs — and each carries its own copy of the algorithm, which is how it
 * was written and not how it should have been. The campaign portraits are the
 * fourth, so the fourth one lifts it out instead. THE EXISTING THREE ARE LEFT
 * ALONE: they are shipped, their thresholds are tuned to their own renders, and
 * rewriting three working cuts to prove a point is a way to break three working
 * cuts. They can move here whenever one of them next needs touching.
 *
 * The method, and why it is a flood rather than a mask — the long version is in
 * scripts/cut-pack.mjs. In short: the checkerboard is REAL PIXELS, not alpha, so
 * "backdrop" has to mean bright and achromatic; and a global threshold on that
 * would also punch out any bright achromatic thing INSIDE the artwork (the deck's
 * wordmark, a white streak of hair, the lenses of a pair of spectacles). A flood
 * that starts at the image border can only reach what is connected to the border,
 * and nothing inside the figure is.
 */

/** The band that counts as checkerboard. Measured off these renders' borders. */
export const DEFAULT_BAND = { chromaMax: 14, brightMin: 185 };

/**
 * @param {Buffer} data    raw RGBA (or RGB) pixels
 * @param {object} info    { width, height, channels }
 * @param {object} [band]
 * @returns {{ bg: Uint8Array, cutPx: number, islands: number, fringe: number }}
 *   `bg[i]` is 1 where pixel i is backdrop and must become transparent.
 */
export function cutBackdrop(data, info, band = DEFAULT_BAND) {
  const { width: W, height: H, channels: C } = info;
  const { chromaMax, brightMin } = band;
  const isBackdrop = (r, g, b) =>
    Math.max(r, g, b) - Math.min(r, g, b) <= chromaMax && Math.min(r, g, b) >= brightMin;

  // ---- flood from every border pixel --------------------------------------
  const bg = new Uint8Array(W * H);
  const stack = [];
  const push = (i) => {
    if (bg[i]) return;
    const p = i * C;
    if (!isBackdrop(data[p], data[p + 1], data[p + 2])) return;
    bg[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (stack.length) {
    const i = stack.pop();
    const x = i % W;
    const y = (i / W) | 0;
    if (x > 0) push(i - 1);
    if (x < W - 1) push(i + 1);
    if (y > 0) push(i - W);
    if (y < H - 1) push(i + W);
  }
  let cutPx = 0;
  for (let i = 0; i < W * H; i++) if (bg[i]) cutPx++;

  // ---- keep only the largest opaque component -----------------------------
  /* The flood travels around any checker square the test misses and leaves it
     behind as a bright scrap beside the figure. The figure is one connected
     shape, so everything that is not it goes. */
  const label = new Int32Array(W * H).fill(-1);
  let best = -1, bestSize = 0, next = 0;
  for (let seed = 0; seed < W * H; seed++) {
    if (bg[seed] || label[seed] !== -1) continue;
    const id = next++;
    let size = 0;
    const q = [seed];
    label[seed] = id;
    while (q.length) {
      const i = q.pop();
      size++;
      const x = i % W;
      const y = (i / W) | 0;
      if (x > 0 && !bg[i - 1] && label[i - 1] === -1) { label[i - 1] = id; q.push(i - 1); }
      if (x < W - 1 && !bg[i + 1] && label[i + 1] === -1) { label[i + 1] = id; q.push(i + 1); }
      if (y > 0 && !bg[i - W] && label[i - W] === -1) { label[i - W] = id; q.push(i - W); }
      if (y < H - 1 && !bg[i + W] && label[i + W] === -1) { label[i + W] = id; q.push(i + W); }
    }
    if (size > bestSize) { bestSize = size; best = id; }
  }
  let islands = 0;
  for (let i = 0; i < W * H; i++) {
    if (!bg[i] && label[i] !== best) { bg[i] = 1; islands++; }
  }

  // ---- and the pockets the flood could not reach --------------------------
  /* A flood that starts at the border cannot enter a hole the figure encloses:
     Odile Rask holds a card away from her body, and the gap between her arm and
     her chest came out as a square of checkerboard sitting in the middle of the
     portrait. The largest-component pass does not catch it either, because those
     pixels ARE adjacent to the figure and so belong to the figure's component.
     It has to be found as what it is.

     WHICH MEANS BEING CERTAIN IT IS CHECKER AND NOT ARTWORK, because a pocket
     test that is merely "bright" would take a white shirt, a silver hairstyle or
     a pair of spectacle lenses with it — the exact failure the border flood was
     chosen to avoid. So a pocket is only cut when it carries the checkerboard's
     own signature: BOTH of the two tones the pattern alternates between, sampled
     from this image's border rather than assumed. A flat bright shape inside the
     artwork has one tone and survives; a checker has two by definition. */
  const tones = sampleCheckerTones(data, info, band);
  let pockets = 0;
  let pocketPx = 0;
  if (tones) {
    const seen = new Uint8Array(W * H);
    const near = (v, t) => Math.abs(v - t) <= 8;
    for (let seed = 0; seed < W * H; seed++) {
      if (bg[seed] || seen[seed]) continue;
      const p0 = seed * C;
      if (!isBackdrop(data[p0], data[p0 + 1], data[p0 + 2])) continue;
      const blob = [];
      const q = [seed];
      seen[seed] = 1;
      let hasLo = false, hasHi = false;
      while (q.length) {
        const i = q.pop();
        blob.push(i);
        const p = i * C;
        const m = Math.min(data[p], data[p + 1], data[p + 2]);
        if (near(m, tones.lo)) hasLo = true;
        if (near(m, tones.hi)) hasHi = true;
        const x = i % W;
        const y = (i / W) | 0;
        const step = (j) => {
          if (seen[j] || bg[j]) return;
          const pp = j * C;
          if (!isBackdrop(data[pp], data[pp + 1], data[pp + 2])) return;
          seen[j] = 1;
          q.push(j);
        };
        if (x > 0) step(i - 1);
        if (x < W - 1) step(i + 1);
        if (y > 0) step(i - W);
        if (y < H - 1) step(i + W);
      }
      if (blob.length < 64 || !hasLo || !hasHi) continue;
      for (const i of blob) bg[i] = 1;
      pockets++;
      pocketPx += blob.length;
    }
  }

  /* The checker is antialiased against the figure, so boundary pixels are a
     blend of both and fail isBackdrop — left alone they ring the silhouette in
     a pale fringe. Cut one pixel back, but ONLY where the pixel still looks
     like contamination, so the artwork's own dark outline survives. */
  const fringe = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (bg[i]) continue;
      const touches =
        (x > 0 && bg[i - 1]) || (x < W - 1 && bg[i + 1]) ||
        (y > 0 && bg[i - W]) || (y < H - 1 && bg[i + W]);
      if (!touches) continue;
      const p = i * C;
      const r = data[p], g = data[p + 1], b = data[p + 2];
      if (Math.min(r, g, b) >= 140 && Math.max(r, g, b) - Math.min(r, g, b) <= 40) fringe.push(i);
    }
  }
  for (const i of fringe) bg[i] = 1;

  return {
    bg,
    cutPx,
    islands,
    pockets,
    pocketPx,
    fringe: fringe.length,
    components: Math.max(0, next - 1),
  };
}

/**
 * The two tones this render's checkerboard alternates between.
 *
 * Read off the border ring rather than hard-coded, because the pattern's
 * lightness varies between exports and a wrong pair silently disables the
 * pocket cut above. Returns null if the border does not look like a checker at
 * all — in which case there is nothing to sample and nothing to cut.
 */
function sampleCheckerTones(data, info, band) {
  const { width: W, height: H, channels: C } = info;
  const mins = [];
  const take = (x, y) => {
    const p = (y * W + x) * C;
    const r = data[p], g = data[p + 1], b = data[p + 2];
    if (Math.max(r, g, b) - Math.min(r, g, b) > band.chromaMax) return;
    const m = Math.min(r, g, b);
    if (m >= band.brightMin) mins.push(m);
  };
  for (let x = 0; x < W; x++) { take(x, 0); take(x, H - 1); }
  for (let y = 0; y < H; y++) { take(0, y); take(W - 1, y); }
  if (mins.length < W) return null;
  mins.sort((a, b) => a - b);
  const lo = mins[Math.floor(mins.length * 0.1)];
  const hi = mins[Math.floor(mins.length * 0.9)];
  /* Two tones that are barely apart are one tone with noise on it, and a
     single-tone "checker" is not a checker — cutting on it would be cutting on
     brightness alone, which is the thing this is careful not to do. */
  return hi - lo >= 12 ? { lo, hi } : null;
}

/**
 * Does this image arrive with a checkerboard instead of alpha?
 *
 * Asked rather than assumed, because these ten portraits came back from the
 * renderer BOTH WAYS — eight with real alpha, two flattened onto the checker —
 * and a pipeline that guesses gets it wrong for half of them either way.
 */
export function hasBakedBackdrop(data, info, band = DEFAULT_BAND) {
  const { width: W, height: H, channels: C } = info;
  let ring = 0, clear = 0, checker = 0;
  const look = (x, y) => {
    const p = (y * W + x) * C;
    ring++;
    if (C === 4 && data[p + 3] < 16) { clear++; return; }
    const r = data[p], g = data[p + 1], b = data[p + 2];
    if (Math.max(r, g, b) - Math.min(r, g, b) <= band.chromaMax && Math.min(r, g, b) >= band.brightMin) checker++;
  };
  for (let x = 0; x < W; x++) { look(x, 0); look(x, H - 1); }
  for (let y = 0; y < H; y++) { look(0, y); look(W - 1, y); }
  return { baked: clear / ring < 0.5 && checker / ring > 0.5, clear: clear / ring, checker: checker / ring };
}
