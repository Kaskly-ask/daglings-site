/**
 * DAGLINGS — Shop Packs.
 *
 * Two zones: the shop, where sealed packs are bought, and your inventory,
 * where the ones you own sit until you open them.
 *
 * WHAT IS REAL. A bought pack is written to the ledger and survives a reload.
 * Opening consumes one and mints a pack of cards into the connected wallet's
 * holdings, so My Deck shows them afterwards — the sequence is never played
 * over a result that did not happen.
 *
 * WHAT IS REAL ABOUT THE PRICE, WHICH IS MORE THAN IT WAS. A pack costs
 * $2.00, and the KAS figure beside it is fetched live from the market and
 * recomputed every minute. Pressing Buy LOCKS A QUOTE — an exact KAS amount
 * at a rate with a timestamp on it, good for ten minutes — and the payment
 * request carries that amount. All of that is real. What is still a stub is
 * the payment itself: `payForPack` in js/stub-ledger.js moves no KAS and
 * checks no balance. See the contract on that function, and the mint server's
 * half of it in HANDOFF.
 *
 * The price used to be a flat `PRICE_KAS = 12` with a note underneath saying
 * it was decorative. A fixed KAS price is not a price at all once KAS moves:
 * it is a dollar figure that drifts. The dollar is fixed now and the KAS
 * follows it, which is the other way round and is the point.
 *
 * The dev "free packs" button is gated on the dev server, like the
 * act-as-other-side toggle on Trading.
 */

import { mountChrome, VOID_DENSITY } from "./chrome.js";
import { loadRoster } from "./data.js";
import { createPack } from "./pack.js";
import { PackOpening } from "./open.js";
import { PACK_SIZE } from "./roll.js";
import * as wallet from "./wallet.js";
import * as sound from "./sound.js";
import { packsOf, addPacks, takePack, mint, payForPack } from "./stub-ledger.js";
import {
  loadPricing,
  rateForDisplay,
  lockQuote,
  savedQuote,
  clearQuote,
  quoteExpired,
  secondsLeft,
  showCountdown,
  showKas,
  showUsd,
  kasFor,
  burnFor,
} from "./pricing.js";

const el = (tag, className, text) => {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
};

const params = new URLSearchParams(location.search);
const force = ["holo", "red", "gold"].includes(params.get("force"))
  ? params.get("force")
  : null;

mountChrome("shop");

const pricing = await loadPricing();
const { species } = await loadRoster();
const manifest = await fetch("assets/daglings/manifest.json")
  .then((r) => r.json())
  .catch(() => ({}));

/* The pack front. Generic on purpose — a future season fronts a different
   Dagling by changing this one lookup. */
const flagship = species.find((s) => s.id === "coaxolotl") ?? species[0];
const art = `assets/daglings/${flagship.art}${
  manifest[flagship.art] ? `?v=${manifest[flagship.art]}` : ""
}`;
const FRONT = { art, name: flagship.name };

/* Dev affordances ride on the same check as the stale-art banner: only the
   no-cache dev server answers /__assets.json, so this cannot reach production. */
const isDev = await fetch("/__assets.json")
  .then((r) => r.ok)
  .catch(() => false);

const shopMount = document.getElementById("shop-mount");
const invMount = document.getElementById("inventory-mount");
const openMount = document.getElementById("open-mount");

function owned() {
  const address = wallet.getAddress();
  return address ? packsOf(address) : 0;
}

/* ---------------------------------------------------------------- price ----
   THE PRICE LINE IS LIVE AND THE QUOTE IS FROZEN, and keeping those two apart
   is most of what this section is. The line is repainted every minute from a
   rate that is allowed to be a little old. The quote is fetched fresh at the
   moment Buy is pressed and never moves again.

   `quote` is null until Buy is pressed, and back to null when it is paid,
   cancelled or expires. Its presence is what puts the panel on screen, so
   there is one piece of state deciding that rather than a flag beside it. */
let quote = null;
let countdownTimer = null;
let rateTimer = null;

/**
 * What the Buy button is doing, as page state rather than as text written on
 * to the element.
 *
 * IT HAS TO LIVE OUT HERE. `wallet.connect()` fires the wallet subscription,
 * which calls paint(), which rebuilds the whole shop — so a handler that set
 * `button.textContent` before awaiting the connection was writing to a node
 * that had already been thrown away, and the message never appeared. That is
 * how "Price unavailable — try again" silently came back as "Buy a pack".
 * State here, rendering in renderShop, one direction only.
 *
 * @type {null | "connecting" | "quoting" | "unavailable" | "refused"}
 */
