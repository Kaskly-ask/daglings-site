/**
 * DAGLINGS — Shop Packs.
 *
 * Three zones: the products, the burn panel, and your inventory.
 *
 * ONE SET OF MACHINERY, HOWEVER MANY PRODUCTS. Each gets its own live price
 * line and its own Buy, but they share one rate lookup, one quote format, one
 * confirm panel and one payment call. `data/pricing.json` lists them; a new
 * one is a JSON entry and no code, which is the test that the machinery really
 * is shared rather than copied. Only one quote can be open at a time: two
 * clocks running with one Confirm button meaning two things is a trap.
 *
 * **ONE PRODUCT IS ON SALE TODAY.** The starter deck is priced and withdrawn
 * (`available: false`), because it could be bought and not opened — see the
 * inventory note below. The shop renders whatever `productsOf` returns and has
 * no opinion about how many that is.
 *
 * WHAT IS REAL. A bought pack is written to the ledger and survives a reload.
 * Opening consumes one and mints a pack of cards into the connected wallet's
 * holdings, so My Deck shows them afterwards — the sequence is never played
 * over a result that did not happen. The price line is fetched live from the
 * market and recomputed every minute; pressing Buy LOCKS A QUOTE, good for ten
 * minutes, and the payment request carries that exact amount.
 *
 * WHAT IS A STUB. The payment: `payForProduct` in js/stub-ledger.js moves no
 * KAS and checks no balance. See the contract on that function and the mint
 * server's half of it in HANDOFF. A starter deck bought before it was
 * withdrawn is still held and still cannot be opened; its inventory slot says
 * so rather than pretending.
 *
 * The burn total is a REAL chain read (js/burn.js), and it is the balance of
 * the public burn address rather than a Daglings-only figure. Anyone can send
 * there; the label says so.
 *
 * The dev "free" buttons are gated on the dev server, like the
 * act-as-other-side toggle on Trading.
 */

