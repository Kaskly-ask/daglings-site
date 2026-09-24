/**
 * DAGLINGS — what is costing frames on a phone.
 *
 *   node scripts/perf-mobile.mjs                  # the default three pages
 *   node scripts/perf-mobile.mjs index.html       # just one
 *   node scripts/perf-mobile.mjs --label before   # tag the run
 *   node scripts/perf-mobile.mjs --json out.json  # machine-readable too
 *
 * Needs puppeteer-core, which arrives with lighthouse and is deliberately NOT
 * a dependency:  npm install --no-save lighthouse
 *
 * ==========================================================================
 * WHAT THIS MEASURES, AND WHY IT IS A TRACE AND NOT A STOPWATCH
 * ==========================================================================
 *
 * "The site feels laggy" is a claim about FRAME TIMES, and a frame time is a
 * sum of four different costs that are fixed in four different ways:
 *
 *   SCRIPTING   our JS. Fixed by doing less of it, or less often.
 *   STYLE+LAYOUT  recalculating and re-laying-out. Fixed by not animating
 *                 properties that force it.
 *   PAINT+RASTER  filling pixels. This is where backdrop-filter, blend modes
 *                 and drop-shadows land, and it is usually the surprise.
 *   COMPOSITE   putting the layers together. Cheap unless there are hundreds.
 *
 * A stopwatch around a scroll tells you it was slow. This tells you WHICH of
 * the four, which is the only version of the answer you can act on. So it
 * takes a real Chrome trace and sums the standard event names, the same ones
 * the Performance panel's summary donut is drawn from.
 *
 * Alongside it, two things the trace does not say plainly:
 *
 *   FRAME DELTAS, sampled with rAF in the page. The distribution is what
 *   matters, not the mean — a p95 of 90ms with a mean of 20ms is a page that
 *   is fine until it hitches, which is exactly what "laggy" describes and
 *   what an average hides.
 *
 *   AN INVENTORY of what is actually moving: running CSS animations, elements
 *   carrying backdrop-filter / mix-blend-mode / filter, and how many things
 *   are asking for a layer with will-change. Numbers to argue with rather
 *   than a list of suspects.
 *
 * ==========================================================================
 * THE EMULATION IS THE POINT
 * ==========================================================================
 *
 * 4x CPU throttling and a real 390px touch viewport. A desktop profile of a
 * mobile layout is not a mobile profile: the work is the same and the machine
 * is ten times faster, so everything looks free. Touch emulation also decides
 * which rules apply at all — `pointer: coarse` gates a lot of this site, and
 * an iframe or a narrow desktop window cannot report it (see HANDOFF §12,
 * where getting that wrong invalidated a whole audit).
 */

import { writeFile } from "node:fs/promises";
import puppeteer from "puppeteer-core";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const CHROME = process.env.CHROME_PATH ?? EDGE;
const BASE = process.env.BASE ?? "http://localhost:8731";

/** Moto G4-ish: the mid-range phone Lighthouse models, at 4x CPU. */
const PHONE = {
  width: 390,
  height: 844,
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
};
const CPU_THROTTLE = 4;

/** How long to scroll for, and how far each step goes. */
const SCROLL_MS = 7000;
const SCROLL_STEP = 120;

const args = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : args[i + 1];
};
const label = flag("label", "run");
const jsonOut = flag("json");
const suspects = args.includes("--suspects");
const pages = args.filter((a) => a.endsWith(".html"));
const PAGES = pages.length ? pages : ["index.html", "daglabs.html", "shop.html"];

/**
 * ATTRIBUTION, by subtraction.
 *
 *   node scripts/perf-mobile.mjs index.html --suspects
 *
 * A trace says paint is expensive. It does not say WHICH paint, and on a page
 * with six animated foils, forty backdrop-filters and thirty blend modes the
 * difference between those answers is the difference between three fixes and
 * one. So each suspect is switched off ON ITS OWN, with a stylesheet injected
 * at runtime, and the page is re-measured.
 *
 * NOTHING HERE IS A PROPOSED CHANGE. Turning every blend mode off makes the
 * cards look wrong; the point is only to find out what the blend modes cost
 * before deciding whether to pay it. Measure first, argue second.
 */