let buyState = null;

const BUY_LABEL = {
  connecting: "Connecting…",
  quoting: "Taking the price…",
  unavailable: "Price unavailable — try again",
  refused: "Wallet refused",
};

/** The live line: "$2.00 · ≈ 41.30 KAS · 20.65 KAS burned". */
async function paintPrice(host, buy) {
  if (!(pricing.packUsd > 0)) {
    host.replaceChildren(el("span", "shop__price-bad", "Price unavailable"));
    buy.disabled = true;
    return;
  }
  const rate = await rateForDisplay(pricing);

  if (!rate) {
    /* No rate now and none ever seen. The one state where the shop refuses to
       name a price, and therefore refuses to sell: NEVER CHARGE ON A GUESSED
       PRICE. The dollar figure is still true and still shown — it is the only
       number here that does not depend on the market. */
    host.replaceChildren(
      el("span", "shop__usd", showUsd(pricing.packUsd)),
      el("span", "shop__sep", "·"),
      el("span", "shop__price-bad", "KAS price unavailable")
    );
    const retry = el("button", "shop__retry", "Try again");
    retry.type = "button";
    retry.addEventListener("click", () => paintPrice(host, buy));
    host.append(retry);
    buy.disabled = true;
    return;
  }

  const kas = kasFor(pricing.packUsd, rate.usdPerKas, pricing.kasDecimals);
  const burn = burnFor(kas, pricing.burnShare, pricing.kasDecimals);
  const d = pricing.displayDecimals;

  host.replaceChildren(
    el("span", "shop__usd", showUsd(pricing.packUsd)),
    el("span", "shop__sep", "·"),
    /* The tilde is load-bearing on every reading, not only the stale one: the
       dollar price is exact and the KAS amount is a conversion of it, so it
       is approximate by construction and will have moved by the time anyone
       presses Buy. The locked quote in the panel below drops the tilde,
       because that number really is the number. */
    el("span", "shop__kas", `≈ ${showKas(kas, d)} KAS`),
    el("span", "shop__sep", "·"),
    el("span", "shop__burn", `${showKas(burn, d)} KAS burned`)
  );
  if (rate.stale) {
    const ago = Math.round((Date.now() - rate.at) / 1000);
    const note = el("span", "shop__stale", "· last known rate");
    note.title = `Could not reach the market. This rate is ${ago}s old.`;
    host.append(note);
  }
  // Only ever ENABLES, and only when nothing else is mid-flight — this runs
  // asynchronously after renderShop and must not undo a "Connecting…".
  if (!buyState) buy.disabled = false;
}

/**
 * The confirm panel, shown once a quote is locked.
 *
 * It exists because a locked quote is a promise with a clock on it, and both
 * halves have to be visible before anyone agrees to it: the exact amount, and
 * how long it is good for. A Buy button that just took the money would be
 * quoting a price the buyer never saw.
 */
