/**
 * DAGLINGS — product pricing.
 *
 * ==========================================================================
 * A PRODUCT COSTS A FIXED NUMBER OF DOLLARS. IT IS PAID IN KAS.
 * ==========================================================================
 *
 * The dollar price is fixed and the KAS amount moves with the market. That
 * ordering is the whole design, and everything awkward in this file follows
 * from it:
 *
 *   * The price shown has to be LIVE, because the number a buyer reads goes
 *     out of date on its own.
 *   * The price CHARGED has to be FROZEN, because a payment takes longer than
 *     a tick and nobody can pay a number that is still moving.
 *
 * So there are two things here and they are not the same thing. A RATE is what
 * the market says right now, cached for a minute and allowed to be a little
 * stale for display. A QUOTE is a rate that has been locked: an exact KAS
 * amount, the rate it came from, a timestamp, and ten minutes to pay it in.
 * The payment request carries the quote's amount and nothing else.
 *
 * ONE RULE ABOVE ALL: NEVER CHARGE ON A GUESSED PRICE. `rateFor Display` may
 * fall back to the last good value it saw, because a slightly old number with
 * a "~" in front of it is better than a blank where the price goes.
 * `lockQuote` may not: it forces a fresh fetch and REFUSES if it does not get
 * one. A buyer being told to try again is a bad minute; a buyer charged on a
 * rate nobody can vouch for is a refund and a support thread.
 *
 * ==========================================================================
 * THE SERVER DOES NOT TRUST ANY OF THIS.
 * ==========================================================================
 *
 * Everything in this file runs in the buyer's browser, so all of it is
 * suggestion. The mint server computes its own rate, from the same source, at
 * the moment the quote is issued, and settles against its own number. The full
 * rule is written up in HANDOFF under "The mint server's side of a quote" —
 * it is a server contract, not a client one, and it is recorded there because
 * this file cannot enforce it.
 *
 * ==========================================================================
 *
 * `data/pricing.json` is the single place the prices live. It holds a LIST of
 * products — a booster and a starter deck today — and changing what one costs
 * is one edit to its `usd` in that file, on both sides: the server reads the
 * same file, which is why the numbers the server needs (`serverTolerance`,
 * `quoteTtlSeconds`) are in it rather than in this module.
 *
 * NOTHING IN HERE KNOWS WHAT A PRODUCT IS. It takes an id, looks up a dollar
 * figure, and quotes it. A third product is a JSON entry and no code at all —
 * which is the test that the rate and quote machinery really is shared rather
 * than merely called twice.
 *
 * Pure apart from `fetch` and `localStorage`, both of which are behind their
 * own functions, so the maths is testable on its own.
 */

/** Where the config lives. One file, both sides. */
const CONFIG_URL = "data/pricing.json";

/* Sensible values if data/pricing.json cannot be read at all. They exist so
   the page renders something rather than throwing; note that `products` is
   NOT defaulted — a product with a guessed price is exactly what this module
   exists to prevent, so a missing config means an empty shop rather than a
   priced one. */
const FALLBACK = {
  products: [],
  burnShare: 0.5,
  rateCacheSeconds: 60,
  quoteTtlSeconds: 600,
  serverTolerance: 0.01,
  kasDecimals: 8,
  displayDecimals: 2,
  rate: {
    source: "coingecko",
    url: "https://api.coingecko.com/api/v3/simple/price?ids=kaspa&vs_currencies=usd",
    path: ["kaspa", "usd"],
  },
};

let configPromise = null;

/** @returns {Promise<object>} data/pricing.json, fetched once per page. */
export function loadPricing() {
  configPromise ??= fetch(CONFIG_URL)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((c) => ({ ...FALLBACK, ...c }))
    .catch((e) => {
      console.warn(`[pricing] ${CONFIG_URL} unreadable (${e.message}) — no price will be shown.`);
      return { ...FALLBACK };
    });
  return configPromise;
}

/**
 * The products that can actually be BOUGHT, in the order the file lists them —
 * which is the order the shop shows them in.
 *
 * Two ways to be left out, and they are different kinds of thing:
 *
 *   `available: false` — DELIBERATE. The entry stays in the file because its
 *   price is decided; only the selling is not. The starter deck is here: RULES
 *   §2 makes each variant a fixed curated list, those lists do not exist, and
 *   a product that can be bought and not opened is not one to leave on a shelf.
 *   Silent, because it is a decision rather than a fault.
 *
 *   No usable price — A FAULT, and it says so. An entry that cannot be priced
 *   must not be rendered at zero.
 *
 * `productById` derives from this, so an unavailable product cannot be quoted
 * or paid for either — the gate is one flag in one place rather than a hidden
 * card with a live Buy behind it.
 */
