/**
 * What the site costs at a roster size it does not have yet.
 *
 *   node scripts/perf-roster.mjs                 35 and 150, both viewports
 *   node scripts/perf-roster.mjs --n 35,150,300 --out result.json
 *
 * The real roster is 35 species and about to pass 130. This serves a SYNTHETIC
 * roster (scripts/lib/synthetic-roster.mjs) in place of data/daglings.json, by
 * request interception, and measures the pages whose cost grows with it. The
 * real file is never touched. At n = 35 the real roster is served as it is.
 *
 * EVERY IMAGE IS SERVED FROM DISK BY THIS SCRIPT, not by the dev server, for
 * two reasons: a synthetic species' art (`synth040_blue.webp`) has to be mapped
 * to the real file it borrows, and serving it here is how its bytes get
 * counted — an intercepted response has no wire size for CDP to report. Real
 * art takes the same path so the two roster sizes are counted the same way.
 *
 * Per state and viewport it reports:
 *
 *   roster     bytes of the roster JSON the page was handed, and the time to
 *              JSON.parse it in the page (median of 20)
 *   ready      ms from navigation to the grid holding every cell it should
 *   nodes      elements in the document once ready
 *   img0 / kB0 image requests and bytes before any scrolling (what a visit
 *              that never scrolls pays)
 *   img / kB   the same after scrolling to the bottom and back
 *   long       total main-thread long-task time (>50ms tasks) to ready
 *   filter     ms for one filter pill's re-render (Daglabs), or one search
 *              (the builder)
 *   jank       frames over 50ms while scrolling the page end to end
 *
 * The phone viewport is 390x844 at DPR 3 with 4x CPU throttling, as
 * scripts/perf-deck.mjs does it; the desktop is 1440x900 at DPR 1, unthrottled.
 */

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EDGE, BASE, ensureServer, newPage, wait } from "./clicks/harness.mjs";
import { borrowedPath, syntheticManifest, syntheticRoster } from "./lib/synthetic-roster.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const argOf = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const SIZES = (argOf("--n") ?? "35,150").split(",").map(Number);
const OUT = argOf("--out");
const ONLY = argOf("--only");
const ADDRESS = "kaspa:qqp8x2k4v9m3n7wqz5r6t8y0u2i4o6p8a1s3d5f7g9h2j4k6x7f";

const VIEWPORTS = {
  desktop: { viewport: { width: 1440, height: 900, deviceScaleFactor: 1 }, cpu: 1 },
  phone: { viewport: { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, cpu: 4 },
};

const real = JSON.parse(await readFile(path.join(ROOT, "data/daglings.json"), "utf8"));
const realManifest = JSON.parse(await readFile(path.join(ROOT, "assets/daglings/manifest.json"), "utf8"));

/** The roster as the file writes it: one species per line-ish, two-space indent. */
const serialise = (species) => "[\n" + species.map((s) => "  " + JSON.stringify(s)).join(",\n") + "\n]\n";

function fixture(n) {
  if (n === real.length) return { json: null, manifest: null, borrow: new Map(), species: real };
  const { species, borrow } = syntheticRoster(real, n);
  return {
    json: serialise(species),
    manifest: JSON.stringify(syntheticManifest(realManifest, borrow)),
    borrow,
    species,
  };
}

const TYPES_BY_EXT = { ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };

async function route(page, fx, tally) {
  page.__routes.push({
    match: (url) => {
      const p = new URL(url).pathname;
      return (
        (fx.json && p === "/data/daglings.json") ||
        (fx.manifest && p === "/assets/daglings/manifest.json") ||
        (/^\/assets\//.test(p) && /\.(webp|png|jpg)$/i.test(p))
      );
    },
    handle: async (req) => {
      const p = new URL(req.url()).pathname;
      try {
        if (p === "/data/daglings.json") {
          return req.respond({ status: 200, contentType: "application/json", body: fx.json });
        }
        if (p === "/assets/daglings/manifest.json") {
          return req.respond({ status: 200, contentType: "application/json", body: fx.manifest });
        }
        const disk = borrowedPath(p, fx.borrow) ?? p;
        const body = await readFile(path.join(ROOT, decodeURIComponent(disk)));
        if (/^\/assets\/daglings\//.test(p)) {
          tally.requests++;
          tally.bytes += body.length;
          if (/\.png$/i.test(p)) tally.pngs++;
        }
        return req.respond({ status: 200, contentType: TYPES_BY_EXT[path.extname(p).toLowerCase()], body });
      } catch {
        return req.respond({ status: 404, body: "" });
      }
    },
  });
}

/* Long tasks, from before the first byte. */
const PRELUDE = () => {
  window.__long = 0;
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) window.__long += e.duration;
    }).observe({ type: "longtask", buffered: true });
  } catch {}
};

async function measureParse(page) {
  return page.evaluate(async () => {
    const text = await (await fetch("data/daglings.json")).text();
    const ts = [];
    for (let i = 0; i < 20; i++) {
      const t = performance.now();
      JSON.parse(text);
      ts.push(performance.now() - t);
    }
    ts.sort((a, b) => a - b);
    return { bytes: text.length, parseMs: +ts[10].toFixed(3) };
  });
}

async function scrollJank(page) {
  return page.evaluate(async () => {
    const frames = [];
    let last = performance.now();
    let on = true;
    const tick = (t) => {
      frames.push(t - last);
      last = t;
      if (on) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    const H = innerHeight;
    const end = document.documentElement.scrollHeight;
    for (let y = 0; y <= end; y += H * 0.8) {
      scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 120));
    }
    scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 300));
    on = false;
    return {
      jank: frames.filter((f) => f > 50).length,
      worstFrame: Math.round(Math.max(...frames)),
      height: end,
    };
  });
}