const SUSPECTS = [
  ["baseline", ""],
  ["foil animation off", ".dc-foil__bands, .dc-foil__glare { animation: none !important }"],
  ["backdrop-filter off", "* { backdrop-filter: none !important; -webkit-backdrop-filter: none !important }"],
  ["blend modes off", "* { mix-blend-mode: normal !important }"],
  ["card filters off", ".dc-card, .dc-card * { filter: none !important }"],
  ["void field static", ".pagevoid i { animation: none !important }"],
  ["tilt/sway transform off", ".tilt { transform: none !important; transition: none !important }"],
  ["DAG canvas hidden", ".dag-flow { display: none !important }"],
  ["all of the above", [
    ".dc-foil__bands, .dc-foil__glare { animation: none !important }",
    "* { backdrop-filter: none !important; -webkit-backdrop-filter: none !important }",
    "* { mix-blend-mode: normal !important }",
    ".pagevoid i { animation: none !important }",
    ".dag-flow { display: none !important }",
  ].join("\n")],
];

/* The trace event names that make up each bucket. These are Chrome's own, and
   they are the ones the Performance panel's summary is built from — keeping
   the same names means a finding here can be gone and looked at in the panel
   without translating anything. */
const BUCKETS = {
  scripting: [
    "FunctionCall", "EvaluateScript", "v8.compile", "v8.run", "MajorGC",
    "MinorGC", "TimerFire", "EventDispatch", "RunMicrotasks", "XHRReadyStateChange",
  ],
  styleLayout: ["UpdateLayoutTree", "Layout", "ParseAuthorStyleSheet", "ScheduleStyleRecalculation"],
  paintRaster: ["Paint", "PaintImage", "RasterTask", "Decode Image", "Draw LazyPixelRef", "ImageDecodeTask"],
  composite: ["CompositeLayers", "UpdateLayerTree", "Layerize", "commit"],
};
const BUCKET_OF = new Map();
for (const [bucket, names] of Object.entries(BUCKETS)) {
  for (const n of names) BUCKET_OF.set(n, bucket);
}

/** Runs inside the page: sample rAF deltas and long tasks for `ms`. */
function sampler(ms) {
  return new Promise((resolve) => {
    const deltas = [];
    let longTasks = 0;
    let longTaskMs = 0;
    let po = null;
    try {
      po = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          longTasks += 1;
          longTaskMs += e.duration;
        }
      });
      po.observe({ entryTypes: ["longtask"] });
    } catch {
      /* not every build exposes longtask */
    }
    let last = performance.now();
    const start = last;
    const tick = (now) => {
      deltas.push(now - last);
      last = now;
      if (now - start < ms) requestAnimationFrame(tick);
      else {
        po?.disconnect();
        resolve({ deltas, longTasks, longTaskMs });
      }
    };
    requestAnimationFrame(tick);
  });
}

/** Runs inside the page: what is actually moving or costing paint. */
function inventory() {
  const count = (pred) => {
    let n = 0;
    for (const el of document.querySelectorAll("body *")) if (pred(el)) n += 1;
    return n;
  };
  const running = document.getAnimations
    ? document.getAnimations().filter((a) => a.playState === "running").length
    : -1;
  const cs = (el) => getComputedStyle(el);
  return {
    elements: document.querySelectorAll("body *").length,
    runningAnimations: running,
    cssAnimated: count((el) => cs(el).animationName !== "none"),
    transitions: count((el) => cs(el).transitionDuration !== "0s"),
    backdropFilter: count((el) => {
      const v = cs(el).backdropFilter || cs(el).webkitBackdropFilter;
      return v && v !== "none";
    }),
    blendMode: count((el) => cs(el).mixBlendMode !== "normal"),
    filter: count((el) => cs(el).filter !== "none"),
    willChange: count((el) => !["auto", ""].includes(cs(el).willChange)),
    cards: document.querySelectorAll(".dc-card").length,
    foilCards: document.querySelectorAll(".dc-card--foil-rainbow, .dc-card--foil-gold, .dc-card--foil-violet").length,
    voidBlocks: document.querySelectorAll(".pagevoid i").length,
    canvases: document.querySelectorAll("canvas").length,
  };
}