export function productsOf(cfg) {
  return (cfg.products ?? []).filter((p) => {
    if (p?.available === false) return false;
    if (p?.id && p.usd > 0) return true;
    console.warn(`[pricing] product ${p?.id ?? "(unnamed)"} has no usable price — not offered.`);
    return false;
  });
}

/**
 * Every product the file lists, sellable or not. For anything that has to NAME
 * a product rather than sell it — an inventory slot for something bought
 * before it was withdrawn, say.
 */
export const allProductsOf = (cfg) => (cfg.products ?? []).slice();

export const productById = (cfg, id) => productsOf(cfg).find((p) => p.id === id) ?? null;

/* ------------------------------------------------------------------ maths --
   Separated from everything that touches the network so it can be reasoned
   about, and tested, on its own. */

/**
 * KAS to charge for a dollar amount, at a rate, in sompi-precision.
 *
 * ROUNDED UP, not to nearest. KAS carries 8 decimals, so 8 is the finest the
 * chain can express and a rounded-down amount is a buyer paying very slightly
 * less than two dollars. The overshoot is at most one sompi — a hundred
 * millionth of a cent — and it is on the right side of the line.
 */
export function kasFor(usd, usdPerKas, decimals = 8) {
  if (!(usdPerKas > 0)) return null;
  const f = 10 ** decimals;
  return Math.ceil((usd / usdPerKas) * f) / f;
}

/** The share of a payment that is burned, at the same precision. */
export function burnFor(kas, share, decimals = 8) {
  const f = 10 ** decimals;
  return Math.ceil(kas * share * f) / f;
}

/**
 * The display form. TWO DECIMALS, always, including the trailing zeros.
 *
 * The charged amount keeps all eight; this is only ever what is printed. They
 * can differ by up to half a hundredth of a KAS and that is fine and visible
 * — the confirm panel prints the exact amount alongside, so nobody pays a
 * number they were not shown.
 */
export function showKas(kas, decimals = 2) {
  return kas == null ? null : kas.toFixed(decimals);
}

/** "$2.00". Two decimals because it is a dollar price and it is exact. */
export const showUsd = (usd) => `$${Number(usd).toFixed(2)}`;

/* ------------------------------------------------------------------ rates --
   THE CACHE IS TWO-LAYER AND THE LAYERS MEAN DIFFERENT THINGS.

   In memory: this page load's rate, good for `rateCacheSeconds`. A hit here
   is a genuinely current price.

   In localStorage: THE LAST GOOD VALUE EVER SEEN, with the time it was seen.
   This is the fallback, and it exists so a reader who opens the shop while
   CoinGecko is having a bad minute sees "~41.30 KAS" rather than a hole in
   the page. It is explicitly marked stale wherever it is used, and it can
   never be locked into a quote. */

const LAST_GOOD_KEY = "daglings.rate.v1";

let memo = null; // { usdPerKas, at }
let inFlight = null;

