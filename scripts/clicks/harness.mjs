/**
 * Shared machinery for the click checks.
 *
 * WHY THESE EXIST: every other suite on this site tests the engine, the markup
 * or the layout, and none of them tests a CLICK. That gap hid a total break in
 * the battle tab for the whole life of the feature (HANDOFF §25) — the play
 * sheet opened, offered five enabled options, and did nothing, because a
 * stopPropagation() ate the event before the delegated handler saw it. Nothing
 * threw, so nothing noticed.
 *
 * So the rule for everything in this directory:
 *
 *   ASSERT THE STATE A PLAYER WOULD EXPECT, NEVER "it did not throw".
 *
 * A flow that clicks a button and checks the button still exists is worse than
 * no flow, because it makes the gap look covered. Every `expect` below should
 * name something a person would notice: a card left the hand, the count went
 * up, the panel closed, the address appeared.
 */

import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
/* 127.0.0.1, not localhost: node resolves localhost to ::1 first and
   tools/serve.py listens on IPv4 only. */
export const HOST = "127.0.0.1";
/* LIVE BINDINGS. With DAGLINGS_PORT unset, `ensureServer()` starts a server on
   a port the OS picks and sets these; every reader imports them and reads them
   after that call (`export let` is a live binding, so they see the update). */
export let PORT = Number(process.env.DAGLINGS_PORT) || 0;
export let BASE = `http://${HOST}:${PORT}`;

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------- the server */

function portAnswers(port) {
  return new Promise((resolve) => {
    const s = net.connect({ host: HOST, port }, () => { s.end(); resolve(true); });
    s.on("error", () => resolve(false));
    s.setTimeout(700, () => { s.destroy(); resolve(false); });
  });
}

/**
 * START OUR OWN SERVER, ON A PORT NOBODY ELSE IS USING, AND STOP IT AFTER.
 *
 * This used to reuse whatever answered on 8731, and that is how the suite
 * spent weeks failing at random: four orphaned `serve.py` processes were
 * co-bound to 8731 (Windows SO_REUSEADDR, fixed in tools/serve.py), the OLDEST
 * got every connection, and it was running code from before the backlog fix.
 * Under load it refused module imports, pages never booted, and every flow
 * read 0 / undefined with no error logged (HANDOFF §27). A test that talks to
 * a server it did not start is testing that server, not this checkout.
 *
 * So: port 0 — the OS picks a free one, serve.py prints the port it bound,
 * and we read it back. Nothing can be listening there already.
 *
 * DAGLINGS_PORT is the explicit opt-out: set it and the suite drives that port,
 * using a server already there or starting one on it. That is a choice made on
 * purpose by the person running it, never a fallback.
 */
