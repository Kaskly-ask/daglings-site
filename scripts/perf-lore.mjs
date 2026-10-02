/**
 * Profile the lore page on a phone: how long until it answers, what scrolling
 * it costs, and whether anything accumulates.
 *
 *   node scripts/perf-lore.mjs [--desktop] [--json=out.json] [--trace=scroll.json]
 *
 * THE PHONE PRESET IS THE DEFAULT here, because the lore page is one long
 * scroll of text and cards and a phone is where that hurts: 390x844 at DPR 3,
 * touch, and 4x CPU throttling — the same preset as perf:deck --phone.
 *
 * WHAT IS MEASURED, and the target for each:
 *
 *   TTI         navigation start to the end of the last long task before a
 *               2 s quiet window (no task over 50 ms). Lower is better.
 *   scroll      the whole page scrolled top to bottom and back, 300 px every
 *               60 ms. TARGET: no long task over 50 ms — the browser's own
 *               definition of a long task, so the target is ZERO of them.
 *   listeners   LIVE listeners (see the instrumentation), instrumented before
 *               any of the site's code runs, and separately those on
 *               page-lifetime targets. TARGET: FLAT — the same after a full
 *               scroll down and back as before it.
 *               Frame gaps (rAF) are reported beside it, since a long scroll
 *               can stall frames in pieces that are each under 50 ms.
 *   cards       .dc-card elements in the DOM, at the top, the bottom and back.
 *   art         image bytes by kind (thumbs 400 / w800 / full PNG). The full
 *               PNG must be zero: it is fetched only when a card is opened.
 */

import { EDGE, ensureServer, newPage, wait } from "./clicks/harness.mjs";

const args = process.argv.slice(2);
const DESKTOP = args.includes("--desktop");
const JSON_OUT = args.find((a) => a.startsWith("--json="))?.slice(7);
const TRACE_OUT = args.find((a) => a.startsWith("--trace="))?.slice(8);
const CPU_THROTTLE = DESKTOP ? 1 : 4;
const VIEWPORT = DESKTOP
  ? { width: 1440, height: 900 }
  : { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true };

let puppeteer;
try {
  puppeteer = (await import("puppeteer-core")).default;
} catch {
  console.error("perf-lore: puppeteer-core is missing. Run `npm install`.");
  process.exit(1);
}

const server = await ensureServer();
const { BASE } = await import("./clicks/harness.mjs");
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? EDGE,
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars"],
});