function readLastGood() {
  try {
    const raw = localStorage.getItem(LAST_GOOD_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    return typeof v?.usdPerKas === "number" && v.usdPerKas > 0 ? v : null;
  } catch {
    return null;
  }
}

function writeLastGood(rate) {
  try {
    localStorage.setItem(LAST_GOOD_KEY, JSON.stringify(rate));
  } catch {
    /* Private browsing, or blocked site data. The in-memory cache still works
       for this page load; only the cross-reload fallback is lost. */
  }
}

/** Walk `path` into the response body. Keeps the endpoint's shape in the config. */
function pick(body, path) {
  let v = body;
  for (const key of path) v = v?.[key];
  return typeof v === "number" && v > 0 ? v : null;
}

/**
 * Ask the market. One request at a time — a page that renders the price in
 * two places must not make two calls, and CoinGecko's free tier rate-limits.
 *
 * NOT cached by the service worker: the URL is cross-origin and sw.js returns
 * early for any origin but ours, so this never touches a cache we control.
 * That is the right answer for a price and is worth knowing before anyone
 * "fixes" it by adding the host to CHAIN_PATHS — which would do nothing,
 * because that check runs after the origin check.
 */
async function fetchRate(cfg) {
  inFlight ??= (async () => {
    try {
      const res = await fetch(cfg.rate.url, { cache: "no-store" });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      const usdPerKas = pick(await res.json(), cfg.rate.path);
      if (!usdPerKas) throw new Error("no usable price in the response");
      const rate = { usdPerKas, at: Date.now(), source: cfg.rate.source };
      memo = rate;
      writeLastGood(rate);
      return rate;
    } catch (e) {
      console.warn(`[pricing] rate lookup failed: ${e.message}`);
      return null;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/**
 * The rate to PRINT.
 *
 * Fresh if it can be, cached if it was recent, last-good if that is all there
 * is, and null if there has never been one. `stale` is true for anything but
 * a rate fetched inside the cache window, and the caller is expected to show
 * it as approximate when it is.
 *
 * @returns {Promise<{usdPerKas: number, at: number, stale: boolean}|null>}
 */
export async function rateForDisplay(cfg) {
  const ttl = cfg.rateCacheSeconds * 1000;
  if (memo && Date.now() - memo.at < ttl) return { ...memo, stale: false };
  const fresh = await fetchRate(cfg);
  if (fresh) return { ...fresh, stale: false };
  const last = memo ?? readLastGood();
  return last ? { ...last, stale: true } : null;
}

/* ----------------------------------------------------------------- quotes --
   A quote is the promise. It is written down so that what is displayed, what
   is paid and what the server is told are one number rather than three
   readings of a moving one. */

const QUOTE_KEY = "daglings.quote.v1";

/**
 * Lock a price.
 *
 * ALWAYS FETCHES. Not the cache, not the last-good value, not the number
 * already on screen — the rate under a quote has to be one somebody can
 * point at. Returns null when the market cannot be reached, and the caller
 * must then show the unavailable state rather than falling back to anything.
 *
 * A quote NAMES ITS PRODUCT. There are two now, at different prices, and a
 * quote that only carried an amount would be a receipt with no idea what it
 * bought — the ledger could credit the wrong thing and the arithmetic would
 * still check out.
 *
 * @param {object} cfg  from loadPricing()
 * @param {string} address  who the quote is for; a quote is not transferable
 * @param {string} productId  which product, from data/pricing.json
 * @returns {Promise<object|null>}
 */
export async function lockQuote(cfg, address, productId) {
  const product = productById(cfg, productId);
  if (!product) return null;
  const rate = await fetchRate(cfg);
  if (!rate) return null;

  const kas = kasFor(product.usd, rate.usdPerKas, cfg.kasDecimals);
  if (kas == null) return null;

  const quote = {
    id: `q_${rate.at.toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    address,
    product: product.id,
    productName: product.name,
    usd: product.usd,
    usdPerKas: rate.usdPerKas,
    kas,
    burnKas: burnFor(kas, cfg.burnShare, cfg.kasDecimals),
    source: rate.source,
    at: rate.at,
    expiresAt: rate.at + cfg.quoteTtlSeconds * 1000,
  };
  saveQuote(quote);
  return quote;
}

export const quoteExpired = (q, now = Date.now()) => !q || now >= q.expiresAt;

/** Whole seconds left on a quote, floored at zero. */
export const secondsLeft = (q, now = Date.now()) =>
  q ? Math.max(0, Math.ceil((q.expiresAt - now) / 1000)) : 0;

/** "9:58" — for the countdown beside a locked quote. */
export function showCountdown(seconds) {
  const m = Math.floor(seconds / 60);
  return `${m}:${String(seconds - m * 60).padStart(2, "0")}`;
}

/* Persisted so a reload in the middle of paying does not silently re-price the
   pack. It still expires on its own clock; reloading buys no extra time. */
function saveQuote(q) {
  try {
    localStorage.setItem(QUOTE_KEY, JSON.stringify(q));
  } catch {
    /* in-memory only for this page load */
  }
}

export function savedQuote(cfg, address) {
  try {
    const q = JSON.parse(localStorage.getItem(QUOTE_KEY) ?? "null");
    // An expired one is not a quote, and one issued to another address is not
    // this buyer's. Either way: nothing to resume.
    if (!q || q.address !== address || quoteExpired(q)) return null;
    /* And a quote for a product that is no longer offered, or whose dollar
       price has moved since, is not resumable either — the page would be
       holding somebody to a number the shop has stopped naming. Ten minutes
       is short, but a deploy fits inside it. */
    const product = productById(cfg, q.product);
    if (!product || product.usd !== q.usd) return null;
    return q;
  } catch {
    return null;
  }
}

export function clearQuote() {
  try {
    localStorage.removeItem(QUOTE_KEY);
  } catch {
    /* nothing to do */
  }
}
