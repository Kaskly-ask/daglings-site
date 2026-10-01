/**
 * DAGLINGS — Daglabs.
 *
 * The in-world catalogue: every species that exists, whether or not this
 * wallet has ever seen one. It was the Roster, which showed the whole world
 * to everybody; Daglabs shows the whole world's SHAPE to everybody and its
 * content only to the holder who mined it.
 *
 * Two rules the old page had, which still hold:
 *
 *  - **The filters show the whole world, not just what has surfaced.** All
 *    five types and all twelve classes are always listed, the empty ones
 *    dimmed rather than hidden. A catalogue that hid what it lacked would read
 *    as a complete set.
 *  - **Every species keeps its position and its number**, discovered or not.
 *    014 being dark IS the information; moving it, or leaving it out, destroys
 *    the one thing a catalogue is for.
 *
 * Discovery itself — what counts as mined, and why a card you traded away
 * stays lit — lives in js/discovery.js.
 */

import {
  classesOf,
  createCard,
  createCardSilhouette,
  FINISHES,
  resolveFinish,
  setArtManifest,
  squareThumbUrl,
  watchFoils,
} from "./card.js";
import { tilted } from "./tilt.js";
import { rollFor } from "./roll.js";
import { FINISH_ORDER, oddsRows, packOdds } from "./odds.js";
import { COMPLETION_NOTE, titlesFor } from "./titles.js";
import { loadRoster } from "./data.js";
import { mountChrome } from "./chrome.js";
import { connect, getHoldings, subscribe as onWallet } from "./wallet.js";
import { recordHoldings, UNDISCOVERED } from "./discovery.js";
import { buildPager, pageFromUrl, setPageInUrl, slicePage } from "./paginate.js";
import { subscribe as onTrades } from "./trade.js";
import { el } from "./dom.js";
import { TYPES } from "./types.js";

/* The battle axis — fixed at five — is TYPES, from js/types.js. */

/**
 * The body axis — fixed at twelve. Avian was folded into Beast and Cyborg was
 * retired; tangle-tech is the franchise theme, not a class.
 * Source: docs/DAGLINGS_TYPES_AND_CLASSES.md.
 */
export const CLASSES = [
  "Beast",
  "Mythic",
  "Aquatic",
  "Insect",
  "Flora",
  "Dinosaur",
  "Humanoid",
  "Ooze",
  "Undead",
  "Tech",
  "Construct",
  "Corrupt",
];

const TYPE_COLOR = {
  Heat: "var(--t-heat)",
  Root: "var(--t-root)",
  Ground: "var(--t-ground)",
  Surge: "var(--t-surge)",
  Coolant: "var(--t-coolant)",
};

/**
 * What each finish IS. Deliberately no rates — see below.
 *
 * THE RATE USED TO BE TYPED HERE and it was the only rate anywhere on the site:
 * holo read "Roughly one in twenty", which was true, and which nothing
 * whatsoever kept true. `PULL_RATES.holo` could have moved and this sentence
 * would have gone on claiming the old figure on a page every reader browses.
 * The purple note was worse — it said "No species band reaches 16 yet, so
 * purple is unpullable", which stopped being true the day Forgekin and Overvolt
 * shipped at band 10-16, and stayed on the page.
 *
 * So these describe the GATE and `noteFor()` appends the rate, derived from
 * js/odds.js, which derives it from js/roll.js. A prose rate in a page is
 * unauditable by construction; scripts/odds.test.mjs now fails on one.
 */
const FINISH_NOTE = {
  plain:
    "Consensus, and the only windowed layout — full art is exclusive to holo finishes.",
  holo: "The same canonical block, surfaced with a foil on it.",
  red: "Freed from a block the chain ran red. It comes up different from its blue-block form — its own colours, sometimes its own markings — and the red void is what marks it. Every red is holo, and prints the type its species normally beats.",
  gold: "The rarest state of a red: a true extreme roll inside gold's level window. No unique art — a red under a gold grade.",
  purple:
    "The apex: a red at the maximum level exactly with a true extreme roll — purple instead of gold, not above it.",
};

/** The finishes a card can be held in — purple is not yet reachable. */
const CHIP_FINISHES = ["plain", "holo", "red", "gold"];
const CHIP_LABEL = { plain: "Blue", holo: "Holo", red: "Red block", gold: "Gold" };