export async function ensureServer() {
  const explicit = Number(process.env.DAGLINGS_PORT) || 0;
  if (explicit && (await portAnswers(explicit))) {
    PORT = explicit;
    BASE = `http://${HOST}:${PORT}`;
    return { started: false, stop() {} };
  }

  const proc = spawn("python", ["-u", "tools/serve.py", String(explicit)], {
    stdio: ["ignore", "pipe", "pipe"],
    detached: false,
  });
  let out = "";
  proc.stdout.on("data", (b) => { out += b; });
  proc.stderr.on("data", (b) => { out += b; });
  const kill = () => { try { proc.kill(); } catch {} };
  /* A crash or a Ctrl+C must not leave a server behind — that is exactly the
     orphan this function exists to stop creating. */
  process.once("exit", kill);

  for (let i = 0; i < 80; i++) {
    await wait(125);
    const m = out.match(/http:\/\/localhost:(\d+)\//);
    if (m && (await portAnswers(Number(m[1])))) {
      PORT = Number(m[1]);
      BASE = `http://${HOST}:${PORT}`;
      return { started: true, stop: kill };
    }
    if (proc.exitCode != null) break;
  }
  kill();
  throw new Error(`could not start tools/serve.py${explicit ? ` on ${explicit}` : ""}:
${out.trim()}`);
}

/* --------------------------------------------------------------- the page */

/**
 * A page that remembers what went wrong. A flow that leaves an uncaught error
 * behind has not passed, whatever else it asserted.
 *
 * ONLY OUR OWN FAULTS COUNT — AND EVERY ONE OF OURS DOES. Google's font CDN is
 * not this repo, and a check that goes red because fonts.gstatic.com was slow
 * teaches everyone to ignore it. But the filter that dropped that noise used to
 * match on TEXT alone ("Failed to load resource"), so it also swallowed
 * `127.0.0.1 … net::ERR_CONNECTION_REFUSED` on our own modules — a page whose
 * module graph never loaded, logged nothing, and let the flow read 0 / undefined
 * and fail for a reason nobody could see (HANDOFF §27). Now:
 *
 *   - a same-origin request that FAILS (no response at all) is an error, named;
 *   - a same-origin 4xx/5xx is an error, named;
 *   - the console's own "Failed to load resource" line is dropped only because
 *     one of those two listeners has already named the same failure better, or
 *     because it is for another origin.
 */
const OURS = (url) => {
  try { return new URL(url).host === `${HOST}:${PORT}`; } catch { return false; }
};
/* Matched on the console text; only ever about other origins. */
const THIRD_PARTY_NOISE = /fonts\.gstatic\.com|fonts\.googleapis\.com|coingecko/i;

/* NO SAME-ORIGIN 404 IS EXPECTED. js/sound.js used to guess a sample's file by
   trying .mp3, .wav and .ogg in turn, and this harness excused every
   /assets/sfx/ 404 as the cost of that. It now reads assets/sfx/manifest.json
   and requests only what exists, so an sfx 404 is a real broken link like any
   other. The one path allowed to 404 is the dev-server probe on a server that
   is not the dev server — never the case here, but kept explicit. */
const EXPECTED_404 = /^\/__assets\.json$/;

/* A request the BROWSER cancelled — a navigation away while images were still
   loading, an <img> whose src was replaced — fails with ERR_ABORTED. That is
   the page moving on, not the server refusing. Everything else (REFUSED, RESET,
   EMPTY_RESPONSE, TIMED_OUT …) is a request that should have been answered. */
const CANCELLED = /^net::ERR_ABORTED$/;

/**
 * @param target a Browser or, better, a BrowserContext — check-clicks.mjs gives
 *   every flow its own context, so localStorage, a service worker, Cache
 *   Storage and the HTTP cache cannot leak from one flow into the next.
 */
export async function newPage(target, { width = 1440, height = 1300 } = {}) {
  const page = await target.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  page.__errors = [];

  /* NATIVE DIALOGS ARE DISMISSED, and the flows that want a yes say so in the
     page with `window.confirm = () => true`.

     The deck builder asks two real questions — "restore unsaved changes?" and
     "save, discard or keep editing?" — and an unanswered `confirm()` does not
     fail a check, it HANGS it: the page stops, `page.evaluate` waits, and the
     run dies on a protocol timeout that says nothing about what asked. Dismiss
     is the right default because it is the conservative answer to both: no,
     do not restore; no, do not leave. `page.__dialogs` records what was asked,
     so a flow can assert that the question was put. */
  page.__dialogs = [];
  page.on("dialog", async (d) => {
    page.__dialogs.push({ type: d.type(), message: d.message() });
    try {
      await d.dismiss();
    } catch {
      /* Already handled, or the page went away underneath it. */
    }
  });

  // A thrown exception is always ours.
  page.on("pageerror", (e) => page.__errors.push(`pageerror: ${e.message}`));

  /* ONE REQUEST HANDLER PER PAGE, with a list of routes flows can add to
     (`stubRate` is one). Puppeteer allows exactly one answer per intercepted
     request, so two independent handlers would fight over the same request;
     a route list cannot.

     GOOGLE FONTS ARE ABORTED ON EVERY PAGE. Not this repo, not worth the wall
     clock — and in a fresh browser context some faces never leave "loading"
     at all, which left `document.fonts.ready` pending forever and hung the
     first version of the per-flow-context runner. Nothing here asserts a
     glyph; every layout check is on boxes the fallback font draws the same. */
  page.__routes = [];
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const url = req.url();
    for (const route of page.__routes) {
      if (route.match(url, req)) return route.handle(req);
    }
    if (url.includes("fonts.googleapis.com") || url.includes("fonts.gstatic.com")) {
      return req.abort();
    }
    return req.continue();
  });

  /* IN-FLIGHT REQUESTS, for `quiet()`. Counted from the request to its
     RESPONSE (or failure), not to `requestfinished`: js/dev.js reads only
     `res.ok` from /__assets.json and never its body, so that request never
     "finishes" as far as the protocol is concerned, and puppeteer's own
     waitForNetworkIdle waits on it forever. */
  page.__inflight = new Map();
  page.__lastNet = Date.now();
  const settleReq = (req) => { page.__inflight.delete(req); page.__lastNet = Date.now(); };
  page.on("request", (req) => {
    /* Two same-origin requests never report a response under interception:
       the unread /__assets.json above, and the favicon, which the browser
       fetches outside the page. Neither is anything a page waits on. */
    const p = new URL(req.url()).pathname;
    if (p === "/__assets.json" || p === "/assets/brand/icon.svg") return;
    page.__inflight.set(req, Date.now());
    page.__lastNet = Date.now();
  });
  page.on("response", (res) => settleReq(res.request()));
  page.on("requestfailed", settleReq);
  page.on("requestfinished", settleReq);

  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const text = m.text();
    const src = m.location()?.url ?? "";
    if (/Failed to load resource/i.test(text) && src) {
      /* Ours: `requestfailed` / `response` below name it (and apply the
         expected-probe list). Theirs: not this repo. Either way not twice. */
      return;
    }
    if (THIRD_PARTY_NOISE.test(text) && !OURS(src)) return;
    page.__errors.push(`console error: ${text}${src ? ` (${src})` : ""}`);
  });

  // Same-origin 404s, named. These are ours and they are worth failing on.
  page.on("response", (res) => {
    if (res.status() < 400 || !OURS(res.url())) return;
    const p = new URL(res.url()).pathname;
    if (EXPECTED_404.test(p)) return;
    page.__errors.push(`HTTP ${res.status()} ${p}`);
  });

  /* And same-origin requests that got NO response. This listener is the one
     that would have named the whole intermittent-failure saga in one line:
     `request failed: net::ERR_CONNECTION_REFUSED /js/decks.js`. */
  page.on("requestfailed", (req) => {
    if (!OURS(req.url())) return;
    const p = new URL(req.url()).pathname;
    if (EXPECTED_404.test(p)) return;
    const why = req.failure()?.errorText ?? "unknown";
    if (CANCELLED.test(why)) return;
    page.__errors.push(`request failed: ${why} ${p}`);
  });

  return page;
}

