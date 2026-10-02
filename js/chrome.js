/**
 * DAGLINGS — shared page chrome.
 *
 * The nav and footer are injected rather than duplicated into every HTML file,
 * so there is exactly one copy to change. The site is already JS-rendered (the
 * cards are built in JS), so this adds no new constraint.
 *
 * Each page calls mountChrome("home" | "daglabs") and gets the current tab
 * highlighted.
 */

import * as music from "./music.js";
import {
  connect,
  disconnect,
  subscribe,
  truncateAddress,
} from "./wallet.js";
import { el } from "./dom.js";
/* The mark lockup moved to its own module when the booster pack started
   printing one too. It lives outside this file rather than being exported from
   it, because pack.js must not pick up the wallet import above. */
import { buildKaspaMark } from "./kaspa-mark.js";

const PAGES = [
  { id: "home", label: "Home", href: "index.html" },
  // Daglabs is the in-world catalogue — the Roster, renamed and gated on what
  // the connected wallet has mined. roster.html is kept as a redirect to it.
  { id: "daglabs", label: "Daglabs", href: "daglabs.html" },
  /* Beside Daglabs on purpose. The lore page's catalogue is the roster read as
     a story — its entries key off the same collection numbers — so the two
     belong next to each other rather than the lore sitting at the far end
     beside Rules. */
  { id: "lore", label: "Lore", href: "lore.html" },
  { id: "shop", label: "Shop Packs", href: "shop.html" },
  { id: "trade", label: "Trading", href: "trade.html" },
  { id: "deck", label: "My Deck", href: "deck.html" },
  { id: "battle", label: "Battle", href: "battle.html" },
  /* Last on purpose: it sits beside Battle, which is the tab a reader is on
     when they need it. The footer links here too — it used to link straight
     at docs/DAGLINGS_RULES.md, which handed a player the dev-facing markdown
     with its OPEN items and its CONFIG table. That doc has not moved; it is
     just no longer what the word "Rules" points at. */
  { id: "rules", label: "Rules", href: "rules.html" },
];

/* The dev-server check lives in js/dev.js; re-exported so pages that already
   import the chrome get it from the same place. */
export { isDevServer } from "./dev.js";

/**
 * The drifting block field is chrome, like the nav: one implementation, one
 * copy, a density per page.
 *
 * Roster is deliberately quieter — that page is a wall of glowing cards, and
 * the field has to stay behind them rather than compete.
 */
export const VOID_DENSITY = {
  /* My Deck and Trading are both walls of cards; keep the field behind them. */
  deck: { count: 12, peak: [0.2, 0.38], size: [5, 14] },
  trade: { count: 12, peak: [0.2, 0.38], size: [5, 14] },
  /* Tuned against the hero field this replaced, which sat at an effective
     0.35-0.85 alpha. Because each block is now absent for ~30% of its cycle,
     both count and peak have to run higher than that to land in the same
     place perceptually. */
  home: { count: 30, peak: [0.5, 0.85], size: [6, 18] },
  daglabs: { count: 16, peak: [0.26, 0.46], size: [5, 14] },
  /* Rules is a long read with a lot of small numbers in it. The field is here
     so the page belongs to the site, but quieter than Daglabs — nothing on it
     should compete with a worked example. */
  rules: { count: 12, peak: [0.18, 0.34], size: [5, 12] },
  /* Lore is the longest read on the site and the one the field actually means
     something on — the blocks are what the creatures came out of. So it sits
     between Rules and Daglabs: present enough to be read as the void, quiet
     enough that a column of prose stays the subject. */
  lore: { count: 14, peak: [0.2, 0.4], size: [5, 14] },
  /* The 404 gets a field so it reads as part of the site rather than as the
     host's error page, but a quiet one — nothing on it is worth competing
     with the one sentence explaining what happened. */
  notfound: { count: 14, peak: [0.24, 0.44], size: [5, 14] },
  /* Battle has no entry on purpose. Every other page is read; that one is
     PLAYED, and a field of blocks blinking behind the board competes with the
     one thing the player is meant to be tracking — which card just moved. */
};