const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;
const round = (n, d = 1) => Number(n.toFixed(d));

async function profile(browser, path, css = "") {
  const page = await browser.newPage();
  await page.setViewport(PHONE);
  await page.emulateCPUThrottling(CPU_THROTTLE);
  await page.goto(`${BASE}/${path}`, { waitUntil: "networkidle2", timeout: 90000 });
  // Cards are built by async modules and art decodes after that; profiling
  // the build is a different question from profiling the scroll.
  await new Promise((r) => setTimeout(r, 2500));
  if (css) {
    // After load, so it wins on order as well as on !important, and so the
    // page has already built everything it is going to build.
    await page.evaluate((text) => {
      const s = document.createElement("style");
      s.textContent = text;
      document.head.append(s);
    }, css);
    await new Promise((r) => setTimeout(r, 600));
  }

  const inv = await page.evaluate(inventory);

  await page.tracing.start({
    categories: ["devtools.timeline", "disabled-by-default-devtools.timeline"],
  });

  // Scroll while sampling. A page that is never scrolled never repaints, and
  // "laggy" is a thing people say about scrolling.
  const sampling = page.evaluate(sampler, SCROLL_MS);
  const scroller = (async () => {
    const end = Date.now() + SCROLL_MS;
    let down = true;
    while (Date.now() < end) {
      await page.evaluate((dy) => scrollBy(0, dy), down ? SCROLL_STEP : -SCROLL_STEP);
      const atEnd = await page.evaluate(
        () => scrollY + innerHeight >= document.body.scrollHeight - 4 || scrollY <= 0
      );
      if (atEnd) down = !down;
      await new Promise((r) => setTimeout(r, 90));
    }
  })();
  const [{ deltas, longTasks, longTaskMs }] = await Promise.all([sampling, scroller]);

  /* `Buffer.from(...)`, not `.toString()` on what comes back. Newer puppeteer
     hands back a plain Uint8Array, whose toString() is the COMMA-SEPARATED
     BYTE VALUES — "123,34,116,..." — which parses as neither JSON nor an
     error anybody would recognise. */
  const traceBuf = await page.tracing.stop();
  const trace = JSON.parse(Buffer.from(traceBuf).toString("utf8"));

  const totals = { scripting: 0, styleLayout: 0, paintRaster: 0, composite: 0 };
  const byName = new Map();
  for (const e of trace.traceEvents ?? []) {
    // 'X' is a complete event and carries a duration in microseconds. Nested
    // events double-count against their parents, which is why these are read
    // as PROPORTIONS of each other and not as a budget that sums to the
    // frame — the shape of the answer is what is being asked for.
    if (e.ph !== "X" || typeof e.dur !== "number") continue;
    const bucket = BUCKET_OF.get(e.name);
    if (!bucket) continue;
    totals[bucket] += e.dur / 1000;
    byName.set(e.name, (byName.get(e.name) ?? 0) + e.dur / 1000);
  }

  const sorted = [...deltas].sort((a, b) => a - b);
  const result = {
    page: path,
    frames: deltas.length,
    fps: round((deltas.length / SCROLL_MS) * 1000),
    frameMean: round(deltas.reduce((a, b) => a + b, 0) / (deltas.length || 1)),
    frameP50: round(pct(sorted, 0.5)),
    frameP95: round(pct(sorted, 0.95)),
    frameWorst: round(sorted[sorted.length - 1] ?? 0),
    janky: deltas.filter((d) => d > 32).length, // two dropped frames at 60Hz
    longTasks,
    longTaskMs: round(longTaskMs),
    totals: Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, round(v)])),
    top: [...byName.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
      .map(([n, ms]) => `${n} ${round(ms)}ms`),
    inventory: inv,
  };
  await page.close();
  return result;
}