try {
  const page = await newPage(browser, { width: VIEWPORT.width, height: VIEWPORT.height });
  await page.setViewport(VIEWPORT);
  await page.emulateCPUThrottling(CPU_THROTTLE);

  /* Before the page's own modules, or boot-time listeners are invisible. */
  /* LIVE listeners, not registrations. A card that is dropped takes its own
     listeners with it — nobody calls removeEventListener on a removed node,
     and nobody needs to — so a raw add-minus-remove count would climb with
     every card built and call garbage a leak. What CAN leak is a listener on
     something that outlives the card: window, document, a MediaQueryList. So
     each target is held by a WeakRef and the count is taken over targets that
     are alive and either not an element or still in the document. */
  await page.evaluateOnNewDocument(() => {
    const s = { tasks: [], regs: [] };
    const idx = new WeakMap();
    const key = (type, o) => type + "|" + (typeof o === "object" ? !!o?.capture : !!o);
    const add = EventTarget.prototype.addEventListener;
    const rem = EventTarget.prototype.removeEventListener;
    const rec = (t) => {
      let r = idx.get(t);
      if (!r) { r = { ref: new WeakRef(t), fns: new Map() }; idx.set(t, r); s.regs.push(r); }
      return r;
    };
    EventTarget.prototype.addEventListener = function (type, fn, o) {
      if (fn) {
        const m = rec(this).fns;
        const k = key(type, o);
        if (!m.has(k)) m.set(k, new Set());
        m.get(k).add(fn);
      }
      return add.call(this, type, fn, o);
    };
    EventTarget.prototype.removeEventListener = function (type, fn, o) {
      idx.get(this)?.fns.get(key(type, o))?.delete(fn);
      return rem.call(this, type, fn, o);
    };
    window.__live = () => {
      let n = 0, lifetime = 0;
      for (const r of s.regs) {
        const t = r.ref.deref();
        if (!t) continue;
        const c = [...r.fns.values()].reduce((a, x) => a + x.size, 0);
        if (!c) continue;
        if (t instanceof Node) { if (t.isConnected) n += c; }
        else { n += c; lifetime += c; }
      }
      return { live: n, lifetime };
    };
    window.__perf = s;
    try {
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) s.tasks.push({ t: e.startTime, d: e.duration });
      }).observe({ type: "longtask", buffered: true });
    } catch { /* no longtask in this build */ }
  });

  const art = { thumb: 0, mid: 0, full: 0, thumbN: 0, midN: 0, fullN: 0 };
  page.on("response", async (r) => {
    const p = new URL(r.url()).pathname;
    if (!p.startsWith("/assets/daglings/")) return;
    const kind = p.includes("/thumbs/") ? "thumb" : p.includes("/w800/") ? "mid" : /\.png$/.test(p) ? "full" : null;
    if (!kind) return;
    const len = Number(r.headers()["content-length"]) || 0;
    art[kind] += len;
    art[kind + "N"] += 1;
  });

  const t0 = Date.now();
  await page.goto(`${BASE}/lore.html`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".lore__entry", { timeout: 60000 });
  /* Quiet: wait until 2 s pass with no new long task (max 30 s). */
  let lastCount = -1, quietSince = Date.now();
  while (Date.now() - t0 < 30000) {
    const n = await page.evaluate(() => window.__perf.tasks.length);
    if (n !== lastCount) { lastCount = n; quietSince = Date.now(); }
    if (Date.now() - quietSince > 2000) break;
    await wait(200);
  }
  const boot = await page.evaluate(() => {
    const s = window.__perf;
    const nav = performance.getEntriesByType("navigation")[0];
    const dcl = nav?.domContentLoadedEventEnd ?? 0;
    const end = s.tasks.reduce((m, x) => Math.max(m, x.t + x.d), 0);
    return {
      tti: Math.round(Math.max(dcl, end)),
      bootTasks: s.tasks.length,
      bootTaskMax: Math.round(s.tasks.reduce((m, x) => Math.max(m, x.d), 0)),
      listeners: window.__live(),
      nodes: document.getElementsByTagName("*").length,
      cards: document.querySelectorAll(".dc-card").length,
      entries: document.querySelectorAll(".lore__entry").length,
    };
  });

  const scroll = async (dir) => page.evaluate(async (dir) => {
    const step = 300 * dir;
    const atEnd = () => dir > 0
      ? innerHeight + scrollY >= document.documentElement.scrollHeight - 2
      : scrollY <= 0;
    const gaps = [];
    let last = performance.now(), on = true;
    const tick = (now) => { gaps.push(now - last); last = now; if (on) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    while (!atEnd()) {
      scrollBy(0, step);
      await new Promise((r) => setTimeout(r, 60));
    }
    await new Promise((r) => setTimeout(r, 600));
    on = false;
    return gaps;
  }, dir);
  const snap = async () => {
    /* Collect first: a WeakRef to a dropped card only lets go after a GC. */
    const cdp = await page.createCDPSession();
    await cdp.send("HeapProfiler.collectGarbage");
    await cdp.detach();
    return page.evaluate(() => ({
    listeners: window.__live(),
    nodes: document.getElementsByTagName("*").length,
    cards: document.querySelectorAll(".dc-card").length,
  }));
  };

  await page.evaluate(() => { window.__perf.tasks.length = 0; });
  const scrollStart = Date.now();
  if (TRACE_OUT) await page.tracing.start({ path: TRACE_OUT, categories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "v8"] });
  const gaps = await scroll(1);
  /* The snapshot forces a GC, which is a long task of its own: keep it out of
     the scroll's count. */
  const downTasks = await page.evaluate(() => window.__perf.tasks.splice(0));
  const bottom = await snap();
  await page.evaluate(() => { window.__perf.tasks.length = 0; });
  gaps.push(...(await scroll(-1)));
  const top = await snap();
  const scrollMs = Date.now() - scrollStart;
  if (TRACE_OUT) await page.tracing.stop();
  const tasks = [...downTasks, ...(await page.evaluate(() => window.__perf.tasks))];
  const result = {
    preset: DESKTOP ? "desktop 1440x900" : `phone 390x844 DPR3 touch, ${CPU_THROTTLE}x CPU`,
    boot,
    scroll: {
      ms: scrollMs,
      longTasks: tasks.length,
      longTaskMax: Math.round(tasks.reduce((m, x) => Math.max(m, x.d), 0)),
      longTaskTotal: Math.round(tasks.reduce((s, x) => s + x.d, 0)),
      frames: gaps.length,
      frameP95: Math.round([...gaps].sort((x, y) => x - y)[Math.floor(gaps.length * 0.95)] ?? 0),
      frameMax: Math.round(Math.max(0, ...gaps)),
      framesOver50: gaps.filter((g) => g > 50).length,
    },
    bottom,
    top,
    art,
  };

  const kb = (b) => `${(b / 1024).toFixed(0)} KB`;
  console.log(`perf-lore [${result.preset}]\n`);
  console.log(`  boot     TTI ${boot.tti} ms · ${boot.bootTasks} long tasks (max ${boot.bootTaskMax} ms)`);
  console.log(`           ${boot.entries} entries · ${boot.cards} cards in the DOM · ${boot.nodes} nodes · ${boot.listeners.live} live listeners (${boot.listeners.lifetime} on page-lifetime targets)`);
  console.log(`  scroll   ${result.scroll.longTasks} long tasks over 50 ms (max ${result.scroll.longTaskMax} ms, ${result.scroll.longTaskTotal} ms total) in ${scrollMs} ms`);
  console.log(`           frames ${result.scroll.frames} · p95 ${result.scroll.frameP95} ms · max ${result.scroll.frameMax} ms · ${result.scroll.framesOver50} frames over 50 ms`);
  console.log(`  bottom   ${bottom.cards} cards · ${bottom.nodes} nodes · ${bottom.listeners.live} live (${bottom.listeners.lifetime} lifetime)`);
  console.log(`  top      ${top.cards} cards · ${top.nodes} nodes · ${top.listeners.live} live (${top.listeners.lifetime} lifetime; boot ${boot.listeners.live}/${boot.listeners.lifetime})`);
  console.log(`  art      thumbs ${art.thumbN} (${kb(art.thumb)}) · w800 ${art.midN} (${kb(art.mid)}) · full PNG ${art.fullN} (${kb(art.full)})`);
  if (JSON_OUT) {
    const { writeFile } = await import("node:fs/promises");
    await writeFile(JSON_OUT, JSON.stringify(result, null, 2));
  }
} finally {
  await browser.close();
  server.stop();
}
