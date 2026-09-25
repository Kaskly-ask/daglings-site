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

/* A block is drawn as a small paper cube: a front square, a top face pushed
   up-right by DEPTH, and a right face. BLOCK is the front square; the cube's
   full bounding box is BLOCK + DEPTH in both axes, which is what the canvas
   height has to make room for (see heightFor). */
const BLOCK = 9;
const DEPTH = 2.5;
const MAX_W = 16;
const RED_RATE = 0.08;
/** Room for the block itself and its glow past the outermost row's centre. */
const GLOW = 4;

/**
 * Column spacing, row spacing and scroll speed, per layout.
 *
 * THE ROW GAP IS 14 ON BOTH, and that is what keeps the canvas short. A column
 * is up to sixteen blocks tall, so the row gap sets the height outright:
 * heightFor(14) is 229px on either layout. It has been round the houses — 14
 * to 42 for a 646px canvas that ate most of the fold, then 28 for 436px, and
 * back to 14. The lattice never needed the height; what it needed was
 * horizontal room.
 *
 * IT WENT TO 16 FOR THE CUBES AND CAME STRAIGHT BACK, and the round trip is
 * the reason the cube is 9 wide and not 10. A cube is BLOCK + DEPTH tall, so
 * 10 + 3 = 13 against a 14 gap left one pixel between sixteen cubes and read
 * as a striped slab; 16 gave the room and took the canvas from 226px to
 * 261px. That 15% of extra canvas measured as real: at 4x CPU on a phone this
 * canvas is the dominant cost on the home page, and a taller one is
 * proportionally dearer. 9 + 2.5 = 11.5 in a 14 gap leaves the same 2.5px of
 * daylight the 16 gap was bought for, at a 229px canvas — three pixels off
 * where it started. The cube is still bigger than the 8px square it replaced,
 * which is all it needed to be for the faces to read.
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
 * THIRTY FRAMES A SECOND ON A PHONE, sixty on a desktop.
 *
 * Measured, not assumed: at 4x CPU throttling on a 390px viewport this canvas
 * was the single largest cost on the home page — hiding it took the mean
 * frame from 53ms to 37ms and the p95 from 117ms to 67ms, more than every
 * other suspect on the page put together. A chain arriving one block at a
 * time does not need sixty samples a second to read as motion, and halving
 * the redraws halves everything downstream of them.
 *
 * `(pointer: coarse)` rather than a width: this is about how much machine is
 * underneath, not how wide the window is, and a narrow desktop window is
 * still a desktop. Re-asked on every frame through a live MediaQueryList, so
 * plugging in a mouse or opening the device toolbar takes effect without a
 * reload — the same mistake js/tilt.js documents having made by deciding once
 * at mount.
 */
const COARSE = typeof matchMedia === "function" ? matchMedia("(pointer: coarse)") : null;
/* 30, not 20. Going to 20 was measured too and was worth about 2ms of mean
   frame time — noise — against visibly choppier motion. 30 is where the saving
   is and the cost is not. */
const frameBudget = () => (COARSE?.matches ? 1000 / 30 : 0);

/* TWO OTHER MOBILE LEVERS WERE TRIED AND TAKEN BACK OUT, and the fact that
   they failed is worth more than the code was:

     dropping the per-cube shadowBlur     mean 46.0 -> 44.0ms
     capping the backing store at 1.5x    (same run; 44% fewer pixels)

   Both were expected to be worth a lot — `shadowBlur` is a real blur per cube
   and the buffer is cleared and repainted every drawn frame — and together
   they bought about two milliseconds, which is inside the run-to-run noise.
   Both also change the picture: the cubes lose their bloom and their edges
   soften. A visible change for an unmeasurable gain is a bad trade, and the
   brief for this pass said so outright.

   What DID work was halving the redraws and batching the edge strokes. If
   this canvas needs to get cheaper again, the next thing to measure is
   whether it can skip the redraw entirely on frames where `offset` has not
   moved a whole pixel — not anything about how a cube is drawn. */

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
 *
 * BLOCK + DEPTH, not BLOCK: a cube's top face stands DEPTH above its front
 * square, so the outermost row needs that much more room than a flat block
 * did. Adding the cube without this term would have clipped the top row's lid
 * and the bottom row's right face — the same clipping bug, one term later.
 */