/* ==========================================================================
   READ THIS BEFORE QUOTING A NUMBER FROM THIS SCRIPT.

   `--disable-gpu` forces SOFTWARE RASTERISATION. A phone has a GPU, so every
   raster figure below is inflated, and it is inflated UNEVENLY: canvas,
   mix-blend-mode and filter are exactly what a GPU is for, so they take the
   biggest penalty. Treat the raster column as a RANKING, not as milliseconds
   anyone will experience.

   It is on anyway because headless Edge on this machine will not start
   without it — `page.goto` times out in the GPU process every time. `--gpu`
   drops the flag for anyone whose machine can. If it works, say so here.

   The script's other numbers — frame deltas, style+layout, long tasks — are
   main-thread work and are not affected by this.
   ========================================================================== */
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: [
    "--no-sandbox",
    "--hide-scrollbars",
    ...(args.includes("--gpu") ? [] : ["--disable-gpu"]),
  ],
});

const results = [];
console.log(`perf-mobile [${label}]  390x844, touch, ${CPU_THROTTLE}x CPU, ${SCROLL_MS / 1000}s scroll\n`);

if (suspects) {
  const page = PAGES[0];
  console.log(`attribution by subtraction — ${page}\n`);
  console.log("  suspect off                 mean    p50     p95   janky   raster   style");
  for (const [name, css] of SUSPECTS) {
    const r = await profile(browser, page, css);
    results.push({ ...r, suspect: name });
    console.log(
      `  ${name.padEnd(26)} ${String(r.frameMean).padStart(5)}  ${String(r.frameP50).padStart(5)}  ` +
        `${String(r.frameP95).padStart(5)}  ${String(`${r.janky}/${r.frames}`).padStart(7)}  ` +
        `${String(r.totals.paintRaster).padStart(6)}  ${String(r.totals.styleLayout).padStart(6)}`
    );
  }
  await browser.close();
  if (jsonOut) {
    await writeFile(jsonOut, JSON.stringify({ label, cpu: CPU_THROTTLE, results }, null, 2));
    console.log(`\nwrote ${jsonOut}`);
  }
  process.exit(0);
}

for (const p of PAGES) {
  const r = await profile(browser, p);
  results.push(r);
  console.log(`-- ${r.page}`);
  console.log(`   frames   mean ${r.frameMean}ms  p50 ${r.frameP50}ms  p95 ${r.frameP95}ms  worst ${r.frameWorst}ms  (~${r.fps} fps)`);
  console.log(`   janky    ${r.janky}/${r.frames} frames over 32ms`);
  console.log(`   longtask ${r.longTasks} tasks, ${r.longTaskMs}ms total`);
  console.log(`   cost     script ${r.totals.scripting}ms | style+layout ${r.totals.styleLayout}ms | paint+raster ${r.totals.paintRaster}ms | composite ${r.totals.composite}ms`);
  console.log(`   top      ${r.top.join(", ")}`);
  const i = r.inventory;
  console.log(`   moving   ${i.runningAnimations} running animations, ${i.cssAnimated} animated elements, ${i.voidBlocks} void blocks, ${i.canvases} canvas`);
  console.log(`   paint    ${i.backdropFilter} backdrop-filter, ${i.blendMode} blend-mode, ${i.filter} filter, ${i.willChange} will-change`);
  console.log(`   cards    ${i.cards} (${i.foilCards} foiled), ${i.elements} elements\n`);
}

await browser.close();
if (jsonOut) {
  await writeFile(jsonOut, JSON.stringify({ label, cpu: CPU_THROTTLE, results }, null, 2));
  console.log(`wrote ${jsonOut}`);
}
