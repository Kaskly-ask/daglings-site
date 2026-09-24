/**
 * DAG FLOW — an animated blockDAG scrolling left to right, its width changing
 * as it goes. The home page sits one over the 1–16 width ruler, so the ruler
 * is not a diagram of the idea, it is a readout of the thing above it.
 *
 * Usage:
 *   <canvas class="dag-flow" data-height="180"></canvas>
 *   import { mountDagFlow } from "./dag-flow.js";
 *   mountDagFlow(canvas);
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

const COL_GAP = 34;
const ROW_GAP = 14;
const BLOCK = 8;
const MAX_W = 16;
const RED_RATE = 0.08;
const SPEED = 26; // px per second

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
 * @returns {{destroy: () => void}}
 */
export function mountDagFlow(canvas) {
  const ctx = canvas.getContext("2d");
  const H = Number(canvas.dataset.height) || 180;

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
  let dpr = 1;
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

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth || canvas.parentElement.clientWidth || 600;
    /* THIS IS WHAT KEEPS THE BLOCKS SQUARE. The backing store is device
       pixels; the CSS box is the layout size. With only the attribute set,
       the element lays out at H x dpr CSS pixels tall while the transform
       still maps H logical pixels into it, so everything drawn is stretched
       vertically by the device pixel ratio — square blocks come out as
       rectangles, and only on high-DPR screens, which is why it can look
       fine on the machine it was written on.

       Written here from the same H as the backing store rather than left to
       a stylesheet, so a CSS height can never disagree with data-height. */
    canvas.style.width = "100%";
    canvas.style.height = `${H}px`;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    while (cols.length * COL_GAP < W + COL_GAP * 3) addColumn();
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
    const col = { x: cols.length ? prev.x + COL_GAP : 0, w, blocks };
    blocks.forEach((b) => (b.col = col));
    cols.push(col);
    canvas.dispatchEvent(new CustomEvent("dagwidth", { detail: { width: w } }));
  }

  const rowY = (col, row) => H / 2 + (row - (col.w - 1) / 2) * ROW_GAP;

  function draw(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    if (!reduced) offset += SPEED * dt;
    // Recycle columns that scrolled off the left; append on the right.
    while (cols.length && cols[0].x - offset < -COL_GAP) cols.shift();
    while (cols.length && cols[cols.length - 1].x - offset < W + COL_GAP) addColumn();

    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    for (let y = (H / 2) % ROW_GAP; y < H; y += ROW_GAP) {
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
          ctx.bezierCurveTo(x1 - COL_GAP * 0.5, y1, x2 + COL_GAP * 0.5, y2, x2, y2);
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

  /* The generous margin is load-bearing, not slack. What the canvas reports
     drives a ruler and a set of stage chips further down the page, and those
     freeze the moment this stops producing columns. Treating "off-screen" as
     "a viewport and a half away" keeps them moving while the reader is
     looking at them, and still parks the animation once the whole section is
     properly behind you. */
  const io = new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf && !reduced) {
        last = 0;
        raf = requestAnimationFrame(draw);
      }
      if (!visible && raf) {
        cancelAnimationFrame(raf);
        raf = null;
      }
    },
    { rootMargin: "150% 0px" }
  );
  io.observe(canvas);
  addEventListener("resize", resize);
  resize();
  raf = requestAnimationFrame(draw);

  return {
    destroy() {
      io.disconnect();
      removeEventListener("resize", resize);
      if (raf) cancelAnimationFrame(raf);
      raf = null;
    },
  };
}