/**
 * Wait until it is the human's turn to do something.
 *
 * NOT "wait for the End turn button". A turn begins in the DRAW phase, and
 * `myTurn()` in js/battle-page.js requires `phase === "main"` — so End turn
 * does not exist until you have drawn. Waiting for it before drawing is a
 * deadlock, which is exactly what two of these flows did on their first
 * version: the turn had come back and the script sat waiting for a control
 * that only appears after the move it was refusing to make.
 */
/* 30s, because the AI's turn is not one action. Each of its moves waits
   AI_DELAY (750ms) and then plays a hit animation of 900–1250ms before the
   next, so a turn where it plays two cards and attacks three times is well
   over fifteen seconds of legitimate work. `busy` itself is cleared by a plain
   setTimeout in js/battle-page.js, so the page never actually wedges — the
   earlier 16s budget was simply too mean, and it showed up as "turn never came
   back" on the busiest turns of a long game. */
export function waitForMyTurn(page, timeout = 30000) {
  return until(
    page,
    () => {
      /* The OVER sheet is the one with a New game button. Matching any sheet
         heading catches the play sheet and the graveyard too, and then a turn
         that is merely mid-decision reads as a finished game. */
      if (document.querySelector('#dg-sheet [data-act="new"]')) return "over";
      if (document.querySelector('[data-act="discard-confirm"], [data-act="discard-cancel"]')) return "discard";
      if (document.querySelector("#dg-piles-0 .dg-pile--deck.is-draw")) return "draw";
      if (document.querySelector('[data-act="end"]')) return "main";
      /* MID-SELECTION. While a card is selected or a target is being chosen,
         the lane swaps End turn out for Cancel — so a caller waiting on End
         turn waits forever on a turn that is very much its own. It is a
         distinct state, not a stuck one, and the caller cancels out of it. */
      if (document.querySelector('[data-act="cancel"]')) return "selecting";
      return null;
    },
    { timeout }
  );
}

