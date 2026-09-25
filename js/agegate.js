/**
 * DAGLINGS — the 18+ gate, on the paid surfaces only.
 *
 * ==========================================================================
 * IT GATES THE SHOP AND TRADING. IT NEVER TOUCHES THE GAME.
 * ==========================================================================
 *
 * docs/RESEARCH_TCG_RETENTION.md rec 4: "18+ age gate on paid packs and trading,
 * **with the free game open to everyone**." The second half is not a softening of
 * the first, it is the design. Battle, Story, Daglabs, Lore, Rules, My Deck and
 * the home page are never gated by anything in this file, and a change that gated
 * one of them would be undoing the recommendation rather than extending it.
 *
 * Why those two surfaces and not others:
 *
 *   SHOP — a paid random pack. Brazil's ECA Digital (Law 15,211/2025, in force
 *   17 March 2026) bans paid loot boxes in games aimed at or likely to be
 *   accessed by minors, with fines up to BRL 50M or 10% of Brazilian revenue.
 *   The FTC's January 2025 HoYoverse order ($20M) bans selling loot boxes to
 *   under-16s without parental consent. The ESRB rated Gods Unchained AO 18+ in
 *   December 2023 over crypto-facilitated gambling, which is the closest
 *   precedent this project has.
 *
 *   TRADING — the UK Gambling Commission charged Sorare in September 2024 with
 *   three counts of providing unlicensed gambling facilities. Daglings' trades
 *   are card-for-card and neither side ever pays (CLAUDE.md), which is a much
 *   better position than Sorare's — but a market in tradable NFTs is the thing
 *   that prosecution is about, and it is an adult activity either way.
 *
 * ==========================================================================
 * THIS IS A SELF-DECLARED GATE. IT IS NOT AGE VERIFICATION.
 * ==========================================================================
 *
 * Somebody who wants past it can click the button, or clear their site data, or
 * open a private window. That is not a flaw to be patched here — it is what a
 * self-declared gate IS, and the honest thing is to say so rather than to let it
 * look like more than it is.
 *
 * **Brazil's ECA Digital explicitly does not accept self-declaration**: it
 * requires verifiable age checks and parental-linked accounts for under-16s. On
 * 9 June 2026 the Federal District court ordered robust age verification, among
 * other things, in all 13 ANCED class actions, with daily fines of BRL 500,000
 * for non-compliance.
 *
 * So what this is: the app-store baseline, in place before any money moves, and
 * the seam that real verification plugs into. What it is not: compliance. The
 * "regulatory must-do before paid packs go live" checklist in
 * docs/AUDIT_2026-09.md carries that, and this gate does not let anybody skip it.
 *
 * ==========================================================================
 * AND "NO" IS A REAL ANSWER, WITH SOMEWHERE TO GO.
 * ==========================================================================
 *
 * A gate whose only button is "yes" is a speed bump with a legal disclaimer
 * attached. This one offers both, remembers either, and sends an under-18 answer
 * to the free game rather than to a dead end — because the free game is genuinely
 * open to them and telling them so is the whole point of gating only two pages.
 *
 * `js/wallet.js` is untouched by all of this. The gate is about who may see a
 * purchase screen; the wallet is about what a connected address holds.
 */

/**
 * Where the answer is kept.
 *
 * EXPORTED so scripts/clicks/harness.mjs can pre-answer the gate for the flows
 * that are about the shop rather than about the gate, instead of retyping the key
 * and drifting from it. Nothing in this module touches the DOM or storage at
 * import time, which is what lets node import it for that.
 */
export const AGE_STORAGE_KEY = "daglings.age.v1";
const STORAGE_KEY = AGE_STORAGE_KEY;

/** @typedef {"over"|"under"|null} Answer */

/**
 * What this browser has said, if anything.
 *
 * Storage throws in private windows and where site data is blocked. A browser
 * that cannot remember the answer is asked again, which is the conservative
 * outcome — the alternative would be treating "I could not read a flag" as
 * "yes".
 *
 * @returns {Answer}
 */
export function readAnswer() {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "over" || v === "under" ? v : null;
  } catch {
    return null;
  }
}

/** @param {Answer} answer */
function writeAnswer(answer) {
  try {
    if (answer) localStorage.setItem(STORAGE_KEY, answer);
  } catch {
    /* Not remembered. The gate will ask again next time, which is correct. */
  }
}

/**
 * Forget the answer. Not wired to any UI — it exists so "I clicked the wrong
 * button" has an answer that is not "clear all site data", and so the
 * responsible-play panel can offer it later.
 */
export function forgetAnswer() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* nothing to do */
  }
}

const el = (tag, className, text) => {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
};

/**
 * What each gated surface is called, and what it is for, in the gate's own words.
 *
 * Per surface rather than one generic sentence, because "you are about to spend
 * money" and "you are about to trade with strangers" are different things to be
 *18 for and a reader deserves to know which one they are being asked about.
 */
const SURFACES = {
  shop: {
    title: "The shop is 18+",
    lead:
      "Packs are a real purchase with a random outcome, so this page is for " +
      "adults only. Everything you can do without spending anything stays open.",
  },
  trade: {
    title: "Trading is 18+",
    lead:
      "Trades move real on-chain cards between wallets, so this page is for " +
      "adults only. Everything you can do without a wallet stays open.",
  },
};

/**
 * Gate a paid surface.
 *
 * Call it BEFORE the page builds anything. When it returns false the caller must
 * mount nothing at all — no price fetch, no wallet read, no burn lookup. A
 * purchase screen that is built and then covered is a purchase screen that has
 * already been shown, and it will flash on a slow connection.
 *
 * @param {object} o
 * @param {"shop"|"trade"} o.surface
 * @param {HTMLElement} [o.mount] the page's placeholder; emptied, not rendered
 *   into — the gate is a modal appended to <body> (see openVeil below)
 * @param {() => void} [o.onPass] called when the gate is cleared in this session,
 *   so the page can build itself without a reload
 * @returns {boolean} true when this browser has already said it is 18 or over
 */
