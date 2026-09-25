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
/* DAGLINGS_PORT lets a second checkout (a git worktree) run the suite against
   its own server instead of silently testing whichever tree owns 8731. */
export const PORT = Number(process.env.DAGLINGS_PORT) || 8731;
export const BASE = `http://${HOST}:${PORT}`;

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
 * Use the dev server that is already running, or start one and own it.
 * `npm test` has to work from a clean shell, so this cannot assume a server —
 * but it must not kill one somebody is using either.
 */
export async function ensureServer() {
  if (await portAnswers(PORT)) return { started: false, stop() {} };

  const proc = spawn("python", ["tools/serve.py", String(PORT)], {
    stdio: "ignore",
    detached: false,
  });
  for (let i = 0; i < 40; i++) {
    await wait(250);
    if (await portAnswers(PORT)) {
      return { started: true, stop() { try { proc.kill(); } catch {} } };
    }
  }
  proc.kill();
  throw new Error(
    `could not start tools/serve.py on ${BASE}. Start it yourself and re-run.`
  );
}

/* --------------------------------------------------------------- the page */

/**
 * A page that remembers what went wrong. A flow that leaves an uncaught error
 * behind has not passed, whatever else it asserted.
 *
 * ONLY OUR OWN FAULTS COUNT. Google's font CDN is not this repo, and a check
 * that goes red because fonts.gstatic.com was slow teaches everyone to ignore
 * it. So third-party noise is dropped and SAME-ORIGIN failures are kept and
 * sharpened: a 404 from 127.0.0.1 is a real missing file and is reported with
 * its URL, which "Failed to load resource" on its own never tells you.
 */
const OURS = (url) => {
  try { return new URL(url).host === `${HOST}:${PORT}`; } catch { return false; }
};
const THIRD_PARTY_NOISE =
  /fonts\.gstatic\.com|fonts\.googleapis\.com|coingecko|net::ERR_FAILED|Failed to load resource/i;

/* js/sound.js looks a sample up by NAME and tries .mp3, .wav, .ogg in that
   order, so a sample that ships as .wav 404s on .mp3 first — by design, and
   documented in CLAUDE.md under Sound. Three of the reveal sounds are WAVs, so
   opening a pack always probes three misses. Those are not broken links and
   failing on them would only teach everyone to ignore this suite. Every other
   same-origin 404 still counts. */
const EXPECTED_404 = /^\/assets\/sfx\//;

export async function newPage(browser, { width = 1440, height = 1300 } = {}) {
  const page = await browser.newPage();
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

  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const text = m.text();
    if (THIRD_PARTY_NOISE.test(text)) return;
    page.__errors.push(`console error: ${text}`);
  });

  // Same-origin 404s, named. These are ours and they are worth failing on.
  page.on("response", (res) => {
    if (res.status() < 400 || !OURS(res.url())) return;
    const p = new URL(res.url()).pathname;
    if (EXPECTED_404.test(p)) return;
    page.__errors.push(`HTTP ${res.status()} ${p}`);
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
 * The KAS rate comes from CoinGecko. A check that needs the internet is a
 * check that goes red for reasons nobody on this repo can fix, so the rate is
 * served locally — which also makes every quote figure deterministic. This
 * tests OUR pricing code, which is the part that can break.
 */
export async function stubRate(page, usdPerKas = 0.04) {
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const url = req.url();
    if (url.includes("api.coingecko.com")) {
      return req.respond({
        status: 200,
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify({ kaspa: { usd: usdPerKas } }),
      });
    }
    /* Fonts are not worth the wall-clock here. ABORTED, not answered with an
       empty body: answering a cross-origin font request without the CORS
       header the browser wants produces a console error of our own making,
       which is noise this suite then has to learn to ignore. */
    if (url.includes("fonts.googleapis.com") || url.includes("fonts.gstatic.com")) {
      return req.abort();
    }
    req.continue();
  });
}

/** Load a page and let its async modules build. */
export async function open(page, path, { settle = 2200 } = {}) {
  await page.goto(`${BASE}/${path}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.evaluate(() => document.fonts.ready.then(() => {}).catch(() => {}));
  await wait(settle);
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
 * Click by a predicate run in the page, not by coordinates. These pages are
 * long and controls sit below the fold; an in-page click dispatches a real
 * bubbling event on exactly the element meant, with no dependence on scroll.
 * Returns what the predicate returned, so a flow can assert it found the thing.
 */
export function clickIn(page, fn, ...args) {
  return page.evaluate(fn, ...args);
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
export async function clickUntil(page, selector, done, { tries = 16, gap = 450, arg } = {}) {
  for (let i = 0; i < tries; i++) {
    await page.evaluate((s) => document.querySelector(s)?.click(), selector);
    await wait(gap);
    const now = await page.evaluate(done, arg);
    if (now) return now;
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