function renderQuote() {
  const panel = el("div", "quote");
  const d = pricing.displayDecimals;

  const head = el("div", "quote__head");
  head.append(
    el("span", "quote__label", "Pay"),
    el("span", "quote__amount", `${showKas(quote.kas, d)} KAS`)
  );

  const detail = el("p", "quote__detail");
  detail.append(
    document.createTextNode(`${showUsd(quote.usd)} at `),
    el("strong", null, `$${quote.usdPerKas.toPrecision(4)}`),
    document.createTextNode(" / KAS · "),
    el("span", null, `${showKas(quote.burnKas, d)} KAS burned`)
  );

  /* The exact figure, spelled out. The line above rounds to two decimals for
     reading; this is the number the payment will actually carry, and a buyer
     is entitled to see it before agreeing rather than afterwards on a
     receipt. */
  const exact = el("p", "quote__exact", `Exactly ${quote.kas.toFixed(pricing.kasDecimals)} KAS`);

  const clock = el("p", "quote__clock");
  const timeLeft = el("strong", "quote__left", "");

  const row = el("div", "quote__row");
  const confirm = el("button", "shop__cta", "Confirm and pay");
  confirm.type = "button";
  const cancel = el("button", "quote__cancel", "Cancel");
  cancel.type = "button";
  row.append(confirm, cancel);

  const tick = () => {
    const left = secondsLeft(quote);
    if (left <= 0) {
      /* EXPIRED, and it says so instead of quietly re-pricing. Re-quoting on
         the buyer's behalf would charge them a number they never agreed to,
         which is the whole thing a quote exists to stop. */
      clearInterval(countdownTimer);
      countdownTimer = null;
      quote = null;
      clearQuote();
      panel.classList.add("is-expired");
      clock.replaceChildren(
        el("span", null, "That quote expired. KAS moves; the price has to be taken again.")
      );
      row.replaceChildren();
      const again = el("button", "shop__cta", "Get a new price");
      again.type = "button";
      again.addEventListener("click", () => startQuote());
      row.append(again);
      exact.remove();
      return;
    }
    timeLeft.textContent = showCountdown(left);
  };

  clock.append(document.createTextNode("Good for "), timeLeft, document.createTextNode(" — the rate is held until then."));
  tick();
  clearInterval(countdownTimer);
  countdownTimer = setInterval(tick, 1000);

  confirm.addEventListener("click", async () => {
    confirm.disabled = true;
    cancel.disabled = true;
    confirm.textContent = "Paying…";
    const res = await payForPack(wallet.getAddress(), quote);
    if (!res.ok) {
      confirm.textContent = "Confirm and pay";
      confirm.disabled = false;
      cancel.disabled = false;
      clock.replaceChildren(el("span", "shop__price-bad", res.error));
      return;
    }
    quote = null;
    clearQuote();
    clearInterval(countdownTimer);
    countdownTimer = null;
    paint();
  });

  cancel.addEventListener("click", () => {
    quote = null;
    clearQuote();
    clearInterval(countdownTimer);
    countdownTimer = null;
    paint();
  });

  panel.append(head, detail, exact, clock, row);
  return panel;
}

/** Connect if needed, then lock a price. Every step goes through paint(). */
async function startQuote() {
  if (!wallet.isConnected()) {
    buyState = "connecting";
    paint();
    try {
      await wallet.connect();
    } catch {
      buyState = "refused";
      paint();
      setTimeout(() => { buyState = null; paint(); }, 1600);
      return;
    }
  }
  buyState = "quoting";
  paint();
  quote = await lockQuote(pricing, wallet.getAddress());
  if (!quote) {
    /* The market could not be reached AT THE MOMENT OF QUOTING. The cached
       rate on the line above is NOT allowed to stand in here — that is the
       whole difference between showing a price and charging one, and it is
       why this state exists rather than falling back the way the line does. */
    buyState = "unavailable";
    paint();
    return;
  }
  buyState = null;
  paint();
}

function renderShop() {
  const zone = el("div", "shop__product");
  const packEl = createPack({ ...FRONT });
  const figure = el("div", "shop__packshot");
  figure.append(packEl);

  const body = el("div", "shop__buy");
  const price = el("p", "shop__price");
  body.append(
    el("h2", "shop__name", "Season 1 Booster"),
    // No guarantee to claim. Finishes roll at their own rates, so plenty of
    // packs have no foil in them at all — saying otherwise would be a lie the
    // roll engine does not tell.
    el("p", "shop__blurb",
      `${PACK_SIZE} cards, sealed. Foils are rare, and some packs have none.`),
    price
  );

  const buy = el("button", "shop__cta", BUY_LABEL[buyState] ?? "Buy a pack");
  buy.type = "button";
  /* Disabled until a price is on screen (paintPrice re-enables it) or while a
     step is in flight. "unavailable" and "refused" stay clickable — both are
     states a second press is the right answer to. */
  buy.disabled = buyState === "connecting" || buyState === "quoting" || !buyState;
  buy.addEventListener("click", () => startQuote());

  // A quote survives a reload within its ten minutes, so a refresh in the
  // middle of paying resumes rather than silently re-pricing the pack.
  quote ??= savedQuote(wallet.getAddress());
  if (quote && quoteExpired(quote)) {
    quote = null;
    clearQuote();
  }

  if (quote) body.append(renderQuote());
  else body.append(buy);

  const note = el("p", "shop__note",
    "The dollar price is fixed; the KAS amount follows the market. " +
      "Nothing is charged in this build — the payment step is a stub.");
  body.append(note);

  if (isDev) {
    const free = el("button", "shop__dev", "Dev: +5 packs");
    free.type = "button";
    free.addEventListener("click", async () => {
      if (!wallet.isConnected()) await wallet.connect();
      addPacks(wallet.getAddress(), 5);
      paint();
    });
    body.append(free);
  }

  zone.append(figure, body);
  shopMount.replaceChildren(zone);

  paintPrice(price, buy);
  /* Repainted on the rate's own cache window, so the figure on screen is
     never more than one cache period behind the market. It reads the cache
     rather than the network most times it runs, so this is a cheap timer. */
  clearInterval(rateTimer);
  rateTimer = setInterval(() => paintPrice(price, buy), pricing.rateCacheSeconds * 1000);
}

