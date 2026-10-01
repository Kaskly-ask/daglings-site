/**
 * DAGLINGS — service worker.
 *
 * Three caching rules, and which one a request gets is decided by what it IS,
 * not by where it came from:
 *
 *   CHAIN READS      network first, cache only as a last resort.
 *                    A holding that is one swap out of date is worse than no
 *                    answer at all — the whole claim of this site is that the
 *                    wallet tells the truth about what you own. Anything that
 *                    reads ownership must go to the network first, every time.
 *
 *   NAVIGATIONS      network first, falling back to the cached shell.
 *                    Keeps a deploy from being invisible to anyone who has
 *                    already installed, while still opening offline.
 *
 *   EVERYTHING ELSE  cache first.
 *                    Card art, css, js, icons. Art URLs carry a `?v=` content
 *                    hash from assets/daglings/manifest.json, so a changed
 *                    file is a changed URL and a cache hit can never be stale
 *                    art — which is exactly what makes cache-first safe here.
 *
 * TODO(chain): CHAIN_PATHS is speculative. js/wallet.js is a stub that reads
 * localStorage, so today NOTHING on this site fetches ownership over the
 * network and the network-first branch never fires for a real holding. The
 * rule is written now so that the seam is already correct when the wallet
 * goes real — add the API's prefix to CHAIN_PATHS and nothing else changes.
 */

/* Bump on any deploy that changes a shell file. css/js are cache-first and
   carry no content hash (only art does), so an installed reader keeps serving
   the old chrome.js until the cache name changes underneath them. */
const VERSION = "v62-music";
const SHELL = `daglings-shell-${VERSION}`;
const RUNTIME = `daglings-runtime-${VERSION}`;

/**
 * The app shell. Kept in step with the repo by scripts/check-sw.mjs, which
 * fails if a page, stylesheet or module exists that is not listed here —
 * a precache list that silently drifts is how a PWA ends up serving half an
 * app offline.
 */