/**
 * THE SAME DUEL EVERY RUN. Installed before any page script runs.
 *
 * js/battle-page.js seeds each deal from `Math.random()`, and from that seed
 * the engine and the AI are deterministic — no Math.random and no clock in the
 * decision path (CLAUDE.md, "The AI reads only what its player can see"). So
 * replacing Math.random with a seeded generator pins the whole game: every
 * deal, every AI move, every "took N turns". A battle flow that fails can be
 * re-run and fail the same way, and a flow that needs a particular board state
 * (battle-turn's empty rival board) can pick a seed that reaches it rather
 * than hoping.
 *
 * `hurry` also takes out AI_DELAY (750ms in js/battle-page.js — only that
 * exact delay is touched), for the flows that play many turns and assert
 * nothing about pacing. If AI_DELAY changes the flow gets slower, not wrong.
 */
export async function seedAndHurry(page, seed, { hurry = true } = {}) {
  await page.evaluateOnNewDocument(
    (seed, hurry) => {
      let x = seed >>> 0;
      Math.random = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 2 ** 32);
      /* The deal seed comes from crypto.getRandomValues now (256 bits,
         js/battle-engine.js newSeed), so a seeded flow pins that too — from
         its own stream, so the deal and every Math.random use stay apart. */
      let y = (seed ^ 0x6a09e667) >>> 0;
      crypto.getRandomValues = (arr) => {
        const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
        for (let i = 0; i < bytes.length; i++) {
          y = (Math.imul(y, 1664525) + 1013904223) >>> 0;
          bytes[i] = y >>> 24;
        }
        return arr;
      };
      if (!hurry) return;
      const st = window.setTimeout;
      window.setTimeout = function (f, ms, ...a) {
        return st.call(this, f, ms === 750 ? 0 : ms, ...a);
      };
    },
    seed,
    hurry
  );
}

/**
 * The KAS rate comes from CoinGecko. A check that needs the internet is a
 * check that goes red for reasons nobody on this repo can fix, so the rate is
 * served locally — which also makes every quote figure deterministic. This
 * tests OUR pricing code, which is the part that can break.
 */
export async function stubRate(page, usdPerKas = 0.04) {
  page.__routes.push({
    match: (url) => url.includes("api.coingecko.com"),
    handle: (req) =>
      req.respond({
        status: 200,
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify({ kaspa: { usd: usdPerKas } }),
      }),
  });
}

/**
 * Wait until the page has had no request in flight for `idle` ms.
 * See `page.__inflight` in newPage for why this is not waitForNetworkIdle.
 */
export async function quiet(page, { idle = 200, timeout = 10000 } = {}) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    /* A request in flight for over 3s is long-lived (a stream, a probe
       nobody reads) rather than something the page is waiting on to build. */
    const now = Date.now();
    const live = [...page.__inflight.values()].filter((t) => now - t < 3000).length;
    if (live === 0 && now - page.__lastNet >= idle) return true;
    await wait(40);
  }
  return false;
}

/**
 * Load a page, PROVE IT BOOTED, and let its async modules build.
 *
 * PROOF, NOT A SLEEP. This used to be `goto` then a flat 2.2–3.6s wait, which
 * was both slow (≈240s of the gate's wall clock was these sleeps) and blind: a
 * page whose module graph failed to load sat there empty for the whole wait
 * and the flow then read 0 / undefined, logged nothing and failed with a
 * message about something else entirely (HANDOFF §27).
 *
 * The sentinel is the nav. js/chrome.js injects it, and it is called by each
 * page's ENTRY module (`mountChrome("deck")` in js/deck.js, …), so a nav on the
 * page means that page's whole static import graph loaded and ran. Every page
 * a flow opens carries one. If it never appears, this throws — "page did not
 * boot" plus whatever the page's own error listeners saw — and the flow fails
 * on the real reason.
 *
 * Then the network goes quiet (the data fetches and dynamic imports a page
 * does after boot), which is what the old sleep was standing in for. `ready`
 * is a page predicate for anything a flow knows it needs beyond that, polled
 * rather than slept on; `settle` is still accepted as an explicit floor but
 * no flow should need one.
 */