const heightFor = (rowGap) => (MAX_W - 1) * rowGap + BLOCK + DEPTH + GLOW * 2;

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
  edge: "rgba(73, 234, 203, .16)",
  grid: "rgba(73, 234, 203, .05)",
};
const FALLBACK_RED = "#ff4d6d";

/* The cube's three faces, as multipliers on the one block colour. Derived
   rather than written out so red and teal are lit by the same lamp — a second
   hardcoded palette is how the two would end up disagreeing about where the
   light is. Front is the colour as given; the lid catches it, the right face
   turns away. */
const FACE = { top: 1.34, side: 0.58 };
/** The crease and silhouette line. Lighter than the front, not darker: a dark
    outline on the void just erases the cube's edge into the background. */
const OUTLINE_LIFT = 1.55;
const OUTLINE_ALPHA = 0.55;

/** Token -> the colour actually used. Empty (undefined token) keeps the fallback. */
function token(el, name, fallback) {
  const v = getComputedStyle(el).getPropertyValue(name).trim();
  return v || fallback;
}

/**
 * Parse a hex or rgb()/rgba() string to [r, g, b]. Null for anything else —
 * callers fall back to the colour they were given rather than throwing, since
 * a slightly-wrong face is better than a canvas that stops painting.
 */
function rgbOf(color) {
  const hex = color.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1];
    const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    const n = parseInt(full, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgb = color.match(/^rgba?\(([^)]+)\)$/i);
  if (rgb) return rgb[1].split(",").slice(0, 3).map((s) => parseFloat(s));
  return null;
}

/**
 * Same colour, less of it. Canvas has no opacity modifier of its own and
 * color-mix() is not reliably accepted as a fillStyle, so the alpha is folded
 * into the colour here.
 */
function alpha(color, a) {
  const c = rgbOf(color);
  return c ? `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})` : color;
}

/**
 * Same hue, brighter or darker — the cube's lighting model, one multiplier per
 * face. Clamped at 255 so a lift on an already-bright channel desaturates
 * toward white rather than wrapping.
 */