import { mountChrome, VOID_DENSITY } from "./chrome.js";
import { loadRoster } from "./data.js";
import { createPack } from "./pack.js";
import { buildDeckStack } from "./deck-stack.js";
import { PackOpening } from "./open.js";
import * as wallet from "./wallet.js";
import * as sound from "./sound.js";
import {
  packsOf,
  addHeld,
  heldOf,
  takePack,
  mint,
  payForProduct,
} from "./stub-ledger.js";
import {
  loadPricing,
  productsOf,
  allProductsOf,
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
import { mountBurnCounter } from "./burn.js";
import { oddsRows, packOdds, summaryLine } from "./odds.js";
import { gate } from "./agegate.js";
import * as care from "./responsible.js";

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

/* ==========================================================================
   THE 18+ GATE COMES FIRST, AND THE WHOLE SHOP IS INSIDE THE GUARD.
   ==========================================================================
   Not "build the shop and cover it". When `gate()` says no, nothing below runs:
   no price fetch, no rate lookup, no wallet read, no burn chain request, no pack
   component. A purchase screen that is constructed and then hidden has already
   been constructed — it flashes on a slow connection, and it has made three
   network requests on behalf of somebody who should not be seeing it.

   THE `if` WRAPS THE REST OF THE FILE, which is unusual and is the price of this
   module being one top-level pass with `await` in the middle of it. The
   alternative is wrapping the shop in a function and calling it, which is the
   same indentation plus a name that means nothing.

   `onPass` reloads rather than building in place, because by the time somebody
   presses the button this module's await chain has already been skipped. One
   reload on one deliberate click.

   See js/agegate.js for why this surface is gated and the game never is. */
const gateHost = document.getElementById("age-gate");
const adult = gateHost
  ? gate({ surface: "shop", mount: gateHost, onPass: () => location.reload() })
  : true;

if (adult) {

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

/**
 * The published pack odds, derived from js/roll.js and the roster's bands.
 *
 * Computed once, here, because it depends on the roster — P(purple) is zero
 * until a species band reaches the top level — and because the panel must never
 * render a placeholder while it waits for a number. If the roster failed to
 * load, `species` is empty, `odds` is null, and renderOdds() says so instead of
 * printing something that looks like a disclosure.
 */
const odds = species.length ? packOdds(species) : null;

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
 * IT IS PER PRODUCT now that there are two. `{ product, state }` rather than a
 * bare state, because "Connecting…" belongs on the button that was pressed and
 * the other product's Buy has to stay usable.
 *
 * `blocked` carries a `message` — the cap or the exclusion said no, and the
 * reason is specific to the limit that bound, so it cannot live in BUY_LABEL.
 *
 * @type {null | { product: string, state: "connecting"|"quoting"|"unavailable"|"refused"|"blocked", message?: string }}
 */
let buyState = null;

/**
 * What the limits panel last said about a cap change.
 *
 * OUT HERE FOR THE SAME REASON `buyState` IS: the panel is rebuilt by paint(), so
 * a message written onto one of its nodes by a handler that then calls paint() is
 * written to a node that is already gone. See the note in renderCap().
 */
let capSaid = null;

const stateOf = (id) => (buyState?.product === id ? buyState.state : null);
const busyWith = (id) => ["connecting", "quoting"].includes(stateOf(id));

const BUY_LABEL = {
  connecting: "Connecting…",
  quoting: "Taking the price…",
  unavailable: "Price unavailable — try again",
  refused: "Wallet refused",
  /* The button keeps its own label when a limit blocks the purchase: the reason
     goes in a line beside it rather than on the control, because "That would pass
     your monthly cap of $20.00. $2.00 left this month." is a sentence and not a
     button. */
  blocked: null,
};

/**
 * One product's live line: "$4.00 · ≈ 102.60 KAS · 51.30 KAS burned".
 *
 * ONE RATE, TWO LINES. Both products convert from the same `rateForDisplay`
 * call, which is cached, so a second product costs one more division and not
 * one more request — and, more importantly, the two lines cannot disagree
 * about what KAS is worth. Two independent lookups a second apart would
 * eventually print two different rates on one screen.
 */
async function paintPrice(host, buy, product) {
  const rate = await rateForDisplay(pricing);

  if (!rate) {
    /* No rate now and none ever seen. The one state where the shop refuses to
       name a price, and therefore refuses to sell: NEVER CHARGE ON A GUESSED
       PRICE. The dollar figure is still true and still shown — it is the only
       number here that does not depend on the market. */
    host.replaceChildren(
      el("span", "shop__usd", showUsd(product.usd)),
      el("span", "shop__sep", "·"),
      el("span", "shop__price-bad", "KAS price unavailable")
    );
    const retry = el("button", "shop__retry", "Try again");
    retry.type = "button";
    retry.addEventListener("click", () => paintPrice(host, buy, product));
    host.append(retry);
    buy.disabled = true;
    return;
  }

  const kas = kasFor(product.usd, rate.usdPerKas, pricing.kasDecimals);
  const burn = burnFor(kas, pricing.burnShare, pricing.kasDecimals);
  const d = pricing.displayDecimals;

  host.replaceChildren(
    el("span", "shop__usd", showUsd(product.usd)),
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
  // Only ever ENABLES, and only when THIS product is not mid-flight — this
  // runs asynchronously after renderShop and must not undo a "Connecting…".
  if (!busyWith(product.id)) buy.disabled = false;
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
  /* Captured before the countdown can null `quote` out from under the
     "Get a new price" handler below — the expired panel still has to know
     which product it was for. */
  const quoteProduct = quote.product;

  /* THE AMOUNT IS THE DOLLAR PRICE, AND THE KAS IS THE CONVERSION UNDER IT.
     This used to be the other way round, and it was the one screen on the site
     that got it wrong: `css/shop.css` has sized the product line's dollar
     figure above its KAS figure from the start — "THE DOLLAR IS THE PRICE AND
     IS SIZED LIKE IT" — and then this panel, which is where the money actually
     moves, led with 102.60 KAS at 24px and buried "$4.00" in the detail line at
     13px muted.

     That is exactly the pattern the FTC's Genshin order calls a dark pattern:
     the cost is stated in a unit the buyer does not think in, so the number they
     read is not the number they are spending. The dollar price is also the
     stable one — it is the product's price, fixed in data/pricing.json — while
     the KAS amount is a conversion of it that was different a minute ago.

     THE KAS IS NOT DEMOTED OUT OF SIGHT, and must not be: it is what the
     payment carries, so it stays on its own line at reading size, with the
     exact eight-decimal figure below it. Both numbers are on screen before
     anyone agrees to anything. Only the order of emphasis changed. */
  const head = el("div", "quote__head");
  head.append(
    el("span", "quote__label", "Pay"),
    el("span", "quote__amount", showUsd(quote.usd))
  );
  // Which product, spelled out. Two products at two prices means the amount
  // alone no longer says what is being bought.
  const what = el("p", "quote__what", `for one ${quote.productName}`);

  /* The conversion, as its own line rather than as a clause in the detail. It
     carries no tilde: the product line's KAS figure is approximate because it
     tracks a live rate, but THIS number is the locked one and is the number the
     payment request will carry. */
  const inKas = el("p", "quote__kas");
  inKas.append(
    el("strong", null, `${showKas(quote.kas, d)} KAS`),
    document.createTextNode(` at $${quote.usdPerKas.toPrecision(4)} / KAS`)
  );

  const detail = el("p", "quote__detail");
  detail.append(
    document.createTextNode(`${showKas(quote.burnKas, d)} KAS of that is burned`)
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
      const product = quoteProduct;
      again.addEventListener("click", () => startQuote(product));
      row.append(again);
      /* THE KAS FIGURES GO AND THE DOLLAR PRICE STAYS, because that is which of
         them expired. $4.00 is the product's price and is still true; the KAS
         amount was a conversion at a rate that has moved, so leaving it on
         screen beside "that quote expired" would be showing a number the shop
         has stopped standing behind. */
      exact.remove();
      inKas.remove();
      detail.remove();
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
    const res = await payForProduct(wallet.getAddress(), quote);
    if (!res.ok) {
      confirm.textContent = "Confirm and pay";
      confirm.disabled = false;
      cancel.disabled = false;
      clock.replaceChildren(el("span", "shop__price-bad", res.error));
      return;
    }
    /* RECORDED AFTER THE PAYMENT SAYS OK, never before. A history that logged
       intentions would overstate what somebody has spent, and it is the number the
       spend cap is computed from — so the direction to be wrong in is not that
       one. `res.paid` carries the dollar figure and the exact KAS. */
    care.recordPurchase(wallet.getAddress(), res.paid, quote.productName);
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

  panel.append(head, what, inKas, detail, exact, clock, row);
  return panel;
}

/** Connect if needed, then lock a price. Every step goes through paint(). */
async function startQuote(productId) {
  /* THE CAP AND THE EXCLUSION ARE CHECKED BEFORE A PRICE IS EVEN TAKEN, not at
     the Confirm button. Locking a quote and then refusing it would mean showing
     somebody an exact amount for a purchase that was never going to be allowed —
     which is a worse experience than saying no, and is also a pointless market
     lookup. `mayBuy` answers for both limits at once; see js/responsible.js for
     why they are one question. */
  const product = productsOf(pricing).find((p) => p.id === productId);
  if (product && wallet.isConnected()) {
    const verdict = care.mayBuy(wallet.getAddress(), product.usd);
    if (!verdict.ok) {
      buyState = { product: productId, state: "blocked", message: verdict.reason };
      paint();
      return;
    }
  }

  if (!wallet.isConnected()) {
    buyState = { product: productId, state: "connecting" };
    paint();
    try {
      await wallet.connect();
    } catch {
      buyState = { product: productId, state: "refused" };
      paint();
      setTimeout(() => { buyState = null; paint(); }, 1600);
      return;
    }
  }
  buyState = { product: productId, state: "quoting" };
  paint();
  quote = await lockQuote(pricing, wallet.getAddress(), productId);
  if (!quote) {
    /* The market could not be reached AT THE MOMENT OF QUOTING. The cached
       rate on the line above is NOT allowed to stand in here — that is the
       whole difference between showing a price and charging one, and it is
       why this state exists rather than falling back the way the line does. */
    buyState = { product: productId, state: "unavailable" };
    paint();
    return;
  }
  buyState = null;
  paint();
}

/**
 * The shot at the left of a product row.
 *
 * The booster gets the real pack wrapper. THE STARTER DECK HAS NO ART, so it
 * gets three of the site's own card backs stacked, which is what a sealed deck
 * looks like and is built from the real component rather than invented for
 * this page. It is a placeholder for a box render that does not exist yet, and
 * it is a placeholder that is true — a starter deck IS fifty of those.
 */
function productShot(product) {
  const figure = el("div", "shop__packshot");
  if (product.art === "deck") {
    const stack = el("div", "deckshot");
    stack.append(buildDeckStack({ label: `${product.name}, sealed` }));
    figure.append(stack);
    figure.classList.add("shop__packshot--deck");
    return figure;
  }
  figure.append(createPack({ ...FRONT }));
  return figure;
}

/* ----------------------------------------------------------------- odds ----
   THE ODDS PANEL, AND IT IS ABOVE THE BUY BUTTON AND NEVER BEHIND A TAP.

   Apple's guideline 3.1.1 requires the odds of a randomised purchase to be
   disclosed "prior to purchase"; Google Play requires it "in advance of, and in
   close and timely proximity to, that purchase". Both are satisfied by a panel
   that is simply on the page, and only questionably by a link or a disclosure
   behind an accordion — Xiao, Henderson & Newall (PLOS ONE, 2023) found exactly
   ONE of 75 top-grossing UK games with loot boxes showed its odds automatically
   on the purchase page. This is that one thing.

   EVERY NUMBER IN IT COMES FROM js/odds.js, which derives it from js/roll.js.
   Nothing here is typed, and scripts/odds.test.mjs fails if a rate is. The full
   table is on rules.html#odds and the panel links to it rather than repeating
   it, because the summary and the full disclosure disagreeing is the specific
   thing the Korea Fair Trade Commission fined Nexon for.

   Which products get one is `random` in data/pricing.json — a property of the
   product, not of its id. A fixed list gets the opposite statement, which is
   itself worth printing: a known-contents product is the non-random purchase
   path research rec 5 asks for, and saying so is how a buyer can tell. */
function renderOdds(product) {
  const panel = el("section", "odds");
  panel.setAttribute("aria-label", `What is in a ${product.name}`);

  if (product.random === false) {
    panel.classList.add("odds--fixed");
    panel.append(
      el("h3", "odds__title", "Nothing in this is random"),
      el("p", "odds__lead",
        `Every ${product.name} holds the same ${product.cards} cards. ` +
          "The list is published, so there is nothing to roll and no odds to state.")
    );
    return panel;
  }

  panel.append(el("h3", "odds__title", `What is in a ${product.name}`));

  if (!odds) {
    /* NO GUESS, AND NO PANEL-SHAPED HOLE EITHER. The roster is what P(purple)
       is computed from, so with no roster there are no odds — and a purchase
       screen that cannot state its odds should say so rather than print a
       placeholder that looks like a disclosure. */
    panel.append(
      el("p", "odds__lead shop__price-bad",
        "The odds for this pack could not be read. Nothing should be bought until they can be.")
    );
    return panel;
  }

  panel.append(el("p", "odds__lead", summaryLine(odds)));

  /* Per card, every finish, including the ones that are almost never seen and
     the one nothing can currently produce. A table that stopped at red would be
     a table that hid its chase cards' real rates. */
  const list = el("ul", "odds__list");
  for (const row of oddsRows(odds)) {
    const li = el("li", "odds__row");
    li.append(
      el("span", `odds__swatch odds__swatch--${row.finish}`),
      el("span", "odds__name", row.label),
      el("span", "odds__pct", row.percent)
    );
    li.append(
      el("span", "odds__phrase",
        row.impossible
          ? "no band reaches it yet"
          : row.common
            ? "of every card"
            : `${row.phrase} cards`)
    );
    list.append(li);
  }
  panel.append(list);

  /* THE FOILLESS PACK IS STATED AS A PACK FIGURE, not left to be inferred from
     the per-card column. It is the single most likely outcome of a purchase and
     the reason there is no guarantee to claim, so it is said in words. */
  const foil = Math.round(odds.perPack.noFoil * 100);
  panel.append(
    el("p", "odds__pack",
      `Each of the ${odds.packSize} cards is rolled on its own. There is no ` +
        `guarantee of a foil: ${foil}% of packs contain none, and that is a ` +
        `normal pack rather than a bad one.`)
  );

  const more = el("a", "odds__more", "The full table, and how gold and purple are decided");
  more.href = "rules.html#odds";
  panel.append(more);

  return panel;
}

/** One product: shot, name, blurb, the odds, live price line, and its own Buy. */
function renderProduct(product, lines) {
  const zone = el("div", "shop__product");
  const body = el("div", "shop__buy");
  const price = el("p", "shop__price");

  body.append(
    el("h2", "shop__name", product.name),
    // No guarantee to claim. Finishes roll at their own rates, so plenty of
    // packs have no foil in them at all — saying otherwise would be a lie the
    // roll engine does not tell.
    el("p", "shop__blurb", product.blurb ?? `${product.cards} cards.`),
    price,
    /* DIRECTLY ABOVE THE BUY BUTTON, which is appended below. So the reading
       order is name, what it is, what it costs, what is in it, buy — and the
       odds are the last thing between a reader and the button rather than
       something they would have to scroll back up for. */
    renderOdds(product)
  );

  const state = stateOf(product.id);
  const buy = el("button", "shop__cta", BUY_LABEL[state] ?? `Buy ${product.buyLabel ?? "one"}`);
  buy.type = "button";
  /* Disabled until a price is on screen (paintPrice re-enables it) or while
     THIS product's step is in flight. "unavailable" and "refused" stay
     clickable — both are states a second press is the right answer to. */
  buy.disabled = busyWith(product.id) || !state;
  buy.addEventListener("click", () => startQuote(product.id));

  /* The quote panel belongs to the product it was taken for, and only one
     quote exists at a time: taking a price for the deck while a pack quote is
     open would leave two clocks running and one Confirm button meaning two
     things. The other product keeps its Buy and pressing it replaces the
     quote, which is the only reading of "buy this instead" that is not a
     trap. */
  if (quote?.product === product.id) body.append(renderQuote());
  else body.append(buy);

  /* A limit said no. The reason sits under the button rather than on it, and it
     names which limit bound and what is left — a refusal a buyer cannot
     understand is one they will read as a fault. */
  if (state === "blocked" && buyState?.message) {
    const stop = el("p", "shop__blocked", buyState.message);
    const panel = el("a", "shop__blocked-link", "Your limits");
    panel.href = "#responsible";
    stop.append(document.createTextNode(" "), panel);
    body.append(stop);
  }

  if (isDev) {
    const free = el("button", "shop__dev", `Dev: +5 ${product.id}`);
    free.type = "button";
    free.addEventListener("click", async () => {
      if (!wallet.isConnected()) await wallet.connect();
      addHeld(wallet.getAddress(), product.id, 5);
      paint();
    });
    body.append(free);
  }

  zone.append(productShot(product), body);
  lines.push({ price, buy, product });
  return zone;
}

function renderShop() {
  const products = productsOf(pricing);

  /* SELF-EXCLUSION CLOSES THE SHOP, IT DOES NOT JUST REFUSE THE BUTTON.
     `mayBuy` already blocks a purchase, so a products list with live prices and a
     Buy that always says no would be technically safe and completely wrong —
     somebody who has asked not to be sold to should not be shown a shop. The
     panel below still renders, because that is where they can see the exclusion
     and their own statement. */
  const excluded = care.exclusion(wallet.getAddress());
  if (excluded) {
    shopMount.replaceChildren(
      el("p", "shop__closed",
        excluded === "forever"
          ? "You have closed the shop to yourself. Nothing is for sale here."
          : `You have closed the shop to yourself until ${care.dateText(excluded)}. ` +
            "Nothing is for sale here until then."),
      el("p", "shop__note",
        "Duels, the campaign, Daglabs and the lore are all unaffected and always free.")
    );
    return;
  }

  // A quote survives a reload within its ten minutes, so a refresh in the
  // middle of paying resumes rather than silently re-pricing.
  quote ??= savedQuote(pricing, wallet.getAddress());
  if (quote && quoteExpired(quote)) {
    quote = null;
    clearQuote();
  }

  const lines = [];
  const rows = products.map((p) => renderProduct(p, lines));

  if (!products.length) {
    shopMount.replaceChildren(
      el("p", "shop__price-bad", "Prices unavailable — nothing can be sold right now.")
    );
    return;
  }

  const note = el("p", "shop__note",
    "The dollar price is fixed; the KAS amount follows the market. " +
      "Half of every purchase is burned. " +
      "Nothing is charged in this build — the payment step is a stub.");

  shopMount.replaceChildren(...rows, note, renderBurnPanel());

  for (const l of lines) paintPrice(l.price, l.buy, l.product);
  /* ONE timer for every line. Repainted on the rate's own cache window, so the
     figures on screen are never more than one cache period behind the market
     and both products are recomputed from the same reading. */
  clearInterval(rateTimer);
  rateTimer = setInterval(() => {
    for (const l of lines) paintPrice(l.price, l.buy, l.product);
  }, pricing.rateCacheSeconds * 1000);
}

/**
 * The burn panel, under the products.
 *
 * It sits here rather than beside a price because it is not a fact about one
 * product — it is the running total for the address every purchase pays into,
 * and it is the same counter the home page prints. The label says "to the burn
 * address" and not "by Daglings", which is a distinction the top of js/burn.js
 * explains and which matters: anyone can send there.
 */
function renderBurnPanel() {
  const panel = el("section", "burnpanel framed cut");
  const inner = el("div", "framed__in cut");
  inner.append(
    el("h2", "burnpanel__title", "Burned so far"),
    el("p", "burnpanel__lead",
      "Half of every purchase goes to Kaspa's burn address — an address with " +
        "no key, that nobody can spend from. This is its balance."),
  );
  const counter = el("div", "burn");
  inner.append(counter);
  panel.append(inner);
  mountBurnCounter(counter, { label: "KAS at the burn address" });
  return panel;
}

function renderInventory() {
  const address = wallet.getAddress();
  const packs = owned();
  const decks = address ? heldOf(address, "starter") : 0;
  const total = packs + decks;

  const head = el("div", "inv__head");
  head.append(el("h2", "inv__title", "Your sealed"));
  head.append(el("p", "inv__count", total === 1 ? "1 sealed" : `${total} sealed`));

  /* "OPEN ANOTHER" LIVES HERE, AND ONLY HERE.
     It came off the pack-reveal summary bar, where it sat as the one primary
     button directly under a fresh pull — the monetisation cue the livestream
     streak study (PMC, 2026) found streaks forming around, rather than around
     rarity. Nothing is harder now: this is one tap, the same as the pack slot
     below it, and it is on a page that also shows the price and the odds.

     It appears only when there is genuinely another pack held, so it is never an
     invitation to buy one — it opens something already owned. */
  if (packs > 0) {
    const another = el("button", "inv__again", packs === 1 ? "Open it" : "Open another");
    another.type = "button";
    another.addEventListener("pointerenter", warmSfx, { once: true });
    another.addEventListener("click", () => openOne());
    head.append(another);
  }

  const row = el("div", "inv__row");
  if (!total) {
    row.append(
      el("p", "inv__empty",
        wallet.isConnected()
          ? "Nothing sealed. Buy something above."
          : "Connect a wallet to buy and hold packs.")
    );
  } else {
    for (let i = 0; i < Math.min(packs, 12); i++) {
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
    if (packs > 12) row.append(el("p", "inv__more", `+${packs - 12} more packs`));

    /* STARTER DECKS ARE HELD BUT NOT OPENABLE, and the slot says so rather
       than looking like a button that does nothing. RULES §2 makes each
       variant a fixed curated list; those lists do not exist yet, so there is
       nothing for an opening to deal — which is also why the product is no
       longer on sale (`available: false` in data/pricing.json).

       THE SLOT STAYS ANYWAY. Withdrawing a product must not make one that
       somebody already holds disappear out of their inventory; the name comes
       from `allProductsOf`, which lists the withdrawn ones too, so it cannot
       drift from the file. */
    const deckName = allProductsOf(pricing).find((p) => p.id === "starter")?.name ?? "Starter Deck";
    for (let i = 0; i < Math.min(decks, 6); i++) {
      const slot = el("div", "inv__slot inv__slot--locked");
      const stack = el("div", "deckshot deckshot--small");
      stack.append(buildDeckStack({ label: `${deckName}, sealed` }));
      slot.append(stack, el("span", "inv__locked", "Opening not built yet"));
      row.append(slot);
    }
    if (decks > 6) row.append(el("p", "inv__more", `+${decks - 6} more decks`));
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

/**
 * Open a held pack.
 *
 * @param {object} [o]
 * @param {boolean} [o.acknowledged]  the cool-down screen has just been read, so
 *   do not put it up again. WITHOUT THIS IT LOOPS: `needsCooldown` is true for as
 *   long as the count sits on a multiple of three, and the count only moves when a
 *   pack is actually consumed — so "continue" would come straight back to the same
 *   screen, forever.
 */
function openOne({ acknowledged = false } = {}) {
  warmSfx();
  const address = wallet.getAddress();
  if (!address) return;

  /* THE COOL-DOWN IS CHECKED BEFORE THE PACK OPENS, not after.
     rec 9: "Enforce a short cool-down screen summarising session spend after,
     e.g., 3 packs in 10 minutes." The 2026 sequential study of 490 livestreamed
     openings (PMC) found 93.1% happened inside multi-opening streaks, forming in
     response to monetisation cues and continuing with a "momentum-like" pattern.
     A screen that arrives between packs is a brake on that momentum; one that
     arrives after the tenth is a receipt. */
  if (!acknowledged && care.needsCooldown(address)) {
    showCooldown(address, () => openOne({ acknowledged: true }));
    return;
  }

  const seq = new PackOpening({
    mount: openMount,
    species,
    front: FRONT,
    force,
    /* THE OPENING IS COUNTED WHERE THE PACK IS ACTUALLY CONSUMED, inside `take`,
       and not when this function runs. The sequence opens on a SEALED pack that
       can be looked at and walked away from (js/open.js, runSealed) — counting on
       arrival would have the cool-down triggered by curiosity. */
    take: () => {
      const got = takePack(address);
      if (got) care.recordOpen(address);
      return got;
    },
    mint: (cards) => mint(address, cards),
    onDone: paint,
    /* `onAgain` IS GONE, because the reveal screen's "Open another" is gone with
       it. Opening the next pack is a decision that belongs here, on the shop,
       next to a price and an odds panel — not under a card that is still warm.
       See finish() in js/open.js for the streak study that is the reason, and
       renderInventory() below for where the control went. */
  });
  seq.start();
}

/* ------------------------------------------------------------- cool-down ----
   THE PAUSE BETWEEN PACKS, and everything about it is chosen to be a brake and
   not a cue.

   NO COUNTDOWN. "Don't use countdown timers" is on the never-build list, and
   although a cooling-off clock is a brake rather than pressure, a ticking number
   on a purchase screen is a ticking number. So there is no timer and no lock: the
   screen has to be READ and dismissed, which is the friction, and then the pack
   opens. Somebody who wants to carry on can; they just cannot do it without
   having been told what the last ten minutes cost.

   NO "ARE YOU SURE", EITHER. A dialogue that guilts somebody into stopping is a
   dark pattern pointed the other way, and rec 12's caution about notifications
   ("non-guilt-tripping") applies to this screen for the same reason. It states
   figures and offers both doors. */
function showCooldown(address, onContinue) {
  const s = care.sessionSummary(address);

  const overlay = el("div", "cooldown");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "A pause");

  const box = el("div", "cooldown__box framed cut");
  const inner = el("div", "framed__in cut");

  inner.append(
    el("p", "cooldown__kicker", "A pause"),
    el("h2", "cooldown__title",
      `${s.opens} packs in the last ${s.windowMinutes} minutes.`)
  );

  /* THE FIGURES, IN FIAT. A cost stated in a unit the buyer does not think in is
     the dark pattern the FTC's Genshin order named, so there is no KAS on this
     screen at all — and no "worth", which is the first never-build item. */
  const rows = el("dl", "cooldown__rows");
  const row = (k, v) => {
    rows.append(el("dt", null, k), el("dd", null, v));
  };
  row(`Spent in the last ${s.windowMinutes} minutes`, care.money(s.usd));
  row("Spent this month", care.money(s.monthUsd));
  if (s.cap != null) {
    row("Your monthly cap", `${care.money(s.cap)} — ${care.money(Math.max(0, s.cap - s.monthUsd))} left`);
  }
  inner.append(rows);

  inner.append(
    el("p", "cooldown__note",
      "Packs are optional and the game is free. Nothing here expires and no " +
        "offer is going anywhere.")
  );

  const actions = el("div", "cooldown__row");
  const stop = el("button", "btn btn--primary cut", "Stop for now");
  stop.type = "button";
  const on = el("button", "btn cut", "Open the pack");
  on.type = "button";
  /* STOP IS THE PRIMARY BUTTON. It is the only place on the site where the
     restraint gets the weight, and it should: this screen exists because somebody
     is three packs into ten minutes. Carrying on is one tap either way. */
  actions.append(stop, on);
  inner.append(actions);

  const limits = el("a", "cooldown__limits", "Set a monthly cap, or take a break");
  limits.href = "#responsible";
  inner.append(limits);

  box.append(inner);
  overlay.append(box);
  document.body.append(overlay);

  const close = () => overlay.remove();
  stop.addEventListener("click", close);
  limits.addEventListener("click", close);
  on.addEventListener("click", () => {
    close();
    onContinue();
  });
}

/* --------------------------------------------------- responsible play panel --
   Rec 21: a monthly spend cap, a purchase history in fiat, and self-exclusion.
   The rules the controls follow — lowering a cap is immediate, raising it waits,
   an exclusion cannot be lifted early — are in js/responsible.js, along with why.

   IT SAYS WHAT IT IS. These are browser-side limits today, and a spend cap that
   a private window walks past is worth stating plainly rather than presenting as
   protection. The server's half is named. */
function renderResponsible() {
  const host = document.getElementById("responsible-mount");
  if (!host) return;

  const address = wallet.getAddress();
  const panel = el("section", "care framed cut");
  panel.id = "responsible";
  const inner = el("div", "framed__in cut");

  inner.append(
    el("h2", "care__title", "Your limits"),
    el("p", "care__lead",
      "Set a monthly cap, see what you have spent, or close the shop to " +
        "yourself. The game stays free and open either way.")
  );

  if (!address) {
    inner.append(
      el("p", "care__none",
        "Connect a wallet to set a cap or see your purchases — limits are kept " +
          "per address.")
    );
    panel.append(inner);
    host.replaceChildren(panel);
    return;
  }

  inner.append(renderCap(address), renderHistory(address), renderExclusion(address));

  /* The honest caveat, at the bottom of the panel rather than hidden in a
     tooltip. */
  inner.append(
    el("p", "care__caveat",
      "These limits are stored in this browser, so clearing its data clears " +
        "them. When purchases go through a server they will be held there " +
        "instead, which is where a limit has to live to mean anything.")
  );

  panel.append(inner);
  host.replaceChildren(panel);
}

function renderCap(address) {
  const box = el("div", "care__block");
  const current = care.cap(address);
  const pending = care.pendingCap(address);
  const spent = care.spentThisMonth(address);

  box.append(el("h3", "care__h", "Monthly spend cap"));
  box.append(
    el("p", "care__now",
      current == null
        ? `No cap set. You have spent ${care.money(spent)} this month.`
        : `${care.money(current)} a month. ${care.money(spent)} spent, ` +
          `${care.money(Math.max(0, current - spent))} left.`)
  );

  if (pending) {
    /* A DATE, NEVER A COUNTDOWN. See the note at the top of js/responsible.js. */
    const line = el("p", "care__pending");
    line.append(
      document.createTextNode(
        pending.removing
          ? `Removing your cap on ${care.dateText(pending.at)}. `
          : `Raising it to ${care.money(pending.usd)} on ${care.dateText(pending.at)}. `
      )
    );
    const undo = el("button", "care__undo", "Cancel that");
    undo.type = "button";
    undo.addEventListener("click", () => {
      care.cancelPendingCap(address);
      paint();
    });
    line.append(undo);
    box.append(line);
  }

  const form = el("form", "care__form");
  const label = el("label", "care__label", "Set a cap, in dollars a month");
  const input = el("input", "care__input");
  input.type = "number";
  input.min = "0";
  input.step = "1";
  input.inputMode = "numeric";
  input.placeholder = current == null ? "e.g. 20" : String(current);
  input.id = "care-cap";
  label.htmlFor = input.id;

  const set = el("button", "btn btn--primary cut", "Set cap");
  set.type = "submit";
  const clear = el("button", "btn cut", "Remove cap");
  clear.type = "button";

  /* WHAT THE PANEL LAST SAID LIVES IN PAGE STATE, NOT ON THIS NODE.
     Writing the message onto `say` and then calling paint() writes to a node that
     has already been thrown away — paint() rebuilds this whole panel, so the
     element the handler is holding is not the one on screen. It showed as the
     confirmation simply never appearing.

     This is the same trap `buyState` at the top of this file exists for, and its
     note says so in as many words. It has now bitten twice. */
  const say = el("p", "care__said");
  if (capSaid) say.textContent = capSaid;
  else say.hidden = true;

  const applyResult = (res) => {
    capSaid =
      res.applied === "now"
        ? "Done — that applies straight away."
        : `Asked for. Lowering a cap is immediate; raising or removing one takes ` +
          `effect on ${care.dateText(res.at)}, so a limit cannot be lifted the ` +
          `moment it starts to bind.`;
    paint();
  };

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = Number(input.value);
    if (!Number.isFinite(v) || v < 0) {
      capSaid = "That is not an amount.";
      paint();
      return;
    }
    applyResult(care.setCap(address, v));
  });
  clear.addEventListener("click", () => applyResult(care.setCap(address, null)));

  const row = el("div", "care__row");
  row.append(set, clear);
  form.append(label, input, row);
  box.append(form, say);

  box.append(
    el("p", "care__why",
      "Lowering a cap applies at once. Raising or removing one waits a day — a " +
        "limit you can lift the moment it binds is not a limit.")
  );
  return box;
}

function renderHistory(address) {
  const box = el("div", "care__block");
  const rows = care.history(address);

  box.append(
    el("h3", "care__h", "What you have spent"),
    el("p", "care__now",
      `${care.money(care.spentThisMonth(address))} this month · ` +
        `${care.money(care.spentEver(address))} in total`)
  );

  if (!rows.length) {
    box.append(el("p", "care__none", "No purchases in this browser."));
    return box;
  }

  /* IN FIAT, with the KAS beside it rather than instead of it. The dollar figure
     is the price; the KAS is what the payment carried, and both belong on a
     statement somebody might be arguing a refund from. */
  const list = el("ul", "care__history");
  for (const h of rows.slice(0, 20)) {
    const li = el("li", "care__entry");
    li.append(
      el("span", "care__when", care.stampText(h.at)),
      el("span", "care__what", h.name),
      el("span", "care__usd", care.money(h.usd)),
      el("span", "care__kas", `${Number(h.kas).toFixed(2)} KAS`)
    );
    list.append(li);
  }
  box.append(list);
  if (rows.length > 20) {
    box.append(el("p", "care__none", `${rows.length - 20} older purchases not shown.`));
  }
  return box;
}

function renderExclusion(address) {
  const box = el("div", "care__block");
  box.append(el("h3", "care__h", "Close the shop to yourself"));

  const until = care.exclusion(address);
  if (until) {
    box.append(
      el("p", "care__now",
        until === "forever"
          ? "The shop is closed to you. This does not lift."
          : `The shop is closed to you until ${care.dateText(until)}.`),
      el("p", "care__why",
        "It cannot be ended early, which is the point of it. Trading is closed " +
          "too. Everything free — duels, the campaign, the catalogue, the lore — " +
          "is unaffected.")
    );
    return box;
  }

  box.append(
    el("p", "care__now",
      "Stop yourself buying anything for a while. The free game is unaffected."),
    el("p", "care__why",
      "It cannot be ended early. That is what makes it worth using, and it is " +
        "why it asks twice.")
  );

  const row = el("div", "care__row");
  for (const days of care.EXCLUSION_DAYS) {
    const b = el("button", "btn cut", `${days} days`);
    b.type = "button";
    b.addEventListener("click", () => askExclude(address, days, `${days} days`));
    row.append(b);
  }
  const forever = el("button", "btn cut care__forever", "Permanently");
  forever.type = "button";
  forever.addEventListener("click", () => askExclude(address, "forever", "permanently"));
  row.append(forever);
  box.append(row);
  return box;
}

/**
 * Confirm an exclusion.
 *
 * IT ASKS TWICE, and it is the only thing on this site that does. Everything else
 * here is either reversible or cheap to redo; this one cannot be undone at all, so
 * a mis-tap has to be survivable. The confirmation is built rather than a
 * `confirm()` because this is the one dialogue on the page whose wording matters.
 */
function askExclude(address, days, label) {
  const overlay = el("div", "cooldown");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "Confirm closing the shop");

  const box = el("div", "cooldown__box framed cut");
  const inner = el("div", "framed__in cut");
  inner.append(
    el("p", "cooldown__kicker", "Confirm"),
    el("h2", "cooldown__title", `Close the shop to yourself ${label}?`),
    el("p", "cooldown__note",
      days === "forever"
        ? "This does not lift, and there is no way to reverse it here. Trading closes too."
        : `This lifts on ${care.dateText(Date.now() + days * 86400000)} and not before. ` +
          "Trading closes too."),
    el("p", "cooldown__note",
      "Everything free stays open: duels, the campaign, Daglabs and the lore.")
  );

  const row = el("div", "cooldown__row");
  const yes = el("button", "btn btn--primary cut", "Yes, close it");
  yes.type = "button";
  const no = el("button", "btn cut", "Cancel");
  no.type = "button";
  row.append(yes, no);
  inner.append(row);
  box.append(inner);
  overlay.append(box);
  document.body.append(overlay);

  no.addEventListener("click", () => overlay.remove());
  yes.addEventListener("click", () => {
    care.exclude(address, days);
    overlay.remove();
    paint();
  });
}

function paint() {
  renderShop();
  renderInventory();
  renderResponsible();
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

} /* end of the 18+ guard — see the note beside `const adult` at the top. */
