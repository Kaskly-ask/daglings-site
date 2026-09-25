/**
 * Profile the deck builder: what accumulates as you tap cards.
 *
 *   node scripts/perf-deck.mjs [taps] [--phone]     default 20
 *
 * `--phone` is the one that tells the truth. It emulates a 390x844 screen at
 * DPR 3 with touch, and — the part that matters — **4x CPU throttling**, which
 * is roughly a mid-range phone against this desktop. A desktop reading of 15ms
 * per tap can sit on top of a phone reading of 200ms, because the costs that
 * dominate on a phone (compositing, blend modes, layout of a long pane) are the
 * ones a fast machine hides.
 *
 * IT REPORTS ms/tap IN BUCKETS, not as one mean, because the complaint is that
 * it gets worse AS THE DECK FILLS. A mean cannot answer that; four buckets of
 * ten can. Flat buckets are the goal — the cost of adding the fiftieth card
 * should be the cost of adding the first.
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

const args = process.argv.slice(2);
const PHONE = args.includes("--phone");
const TAPS = Number(args.find((a) => /^\d+$/.test(a))) || 20;

/** A mid-range phone, near enough: the screen, the touch, and the CPU. */
const PHONE_VIEWPORT = { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const CPU_THROTTLE = 4;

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

const page = await newPage(browser, PHONE ? { width: 390, height: 844 } : {});
if (PHONE) await page.setViewport(PHONE_VIEWPORT);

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
if (PHONE) {
  /* Applied AFTER the page object exists and BEFORE the first navigation, so
     the throttle is in force for boot as well as for the taps. */
  await client.send("Emulation.setCPUThrottlingRate", { rate: CPU_THROTTLE });
}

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

  /* IDLE FRAME COST. Nothing is changing; this is what the browser spends per
     frame just having this page on screen. If it grows with the deck, the cost
     is compositing and paint rather than anything script does — which is the
     difference between "our handler is slow" and "we are asking the GPU to
     blend a hundred stacked surfaces". */
  const frameMs = await page.evaluate(
    () =>
      new Promise((res) => {
        const t = [];
        let last = performance.now();
        let n = 0;
        const tick = (now) => {
          t.push(now - last);
          last = now;
          if (++n < 24) requestAnimationFrame(tick);
          else {
            const s = t.slice(4).sort((a, b) => a - b);
            res(+s[Math.floor(s.length / 2)].toFixed(1));
          }
        };
        requestAnimationFrame(tick);
      })
  );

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
      /* THE COMPOSITING BILL. A blend mode forces the element and everything
         under it into their own layers, and a foil card carries several. These
         two counts are what "the phone is still slow" usually turns out to be:
         not script, not layout, but a compositor asked to blend a hundred
         stacked surfaces every time anything moves. */
      blends: [...document.querySelectorAll(".dkcard *")].filter((n) => {
        const m = getComputedStyle(n).mixBlendMode;
        return m && m !== "normal";
      }).length,
      foilLayers: document.querySelectorAll(".dkcard .dc-foil, .dkcard .dc-foil__bands, .dkcard .dc-foil__glare").length,
      /* ONE CARD, BROKEN DOWN. "123 nodes per card" is a number to act on only
         once you know which 123 — and the answer decided this whole pass. */
      anatomy: (() => {
        const card = document.querySelector(".dkcard .dc-card");
        if (!card) return null;
        const by = {};
        for (const n of card.querySelectorAll("*")) {
          const k = String(n.className || n.tagName).split(" ")[0] || n.tagName;
          by[k] = (by[k] ?? 0) + 1;
        }
        return {
          total: card.querySelectorAll("*").length,
          wrap: document.querySelector(".dkcard").querySelectorAll("*").length,
          top: Object.fromEntries(Object.entries(by).sort((a, b) => b[1] - a[1])),
        };
      })(),
      heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
      rafsPerSec,
    }),
    after - before
  );
  return { label, frameMs, ...m };
}

function row(s) {
  return (
    `${s.label.padEnd(16)} ` +
    `listeners ${String(s.listeners).padStart(6)}  ` +
    `mql ${String(s.mql).padStart(5)}  ` +
    `anims ${String(s.animations).padStart(4)}  ` +
    `nodes ${String(s.nodes).padStart(6)}  ` +
    `blend ${String(s.blends).padStart(5)}  ` +
    `foil ${String(s.foilLayers).padStart(5)}  ` +
    `cards ${String(s.cards).padStart(4)}  ` +
    `idle-frame ${String(s.frameMs).padStart(5)}ms  ` +
    `heap ${s.heapMB == null ? "  n/a" : String(s.heapMB).padStart(6)}MB`
  );
}