/** The full block-width scale. Sixteen, because Kaspa's max parents is 16. */
const MAX_LEVEL = 16;

const HINT = "Still tangled in the chain.";

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const grid = document.getElementById("daglabs-grid");
const empty = document.getElementById("daglabs-empty");
const countEl = document.getElementById("daglabs-count");
const promptEl = document.getElementById("daglabs-prompt");
const typeRow = document.getElementById("type-filters");
const classRow = document.getElementById("class-filters");
const tabRow = document.getElementById("finish-tabs");
const noteEl = document.getElementById("finish-note");
const findEl = document.getElementById("daglabs-find");
const pagerTop = document.getElementById("daglabs-pager-top");
const pagerBottom = document.getElementById("daglabs-pager-bottom");

let roster = [];
/** The published pull rates, once the roster is in. See noteFor(). */
let odds = null;
let season = 1;
let finish = "plain";
let typeFilter = null;
let classFilter = null;
/** The search box's words, lowercased. In the URL as `?q=`. */
let query = (new URLSearchParams(location.search).get("q") ?? "").trim().toLowerCase();

/** Map<speciesId, Standing>. Empty until a wallet is connected. */
let standings = new Map();
/** Species that flipped to discovered on this read — they get the reveal. */
let pendingReveal = new Set();
let wallet = { connected: false, address: null };

const foils = watchFoils();

mountChrome("daglabs");

/* ------------------------------------------------------------------ tabs */
function buildTabs() {
  for (const key of FINISH_ORDER) {
    const b = el("button", "tab cut", FINISHES[key].label);
    b.type = "button";
    b.dataset.finish = key;
    b.setAttribute("role", "tab");
    b.addEventListener("click", () => setFinish(key));
    tabRow.append(b);
  }
}

/**
 * A finish's note, with its pull rate appended — derived, never typed.
 *
 * `odds` is null until the roster has loaded, and then the rate is whatever
 * js/odds.js computes from js/roll.js and the bands in data/daglings.json. So a
 * new band-16 species changes what this page says about purple, with no edit
 * here: the note goes from "no Dagling in the catalogue can produce one yet" to
 * a real rate on its own.
 */
function noteFor(key) {
  const base = FINISH_NOTE[key] ?? "";
  if (!odds) return base;
  const row = oddsRows(odds).find((r) => r.finish === key);
  if (!row) return base;
  if (row.impossible) {
    return `${base} No Dagling in the catalogue has a band that reaches it yet, so it cannot be pulled.`;
  }
  /* Blue is 93% of cards, so it gets its share; everything else gets the
     reciprocal, which is the form people read (Newall et al., 2020). */
  const rate = row.common
    ? `${row.percent} of cards.`
    : `${cap(row.phrase)} cards (${row.percent}).`;
  return `${base} ${rate}`;
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function syncTabs() {
  for (const b of tabRow.querySelectorAll(".tab")) {
    const on = b.dataset.finish === finish;
    b.setAttribute("aria-selected", String(on));
    b.classList.toggle("is-current", on);
  }
  noteEl.textContent = noteFor(finish);
}

function setFinish(key) {
  finish = resolveFinish(key);
  syncTabs();
  render();
  // Deep-linkable, and survives a reload, without adding a history entry per click.
  const url = new URL(location.href);
  url.searchParams.set("finish", finish);
  history.replaceState(null, "", url);
}

/* --------------------------------------------------------------- filters */
function makePill(label, value, color, present) {
  const b = el("button", "pill cut", label);
  b.type = "button";
  b.dataset.value = value;
  b.setAttribute("aria-pressed", "false");
  if (color) b.style.setProperty("--pill", color);
  if (!present) {
    // Shown, not hidden: the world is bigger than what has surfaced.
    b.disabled = true;
    b.classList.add("is-empty");
    b.title = `No ${label} Daglings have surfaced yet`;
  }
  return b;
}

function buildFilters() {
  const haveTypes = new Set(roster.map((s) => s.type));
  /* A species can carry more than one class, so the live/dim state is the
     UNION across every species — a dual-class creature lights both its pills
     and appears under either. */
  const haveClasses = new Set(roster.flatMap((s) => classesOf(s)));

  for (const t of TYPES) {
    typeRow.append(makePill(t, t, TYPE_COLOR[t], haveTypes.has(t)));
  }
  for (const c of CLASSES) {
    classRow.append(makePill(c, c, null, haveClasses.has(c)));
  }

  wireGroup(typeRow, (v) => (typeFilter = v));
  wireGroup(classRow, (v) => (classFilter = v));
}

function wireGroup(row, onPick) {
  row.addEventListener("click", (e) => {
    const btn = e.target.closest(".pill");
    if (!btn || btn.disabled) return;
    const isOn = btn.getAttribute("aria-pressed") === "true";
    for (const p of row.querySelectorAll(".pill")) {
      p.setAttribute("aria-pressed", "false");
    }
    btn.setAttribute("aria-pressed", String(!isOn));
    onPick(isOn ? null : btn.dataset.value);
    // Page 1 of a new filter is not somewhere you have been: replace, not push.
    setPageInUrl(1, { replace: true });
    render();
  });
}

/** The search box: filters across every page, and lives in the URL as `?q=`. */
function wireFind() {
  findEl.value = query;
  let timer = 0;
  findEl.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      query = findEl.value.trim().toLowerCase();
      const url = new URL(location.href);
      if (query) url.searchParams.set("q", findEl.value.trim());
      else url.searchParams.delete("q");
      url.searchParams.delete("page");
      history.replaceState(null, "", url);
      render();
    }, 120);
  });
}

