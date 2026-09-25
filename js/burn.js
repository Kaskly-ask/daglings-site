/**
 * DAGLINGS — the burn counter.
 *
 * Half of every purchase goes to Kaspa's burn address: an address with no
 * private key, which nobody can spend from. Nothing that arrives there ever
 * leaves, so **its balance is a running total of everything ever burned to
 * it** — no indexing, no history walk, one number.
 *
 * ==========================================================================
 * THE ONE HONESTY PROBLEM, AND HOW THIS MODULE HANDLES IT
 * ==========================================================================
 *
 * That balance is not OUR total. It is everybody's. The burn address is a
 * public Kaspa address and anyone can send to it, so the number below is
 * "KAS burned to this address", full stop — it is not "KAS burned by
 * Daglings", and it must never be labelled as if it were. Separating the two
 * needs a transaction history filtered by sender, which is a different and
 * much heavier query, and which cannot start until the treasury exists.
 * Every caller here passes its own label and the shop and the home page both
 * say "to the burn address".
 *
 * ==========================================================================
 * AND THE ONE COPY RULE: THIS IS PROVENANCE AND COST, NEVER SUPPLY OR VALUE.
 * ==========================================================================
 *
 * BURN-FRAME-RULE-BEGIN
 * (That marker exempts this block from the scanner in scripts/odds.test.mjs,
 * which bans these phrasings across every burn surface. Writing the rule means
 * naming what it bans; grep the marker to find every exemption on the repo.)
 *
 * A burn total is a fact about what a card cost to mine and about where that
 * money went. It is NOT a supply statistic and must never be dressed as one.
 * docs/RESEARCH_TCG_RETENTION.md rec 7 is explicit: never pair it with price,
 * "deflation", "supply shock" or holder-benefit language; its first "not to do"
 * is keeping the token price out of the game loop at all. The precedents are the
 * UK Gambling Commission's Sorare prosecution and the ESRB's AO 18+ rating for
 * Gods Unchained — a cosmetic stat marketed as a reason to expect value stops
 * being a cosmetic stat and starts being a financial promise.
 *
 * So no caller may pass a label, and no page may write copy around this
 * counter, that says or implies:
 *
 *   * anything about total supply, circulating or otherwise
 *   * "deflationary", "scarce", "fewer coins", "removed from circulation"
 *   * what a Dagling, a pack or a collection might be worth
 *   * any benefit a holder gets from the burn having happened
 *
 * The home page carried "gone from the supply for good" and "a burn is the only
 * subtraction Kaspa knows" for a while. Both were true. Both were the wrong
 * frame, and index.html now has this rule written out beside the section.
 * BURN-FRAME-RULE-END
 *
 * Three more rules, all of them the same rule:
 *
 *   NEVER A FAKE NUMBER. No seeded value, no last-good fallback, no zero
 *   standing in for "we do not know". A balance is a claim about the chain
 *   and there is exactly one source for it. While it is loading the counter
 *   shows a dash; if the lookup fails it says so and keeps showing the dash.
 *   This is deliberately stricter than the price line in js/pricing.js, which
 *   MAY fall back to its last good rate — a stale exchange rate is still
 *   roughly true, where a stale burn total is a lie about the chain that gets
 *   worse every minute.
 *
 *   ONE FETCH PER PAGE. The home page and the shop both mount a counter, and
 *   in principle a page could mount several; they share one in-flight request
 *   and one cached answer.
 *
 *   NOT CACHED BY THE SERVICE WORKER. api.kaspa.org is cross-origin and sw.js
 *   returns early for any origin but ours, so this can never be served stale
 *   from a cache we control. That is the right answer for a chain read and is
 *   worth knowing before anyone "fixes" it by adding the host to CHAIN_PATHS,
 *   which would do nothing — that check runs after the origin check.
 *
 * ==========================================================================
 *
 * `data/chain.json` holds the addresses and the endpoint. api.kaspa.org is
 * the public REST API the Kaspa project runs; the site had no chain API of
 * its own to reuse, because js/wallet.js is a stub that reads localStorage
 * and nothing here has ever made a chain request before this.
 */

const CHAIN_URL = "data/chain.json";

/** Refetched at most this often. The chain is not in a hurry. */
const CACHE_MS = 60_000;

let chainPromise = null;

/** @returns {Promise<object|null>} data/chain.json, fetched once per page. */
export function loadChain() {
  chainPromise ??= fetch(CHAIN_URL)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .catch((e) => {
      console.warn(`[burn] ${CHAIN_URL} unreadable (${e.message}) — no burn total will be shown.`);
      return null;
    });
  return chainPromise;
}