const rand = (lo, hi) => lo + Math.random() * (hi - lo);

const FOOTER_LINKS = [
  { label: "Daglabs", href: "daglabs.html" },
  { label: "Rules", href: "rules.html" },
  /* Was docs/private/story/DAGLINGS_LORE.md — the same trap the Rules link had, handing a
     reader the dev-facing markdown with its LOCKED notes and open threads in
     it. That doc has not moved; it is just no longer what the word "Lore"
     points at. */
  { label: "Lore", href: "lore.html" },
];

/** The 1-16 block-width scale that ties level to mining. */
function buildScale(host) {
  for (let n = 1; n <= 16; n++) {
    const bar = el("div");
    bar.style.setProperty("--h", `${18 + (n / 16) * 82}%`);
    bar.dataset.n = String(n);
    bar.title = `Level ${n}`;
    host.append(bar);
  }
}

/**
 * The wallet control at the right end of the nav.
 *
 * It only ever talks to js/wallet.js — it has no idea whether there is a real
 * chain behind it, which is the point of the seam.
 */
function buildWallet() {
  const host = el("div", "wallet");

  const render = (state) => {
    host.replaceChildren();
    host.dataset.status = state.status;

    if (state.status === "connected") {
      const addr = el("span", "wallet__addr", truncateAddress(state.address));
      addr.title = state.address;
      const off = el("button", "wallet__off", "Disconnect");
      off.type = "button";
      off.addEventListener("click", () => disconnect());
      host.append(addr, off);
      return;
    }

    const connecting = state.status === "connecting";
    const btn = el("button", "wallet__btn cut");
    btn.type = "button";
    btn.disabled = connecting;
    if (connecting) {
      btn.textContent = "Connecting…";
    } else {
      /* Two words, the second droppable. At 390px the full label wants 176px
         in a 137px button, and the ellipsis meant to handle that never fires:
         the tap-target pass made this button `inline-flex`, and text-overflow
         needs a block box. Centred overflow then clips BOTH ends, which is
         how the bar came to read "ONNECT WALLE". "Connect" alone is plain
         enough beside a wallet-less nav, and it is the same split the wordmark
         already uses to drop "· Daglings". */
      btn.append("Connect", el("span", "wallet__word", " Wallet"));
    }
    btn.addEventListener("click", () => {
      // A real wallet can be refused; the seam already returns a rejection.
      connect().catch(() => {});
    });
    host.append(btn);
  };

  subscribe(render);
  return host;
}

function buildNav(current) {
  const nav = el("nav", "nav");

  // DAGnight is the world; Daglings is the game. The wordmark leads with the
  // realm and keeps the product name alongside it, so the header carries both.
  const brand = el("a", "brand");
  brand.href = "index.html";
  brand.setAttribute("aria-label", "DAGnight — Daglings, home");
  const words = el("span", "brand__words");
  words.append(
    el("span", "brand__primary", "DAGnight"),
    el("span", "brand__secondary", "· Daglings")
  );
  /* THE KASPA MARK, where a plain teal square used to sit. Same file as the
     footer credit and the hero lockup, used as supplied — see js/kaspa-mark.js
     for the whole rule. It borrows `kaspamark__logo` for the two things
     every placement needs: `flex: none`, so a tight header cannot squash it
     out of square, and the hair of lift behind the disc, because the mark's
     own core is #1a1a1a and all but vanishes on the void.
     NOT lazy, unlike the footer's: this one is above the fold on every page. */
  const mark = Object.assign(document.createElement("img"), {
    className: "brand__mark kaspamark__logo",
    src: "assets/brand/Kaspa-logo.svg",
    alt: "",
    /* Nominal only — css/site.css derives the real box from the wordmark's cap
       height (see `--mark-box` there). These keep the intrinsic ratio square
       so nothing jumps if the stylesheet is slow. */
    width: 25,
    height: 25,
    decoding: "async",
  });
  brand.append(mark, words);

  const links = el("div", "nav__links");
  links.id = "nav-menu";
  for (const page of PAGES) {
    const a = el("a", "nav__link", page.label);
    a.href = page.href;
    if (page.id === current) {
      a.classList.add("is-current");
      a.setAttribute("aria-current", "page");
    }
    links.append(a);
  }

  const end = el("div", "nav__end");
  end.append(links, buildWallet(), buildMenuToggle(nav, links));

  nav.append(brand, end);
  return nav;
}

