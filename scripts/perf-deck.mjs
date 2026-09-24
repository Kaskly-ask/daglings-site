/**
 * Profile the deck builder: what accumulates as you tap cards.
 *
 *   node scripts/perf-deck.mjs [taps]     default 20
 *
 * THE COMPLAINT IS "IT GETS SLOWER WITH EACH CLICK", so the measurement has to
 * be a BEFORE and an AFTER of the same page, not a single reading. A page that
 * is slow from the first frame is a different bug with a different fix, and the
 * only way to tell them apart is to count the same things twice.
 *
 * WHAT IS COUNTED, and why each one:
 *
 *   listeners     Instrumented at `evaluateOnNewDocument`, before any of the
 *                 site's own code runs, by wrapping addEventListener and
 *                 removeEventListener on EventTarget. This is the number that
 *                 says whether teardown happens — `getEventListeners` is a
 *                 devtools-only API and cannot be called from page script, so
 *                 counting registrations is the only honest way to ask.
 *   mql           MediaQueryList listeners specifically, kept apart because a
 *                 listener on a long-lived shared object outlives the element
 *                 that registered it and keeps that element's whole closure
 *                 alive. It is the difference between "some garbage" and "a
 *                 leak".
 *   rafs          requestAnimationFrame callbacks per second, sampled. An idle
 *                 page should be at zero.
 *   animations    document.getAnimations() — CSS animations still running.
 *   nodes         Total elements. Rises if renders are not replacing cleanly.
 *   heap          usedJSHeapSize, after a forced GC where the protocol allows.
 *   ms/tap        Wall time from the click to the pane being rebuilt, which is
 *                 the number the person actually feels.
 */

import { pathToFileURL } from "node:url";
import { EDGE, BASE, ensureServer, newPage, wait } from "./clicks/harness.mjs";

const TAPS = Number(process.argv[2]) || 20;

let puppeteer;
try {
  puppeteer = (await import("puppeteer-core")).default;
} catch {
  console.error("perf-deck: puppeteer-core is missing. Run `npm install`.");
  process.exit(1);
}

const server = await ensureServer();
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? EDGE,
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars", "--js-flags=--expose-gc"],
});

const page = await newPage(browser);

/* Instrumentation goes in BEFORE the page's own modules load, or every
   listener attached during boot is invisible to it. */
await page.evaluateOnNewDocument(() => {
  const stats = {
    added: 0,
    removed: 0,
    byType: {},
    mqlAdded: 0,
    mqlRemoved: 0,
    rafs: 0,
  };
  window.__perf = stats;

  const isMQL = (t) => typeof MediaQueryList !== "undefined" && t instanceof MediaQueryList;

  const add = EventTarget.prototype.addEventListener;
  const remove = EventTarget.prototype.removeEventListener;
  EventTarget.prototype.addEventListener = function (type, fn, opts) {
    stats.added++;
    stats.byType[type] = (stats.byType[type] ?? 0) + 1;
    if (isMQL(this)) stats.mqlAdded++;
    return add.call(this, type, fn, opts);
  };
  EventTarget.prototype.removeEventListener = function (type, fn, opts) {
    stats.removed++;
    stats.byType[type] = (stats.byType[type] ?? 0) - 1;
    if (isMQL(this)) stats.mqlRemoved++;
    return remove.call(this, type, fn, opts);
  };

  const raf = window.requestAnimationFrame;
  window.requestAnimationFrame = function (cb) {
    stats.rafs++;
    return raf.call(window, cb);
  };
});

const client = await page.createCDPSession();