function shade(color, k, a = 1) {
  const c = rgbOf(color);
  if (!c) return color;
  const [r, g, b] = c.map((v) => Math.max(0, Math.min(255, Math.round(v * k))));
  return a === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${a})`;
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{wakeWith?: Element[], maxWidth?: number, speedScale?: number}} [opts]
 *   wakeWith: other elements whose visibility should keep the animation
 *   running. Pass anything driven by the `dagwidth` event that lives elsewhere
 *   on the page. maxWidth / speedScale: the Story Mode scene dials (see the
 *   returned setters); omitted, the chain behaves exactly as it always has.
 * @returns {{destroy: () => void, setMaxWidth: (n: number) => void, setSpeed: (k: number) => void}}
 */
export function mountDagFlow(canvas, opts = {}) {
  const ctx = canvas.getContext("2d");
  /* An optional MINIMUM, not a height. It can make the canvas roomier than
     the widest column needs; it can never make it small enough to clip one,
     which is the trap the old data-height fell into. */
  const minH = Number(canvas.dataset.height) || 0;

  const red = token(canvas, "--chain-red", FALLBACK_RED);
  /* One entry per block colour, each carrying its own three faces and crease
     line, built once at mount rather than per frame — shade() parses a string
     and there are a few hundred cubes on screen. */
  const cube = (base) => ({
    front: base,
    top: shade(base, FACE.top),
    side: shade(base, FACE.side),
    line: shade(base, OUTLINE_LIFT, OUTLINE_ALPHA),
    glow: base,
  });
  const C = {
    blue: cube(TEAL.block),
    red: cube(red),
    edge: TEAL.edge,
    edgeRed: alpha(red, 0.22),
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
  /* TWO OPT-IN DIALS FOR A SCENE, both inert on the home page: a ceiling on
     the width (the opening runs one block wide, then lets it go to sixteen)
     and a speed multiplier. Defaults are exactly the old behaviour. */
  let cap = Math.max(1, Math.min(MAX_W, opts.maxWidth ?? MAX_W));
  let pace = opts.speedScale ?? 1;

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
    return Math.max(1, Math.min(cap, t));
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

    width = Math.max(1, Math.min(cap, width));
    return width;
  }

  /** n distinct members of pool, appended to out. Pool order is not disturbed. */
  function pickSome(pool, n, out) {
    const take = Math.min(n, pool.length);
    for (let k = 0; k < take; k++) {
      // Rejection sampling: the pools here are a handful of blocks and take is
      // one or two, so the expected retries are negligible and this beats
      // copying and splicing the pool on every block.
      for (let tries = 0; tries < 8; tries++) {
        const pick = pool[Math.floor(rand() * pool.length)];
        if (!out.includes(pick)) { out.push(pick); break; }
      }
    }
  }

  /**
   * THE PARENT RULE: EVERY TIP GETS A CHILD, EXACTLY ONE.
   *
   * The guarantee is the point and it is unchanged — the moment a column
   * lands, every block behind it has a child and every block in it has a
   * parent, so there are no loose ends anywhere on screen, ever. What changed
   * is what it costs.
   *
   * The first version was literally GHOSTDAG: every block in the new column
   * referenced every tip. That is what a miner actually does, and it is
   * quadratic — `w_prev x w_new` edges a column pair, up to 256 between two
   * 16-wide columns. Measured at 4x CPU on a phone it put 11ms on the home
   * page's mean frame time, and batching the strokes only won half of that
   * back.
   *
   * So the tips are DEALT ROUND-ROBIN instead: tip 0 to block 0, tip 1 to
   * block 1, wrapping. Every tip still gets a child — which is the whole
   * invariant — but it gets one rather than all of them, and the pair costs
   * `max(w_prev, w_new)` edges instead of their product. Each block then takes
   * one or two extra parents on top, which is what keeps it from reading as a
   * tidy braid, so the real figure is about two and a half edges per block.
   *
   * WHAT IS LOST, said plainly: a column no longer reads as "everybody saw
   * everything". It reads as a chain where the work was shared out. For a
   * background figure at 68px column spacing that difference is invisible;
   * for a diagram of consensus it would not be, and if this ever becomes the
   * latter the quadratic version is three lines away.
   *
   * TIPS ARE COMPUTED, not assumed to be the previous column. In a chain that
   * consumes every tip each column those are the same set, but the round-robin
   * and the reds both make that an assumption rather than a fact, and the
   * invariant has to hold without it. It is a few hundred cheap reads, once
   * per column.
   *
   * A RED TAKES ITS EXTRAS FROM FURTHER BACK. That is not a stylistic "reds
   * are odd": a block is red in GHOSTDAG because it was built without seeing
   * what everyone else had, so its extra parents come from `older` rather than
   * from the tips. It still gets its round-robin tip, so a red is never left
   * floating either.
   */
  function addColumn() {
    const w = nextWidth();
    const prev = cols[cols.length - 1];

    const tips = [];
    for (const c of cols) for (const b of c.blocks) if (!b.kids) tips.push(b);
    // Already-parented blocks one and two columns further back, for the extra
    // parents. Picking from here can never change tip coverage.
    const older = [];
    for (const c of cols.slice(-3, -1)) for (const b of c.blocks) older.push(b);

    const blocks = [];
    for (let i = 0; i < w; i++) {
      blocks.push({
        row: i,
        red: rand() < RED_RATE && cols.length > 2,
        parents: [],
        kids: 0,
        born: performance.now() + i * 40,
        col: null,
      });
    }

    /* Deal every tip to exactly one block. This is the invariant, and it runs
       before anything optional so that nothing optional can break it — if the
       column is narrower than the tip set the wrap covers the remainder, and
       if it is wider the extras below give the empty blocks their parent. */
    for (let i = 0; i < tips.length; i++) {
      const b = blocks[i % w];
      b.parents.push(tips[i]);
      tips[i].kids++;
    }

    for (const b of blocks) {
      /* One or two extras each. A red draws from further back; everything else
         may take either, which is the same stale-view story in a milder form.
         `pickSome` skips anything already in the list, so a block cannot end
         up drawing the same parent twice. */
      const pool = b.red ? older : [...tips, ...older];
      if (!pool.length) continue;
      const before = b.parents.length;
      pickSome(pool, 1 + Math.floor(rand() * 2), b.parents);
      for (let i = before; i < b.parents.length; i++) b.parents[i].kids++;
    }

    /* The first column starts OFF the left edge, not at x = 0. It is the only
       column that can have no parents at all, and at x = 0 it was the first
       thing on screen at mount — a whole genesis column of loose ends, fading
       in at the very edge the reader looks at first. Two columns out, it has
       scrolled away before it is ever visible. */
    const col = { x: cols.length ? prev.x + colGap : -colGap * 2, w, blocks };
    blocks.forEach((b) => (b.col = col));
    cols.push(col);
    canvas.dispatchEvent(new CustomEvent("dagwidth", { detail: { width: w } }));
  }

  const rowY = (col, row) => H / 2 + (row - (col.w - 1) / 2) * rowGap;

  /**
   * ONE BLOCK, AS A SMALL PAPER CUBE.
   *
   * A front square, a top face pushed up-right by `d`, a right face — the
   * flat-projection cube a child draws, which is the right register for this:
   * the figure is a diagram of a chain, not a render of one, and a real
   * isometric projection would have the columns marching off at an angle
   * instead of standing in a rank.
   *
   * The centre passed in is the CUBE'S centre, not the front square's, so the
   * front face is dropped half a depth to compensate. Without that every
   * column would sit half a depth high in its own row, which reads as a
   * drifting baseline rather than as a deliberate offset.
   *
   * Drawn silhouette-first: one hexagon carries the glow for the whole cube,
   * then the two lit faces go over it and the three creases are stroked last.
   * Glowing each face separately triples the shadow cost and leaves a seam of
   * bloom along the creases where the three glows meet.
   */
  /* BATCHING THE CUBES BY COLOUR WAS TRIED AND TAKEN OUT, and that result is
     the most useful thing measured in this whole file.

     A cube is four fills and a stroke with four style assignments between
     them, so batching the settled ones (the large majority: everything past
     its 300ms birth and clear of the two 60px edge fades) into one path set
     per colour takes a couple of hundred cubes down to eight draw calls. It
     changed the mean frame time by nothing at all — 47.2ms against 45.6ms,
     inside the run-to-run spread — and it cost four Path2D allocations per
     fading cube per frame.

     Read that together with the two levers above the file: the glow made no
     difference, halving the pixel count made no difference, and collapsing
     the draw calls made no difference. THE COST OF THIS CANVAS IS NOT WHAT IS
     DRAWN INTO IT. It is the surface — clearing, rastering and compositing a
     full-width canvas, which the measuring harness does in SOFTWARE because
     headless Edge will not start with a GPU on that machine.

     So the only two levers that have ever moved this number are how OFTEN it
     draws and how BIG it is, and both are used: 30fps on a coarse pointer,
     and a 229px canvas rather than 261px. Anything else inside draw() is
     optimising the part that was never the problem. The next real measurement
     to take is on a device with a GPU. */

  function drawCube(cx, cy, s, d, colors, age) {
    const h = s / 2;
    const x0 = cx - h;
    const x1 = cx + h;
    const y0 = cy - h + d / 2;
    const y1 = cy + h + d / 2;

    ctx.fillStyle = colors.front;
    ctx.shadowColor = colors.glow;
    /* Low, and lower than the flat block's was: at 16 rows the glows overlap,
       and a wide column turns into one smear instead of sixteen cubes. The
       faces do the work the glow used to. */
    ctx.shadowBlur = 2.2 * age;
    ctx.beginPath();
    ctx.moveTo(x0, y1);
    ctx.lineTo(x0, y0);
    ctx.lineTo(x0 + d, y0 - d);
    ctx.lineTo(x1 + d, y0 - d);
    ctx.lineTo(x1 + d, y1 - d);
    ctx.lineTo(x1, y1);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;

    // Top face, catching the light.
    ctx.fillStyle = colors.top;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y0);
    ctx.lineTo(x1 + d, y0 - d);
    ctx.lineTo(x0 + d, y0 - d);
    ctx.closePath();
    ctx.fill();

    // Right face, turned away from it.
    ctx.fillStyle = colors.side;
    ctx.beginPath();
    ctx.moveTo(x1, y0);
    ctx.lineTo(x1 + d, y0 - d);
    ctx.lineTo(x1 + d, y1 - d);
    ctx.lineTo(x1, y1);
    ctx.closePath();
    ctx.fill();

    // Silhouette and both creases, in one stroke: the front square's top and
    // right edges ARE the creases, so outlining the square draws them.
    ctx.strokeStyle = colors.line;
    ctx.beginPath();
    ctx.rect(x0, y0, s, s);
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + d, y0 - d);
    ctx.lineTo(x1 + d, y0 - d);
    ctx.lineTo(x1 + d, y1 - d);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  function draw(now) {
    /* Scheduled FIRST, so a frame that is skipped by the budget below still
       keeps the loop alive. Under prefers-reduced-motion nothing is scheduled
       and this runs exactly once, for a single static frame. */
    if (!reduced && visible) raf = requestAnimationFrame(draw);
    else raf = null;

    /* The frame cap. `last` is deliberately NOT advanced on a skipped frame,
       so the next real one sees the whole elapsed time and the chain scrolls
       at the same speed it always did — a cap on redraws, not on motion. */
    const budget = reduced ? 0 : frameBudget();
    if (budget && last && now - last < budget) return;

    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    if (!reduced) offset += speed * pace * dt;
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

    /* Edges (child → parent) UNDER the blocks — drawn first, so every cube
       covers the ends of its own wires and the mesh reads as something the
       blocks are strung on rather than something painted over them.
       They leave the middle of the FRONT face (rowY is the cube's centre, half
       a depth higher), so a wire never appears to sprout from a cube's lid. */
    /* TWO PATHS, TWO STROKES — not one stroke per edge.

       The tip rule in addColumn() means a column pair carries w_prev x w_new
       edges, which is up to 256 for two 16-wide columns and a few hundred on
       screen at any time. Stroking each one separately is a `strokeStyle`
       assignment, a `beginPath` and a `stroke` per edge; batching them into
       one Path2D per colour makes it two of each per FRAME. There are only
       ever two edge colours, so nothing is lost.

       This is not a micro-optimisation, it is paying for the tip rule: on a
       throttled phone the honest-but-unbatched version cost 12ms of mean
       frame time over what the old sampled-parents version did. */
    ctx.lineWidth = 1;
    const wireY = (col, row) => rowY(col, row) + DEPTH / 2;
    const blueWires = new Path2D();
    const redWires = new Path2D();
    for (const col of cols) {
      for (const b of col.blocks) {
        const x1 = col.x - offset;
        const y1 = wireY(col, b.row);
        const into = b.red ? redWires : blueWires;
        for (const p of b.parents) {
          const x2 = p.col.x - offset;
          const y2 = wireY(p.col, p.row);
          into.moveTo(x1, y1);
          into.bezierCurveTo(x1 - colGap * 0.5, y1, x2 + colGap * 0.5, y2, x2, y2);
        }
      }
    }
    ctx.strokeStyle = C.edge;
    ctx.stroke(blueWires);
    ctx.strokeStyle = C.edgeRed;
    ctx.stroke(redWires);

    // Blocks, as paper cubes. Deliberately NOT batched — see the note above
    // drawCube for what that experiment measured and what it settled.
    ctx.lineWidth = 1;
    ctx.lineJoin = "round";
    for (const col of cols) {
      for (const b of col.blocks) {
        const x = col.x - offset;
        const y = rowY(col, b.row);
        const age = Math.min(1, Math.max(0, (now - b.born) / 300));
        const grow = 0.4 + 0.6 * age;
        const fade = Math.min(1, x / 60, (W - x) / 60); // soften both edges
        ctx.globalAlpha = Math.max(0, fade) * (0.5 + 0.5 * age);
        drawCube(x, y, BLOCK * grow, DEPTH * grow, b.red ? C.red : C.blue, age);
      }
    }
    ctx.globalAlpha = 1;

    /* The width readout that used to sit in the top-right corner is gone: the
       ruler marker directly below the canvas says the same number, in the one
       place where it also means something. */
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
    /** Scene dial: the widest column from here on (1–16). */
    setMaxWidth(n) {
      cap = Math.max(1, Math.min(MAX_W, Math.round(n)));
      if (target > cap) target = cap;
    },
    /** Scene dial: scroll speed as a multiple of the layout's own. */
    setSpeed(k) {
      pace = Math.max(0, k);
    },
    destroy() {
      io.disconnect();
      ro?.disconnect();
      removeEventListener("resize", resize);
      if (raf) cancelAnimationFrame(raf);
      raf = null;
    },
  };
}