/**
 * The small-screen menu button.
 *
 * Below the collapse breakpoint the six tabs do not fit on one line — they
 * used to be `display: none`, which left a phone with no way to reach any
 * page but the one it was on. The same `.nav__links` becomes a panel instead
 * of disappearing: one class on the nav, no second copy of the list to keep
 * in step.
 *
 * The button is always in the DOM and hidden by CSS above the breakpoint, so
 * there is nothing to rebuild when the viewport changes.
 */
function buildMenuToggle(nav, links) {
  const btn = el("button", "nav__toggle");
  btn.type = "button";
  btn.setAttribute("aria-expanded", "false");
  btn.setAttribute("aria-controls", "nav-menu");
  btn.setAttribute("aria-label", "Menu");
  // Three bars, drawn rather than a glyph, so it matches the site's squared
  // block language instead of arriving in whatever the system font has.
  btn.append(el("i"), el("i"), el("i"));

  const setOpen = (open) => {
    nav.classList.toggle("is-menu-open", open);
    /* Also on the root, because the panel has to out-paint the page and CSS
       cannot reach an ancestor. `.page-head` and `main` are both z-index 1
       and `main` comes later, so the nav loses on document order and the menu
       renders UNDER the page. Raising the header permanently would flip a
       worse bug the other way — the battle play sheet is fixed INSIDE main,
       so it would then paint under the nav — hence a class that lasts exactly
       as long as the menu is open. */
    document.documentElement.classList.toggle("is-menu-open", open);
    btn.setAttribute("aria-expanded", String(open));
  };

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    setOpen(!nav.classList.contains("is-menu-open"));
  });

  // Tapping a destination closes it; so does Escape, and so does anything
  // outside. A menu that stays open behind the page it just navigated to is
  // the classic version of this bug.
  links.addEventListener("click", (e) => {
    if (e.target.closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.classList.contains("is-menu-open")) {
      setOpen(false);
      btn.focus();
    }
  });
  document.addEventListener("click", (e) => {
    if (!nav.contains(e.target)) setOpen(false);
  });
  // Growing past the breakpoint puts the links back in the bar; the open
  // state would otherwise survive as a stuck panel.
  matchMedia("(min-width: 961px)").addEventListener("change", (e) => {
    if (e.matches) setOpen(false);
  });

  return btn;
}

function buildFooter() {
  const foot = el("footer", "foot");
  const wrap = el("div", "wrap");

  const head = el("div", "scale__head");
  head.append(
    el("h3", null, "Block width → level"),
    el(
      "p",
      "scale__note",
      "Sixteen is Kaspa's real maximum block parents. High levels are rare " +
        "for the same reason the chain rarely runs 16 wide."
    )
  );

  const scale = el("div", "scale");
  scale.setAttribute("aria-hidden", "true");
  buildScale(scale);

  const bar = el("div", "foot__bar");
  const links = el("div", "foot__links");
  for (const l of FOOTER_LINKS) {
    const a = el("a", null, l.label);
    a.href = l.href;
    links.append(a);
  }
  /* The two Kaspa facts travel together at the right end: what the site is
     built on, and where it lives. `daglings.kas` is deliberately NOT a link —
     a .kas name does not resolve in a normal browser, so linking it would
     hand most readers a dead end. It is printed, like an address on a card. */
  const brand = el("div", "foot__brand");
  brand.append(
    buildKaspaMark("foot__built", "Built on Kaspa", { asLink: true }),
    el("span", "foot__kas", "daglings.kas")
  );
  bar.append(links, brand);

  wrap.append(head, scale, bar);
  foot.append(wrap);
  return foot;
}

