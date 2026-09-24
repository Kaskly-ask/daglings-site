/**
 * DAG FLOW — an animated blockDAG scrolling left to right, its width changing
 * as it goes. The home page sits one over the 1–16 width ruler, so the ruler
 * is not a diagram of the idea, it is a readout of the thing above it.
 *
 * Usage:
 *   <canvas class="dag-flow"></canvas>
 *   import { mountDagFlow } from "./dag-flow.js";
 *   mountDagFlow(canvas);
 *
 * The canvas sizes itself: its height is derived from the row gap so that the
 * widest column it can draw always fits (see heightFor). `data-height` is an
 * optional MINIMUM for a roomier canvas, never a cap.
 *
 * Emits `dagwidth` on the canvas — `detail.width`, 1–16 — whenever a new
 * column is added, so the page can move a marker or light a stage. The widget
 * paints; it never reaches out of its own canvas to change the page. Anything
 * that has to move in step listens for the event (see js/home.js).
 *
 * This arrived as a plain script with an IIFE and a self-mounting
 * querySelectorAll. It is a module now because the site has no globals and no
 * bundler, and because the page needs the canvas in hand to wire the event to
 * it — self-mounting at import time would fire the first columns before any
 * listener existed.
 *
 * Perf: pauses when off-screen, and draws a single static frame under
 * prefers-reduced-motion rather than a faster animation.
 */

const BLOCK = 8;
const MAX_W = 16;
const RED_RATE = 0.08;
/** Room for the block itself and its glow past the outermost row's centre. */
const GLOW = 4;

/**
 * Column spacing, row spacing and scroll speed, per layout.
 *
 * THE ROW GAP IS 14 ON BOTH, and that is what keeps the canvas short. A column
 * is up to sixteen blocks tall, so the row gap sets the height outright:
 * heightFor(14) is 226px on either layout. It has been round the houses — 14
 * to 42 for a 646px canvas that ate most of the fold, then 28 for 436px, and
 * back to 14. The lattice never needed the height; what it needed was
 * horizontal room.
 *
 * SO THE SPREAD IS IN THE COLUMN GAP, and it has been opened twice. Desktop's
 * was 34, which packed the columns into one solid band with no edges between
 * them; 100 separated them; 190 is where a column reads as a discrete event
 * rather than as part of a texture. At 1440 that is about seven columns on
 * screen, which is FEWER ON PURPOSE — this figure is a chain arriving one
 * block at a time, and a screenful of columns says "many" where the point is
 * "one, then the next".
 *
 * Speed rises with the spacing rather than independently of it, because the
 * eye times this by columns passing, not by pixels travelled: 52 px/s at 34
 * apart, 70 at 100, 90 at 190. Widen the gap without touching the speed and
 * the flow immediately feels becalmed.
 *
 * A phone shows a third of the width, so it keeps its own narrower spacing:
 * 68 apart at 45 px/s gives the same read with far fewer columns on screen.
 */
const METRICS = {
  desktop: { colGap: 190, rowGap: 14, speed: 90 }, // px, px, px per second
  mobile: { colGap: 68, rowGap: 14, speed: 45 },
};
const metricsFor = () =>
  matchMedia("(max-width: 768px)").matches ? METRICS.mobile : METRICS.desktop;

/**
 * The canvas height that fits the WIDEST possible column without clipping.
 *
 * DERIVED, not configured, and that is a bug fix as much as a convenience.
 * rowY() centres a column on H/2 and spreads it (w-1)*rowGap tall, so a
 * 16-wide column needs (MAX_W-1)*rowGap plus the block and its glow. The
 * height was a hand-set data-height="180" against a row gap of 14, which needs
 * 222 — so the widest columns, the ones the whole rarity story is about, have
 * been silently clipped off the top and bottom of the canvas at every
 * breakpoint since this shipped. Deriving it means no future gap change can
 * reintroduce that.
 */
const heightFor = (rowGap) => (MAX_W - 1) * rowGap + BLOCK + GLOW * 2;

