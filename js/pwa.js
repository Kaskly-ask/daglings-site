/**
 * DAGLINGS — install.
 *
 * Registers the service worker and offers the app, once, quietly.
 *
 * THE PROMPT IS DELIBERATELY RELUCTANT. It does not appear on a first visit:
 * asking someone to install an app they have looked at for four seconds is
 * how the banner gets dismissed reflexively and never considered again. It
 * waits for a SECOND visit — a second browsing session, not a second page
 * view, or clicking through the nav would "earn" it in ten seconds.
 *
 * Dismiss means dismissed. One flag in localStorage, no expiry, no second
 * ask. If storage is unavailable the prompt simply never qualifies, which is
 * the right way round: a browser that cannot remember a refusal must not be
 * allowed to keep asking.
 *
 * iOS Safari does not fire `beforeinstallprompt` and has no programmatic
 * install, so there it shows the one thing that does work: where the button
 * is. That hint is under the same visit count and the same dismissal.
 *
 * THE WORKER DOES NOT REGISTER ON THE DEV SERVER. See the boot block at the
 * bottom — `?sw=1` forces it back on, which is how check-pwa still tests it.
 */

import { isDevServer } from "./chrome.js";

const VISITS_KEY = "daglings.visits.v1";
const SESSION_KEY = "daglings.session.v1";
const DISMISS_KEY = "daglings.install-dismissed.v1";
const MIN_VISITS = 2;

/* Storage throws in private windows and where site data is blocked. Every
   read fails closed (no prompt) and every write is allowed to do nothing. */
const read = (k, fallback = null) => {
  try {
    return localStorage.getItem(k) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* The prompt will not qualify. That is the safe direction. */
  }
};

/** A visit is a SESSION, counted once however many pages it covers. */
function countVisit() {
  try {
    if (sessionStorage.getItem(SESSION_KEY)) return Number(read(VISITS_KEY, "0"));
    sessionStorage.setItem(SESSION_KEY, "1");
  } catch {
    return 0; // no sessionStorage: never counts up, never prompts
  }
  const n = Number(read(VISITS_KEY, "0")) + 1;
  write(VISITS_KEY, String(n));
  return n;
}

const dismissed = () => read(DISMISS_KEY) === "1";
const installed = () =>
  matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

/* iOS Safari specifically: iPhone/iPad, and not a Chrome or Firefox shell on
   iOS (those cannot Add to Home Screen from the share sheet either, but they
   are not where the instruction applies). */
function isIosSafari() {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); // iPadOS
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}

/**
 * @param {{label: string, body: string, action: null | (() => void)}} opts
 */
function showBar({ label, body, action }) {
  const bar = el("div", "installbar");
  bar.setAttribute("role", "dialog");
  bar.setAttribute("aria-label", "Install Daglings");

  const icon = el("img", "installbar__icon");
  icon.src = "assets/brand/icon-192.png";
  icon.alt = "";
  icon.width = 36;
  icon.height = 36;

  const copy = el("div", "installbar__copy");
  copy.append(el("b", null, label), el("span", null, body));

  const actions = el("div", "installbar__actions");
  if (action) {
    const go = el("button", "btn btn--primary cut installbar__go", "Install");
    go.type = "button";
    go.addEventListener("click", action);
    actions.append(go);
  }

  const no = el("button", "installbar__close", "Dismiss");
  no.type = "button";
  no.setAttribute("aria-label", "Dismiss, and do not ask again");
  no.addEventListener("click", () => {
    write(DISMISS_KEY, "1");
    bar.remove();
  });
  actions.append(no);

  bar.append(icon, copy, actions);
  document.body.append(bar);
  // One frame later, so the transition has a start state to come from.
  requestAnimationFrame(() => bar.classList.add("is-in"));
  return bar;
}

/* ------------------------------------------------------------------ boot */

/* NOT ON THE DEV SERVER, and this is a correctness rule rather than a tidiness
   one.

   `sw.js` is CACHE-FIRST for css and js and deliberately does NOT call
   `skipWaiting()` — an updated worker waits until every tab closes. On
   localhost that combination means the page is served a stylesheet from a
   previous session's cache and keeps being served it through reloads, hard
   reloads included, because the old worker still controls the page.

   That defeats the entire purpose of `tools/serve.py`, which exists to send
   `no-store` precisely so a dev never sees a stale asset. And it is invisible:
   the file on disk, the server's response and the rendered page all disagree,
   with nothing anywhere to say why. It cost a full round of "I changed the CSS
   and the page did not change" — the file was right, the server was right, and
   the browser was serving v7 out of a cache.

   The gate is the same `/__assets.json` probe every other dev affordance uses,
   so it cannot reach production: only the dev server answers that path.

   `?sw=1` forces registration anyway. That is how `npm run check:pwa` still
   exercises the real worker (see package.json) — the check has to run against
   a server, and the only one it has is the dev one. */
const forceWorker = new URLSearchParams(location.search).has("sw");

async function bootWorker() {
  if (!("serviceWorker" in navigator)) return;

  if (!forceWorker && (await isDevServer())) {
    /* SELF-HEALING, because this gate arrives after the damage. Anyone who
       loaded localhost before it existed still has a worker registered and a
       `daglings-shell-*` cache, and it will go on serving them stale css until
       they find Application > Service Workers themselves. Tear both down.

       The CURRENT page stays controlled by the old worker — unregistering does
       not evict a live controller — so the clean render is one reload away,
       not zero. That is still the difference between a reload and a scavenger
       hunt. */
    const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
    await Promise.all(regs.map((r) => r.unregister().catch(() => {})));
    if (window.caches) {
      const keys = await caches.keys().catch(() => []);
      await Promise.all(
        keys.filter((k) => k.startsWith("daglings-")).map((k) => caches.delete(k).catch(() => {}))
      );
    }
    if (regs.length) {
      console.info("[daglings] dev server: service worker unregistered and caches cleared. Reload once for a clean render.");
    }
    return;
  }

  navigator.serviceWorker.register("sw.js").catch(() => {
    /* Unsupported, blocked, or served over plain http from a non-localhost
       origin. The site works exactly as before without it. */
  });
}

// After load: registration competes with the page's own modules and art for
// bandwidth, and the page is the thing the reader is waiting for.
addEventListener("load", () => {
  bootWorker();
});

const visits = countVisit();
const eligible = visits >= MIN_VISITS && !dismissed() && !installed();

/* Chromium fires this instead of showing its own banner once we call
   preventDefault. The event is the only way back in, so it is kept. */
let deferred = null;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e;
  if (!eligible) return;
  const bar = showBar({
    label: "Install Daglings",
    body: "Add it to your home screen. Works offline.",
    action: async () => {
      bar.remove();
      deferred.prompt();
      await deferred.userChoice;
      deferred = null;
    },
  });
});

/* iOS gets told where the button is, because there is no button to press. */
if (eligible && isIosSafari()) {
  addEventListener("load", () => {
    showBar({
      label: "Install Daglings",
      body: "Tap Share, then Add to Home Screen.",
      action: null,
    });
  });
}

// Installed from our prompt or the browser's own menu — either way, done.
addEventListener("appinstalled", () => {
  write(DISMISS_KEY, "1");
  document.querySelector(".installbar")?.remove();
});