const SHELL_FILES = [
  "./",
  "./index.html",
  "./daglabs.html",
  "./deck.html",
  "./battle.html",
  "./shop.html",
  "./trade.html",
  "./roster.html",
  "./rules.html",
  "./lore.html",
  /* Story Mode is a view of battle.html; this is the route that redirects to
     it, kept in the shell so the redirect works offline too. */
  "./story.html",
  // Precached so the offline app has an error page of its own rather than
  // falling through to the cached home page for a path it cannot serve.
  "./404.html",
  "./manifest.webmanifest",

  "./css/card.css",
  "./css/site.css",
  "./css/home.css",
  "./css/daglabs.css",
  "./css/deck.css",
  "./css/trade.css",
  "./css/battle.css",
  "./css/open.css",
  "./css/pack.css",
  "./css/rules.css",
  "./css/shop.css",
  "./css/lore.css",
  "./css/story.css",

  "./js/agegate.js",
  "./js/ai-bank.js",
  "./js/ai-search.js",
  "./js/ai-view.js",
  "./js/battle-ai.js",
  "./js/battle-engine.js",
  "./js/battle-page.js",
  "./js/battle-pool.js",
  "./js/burn.js",
  "./js/campaign.js",
  "./js/campaign-triggers.js",
  "./js/card-sort.js",
  "./js/card-viewer.js",
  "./js/card-back.js",
  "./js/card-showcase.js",
  "./js/card.js",
  "./js/chrome.js",
  "./js/cutscene.js",
  "./js/dag-flow.js",
  "./js/daglabs.js",
  "./js/data.js",
  "./js/deck-build.js",
  "./js/deck.js",
  "./js/deck-lists-pane.js",
  "./js/deck-stack.js",
  "./js/decklists.js",
  "./js/decks.js",
  /* Dev only and dead in production — every caller gates it on
     /__assets.json, which only tools/serve.py answers. Listed because
     scripts/check-sw.mjs requires every module to be, and precaching a few
     hundred bytes that are never imported costs nothing. */
  "./js/dev.js",
  "./js/dev-deck.js",
  "./js/discovery.js",
  "./js/dom.js",
  "./js/home.js",
  "./js/journal.js",
  "./js/lcg.js",
  "./js/journal-panel.js",
  "./js/kaspa-mark.js",
  "./js/loaner.js",
  "./js/lore.js",
  "./js/match-log.js",
  "./js/mint.js",
  "./js/notes.js",
  "./js/odds.js",
  "./js/open.js",
  "./js/pack.js",
  "./js/pack-tear.js",
  "./js/paginate.js",
  "./js/pricing.js",
  "./js/pwa.js",
  "./js/responsible.js",
  "./js/responsible-panel.js",
  "./js/roll.js",
  "./js/share.js",
  "./js/rules-diagrams.js",
  "./js/rules.js",
  "./js/shop-page.js",
  "./js/scene-cues.js",
  "./js/sound.js",
  "./js/music.js",
  "./js/store.js",
  "./js/story.js",
  "./js/stub-ledger.js",
  "./js/tilt.js",
  "./js/titles.js",
  "./js/toc.js",
  "./js/trade-page.js",
  "./js/trade.js",
  "./js/types.js",
  "./js/wallet.js",

  "./data/daglings.json",
  /* The prices. Precached so the shop can still say what things cost in
     dollars offline; the KAS figure beside them cannot be had without the
     network and the page says so rather than guessing. */
  "./data/pricing.json",
  /* The addresses. Precached for the same reason and with the same limit: the
     burn ADDRESS is known offline, its BALANCE is a chain read and is simply
     unknown — the counter shows a dash rather than a remembered number. */
  "./data/chain.json",
  "./assets/daglings/manifest.json",
  /* The card-back list. Precached because js/data.js fetches it on every page
     that renders a card, and because the install step below reads it to find
     the backs themselves. */
  "./data/cardbacks.json",
  /* The lore page is entirely data-driven — lore.html carries no copy at all —
     so without this it is an empty shell offline. */
  "./data/lore.json",
  /* The campaign: the ladder, every line of dialogue and the duelists' decks.
     Precached for the same reason as lore.json — the story view is entirely
     data-driven and without this it is an empty page offline. */
  "./data/campaign.json",
  /* The scene manifest: which creature cutouts, poses, expressions and stills
     exist. Shell, not art — it is a few KB, js/cutscene.js reads it before a
     scene's first beat, and every URL in it carries a `?v=` content hash, so
     the images themselves are left to the runtime cache like card art. */
  "./data/scene.json",
  /* The published decklists. Precached because the Community decks tab is a
     lowered barrier to the builder, and a lowered barrier that needs the network
     is not lowered for somebody on a train. */
  "./data/decklists.json",
  "./assets/brand/icon-192.png",
  "./assets/brand/icon-512.png",
  "./assets/brand/icon-maskable-512.png",
  "./assets/brand/apple-touch-icon.png",
  "./assets/brand/favicon-32.png",
  // The Kaspa mark is nav AND footer chrome on every page, so it is shell, not
  // art — and being nav chrome it is now above the fold, not lazy.
  "./assets/brand/Kaspa-logo.svg",
  /* The pictured deck. Shell rather than art: it is furniture on the battle
     board and in the shop, not a creature, and at 41KB it costs the precache
     almost nothing. Only the WebP — every browser that ships a service worker
     ships WebP, so the PNG fallback can never run for an installed reader and
     precaching both would double the cost for a path that cannot be taken.
     The PNG is still served normally to anyone who does need it. */
  "./assets/brand/deck-stack.webp",
];