/* ------------------------------------------------------- the holder's record
   Two readouts under each discovered card, and they answer different
   questions. The chips say WHICH STATES of this species you have held; the
   scale says AT WHICH WIDTHS. Neither is a filter — they are the catalogue
   entry's own record, which is the thing Daglabs is for. */

function buildChips(standing) {
  const row = el("div", "labchips");
  row.setAttribute("aria-label", "Finishes held");
  for (const key of CHIP_FINISHES) {
    const held = standing.finishes.has(key);
    const chip = el("span", `labchip labchip--${key}${held ? " is-held" : ""}`, CHIP_LABEL[key]);
    chip.title = held
      ? `You have held this species in ${CHIP_LABEL[key]}.`
      : `No ${CHIP_LABEL[key]} of this species yet.`;
    row.append(chip);
  }
  return row;
}

/**
 * The 1–16 width scale, with the levels this wallet has held lit.
 *
 * All sixteen are always drawn, because the scale is the game's, not the
 * species'. The cells outside the species' own band are marked separately:
 * they are not "not yet", they are "never" — a Carapip cannot surface from a
 * width-12 block, and a reader counting gaps deserves to know which gaps are
 * closable.
 */
function buildScale(species, standing) {
  const wrap = el("div", "labscale");
  wrap.setAttribute(
    "aria-label",
    `Block widths held: ${[...standing.levels].sort((a, b) => a - b).join(", ") || "none"}` +
      ` of ${species.band.min} to ${species.band.max}`
  );
  for (let n = 1; n <= MAX_LEVEL; n++) {
    const inBand = n >= species.band.min && n <= species.band.max;
    const held = standing.levels.has(n);
    const cell = el(
      "i",
      `labscale__n${inBand ? "" : " is-out"}${held ? " is-held" : ""}`
    );
    cell.style.setProperty("--h", `${18 + (n / MAX_LEVEL) * 82}%`);
    cell.title = inBand
      ? held
        ? `Held at width ${n}`
        : `Width ${n} — in band, not yet held`
      : `Width ${n} — outside this species' band`;
    wrap.append(cell);
  }
  return wrap;
}

/* ------------------------------------------------------------ the reveal
   Reuses the pack opening's vocabulary (css/open.css): the card's own bloom
   is dc-surface in card.css; these are the flecks coming off it. Same square
   block, same teal, same ease — falling away here rather than rising, because
   this is something settling into place rather than coming out of a pack. */
const FLECKS = 14;