/* ------------------------------------------------------------- the total -- */

let memo = null; // { kas, at }
let inFlight = null;

/**
 * KAS held at the burn address.
 *
 * @param {object} chain  from loadChain()
 * @param {boolean} [force]  ignore the cache
 * @returns {Promise<{kas: number, at: number}|null>} null means UNKNOWN, and
 *   unknown is a state the UI has to render as unknown. It is never 0.
 */
export async function burnedTotal(chain, force = false) {
  if (!chain?.burn?.address || !chain?.api?.balance) return null;
  if (!force && memo && Date.now() - memo.at < CACHE_MS) return memo;

  inFlight ??= (async () => {
    try {
      const url = chain.api.balance.replace("{address}", encodeURIComponent(chain.burn.address));
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      const body = await res.json();
      /* api.kaspa.org answers in sompi, as an integer. Anything that is not a
         finite non-negative number is a shape change, not a balance, and the
         right response to a shape change is to say nothing rather than to
         print whatever parsed. */
      const sompi = Number(body?.balance);
      if (!Number.isFinite(sompi) || sompi < 0) {
        throw new Error("no usable balance in the response");
      }
      memo = { kas: sompi / (chain.api.perKas ?? 1e8), at: Date.now() };
      return memo;
    } catch (e) {
      console.warn(`[burn] balance lookup failed: ${e.message}`);
      return null;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/* ------------------------------------------------------------ formatting -- */

/** Thousands separators, no decimals. A burn total in fractions of a KAS is
    precision nobody reads; the explorer link is there for the exact figure. */
const FMT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
export const showKasTotal = (kas) => FMT.format(Math.floor(kas));

/** kaspa:qqqq…wp4e — the burn address is all q's, so it needs a longer tail
    than a normal address to look like anything at all. */
export function shortAddress(addr, lead = 10, tail = 6) {
  if (!addr) return "";
  return addr.length <= lead + tail ? addr : `${addr.slice(0, lead)}…${addr.slice(-tail)}`;
}

export const explorerUrl = (chain, addr) =>
  `${chain?.explorer?.address ?? "https://explorer.kaspa.org/addresses/"}${addr}`;

/* -------------------------------------------------------------- the view -- */

const el = (tag, className, text) => {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
};

/**
 * Mount a live burn counter into `host`.
 *
 * ONE COMPONENT, TWO PAGES. The shop's burn panel and the home page's Burned
 * section print the same number from the same call, because two counters that
 * could disagree about what has been burned would be worse than one counter in
 * one place. The styles are in css/site.css for the same reason.
 *
 * The three states are the whole component:
 *
 *   loading  an em dash. Not a zero, not a spinner pretending to be a number.
 *   ok       the figure, with separators, and the unit beside it.
 *   failed   the dash stays, and a line says the chain could not be reached.
 *
 * @param {HTMLElement} host
 * @param {object} [opts]
 * @param {string} [opts.label]  what the number is OF. Say "to the burn
 *   address", never "by Daglings" — see the note at the top of this file.
 * @returns {{refresh: () => Promise<void>}}
 */
export function mountBurnCounter(host, opts = {}) {
  const label = opts.label ?? "burned to the burn address";

  const figure = el("p", "burn__figure");
  const num = el("span", "burn__num", "—");
  const unit = el("span", "burn__unit", "KAS");
  figure.append(num, unit);

  const caption = el("p", "burn__label", label);
  const status = el("p", "burn__status");
  status.hidden = true;

  host.replaceChildren(figure, caption, status);

  async function refresh() {
    const chain = await loadChain();
    if (!chain) {
      status.hidden = false;
      status.textContent = "Burn address unavailable.";
      return;
    }
    const total = await burnedTotal(chain);
    if (!total) {
      /* THE DASH STAYS. Whatever was on screen before is not re-shown either:
         if a number is already up it is from this page load and is at most a
         minute old, so it stands; if there was never one, there still is not. */
      status.hidden = false;
      status.textContent = "Couldn't reach the chain just now.";
      return;
    }
    num.textContent = showKasTotal(total.kas);
    status.hidden = true;

    // The address, and a way to go and check the number for yourself. The
    // link is the whole reason a reader has to take any of this on trust
    // rather than on faith.
    if (!host.querySelector(".burn__addr")) {
      const a = el("a", "burn__addr", shortAddress(chain.burn.address));
      a.href = explorerUrl(chain, chain.burn.address);
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.title = chain.burn.address;
      host.append(a);
    }
  }

  refresh();
  return { refresh };
}