/**
 * One continuous field of drifting blocks behind the WHOLE page.
 *
 * The layer is position:fixed, so it is a single field that never restarts or
 * re-seeds per section, and its density is per viewport however far you
 * scroll. Each block runs one animation that both drifts it and blinks it in
 * and out, with its own randomised duration, rise and negative delay — so no
 * two share a phase and, at any instant, some are appearing, some drifting,
 * some going out.
 *
 * Placement is stratified with full-cell jitter: even coverage without the
 * clumping of pure random, and no perceptible grid because each block can land
 * anywhere in its cell.
 */
function buildVoidField({ count, peak, size }) {
  const field = el("div", "pagevoid");
  field.setAttribute("aria-hidden", "true");

  const cols = Math.ceil(Math.sqrt(count * 1.6));
  const rows = Math.ceil(count / cols);
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) cells.push([c, r]);
  }
  // Shuffle so a partly-filled last row isn't always the same corner.
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }

  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const [c, r] = cells[i % cells.length];
    const b = el("i");

    // Speed is 50% up on the field's first version: 2.8-5.6 px/s. Rise is
    // derived from it so every block travels at its own honest speed rather
    // than a fixed distance in a variable time.
    const dur = rand(18, 34);
    const speed = rand(2.8, 5.6);

    b.style.setProperty("--x", `${(((c + Math.random()) / cols) * 100).toFixed(2)}%`);
    b.style.setProperty("--y", `${(((r + Math.random()) / rows) * 100).toFixed(2)}%`);
    b.style.setProperty("--s", `${rand(size[0], size[1]).toFixed(1)}px`);
    b.style.setProperty("--dx", `${rand(-26, 26).toFixed(1)}px`);
    b.style.setProperty("--rise", `${(dur * speed).toFixed(0)}px`);
    b.style.setProperty("--peak", rand(peak[0], peak[1]).toFixed(3));
    b.style.setProperty("--dur", `${dur.toFixed(1)}s`);
    b.style.setProperty("--delay", `${(-rand(0, dur)).toFixed(1)}s`);
    frag.append(b);
  }
  field.append(frag);
  return field;
}

/**
 * Dev-only stale-art warning.
 *
 * tools/serve.py answers /__assets.json with any derivatives that are older
 * than their source. In production that endpoint does not exist, the fetch
 * fails, and nothing renders — so this costs a 404 in prod and catches the
 * "why is the old art still showing" trap in dev.
 */
async function warnIfStaleArt(tries = 0) {
  let report;
  try {
    const res = await fetch("/__assets.json", { cache: "no-store" });
    if (!res.ok) return;
    report = await res.json();
  } catch {
    return; // not the dev server; nothing to say
  }
  /* The dev server answers at once and says `pending` while its first art
     check runs (tools/serve.py), so ask again rather than wait on the request. */
  if (report?.pending) {
    if (tries < 30) setTimeout(() => warnIfStaleArt(tries + 1), 2000);
    return;
  }
  if (!report?.stale?.length) return;

  const bar = el("div", "stalebar");
  bar.append(
    el("strong", null, `${report.stale.length} stale art derivative(s)`),
    el(
      "span",
      null,
      " — this page is showing old art. Run "
    ),
    el("code", null, "npm run assets")
  );
  bar.title = report.stale.join("\n");
  document.body.prepend(bar);
}

/**
 * @param {"home"|"daglabs"|"shop"|"trade"|"deck"|"battle"|"rules"|"notfound"} current
 */
export function mountChrome(current) {
  const density = VOID_DENSITY[current];
  if (density) document.body.prepend(buildVoidField(density));

  const navMount = document.getElementById("nav-mount");
  if (navMount) navMount.replaceWith(buildNav(current));

  const footMount = document.getElementById("footer-mount");
  if (footMount) footMount.replaceWith(buildFooter());

  /* THE MENU TRACK PLAYS ON EVERY PAGE BUT THE BATTLE PAGE, which has its own
     playlist — and it is started here, once, so a new page cannot forget it.
     It carries on across pages (js/music.js). */
  if (current !== "battle") music.menu();

  warnIfStaleArt();
}