function playReveal(cell, card) {
  if (reduced) return;
  card.classList.add("dc-card--revealing");

  const burst = el("div", "labreveal");
  burst.setAttribute("aria-hidden", "true");
  for (let i = 0; i < FLECKS; i++) {
    const f = el("i");
    f.style.setProperty("--x", `${8 + Math.random() * 84}%`);
    f.style.setProperty("--y", `${14 + Math.random() * 52}%`);
    f.style.setProperty("--dx", `${(Math.random() - 0.5) * 90}px`);
    f.style.setProperty("--dy", `${60 + Math.random() * 90}px`);
    f.style.setProperty("--s", `${3 + Math.random() * 6}px`);
    f.style.setProperty("--dur", `${700 + Math.random() * 600}ms`);
    f.style.setProperty("--delay", `${Math.random() * 260}ms`);
    burst.append(f);
  }
  cell.append(burst);
  setTimeout(() => burst.remove(), 1800);
  setTimeout(() => card.classList.remove("dc-card--revealing"), 1200);
}

/* ---------------------------------------------------------------- render */
/**
 * Does the search box's text match this entry?
 *
 * A cell you can SEE (held, or provisional and so face-up) answers to its
 * name, id, type, class and collection number. A SILHOUETTE answers to its
 * number only: matching an undiscovered cell by name would light it up as the
 * answer to "Carapex", which is the spoiler the silhouette exists to withhold
 * (CLAUDE.md, Discovery). Every word typed must match something.
 */