function renderInventory() {
  const n = owned();
  const head = el("div", "inv__head");
  head.append(el("h2", "inv__title", "Your packs"));
  head.append(el("p", "inv__count", n === 1 ? "1 sealed" : `${n} sealed`));

  const row = el("div", "inv__row");
  if (!n) {
    row.append(
      el("p", "inv__empty",
        wallet.isConnected()
          ? "No sealed packs. Buy one above."
          : "Connect a wallet to buy and hold packs.")
    );
  } else {
    for (let i = 0; i < Math.min(n, 12); i++) {
      const slot = el("button", "inv__slot");
      slot.type = "button";
      slot.setAttribute("aria-label", "Open this pack");
      slot.append(createPack({ ...FRONT, tilt: false }));
      slot.append(el("span", "inv__open", "Open"));
      // Hovering a pack is the earliest honest signal that one is about to be
      // opened, so the fetch starts there and the click already has it.
      slot.addEventListener("pointerenter", warmSfx, { once: true });
      slot.addEventListener("click", () => openOne());
      row.append(slot);
    }
    if (n > 12) row.append(el("p", "inv__more", `+${n - 12} more`));
  }

  invMount.replaceChildren(head, row);
}

/* Fetch the recorded sweep on the first sign of interest in a pack, not on
   page load — it is only ever needed by the opening sequence, and by the time
   that sequence reaches the sweep (a tear and a glow beat later) it has had
   seconds to arrive and decode. Repeat calls are free. */
function warmSfx() {
  // The reveal stingers are the big ones (gold-reveal is a couple of MB), and
  // they are wanted latest, so they ride along with the sweep's fetch here
  // rather than being chased when a rare card is already on screen. The list
  // comes from sound.js so adding a finish cannot leave its sample unfetched.
  sound.preload("crinkle", ...sound.REVEAL_SAMPLE_NAMES);
}

function openOne() {
  warmSfx();
  const address = wallet.getAddress();
  if (!address) return;

  const seq = new PackOpening({
    mount: openMount,
    species,
    front: FRONT,
    force,
    take: () => takePack(address),
    mint: (cards) => mint(address, cards),
    onDone: paint,
    onAgain: () => {
      if (owned() > 0) openOne();
      else paint();
    },
  });
  seq.start();
}

function paint() {
  renderShop();
  renderInventory();
}

wallet.subscribe(paint);

/* The same drifting field as the rest of the site. */
const host = document.getElementById("pagevoid");
if (host) {
  const d = VOID_DENSITY.deck;
  const rand = (lo, hi) => lo + Math.random() * (hi - lo);
  for (let i = 0; i < d.count; i++) {
    const b = document.createElement("i");
    const dur = rand(18, 34);
    const speed = rand(2.8, 5.6);
    b.style.setProperty("--x", `${rand(2, 96).toFixed(2)}%`);
    b.style.setProperty("--y", `${rand(4, 94).toFixed(2)}%`);
    b.style.setProperty("--s", `${rand(d.size[0], d.size[1]).toFixed(1)}px`);
    b.style.setProperty("--dx", `${rand(-26, 26).toFixed(1)}px`);
    b.style.setProperty("--rise", `${(dur * speed).toFixed(0)}px`);
    b.style.setProperty("--peak", rand(d.peak[0], d.peak[1]).toFixed(3));
    b.style.setProperty("--dur", `${dur.toFixed(1)}s`);
    b.style.setProperty("--delay", `${(-rand(0, dur)).toFixed(1)}s`);
    host.append(b);
  }
}