const STATES = {
  /* Guest: every species a silhouette, which is what a first visit sees. */
  "daglabs-guest": {
    path: "daglabs.html",
    ready: (n) => document.querySelectorAll("#daglabs-grid .labcell").length === n,
    filter: true,
  },
  /* Everything discovered: every species a full card with its chips and scale,
     the heaviest thing Daglabs can be asked to draw. */
  "daglabs-all": {
    path: "daglabs.html",
    seed: (species) => ({
      "daglings.wallet.v1": JSON.stringify({ address: ADDRESS }),
      [`daglings.seen.v1:${ADDRESS}`]: JSON.stringify(
        Object.fromEntries(species.map((s) => [s.id, { finishes: ["plain"], levels: [s.band.min] }]))
      ),
    }),
    ready: (n) =>
      document.querySelectorAll("#daglabs-grid .labcell").length === n &&
      !document.querySelector("#daglabs-grid .labcell--dark"),
    filter: true,
  },
  /* The builder over a 300-card wallet drawn from the whole roster. */
  "deck-build": {
    path: "deck.html?tab=build&demo=300&demodeck=50",
    ready: () => document.querySelectorAll(".pane--collection .dkgrid > *").length > 0,
    search: true,
  },
  index: { path: "index.html", ready: () => !!document.querySelector(".dc-card") },
};

async function one(browser, n, stateName, vpName) {
  const fx = fixture(n);
  const state = STATES[stateName];
  const vp = VIEWPORTS[vpName];
  const context = await browser.createBrowserContext();
  const page = await newPage(context, vp.viewport);
  await page.setViewport(vp.viewport);
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  const cdp = await page.createCDPSession();
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: vp.cpu });
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await page.evaluateOnNewDocument(PRELUDE);
  if (state.seed) {
    await page.evaluateOnNewDocument((kv) => {
      if (sessionStorage.getItem("__seeded")) return;
      for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v);
      localStorage.setItem("daglings.age.v1", "over");
      sessionStorage.setItem("__seeded", "1");
    }, state.seed(fx.species));
  }
  const tally = { requests: 0, bytes: 0, pngs: 0 };
  await route(page, fx, tally);

  const t0 = Date.now();
  await page.goto(`${BASE}/${state.path}`, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForFunction(state.ready, { timeout: 180000, polling: 50 }, fx.species.length);
  const readyMs = await page.evaluate(() => Math.round(performance.now()));
  await wait(600);
  const nodes = await page.evaluate(() => document.getElementsByTagName("*").length);
  const long = await page.evaluate(() => Math.round(window.__long));
  const before = { ...tally };

  let filterMs = null;
  if (state.filter) {
    filterMs = await page.evaluate(async () => {
      const pill = [...document.querySelectorAll("#type-filters .pill")].find((b) => !b.disabled);
      const t = performance.now();
      pill.click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const on = performance.now() - t;
      const t2 = performance.now();
      pill.click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return { on: Math.round(on), off: Math.round(performance.now() - t2) };
    });
  }
  if (state.search) {
    filterMs = await page.evaluate(async () => {
      const box = document.querySelector(".pane--collection input[type=search]");
      if (!box) return "no search box";
      const t = performance.now();
      box.value = "a";
      box.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return { on: Math.round(performance.now() - t) };
    });
  }

  const scroll = await scrollJank(page);
  await wait(800);
  const parse = await measureParse(page);
  const heap = await page.evaluate(() => Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e5) / 10);
  await context.close();

  return {
    n,
    state: stateName,
    vp: vpName,
    roster: parse,
    readyMs,
    wallMs: Date.now() - t0,
    nodes,
    img0: before.requests,
    kB0: Math.round(before.bytes / 1024),
    img: tally.requests,
    kB: Math.round(tally.bytes / 1024),
    pngs: tally.pngs,
    long,
    filter: filterMs,
    heapMB: heap,
    ...scroll,
  };
}

let puppeteer;
try {
  puppeteer = (await import("puppeteer-core")).default;
} catch {
  console.error("perf-roster: puppeteer-core is missing. Run `npm install`.");
  process.exit(1);
}

const server = await ensureServer();
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? EDGE,
  headless: "new",
  args: ["--no-sandbox", "--hide-scrollbars", "--enable-precise-memory-info"],
});

const results = [];
try {
  for (const stateName of Object.keys(STATES)) {
    if (ONLY && !ONLY.split(",").some((o) => stateName.includes(o))) continue;
    for (const vpName of Object.keys(VIEWPORTS)) {
      for (const n of SIZES) {
        const r = await one(browser, n, stateName, vpName);
        results.push(r);
        console.log(
          `${stateName.padEnd(14)} ${vpName.padEnd(7)} n=${String(n).padEnd(4)}` +
            ` ready ${String(r.readyMs).padStart(6)}ms  nodes ${String(r.nodes).padStart(6)}` +
            `  img ${r.img0}/${r.img} (${r.kB0}/${r.kB} kB, png ${r.pngs})  long ${r.long}ms` +
            `  filter ${JSON.stringify(r.filter)}  jank ${r.jank} (worst ${r.worstFrame}ms)` +
            `  roster ${r.roster.bytes}B parse ${r.roster.parseMs}ms  heap ${r.heapMB}MB`
        );
      }
    }
  }
} finally {
  await browser.close();
  server.stop();
}
if (OUT) await writeFile(OUT, JSON.stringify(results, null, 2));