async function sample(label) {
  // Let anything in flight settle, then collect what can be collected, so the
  // heap figure is retained memory rather than whatever has not run yet.
  await wait(600);
  try {
    await client.send("HeapProfiler.collectGarbage");
  } catch {
    /* Not available; the heap number is then an upper bound. */
  }
  await wait(200);

  const before = await page.evaluate(() => window.__perf.rafs);
  await wait(1000);
  const after = await page.evaluate(() => window.__perf.rafs);

  const m = await page.evaluate(
    (rafsPerSec) => ({
      listeners: window.__perf.added - window.__perf.removed,
      added: window.__perf.added,
      removed: window.__perf.removed,
      mql: window.__perf.mqlAdded - window.__perf.mqlRemoved,
      mqlAdded: window.__perf.mqlAdded,
      byType: Object.fromEntries(
        Object.entries(window.__perf.byType)
          .filter(([, n]) => n > 0)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 6)
      ),
      animations: typeof document.getAnimations === "function" ? document.getAnimations().length : -1,
      nodes: document.getElementsByTagName("*").length,
      cards: document.querySelectorAll(".dkcard").length,
      scenes: document.querySelectorAll(".tilt-scene").length,
      heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      rafsPerSec,
    }),
    after - before
  );
  return { label, ...m };
}

function row(s) {
  return (
    `${s.label.padEnd(16)} ` +
    `listeners ${String(s.listeners).padStart(6)}  ` +
    `mql ${String(s.mql).padStart(5)}  ` +
    `anims ${String(s.animations).padStart(4)}  ` +
    `raf/s ${String(s.rafsPerSec).padStart(4)}  ` +
    `nodes ${String(s.nodes).padStart(6)}  ` +
    `scenes ${String(s.scenes).padStart(4)}  ` +
    `heap ${s.heapMB == null ? "  n/a" : String(s.heapMB).padStart(6)}MB`
  );
}

console.log(`perf-deck: ${BASE}/deck.html, ${TAPS} taps\n`);

await page.goto(`${BASE}/deck.html?tab=build&demo=60`, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.evaluate(() => document.fonts.ready.then(() => {}).catch(() => {}));
await wait(3600);

// Get into a deck.
await page.evaluate(() => {
  const start = [...document.querySelectorAll("button")].find((b) =>
    /start a deck|^new$/i.test(b.textContent.trim())
  );
  start?.click();
});
await wait(1400);

const cards = await page.evaluate(
  () => document.querySelectorAll(".pane--collection .dkcard .dc-card[role='button']").length
);
if (!cards) {
  console.error("perf-deck: the builder showed no cards. Is ?demo= seeding?");
  await browser.close();
  server.stop();
  process.exit(1);
}
console.log(`collection: ${cards} cards\n`);

const first = await sample("before");
console.log(row(first));

/* Tap DIFFERENT cards, because tapping one twice is a toggle and would net out
   at nothing — and it is the re-render that is being measured, not the deck. */
const times = [];
for (let i = 0; i < TAPS; i++) {
  const t0 = Date.now();
  await page.evaluate((n) => {
    const all = [...document.querySelectorAll(".pane--collection .dkcard .dc-card[role='button']")];
    all[n % all.length]?.click();
  }, i);
  // Wait for the pane to have been rebuilt, not for a fixed sleep.
  await page.waitForFunction(
    (want) => document.querySelectorAll(".pane--deck .dkcard").length === want,
    { timeout: 10000 },
    i + 1
  );
  times.push(Date.now() - t0);
  if (i === 9) {
    const mid = await sample(`after ${i + 1}`);
    console.log(row(mid));
  }
}

const last = await sample(`after ${TAPS}`);
console.log(row(last));

const mean = (a) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(0);
console.log(
  `\nms/tap   first 5: ${mean(times.slice(0, 5))}   last 5: ${mean(times.slice(-5))}` +
    `   (all: ${times.join(", ")})`
);

const growth = (a, b, key) => {
  const d = b[key] - a[key];
  return `${String(a[key]).padStart(6)} -> ${String(b[key]).padStart(6)}  ${d >= 0 ? "+" : ""}${d}`;
};
console.log(`\nover ${TAPS} taps:`);
console.log(`  listeners   ${growth(first, last, "listeners")}`);
console.log(`  mql         ${growth(first, last, "mql")}`);
console.log(`  animations  ${growth(first, last, "animations")}`);
console.log(`  nodes       ${growth(first, last, "nodes")}`);
console.log(`  tilt scenes ${growth(first, last, "scenes")}`);
if (first.heapMB != null) console.log(`  heap MB     ${growth(first, last, "heapMB")}`);
console.log(`\n  most-added listener types: ${JSON.stringify(last.byType)}`);

await browser.close();
server.stop();