/** Anything that reads ownership. See the TODO above. */
const CHAIN_PATHS = ["/api/", "/__assets.json"];
const isChainRead = (url) => CHAIN_PATHS.some((p) => url.pathname.includes(p));

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL);
      /* One at a time, and failures are swallowed. `cache.addAll` is
         all-or-nothing: a single 404 — a page that was deleted, a dev-only
         file that is not deployed — throws away the entire precache and the
         install fails silently. A shell that is missing one file is much
         better than no shell. */
      await Promise.all(
        SHELL_FILES.map(async (file) => {
          try {
            await cache.add(new Request(file, { cache: "reload" }));
          } catch {
            /* Not fatal. It will be fetched and cached on first use. */
          }
        })
      );

      /* THE CARD BACKS ARE READ, NOT LISTED. There are three today and there
         may be more tomorrow; scripts/cut-cardbacks.mjs writes the list from
         whatever `assets/brand/cardback-*.png` files exist, so naming them
         here would be the one place the count got written down and the one
         place it would silently drift. Fetch the same list the site does.

         The WebP only, for the same reason as the deck stack: every browser
         that ships a service worker ships WebP, so the PNG fallback cannot be
         taken by an installed reader. Wrapped whole — a missing or malformed
         list costs the backs their precache and nothing else. */
      try {
        const res = await fetch(new Request("./data/cardbacks.json", { cache: "reload" }));
        const list = await res.json();
        await Promise.all(
          (list.variants ?? []).map(async (v) => {
            if (!v?.webp) return;
            try {
              await cache.add(new Request(v.webp, { cache: "reload" }));
            } catch {
              /* Same bargain as above: fetched on first use instead. */
            }
          })
        );
      } catch {
        /* No list, no precached backs. The site still renders them. */
      }

      /* THE DUELISTS' FACES, READ FROM THE CAMPAIGN rather than listed here,
         for the same reason as the card backs: the ladder's length is a
         property of data/campaign.json and writing it down twice is writing
         down one of them wrong eventually.

         THE LADDER SIZE ONLY (360w, about 450KB for ten). The 720w cutscene
         portraits are another 1.4MB and are left to the runtime cache, which
         is exactly how the site already treats card art — the thing this
         gallery is made of. Precaching them would make Story Mode cost more to
         install than every creature on the roster does.

         Spelled out rather than derived from the png path, so a change to how
         cut-portraits.mjs names its output shows up as a miss here and not as
         a silently unversioned URL. */
      try {
        const res = await fetch(new Request("./data/campaign.json", { cache: "reload" }));
        const campaign = await res.json();
        await Promise.all(
          (campaign.duelists ?? []).map(async (d) => {
            if (!d?.portrait?.w360) return;
            try {
              await cache.add(new Request(`./${d.portrait.w360}`, { cache: "reload" }));
            } catch {
              /* Fetched on first use instead. */
            }
          })
        );
      } catch {
        /* No campaign, no precached faces. The ladder still loads online. */
      }
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([SHELL, RUNTIME]);
      const names = await caches.keys();
      await Promise.all(names.map((n) => (keep.has(n) ? null : caches.delete(n))));
      /* Claim, but do NOT skipWaiting. Claiming means the first visit after
         install is controlled without a reload; skipping the wait would swap
         the worker under a page that is already running the old one, which is
         how you get a half-updated app mid-session. An updated worker takes
         over when the last tab closes. */
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Someone else's origin is not ours to cache — fonts, and anything a future
  // embed pulls in. Let the browser handle it.
  if (url.origin !== self.location.origin) return;
  /* MUSIC IS NOT OURS TO CACHE. js/music.js fetches each track whole and plays
     it from a blob, so nothing here would be a ranged request — but a media
     element anywhere else asks for byte RANGES, and cacheFirst would answer a
     whole 200 (the Cache API refuses to store a 206 at all). Music and any
     ranged request go straight to the network; music is not available offline. */
  if (url.pathname.startsWith("/assets/music/") || request.headers.has("range")) return;

  if (isChainRead(url)) {
    event.respondWith(networkFirst(request, RUNTIME));
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(navigationFirst(request));
    return;
  }
  event.respondWith(cacheFirst(request));
});

async function networkFirst(request, cacheName) {
  try {
    const fresh = await fetch(request);
    const cache = await caches.open(cacheName);
    cache.put(request, fresh.clone());
    return fresh;
  } catch {
    const hit = await caches.match(request);
    if (hit) return hit;
    // Say so, rather than handing back something that looks like an answer.
    return new Response(JSON.stringify({ error: "offline" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }
}

async function navigationFirst(request) {
  try {
    const fresh = await fetch(request);
    const cache = await caches.open(SHELL);
    cache.put(request, fresh.clone());
    return fresh;
  } catch {
    return (
      (await caches.match(request)) ??
      (await caches.match("./index.html")) ??
      Response.error()
    );
  }
}

async function cacheFirst(request) {
  const hit = await caches.match(request);
  if (hit) return hit;
  try {
    const fresh = await fetch(request);
    /* Only real, complete responses. An opaque or error response cached here
       would be served back as the permanent answer for that URL. */
    if (fresh.ok && fresh.type === "basic") {
      const cache = await caches.open(RUNTIME);
      cache.put(request, fresh.clone());
    }
    return fresh;
  } catch {
    return Response.error();
  }
}
