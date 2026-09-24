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

import {
  connect,
  disconnect,
  subscribe,
  truncateAddress,
} from "./wallet.js";

const PAGES = [
  { id: "home", label: "Home", href: "index.html" },
  // Daglabs is the in-world catalogue — the Roster, renamed and gated on what
  // the connected wallet has mined. roster.html is kept as a redirect to it.
  { id: "daglabs", label: "Daglabs", href: "daglabs.html" },
  { id: "shop", label: "Shop Packs", href: "shop.html" },
  { id: "trade", label: "Trading", href: "trade.html" },
  { id: "deck", label: "My Deck", href: "deck.html" },
  { id: "battle", label: "Battle", href: "battle.html" },
];

/**
 * Are we being served by tools/serve.py? Only the dev server answers
 * /__assets.json, so this doubles as the dev-mode check for anything that
 * must never ship — the stale-art banner and the "act as other side" toggle.
 * Cached, so repeated callers cost one request.
 */
let devModePromise = null;
export function isDevServer() {
  devModePromise ??= fetch("/__assets.json", { cache: "no-store" })
    .then((r) => r.ok)
    .catch(() => false);
  return devModePromise;
}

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
  /* Battle has no entry on purpose. Every other page is read; that one is
     PLAYED, and a field of blocks blinking behind the board competes with the
     one thing the player is meant to be tracking — which card just moved. */
};

const rand = (lo, hi) => lo + Math.random() * (hi - lo);

const FOOTER_LINKS = [
  { label: "Daglabs", href: "daglabs.html" },
  { label: "Rules", href: "docs/DAGLINGS_RULES.md" },
  { label: "Lore", href: "docs/DAGLINGS_LORE.md" },
];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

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

    const btn = el(
      "button",
      "wallet__btn cut",
      state.status === "connecting" ? "Connecting…" : "Connect Wallet"
    );
    btn.type = "button";
    btn.disabled = state.status === "connecting";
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
  brand.append(el("span", "brand__mark"), words);

  const links = el("div", "nav__links");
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
  end.append(links, buildWallet());

  nav.append(brand, end);
  return nav;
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
  bar.append(links, el("span", "foot__built", "Built on Kaspa"));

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
async function warnIfStaleArt() {
  let report;
  try {
    const res = await fetch("/__assets.json", { cache: "no-store" });
    if (!res.ok) return;
    report = await res.json();
  } catch {
    return; // not the dev server; nothing to say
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
 * @param {"home"|"daglabs"|"shop"|"trade"|"deck"|"battle"} current
 */
export function mountChrome(current) {
  const density = VOID_DENSITY[current];
  if (density) document.body.prepend(buildVoidField(density));

  const navMount = document.getElementById("nav-mount");
  if (navMount) navMount.replaceWith(buildNav(current));

  const footMount = document.getElementById("footer-mount");
  if (footMount) footMount.replaceWith(buildFooter());

  warnIfStaleArt();
}