export async function open(page, path, { settle = 0, ready = null, timeout = 20000 } = {}) {
  await page.goto(`${BASE}/${path}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  const booted = await until(page, () => !!document.querySelector(".nav__link"), { timeout, step: 40 });
  if (!booted) {
    const seen = (page.__errors ?? []).slice(-4).join(" | ");
    throw new Error(`page did not boot: ${path}${seen ? ` — ${seen}` : ""}`);
  }
  /* Capped: fonts are aborted (see newPage), so this is normally instant, and
     a font that never settles must not be able to hang a flow again. */
  await page.evaluate(() =>
    Promise.race([document.fonts.ready.catch(() => {}), new Promise((r) => setTimeout(r, 2000))]).then(() => {})
  );
  await quiet(page);
  if (ready) {
    const ok = await until(page, ready, { timeout, step: 50 });
    if (!ok) throw new Error(`page booted but never became ready: ${path}`);
  }
  if (settle) await wait(settle);
}

/**
 * Clear the stub wallet and ledger between flows. They live in localStorage,
 * so without this a flow inherits whatever the last one bought.
 *
 * This also clears the 18+ answer, so a flow that wants to reach the shop or
 * trading has to call `acceptAgeGate` — see below.
 */
export async function resetState(page) {
  await page.goto(`${BASE}/404.html`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.evaluate(() => {
    try { localStorage.clear(); sessionStorage.clear(); } catch {}
  });
}

/**
 * Answer the 18+ gate, for the flows that are about what is BEHIND it.
 *
 * shop.html and trade.html mount js/agegate.js before they build anything, so
 * without this every shop and trade flow would be testing the gate instead of the
 * shop. `scripts/clicks/shop-agegate.mjs` is the flow that tests the gate itself,
 * and it does not call this.
 *
 * EXPLICIT IN EACH FLOW, not folded into `resetState`. A flow that reaches a paid
 * surface should say on its own face that it got past a gate to do it; hiding
 * that in the reset would mean a future flow silently bypassing a check nobody
 * remembered was there.
 *
 * The key comes from js/agegate.js rather than being retyped — nothing in that
 * module touches the DOM or storage at import time, so node can read it.
 */
export async function acceptAgeGate(page) {
  const { AGE_STORAGE_KEY } = await import(
    pathToFileURL(path.resolve("js/agegate.js")).href
  );
  await page.goto(`${BASE}/404.html`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.evaluate((key) => {
    try { localStorage.setItem(key, "over"); } catch {}
  }, AGE_STORAGE_KEY);
}

/**
 * Click something until it has an effect, or give up.
 *
 * THIS EXISTS BECAUSE CLICKS ON THIS SITE CAN BE SWALLOWED ON PURPOSE. The
 * pack opening ignores a stage click while `busy` (mid-animation), and
 * js/battle-page.js's `act()` returns early on the same flag. That is correct
 * — a card dealt in the middle of the last card's flight would be a mess — but
 * it means a script that clicks once and then waits can wait forever for
 * something its click never asked for.
 *
 * A player re-taps. So does this. `done` is evaluated in the page and its
 * truthy value is returned.
 */
export async function clickUntil(page, selector, done, { tries = 16, gap = 450, arg, poll = 60 } = {}) {
  /* `gap` is how long to leave between RE-CLICKS; `done` is checked every
     `poll` ms inside it, so an effect that lands in 150ms is seen in 150ms and
     not at the end of the gap. */
  for (let i = 0; i < tries; i++) {
    await page.evaluate((s) => document.querySelector(s)?.click(), selector);
    const end = Date.now() + gap;
    for (;;) {
      await wait(Math.min(poll, gap));
      let now = null;
      try { now = await page.evaluate(done, arg); } catch { /* navigating */ }
      if (now) return now;
      if (Date.now() >= end) break;
    }
  }
  return null;
}

/**
 * Poll a page predicate until it is truthy, or give up.
 *
 * A NAVIGATION MID-POLL IS NOT A FAILURE. `page.evaluate` throws "Execution
 * context was destroyed" when the page navigates under it, and some of the things
 * worth polling for are on the far side of a navigation — the 18+ gate reloads
 * when it is cleared, so "wait for the shop to appear" spans one. A poll loop that
 * treats that as fatal cannot express "wait for this to be true after whatever the
 * page decides to do", which is exactly what these checks are for.
 *
 * So an evaluate that throws is a tick that did not answer, and the loop carries
 * on until the timeout. A REAL page error still fails the flow: `newPage` records
 * `pageerror` and console errors independently, and check-clicks.mjs turns any of
 * them into a failed assertion whatever the flow concluded.
 */
export async function until(page, fn, { timeout = 8000, step = 150, arg } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    let v = null;
    try {
      v = await page.evaluate(fn, arg);
    } catch {
      /* Navigating, or the frame went away. Try again on the next tick. */
    }
    if (v) return v;
    if (Date.now() > end) return null;
    await wait(step);
  }
}

/**
 * Wait for a cutscene beat to finish appearing, and read it.
 *
 * THE LINE IS STILL BEING TYPED WHEN THE SCENE APPEARS. A player sees a
 * typewriter; a script that reads the box the instant it exists reads "Novemb"
 * and asserts against half a sentence. `.dg-cut__more` — the "Tap to continue"
 * hint — is unhidden only once the reveal finishes, so that is the page's own
 * signal that the beat has landed, and waiting on it beats sleeping for as long
 * as the longest line in the campaign.
 *
 * A CHOICE BEAT TYPES NOTHING: the player's own line is a button, not speech,
 * so it is settled as soon as the button is there. Everything else needs text
 * in the box as well as the hint — an empty box with the hint showing means the
 * scene has not started, not that it has finished.
 *
 * @returns the beat, or null if none settled in time
 */
export function cutBeat(page, { timeout = 12000 } = {}) {
  return until(
    page,
    () => {
      const cut = document.querySelector(".dg-cut");
      if (!cut) return null;
      const choice = cut.querySelector(".dg-cut__choice:not([hidden])");
      const more = cut.querySelector(".dg-cut__more");
      const text = cut.querySelector(".dg-cut__text")?.textContent.trim() ?? "";
      if (!(choice ? true : more && !more.hidden && text.length > 0)) return null;
      return {
        who: cut.querySelector(".dg-cut__who")?.textContent.trim() ?? "",
        text,
        choice: choice?.textContent.trim() ?? null,
        hasSkip: !!cut.querySelector(".dg-cut__skip"),
        hasPortrait: !!cut.querySelector(".dg-cut__face"),
        caption: cut.classList.contains("is-caption"),
      };
    },
    { timeout }
  );
}

/** Read a cutscene to its end, answering any choice beats on the way. */
export async function readScene(page, { max = 30 } = {}) {
  for (let i = 0; i < max; i++) {
    if (!(await page.evaluate(() => !!document.querySelector(".dg-cut")))) return true;
    await cutBeat(page, { timeout: 6000 });
    await page.evaluate(() => {
      const c = document.querySelector(".dg-cut__choice:not([hidden])");
      (c ?? document.querySelector(".dg-cut"))?.click();
    });
    await wait(220);
  }
  return !(await page.evaluate(() => !!document.querySelector(".dg-cut")));
}

/* ---------------------------------------------------------- the reporting */

/** One flow's result. `expect` records, it does not throw — a flow should say
 *  everything it found wrong in one run, not stop at the first. */
export function report(name) {
  const fails = [];
  const notes = [];
  return {
    name,
    fails,
    notes,
    /** @param {boolean} ok @param {string} what @param {string} [detail] */
    expect(ok, what, detail = "") {
      if (!ok) fails.push(detail ? `${what} — ${detail}` : what);
      return ok;
    },
    note(s) { notes.push(s); },
    /** Equality with both values in the message, because "expected true" tells
     *  the next person nothing about what actually happened. */
    eq(got, want, what) {
      return this.expect(
        got === want, what, `expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`
      );
    },
  };
}