/**
 * The blocks are Kaspa teal — the same object the void field, the footer
 * scale and the deck piles are made of, so a block on this page is one thing
 * wherever it appears.
 *
 * The stragglers stay red, and that is not a palette choice: GHOSTDAG
 * literally colours its blocks, and the red ones are the ones the chain came
 * closest to leaving behind. It is why red is allowed here at all — CLAUDE.md
 * reserves red EXCLUSIVELY for chain references, and a red block in a
 * blockDAG is the reference. It reads from --chain-red so it cannot drift
 * from the red finishes on the cards.
 */
const TEAL = {
  block: "#49eacb",
  dim: "rgba(73, 234, 203, .35)",
  edge: "rgba(73, 234, 203, .2)",
  grid: "rgba(73, 234, 203, .05)",
};
const FALLBACK_RED = "#ff4d6d";

/** Token -> the colour actually used. Empty (undefined token) keeps the fallback. */
function token(el, name, fallback) {
  const v = getComputedStyle(el).getPropertyValue(name).trim();
  return v || fallback;
}

/**
 * Same colour, less of it. Canvas has no opacity modifier of its own and
 * color-mix() is not reliably accepted as a fillStyle, so the alpha is folded
 * into the colour here. Anything this cannot parse is returned unchanged —
 * a slightly-too-solid edge is better than a canvas that throws.
 */
function alpha(color, a) {
  const hex = color.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1];
    const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    const n = parseInt(full, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  }
  const rgb = color.match(/^rgba?\(([^)]+)\)$/i);
  if (rgb) {
    const [r, g, b] = rgb[1].split(",").map((s) => parseFloat(s));
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  return color;
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{wakeWith?: Element[]}} [opts]
 *   Other elements whose visibility should keep the animation running. Pass
 *   anything driven by the `dagwidth` event that lives elsewhere on the page.
 * @returns {{destroy: () => void}}
 */