function matchesQuery(species, number, faceUp) {
  if (!query) return true;
  const nnn = String(number).padStart(3, "0");
  const hay = faceUp
    ? [species.name, species.id, species.type ?? "", ...classesOf(species), nnn, String(number)]
    : [nnn, String(number)];
  const text = hay.join(" ").toLowerCase();
  return query.split(/\s+/).every((w) => text.includes(w.replace(/^#/, "")));
}

/**
 * THE GRID IS PAGED, 50 to a page (js/paginate.js, the same pager the deck
 * builder uses), because 122 full cards is a slow page to build and a long one
 * to scroll. Order is filter -> page, in COLLECTION ORDER, so page 3 is the
 * third page of what is being looked at and every cell keeps its number.
 * Silhouettes are cells like any other and count toward a page.
 */
function render() {
  const shown = roster.filter((s, i) => {
    const standing = standings.get(s.id) ?? UNDISCOVERED;
    return (
      (typeFilter === null || s.type === typeFilter) &&
      (classFilter === null || classesOf(s).includes(classFilter)) &&
      matchesQuery(s, i + 1, standing.discovered || !!s.provisional)
    );
  });
  const state = slicePage(shown, pageFromUrl());
  // ?page=99 on a short result: show the last page and put the URL right.
  if (state.clamped) setPageInUrl(state.page, { replace: true });

  foils.disconnect();
  grid.replaceChildren();

  const go = (n) => {
    setPageInUrl(n);
    render();
    pagerTop.scrollIntoView({ block: "start", behavior: "auto" });
  };
  pagerTop.replaceChildren(buildPager(state, go, { label: "Daglabs pages, top", noun: "species" }) ?? "");
  pagerBottom.replaceChildren(buildPager(state, go, { label: "Daglabs pages, bottom", noun: "species" }) ?? "");

  const justRevealed = [];

  for (const species of state.items) {
    const number = roster.indexOf(species) + 1;
    const standing = standings.get(species.id) ?? UNDISCOVERED;

    /* A PROVISIONAL species (the 2026-09 intake: placeholder name, guessed
       type, "Catalogue entry pending.") is shown face-up whether or not it has
       been held. The silhouette rule keeps a FINAL species' data out of the
       DOM so the catalogue is not a spoiler; a provisional entry's data is a
       placeholder that exists to be looked at and corrected in place. Promote
       it on /dev/intake.html and it follows discovery like every other. */
    const faceUp = standing.discovered || species.provisional;
    const cell = el("div", `labcell${faceUp ? "" : " labcell--dark"}${species.provisional ? " labcell--provisional" : ""}`);

    if (!faceUp) {
      // No roll, no finish, no name: createCardSilhouette is handed the
      // species only so it can resolve the art file to black out.
      const card = createCardSilhouette(species, { season, number });
      cell.append(tilted(card));
      cell.append(el("p", "labcell__hint", HINT));
      grid.append(cell);
      continue;
    }

    const card = createCard(species, rollFor(species), { finish, season, number });
    cell.append(tilted(card), buildChips(standing), buildScale(species, standing));
    if (species.provisional) cell.append(el("p", "labcell__prov", "Provisional · not yet final"));
    grid.append(cell);
    foils.observe(card);

    if (pendingReveal.has(species.id)) justRevealed.push([cell, card]);
  }

  // Played after the whole grid is in the document, so every reveal starts on
  // the same frame instead of each one triggering a layout as it is appended.
  for (const [cell, card] of justRevealed) playReveal(cell, card);
  pendingReveal.clear();

  empty.hidden = shown.length > 0;
  syncCount();
}

function syncCount() {
  const total = roster.length;
  const mined = roster.reduce(
    (n, s) => n + (standings.get(s.id)?.discovered ? 1 : 0),
    0
  );
  countEl.textContent = `${mined} of ${total} mined`;
}

/* ----------------------------------------------------------- connect prompt
   Not an empty state — the grid behind it is full of silhouettes, which is
   the page working. This just says why nothing is lit. */
function syncPrompt() {
  promptEl.replaceChildren();
  if (wallet.connected) {
    promptEl.hidden = true;
    return;
  }
  promptEl.hidden = false;

  const panel = el("div", "labprompt framed cut");
  const inner = el("div", "framed__in cut");
  inner.append(
    el("h3", null, "Connect your wallet to light up what you've mined"),
    el(
      "p",
      null,
      "Daglabs reads your Daglings off the chain. Every species you have ever " +
        "held stays lit here, including the ones you have since traded away."
    )
  );
  const btn = el("button", "btn btn--primary cut", "Connect Wallet");
  btn.type = "button";
  btn.addEventListener("click", () => connect().catch(() => {}));
  inner.append(btn);
  panel.append(inner);
  promptEl.append(panel);
}

/* ------------------------------------------------------------- completion --
   WHAT COMPLETING THE CATALOGUE IS WORTH, SAID ON THE PAGE.

   Every title comes from js/titles.js, which derives them from `standings` and
   nothing else. There is no award, nothing is written, and no claim exists — so
   there is no path from finishing a set to a minted card, which is the one
   collection mechanic with a written prohibition against it (Japan's CAA, 2012;
   see the header of js/titles.js). The rule is in CLAUDE.md.

   The panel SAYS there is no prize rather than leaving it to be inferred. A
   completion tracker with nothing said about the payout is a tracker that looks
   like it is building toward one, and a player who assumes a card is coming has
   been misled by omission. */
function renderTitles() {
  const host = document.getElementById("daglabs-titles");
  if (!host) return;

  /* Nothing to show on a cold browser. An empty tracker is a progress bar at
     zero, which reads as a demand rather than as a record of what you have. */
  if (!wallet.connected || !roster.length) {
    host.hidden = true;
    host.replaceChildren();
    return;
  }

  const t = titlesFor(roster, standings);
  const inner = el("div", "framed__in cut");

  inner.append(
    el("h2", "titles__h", "Your standing"),
    el("p", "titles__count", `${t.discovered} of ${t.total} species held`)
  );

  /* Per type, which is what rec 14 means by "per species line" on this roster —
     a type IS the line a collector works through, and the filter row above
     already groups the grid that way. */
  const types = el("ul", "titles__types");
  for (const row of t.byType) {
    const li = el("li", `titles__type${row.complete ? " is-complete" : ""}`);
    li.append(
      el("span", "titles__type-name", row.type),
      el("span", "titles__type-count", `${row.held}/${row.total}`)
    );
    types.append(li);
  }
  inner.append(types);

  if (t.titles.length) {
    const list = el("ul", "titles__list");
    for (const { title, why } of t.titles) {
      const li = el("li", "titles__item");
      li.append(el("span", "titles__name", title), el("span", "titles__why", why));
      list.append(li);
    }
    inner.append(el("h3", "titles__sub", t.titles.length === 1 ? "Title" : "Titles"), list);
  } else {
    inner.append(
      el("p", "titles__none",
        "No titles yet. They come from what you have held, not from what you have spent.")
    );
  }

  /* SHOW IT OFF — a binder image, rec 13's other half.
     The numbers on it are species held and species that exist. There is no count
     of money, no count of packs and no "worth": js/share.js imports nothing that
     knows what anything costs, and this call hands it nothing that does. That
     matters most here, because a collection image is the artefact a valuation
     would attach itself to most naturally. */
  const share = el("button", "titles__share", "Show off your binder");
  share.type = "button";
  share.addEventListener("click", async () => {
    share.disabled = true;
    share.textContent = "Drawing…";
    share.textContent = await shareBinder(t);
    share.disabled = false;
    setTimeout(() => (share.textContent = "Show off your binder"), 2400);
  });
  inner.append(share);

  /* The sentence lives in js/titles.js, beside the rule it states, so the page
     cannot soften it without editing the module that explains why it is there. */
  inner.append(el("p", "titles__note", COMPLETION_NOTE));

  host.replaceChildren(inner);
  host.hidden = false;
}

/**
 * Draw and hand over the binder image.
 *
 * The cards shown are the most recently discovered species, which is the closest
 * thing this page has to "what you are pleased about" — a fixed six would make
 * every binder image identical, and the most *rare* six would make it a showcase
 * of finishes rather than of a collection.
 *
 * @param {object} standing  from titlesFor()
 * @returns {Promise<string>} what to say on the button
 */
async function shareBinder(standing) {
  try {
    const { drawBinder, handOver, HANDOVER_SAID } = await import("./share.js");

    /* The roll is SEEDED from the species id here, the way every page but My Deck
       does it (CLAUDE.md) — this is a picture of a catalogue, not of individuals,
       and Daglabs does not know which one of a species a holder has. */
    const discovered = roster.filter((s) => standings.get(s.id)?.discovered);
    const cards = discovered.slice(-6).map((sp) => {
      const roll = rollFor(sp);
      const held = standings.get(sp.id)?.finishes ?? new Set();
      /* The best finish this wallet has actually held of it, so the image is true
         about the collection rather than flattering about it. */
      const finish =
        ["purple", "gold", "red", "holo", "plain"].find((f) => held.has(f)) ?? "plain";
      return {
        name: sp.name,
        finish,
        level: roll.level,
        atk: roll.atk,
        def: roll.def,
        art: squareThumbUrl(sp),
      };
    });

    const canvas = await drawBinder({
      held: standing.discovered,
      total: standing.total,
      cards,
      titles: standing.titles.map((x) => x.title),
    });

    const result = await handOver(canvas, {
      filename: "daglings-binder.png",
      title: "Daglings",
      text: `${standing.discovered} of ${standing.total} Daglings mined.`,
    });
    return HANDOVER_SAID[result] ?? "Done";
  } catch (e) {
    console.warn(`[daglabs] could not draw the binder image: ${e.message}`);
    return "Couldn't make the image";
  }
}

/* ------------------------------------------------------------- discovery */
async function refreshDiscovery() {
  if (!wallet.connected) {
    // Disconnected is not "nothing discovered yet", it is "we do not know" —
    // and both look the same, which is the intended blacked-out state.
    standings = new Map();
    pendingReveal = new Set();
    return;
  }
  const holdings = await getHoldings();
  const { standings: next, fresh } = recordHoldings(wallet.address, holdings);
  standings = next;
  pendingReveal = fresh;
}

/* ------------------------------------------------------------- bootstrap */
try {
  ({ species: roster, season } = await loadRoster());
} catch (err) {
  countEl.textContent = `Could not read the catalogue — ${err.message}`;
  setArtManifest({});
}

if (roster.length) {
  /* The rates the finish notes print. Computed from the roster that just
     loaded, because P(purple) depends on how many species have a band that
     reaches the top — so this has to come after the load, not at import. */
  odds = packOdds(roster);

  const wanted = new URLSearchParams(location.search).get("finish");
  finish = wanted == null ? "plain" : resolveFinish(wanted);

  buildTabs();
  buildFilters();
  syncTabs();
  wireFind();
  // Back and Forward step through pages; the page is read from the URL.
  addEventListener("popstate", () => render());

  onWallet(async (state) => {
    wallet = state;
    syncPrompt();
    await refreshDiscovery();
    render();
    renderTitles();
  });

  // A settled trade can hand you a species you have never held, and Daglabs
  // should light it the moment it lands rather than on the next reload.
  onTrades(async () => {
    if (!wallet.connected) return;
    await refreshDiscovery();
    render();
    /* A settled trade can complete a type, so the standing follows a swap the
       same way the grid does. It can never LOSE a title — discovery is a memory
       and can only add (js/discovery.js) — so a trade away leaves it alone. */
    renderTitles();
  });
}