export function gate({ surface, mount, onPass }) {
  const copy = SURFACES[surface];
  if (!copy) {
    /* An unknown surface must NOT fall open. A typo in a caller's name would
       otherwise silently remove the gate from a paid page. */
    console.warn(`[agegate] unknown surface "${surface}" — gating anyway.`);
  }

  if (readAnswer() === "over") return true;

  document.documentElement.dataset.agegated = surface;
  mount?.replaceChildren();
  openVeil(buildGate(surface, copy, onPass));
  return false;
}

/* ==========================================================================
   A MODAL, NOT A PANEL IN THE FLOW.
   ==========================================================================
   The first version rendered inline, in `#age-gate` inside <main> — which sits
   outside `.wrap`, so the panel was pinned to the page's left edge with its
   chamfer cut off. A question that has to be answered before the page exists
   is a dialog, so it is built as one:

   - The veil is appended to <body>, not to the mount. A `position: fixed`
     element is only fixed to the viewport while no ancestor has a transform,
     filter or containment, and <main> is not this module's to promise that of.
   - Everything else in <body> is `inert` until the gate is answered: no tab
     stop, no click, no screen-reader cursor behind it. The nav is still drawn
     (dimmed) so the page does not look like it vanished, and the gate carries
     its own links to the free game, so nobody is stranded.
   - The page does not scroll behind it (`:root[data-agegated]` in site.css).
   - There is no Escape and no close button. It is a question, and dismissing
     it without an answer would be answering "yes" by omission. */
const VEIL_ID = "agegate-veil";

function openVeil(panel) {
  document.getElementById(VEIL_ID)?.remove();
  const veil = el("div", "agegate-veil");
  veil.id = VEIL_ID;
  veil.append(panel);

  for (const n of document.body.children) {
    if (n !== veil && !n.hasAttribute("inert")) {
      n.setAttribute("inert", "");
      n.dataset.agegateInert = "";
    }
  }
  document.body.append(veil);
  panel.querySelector("button, a")?.focus({ preventScroll: true });
}

function closeVeil() {
  document.getElementById(VEIL_ID)?.remove();
  for (const n of document.querySelectorAll("[data-agegate-inert]")) {
    n.removeAttribute("inert");
    delete n.dataset.agegateInert;
  }
  delete document.documentElement.dataset.agegated;
}

function buildGate(surface, copy, onPass) {
  const panel = el("section", "agegate framed cut");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", "agegate-title");

  const inner = el("div", "framed__in cut");
  const title = el("h2", "agegate__title", copy?.title ?? "This page is 18+");
  title.id = "agegate-title";
  inner.append(
    el("p", "agegate__kicker", "18+"),
    title,
    el("p", "agegate__lead", copy?.lead ?? "This page is for adults only.")
  );

  const already = readAnswer();
  if (already === "under") {
    /* THE ANSWER IS HONOURED, not re-asked. Putting the question again to
       somebody who has already said no is how a gate becomes a formality — and
       it is the specific behaviour that makes a self-declared gate worthless.
       The way back is deliberate and is spelled out rather than being a button
       sitting here next to "no". */
    inner.append(
      el("p", "agegate__said",
        "You told this browser you are under 18, so the shop and trading stay " +
          "closed here. Nothing else on the site is affected."),
      freeGameRow(),
      el("p", "agegate__reset",
        "If that was a mistake, clear this site's data in your browser and you " +
          "will be asked again.")
    );
    panel.append(inner);
    return panel;
  }

  const row = el("div", "agegate__row");

  const yes = el("button", "btn btn--primary cut", "I'm 18 or over");
  yes.type = "button";
  yes.addEventListener("click", () => {
    writeAnswer("over");
    closeVeil();
    onPass?.();
  });

  const no = el("button", "btn cut", "I'm under 18");
  no.type = "button";
  no.addEventListener("click", () => {
    writeAnswer("under");
    // Re-render in place so the answer is visibly taken, with somewhere to go.
    openVeil(buildGate(surface, SURFACES[surface], onPass));
  });

  row.append(yes, no);
  inner.append(row);

  inner.append(
    /* SAID ON THE GATE, not only in a comment. A reader is entitled to know that
       this is a question and not a check — and stating it is also what stops the
       gate being mistaken internally for the compliance work it is not. */
    el("p", "agegate__note",
      "This is a self-declared check, not age verification. Some places require " +
        "a verified check before a game can sell a random paid product at all, " +
        "and Daglings will not sell one where that is the case until it has one.")
  );

  inner.append(freeGameRow());
  panel.append(inner);
  return panel;
}

/**
 * Where to go instead, and it is not a consolation prize.
 *
 * The free game is the whole game minus the paid extras: every duel, the ten
 * campaign duelists, the catalogue, the lore. Rec 1's loaner decks mean it does
 * not even need a wallet.
 */
function freeGameRow() {
  const wrap = el("div", "agegate__free");
  wrap.append(
    el("p", "agegate__free-lead",
      "The game is free and open to everyone — duels, the campaign, the " +
        "catalogue and the lore. No wallet needed.")
  );
  const row = el("div", "agegate__row");
  const battle = el("a", "btn btn--primary cut", "Play a duel");
  battle.href = "battle.html";
  const labs = el("a", "btn cut", "See the Daglings");
  labs.href = "daglabs.html";
  row.append(battle, labs);
  wrap.append(row);
  return wrap;
}