export function mountDagFlow(canvas, opts = {}) {
  const ctx = canvas.getContext("2d");
  /* An optional MINIMUM, not a height. It can make the canvas roomier than
     the widest column needs; it can never make it small enough to clip one,
     which is the trap the old data-height fell into. */
  const minH = Number(canvas.dataset.height) || 0;

  const red = token(canvas, "--chain-red", FALLBACK_RED);
  const C = {
    blue: TEAL.block,
    blueDim: TEAL.dim,
    red,
    redDim: alpha(red, 0.35),
    edge: TEAL.edge,
    edgeRed: alpha(red, 0.28),
    grid: TEAL.grid,
  };

  let W = 0;
  let H = 0;
  let dpr = 1;
  /* Set by resize() from METRICS, and re-set when the breakpoint changes. */
  let colGap = 0;
  let rowGap = 0;
  let speed = 0;
  let cols = [];
  let offset = 0;
  let width = 1;
  let target = 1;
  let last = 0;
  let raf = null;
  let visible = true;

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let rng = 1234567;
  const rand = () => {
    rng = (rng * 1103515245 + 12345) & 0x7fffffff;
    return rng / 0x7fffffff;
  };

  /**
   * THE ORDER OF THESE FOUR STEPS IS THE WHOLE BUG FIX.
   *
   * 1. Set the CSS box.   2. MEASURE it.   3. Size the buffer from the
   * measurement.   4. Scale the context by DPR.
   *
   * The previous version measured first. On the very first call the canvas
   * has had no CSS width yet, so as a replaced element it reports its
   * intrinsic 300px — the buffer was built 300 x dpr wide and the browser
   * then stretched it across a 1240px box. That is the blur, and the reason
   * the blocks came out as rectangles instead of squares: the horizontal and
   * vertical scales were different. It only ever corrected itself if a
   * window resize happened to fire afterwards.
   *
   * The height is pinned inline from data-height so no ancestor (a flex
   * `align-items: stretch`, a `height: 100%`) can stretch the element away
   * from the buffer's aspect.
   */
  function resize() {
    /* Metrics first, because the height is now one of them and step 1 below
       cannot set the CSS box without it. The four-step order itself is
       untouched — see the note above. */
    const m = metricsFor();
    // A breakpoint change rebuilds the chain: existing columns are positioned
    // at the old gap, so keeping them would leave a visible seam.
    if (m.colGap !== colGap) {
      colGap = m.colGap;
      rowGap = m.rowGap;
      speed = m.speed;
      H = Math.max(minH, heightFor(rowGap));
      cols = [];
      offset = 0;
    }

    canvas.style.width = "100%";
    canvas.style.height = `${H}px`;

    const rect = canvas.getBoundingClientRect();
    const next = Math.max(1, Math.round(rect.width));

    W = next;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    while (cols.length * colGap < W + colGap * 3) addColumn();
  }

  /**
   * Where the walk is heading next. Biased low — about half of all targets
   * land in 1–4 — because the real chain spends most of its time narrow and
   * the whole point of the rarity story is that it rarely runs wide.
   */
  function pickTarget() {
    const r = rand();
    const t =
      r < 0.5
        ? 1 + Math.floor(rand() * 4)   // 1–4, about half the time
        : r < 0.85
          ? 4 + Math.floor(rand() * 6) // 4–9
          : 10 + Math.floor(rand() * 7); // 10–16
    return Math.max(1, Math.min(MAX_W, t));
  }

  /**
   * The width from one column to the next.
   *
   * CHOPPY ON PURPOSE. Stepping one block at a time toward a target draws a
   * smooth ramp, which is a picture of a chain that does not exist: real
   * width lurches. So most columns still walk toward a target, but in steps
   * of one to three, and the rest of the time the walk is interrupted —
   * hard jumps, jitter, and the occasional spike into the top of the range
   * that the level story is actually about.
   *
   * Rough shares: 6% spike, 18% hard jump, 32% jitter, 44% walk.
   */
  function nextWidth() {
    const r = rand();

    if (r < 0.06) {
      // The wide burst. Lands in 14–16 and then walks back out of it.
      width = 14 + Math.floor(rand() * 3);
      target = pickTarget();
    } else if (r < 0.24) {
      // Hard jump: the chain is simply somewhere else next block.
      target = pickTarget();
      width = target;
    } else if (r < 0.56) {
      // Jitter around where it already is, without changing where it is going.
      width += (1 + Math.floor(rand() * 2)) * (rand() < 0.5 ? -1 : 1);
    } else {
      // Walk, but in ones, twos and threes rather than always one.
      if (width === target) target = pickTarget();
      const d = target - width;
      const step = Math.min(Math.abs(d), 1 + Math.floor(rand() * 3));
      width += Math.sign(d) * step;
    }

    width = Math.max(1, Math.min(MAX_W, width));
    return width;
  }

  function addColumn() {
    const w = nextWidth();
    const prev = cols[cols.length - 1];
    const prev2 = cols[cols.length - 2];
    const blocks = [];
    for (let i = 0; i < w; i++) {
      const isRed = rand() < RED_RATE && cols.length > 2;
      const parents = [];
      const pool = [...(prev ? prev.blocks : []), ...(prev2 ? prev2.blocks.slice(0, 2) : [])];
      const n = Math.min(pool.length, isRed ? 1 : 1 + Math.floor(rand() * 3));
      for (let k = 0; k < n; k++) parents.push(pool[Math.floor(rand() * pool.length)]);
      blocks.push({ row: i, red: isRed, parents, born: performance.now() + i * 40, col: null });
    }
    const col = { x: cols.length ? prev.x + colGap : 0, w, blocks };
    blocks.forEach((b) => (b.col = col));
    cols.push(col);
    canvas.dispatchEvent(new CustomEvent("dagwidth", { detail: { width: w } }));
  }

  const rowY = (col, row) => H / 2 + (row - (col.w - 1) / 2) * rowGap;

  function draw(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    if (!reduced) offset += speed * dt;
    // Recycle columns that scrolled off the left; append on the right.
    while (cols.length && cols[0].x - offset < -colGap) cols.shift();
    while (cols.length && cols[cols.length - 1].x - offset < W + colGap) addColumn();

    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    for (let y = (H / 2) % rowGap; y < H; y += rowGap) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Edges (child → parent) under the blocks.
    ctx.lineWidth = 1;
    for (const col of cols) {
      for (const b of col.blocks) {
        const x1 = col.x - offset;
        const y1 = rowY(col, b.row);
        for (const p of b.parents) {
          const x2 = p.col.x - offset;
          const y2 = rowY(p.col, p.row);
          ctx.strokeStyle = b.red ? C.edgeRed : C.edge;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.bezierCurveTo(x1 - colGap * 0.5, y1, x2 + colGap * 0.5, y2, x2, y2);
          ctx.stroke();
        }
      }
    }

    // Blocks.
    for (const col of cols) {
      for (const b of col.blocks) {
        const x = col.x - offset;
        const y = rowY(col, b.row);
        const age = Math.min(1, Math.max(0, (now - b.born) / 300));
        const s = BLOCK * (0.4 + 0.6 * age);
        const fade = Math.min(1, x / 60, (W - x) / 60); // soften both edges
        ctx.globalAlpha = Math.max(0, fade) * (0.5 + 0.5 * age);
        ctx.fillStyle = b.red ? C.red : C.blue;
        ctx.shadowColor = b.red ? C.red : C.blue;
        // Low: at 16 rows the glows overlap, and a wide column turns into one
        // smear instead of sixteen blocks.
        ctx.shadowBlur = 3 * age;
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
        ctx.shadowBlur = 0;
        ctx.fillStyle = b.red ? C.redDim : C.blueDim;
        ctx.fillRect(x - s / 2 + 1.5, y - s / 2 + 1.5, s - 3, s - 3);
      }
    }
    ctx.globalAlpha = 1;

    /* The width readout that used to sit in the top-right corner is gone: the
       ruler marker directly below the canvas says the same number, in the one
       place where it also means something. */

    if (!reduced && visible) raf = requestAnimationFrame(draw);
  }

  /* WHAT COUNTS AS "ON SCREEN" IS NOT JUST THE CANVAS.
     What this paints drives a ruler and a set of stage chips elsewhere on the
     page, and they freeze the moment it stops producing columns. On a phone
     the stacked layout puts 2.73 viewports between the canvas and the ruler
     (measured), so a margin around the canvas alone can never cover both —
     the old 150% margin left the marker frozen for the entire time the ruler
     was actually being looked at.

     So the caller passes anything else that should keep it awake, and the
     animation runs while ANY of them is visible. It parks only when every
     one of them is off screen. */
  const watched = new Set([canvas, ...(opts.wakeWith ?? [])].filter(Boolean));
  const onScreen = new Set();

  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) onScreen.add(e.target);
        else onScreen.delete(e.target);
      }
      visible = onScreen.size > 0;
      if (visible && !raf && !reduced) {
        last = 0;
        raf = requestAnimationFrame(draw);
      }
      if (!visible && raf) {
        cancelAnimationFrame(raf);
        raf = null;
      }
    },
    { rootMargin: "120% 0px" }
  );
  for (const el of watched) io.observe(el);

  /* The element's box, not the window's. A ResizeObserver catches the first
     layout (when the canvas finally has a real width), a font landing, an
     orientation change and a container change — all of which move the
     measurement that resize() depends on, and only one of which fires a
     window resize event. */
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => resize()) : null;
  ro?.observe(canvas);
  addEventListener("resize", resize);

  resize();
  // One more after layout has settled, for browsers with no ResizeObserver.
  requestAnimationFrame(resize);
  raf = requestAnimationFrame(draw);

  return {
    destroy() {
      io.disconnect();
      ro?.disconnect();
      removeEventListener("resize", resize);
      if (raf) cancelAnimationFrame(raf);
      raf = null;
    },
  };
}