console.log(
  `perf-deck: ${BASE}/deck.html, ${TAPS} taps` +
    (PHONE ? `, PHONE 390x844 dpr3, CPU x${CPU_THROTTLE}` : ", desktop") +
    `\n`
);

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
if (first.anatomy) {
  console.log(
    `\none card: ${first.anatomy.total} nodes inside .dc-card, ${first.anatomy.wrap} inside .dkcard`
  );
  console.log(`  ${JSON.stringify(first.anatomy.top)}\n`);
}

/* Tap DIFFERENT cards, because tapping one twice is a toggle and would net out
   at nothing — and it is the re-render that is being measured, not the deck. */
const times = [];
const scriptTimes = [];
const frameTimes = [];
for (let i = 0; i < TAPS; i++) {
  const t0 = Date.now();
  /* THREE NUMBERS, BECAUSE THEY FAIL DIFFERENTLY.
     `script` is the handler itself, timed in the page around a synchronous
     click — that is the work this code does. `frame` is how long the browser
     then took to produce a frame, which is layout, style and paint, and is
     where a grid that relayouts the world shows up. The outer wall-clock
     includes the driver's own round trip and is only useful as a sanity
     check; quoting it alone would blame script for a compositor problem. */
  const inPage = await page.evaluate((n) => {
    const all = [...document.querySelectorAll(".pane--collection .dkcard .dc-card[role='button']")];
    const t = performance.now();
    all[n % all.length]?.click();
    const script = performance.now() - t;
    /* TWO FRAMES: the first callback fires before the frame it belongs to has
       been laid out and painted, so the second one is the first moment the
       change is actually on screen. Everything is timed inside the page — the
       driver's round trip is not the browser's work and must not be counted
       as it. */
    return new Promise((res) =>
      requestAnimationFrame(() =>
        requestAnimationFrame(() => res({ script, total: performance.now() - t }))
      )
    );
  }, i);
  scriptTimes.push(Math.round(inPage.script));
  frameTimes.push(Math.round(inPage.total));
  /* Wait on the COUNT THE PANE PRINTS, not on a node census. `querySelectorAll
     (".pane--deck .dkcard")` is O(the whole document) and is re-run on every
     poll, so as the deck filled, the harness's own predicate got slower and
     reported it as the page getting slower — a 37ms-to-67ms "regression" that
     was entirely this line. `querySelector` stops at the first match. */
  await page.waitForFunction(
    (want) => document.querySelector(".pane--deck .pane__count")?.textContent.trim().startsWith(`${want}/`),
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

/* BUCKETS OF TEN, because the question is whether it gets worse as the deck
   fills. A rising staircase here is the bug; four flat numbers are the fix. */
/* `on screen` is the headline: click to the frame the change is visible in,
   measured entirely inside the page. `wall` is the same thing plus the
   driver's CDP round trips, kept only as a sanity check — it is quantised to
   whole frames and is not what a finger feels. */
console.log(`\nms/tap by deck size   (script = the handler; on-screen = click to painted frame):`);
const BUCKET = 10;
const med = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
};
for (let i = 0; i < times.length; i += BUCKET) {
  const end = Math.min(i + BUCKET, times.length);
  console.log(
    `  cards ${String(i + 1).padStart(3)}-${String(end).padStart(3)}   ` +
      `script ${String(med(scriptTimes.slice(i, end))).padStart(4)}ms   ` +
      `on-screen ${String(med(frameTimes.slice(i, end))).padStart(5)}ms   ` +
      `(max ${String(Math.max(...frameTimes.slice(i, end))).padStart(4)}ms, wall ${String(med(times.slice(i, end))).padStart(4)}ms)`
  );
}

const growth = (a, b, key) => {
  const d = b[key] - a[key];
  return `${String(a[key]).padStart(6)} -> ${String(b[key]).padStart(6)}  ${d >= 0 ? "+" : ""}${d}`;
};
console.log(`\nover ${TAPS} taps:`);
console.log(`  listeners   ${growth(first, last, "listeners")}`);
console.log(`  mql         ${growth(first, last, "mql")}`);
console.log(`  animations  ${growth(first, last, "animations")}`);
console.log(`  nodes       ${growth(first, last, "nodes")}`);
console.log(`  blend modes ${growth(first, last, "blends")}`);
console.log(`  foil layers ${growth(first, last, "foilLayers")}`);
console.log(`  cards on    ${growth(first, last, "cards")}`);
if (first.heapMB != null) console.log(`  heap MB     ${growth(first, last, "heapMB")}`);

/* PER CARD ADDED, which is the budget the target is stated in. The deck pane
   gains one card per tap, so this is the honest denominator. */
const added = last.cards - first.cards;
if (added > 0) {
  console.log(
    `\n  per card added:  ${((last.nodes - first.nodes) / added).toFixed(1)} nodes   ` +
      `${((last.blends - first.blends) / added).toFixed(1)} blend   ` +
      `${((last.foilLayers - first.foilLayers) / added).toFixed(1)} foil layers`
  );
}
console.log(`  most-added listener types: ${JSON.stringify(last.byType)}`);

await browser.close();
server.stop();
