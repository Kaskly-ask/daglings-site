/**
 * DAGLINGS — the lore page.
 *
 * THE COPY IS DATA. Every word comes from data/lore.json, which
 * scripts/build-lore.mjs generates from docs/private/story/DAGLINGS_LORE_PAGE.md and which
 * `npm test` checks is still in step with it. This file renders it and nothing
 * else — there is no prose in here and none may be added, or the page would
 * have a second source of copy that no check compares against.
 *
 * Five section layouts, from the data's own `kind`:
 *
 *   prose      a long-form read at a comfortable measure (I, II)
 *   catalogue  35 rows, each a real card beside its entry (III)
 *   named      4 individuals, each with ITS card, longer measure, more air (IV)
 *   questions  the closing list (V)
 *
 * REAL CARDS, NEVER DRAWN ONES — the rule the rules page set. Every card here
 * is the site's own component printing a LEGAL individual, checked with
 * validateRoll() in dev. A mocked card in a lore entry would teach a reader to
 * read a card that does not exist.
 */

import { mountChrome } from "./chrome.js";
import { loadRoster } from "./data.js";
import { createCard, watchFoils } from "./card.js";
import { tilted, staticScene } from "./tilt.js";
import { rollFor, validateRoll } from "./roll.js";
import { mountToc } from "./toc.js";
import { getHoldings, subscribe as onWallet } from "./wallet.js";
import * as Campaign from "./campaign.js";
import { el } from "./dom.js";

mountChrome("lore");

const [{ species, season }, lore] = await Promise.all([
  loadRoster(),
  fetch("data/lore.json").then((r) => {
    if (!r.ok) throw new Error(`lore.json: ${r.status} ${r.statusText}`);
    return r.json();
  }),
]);

const byId = new Map(species.map((sp) => [sp.id, sp]));
const numberOf = (id) => species.findIndex((sp) => sp.id === id) + 1;
const blockById = new Map(lore.blocks.map((b) => [b.id, b]));

/* Catalogue ids ARE collection numbers — "007" is the seventh species in
   data/daglings.json — which is the whole reason the entry, the card and a
   future audio clip can key off one string. */
const speciesForEntry = (id) => species[Number(id) - 1];

/* ------------------------------------------------------------------ text --
   The only markup allowed through is `**bold**` and `*italic*`, because the
   bold lead-ins ARE the structure of "What we know" and "Open questions" —
   dropping them would flatten both sections into undifferentiated prose.
   Everything else is escaped first, so the doc can never inject markup into
   the page however it is edited. */
function inline(s) {
  const esc = s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return esc
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
}

/** A block's text as <p>s, one per paragraph. */
function prose(text, className = "lore__p") {
  return text.split("\n\n").map((p) => {
    const node = el("p", className);
    node.innerHTML = inline(p);
    return node;
  });
}

/* ----------------------------------------------------------------- audio --
   THE BUTTON IS HIDDEN UNTIL THERE IS A FILE. `audio` is null on every block
   today; set it to a path in data/lore.json (build-lore.mjs carries the value
   across a rebuild) and the button appears for that block alone. A control
   that does nothing is worse than no control, and half a season's narration
   should not leave dead buttons on the other half.

   One <audio> per block, built only when needed, and playing one stops
   whatever else was playing — two lore clips over each other is nobody's
   intention. */
let playing = null;

/* ------------------------------------------------------- what is unlocked --
   THE CAMPAIGN IS WHAT OPENS AN ENTRY'S RECORDING. Beating a duelist unlocks
   the blocks listed against them in the cast doc, and two of them open a
   second way — by HOLDING the card the entry is about (a gold Overvolt for the
   Gauge, a red Terrorbyte for the Rejected), because someone who pulled one
   from a pack has the thing the page is describing.

   THE BUTTON'S STATE IS THE SEAM, and today the seam is all there is: no
   narration has been recorded, so `audio` is null on every block and no play
   button appears anywhere yet. What the lock does show is the OTHER half —
   a locked entry says who opens it. That is deliberate rather than a
   half-measure: an unlocked entry with no recording gets no control, because a
   control that does nothing is worse than no control (the rule this file
   already followed), while a locked entry gets a line of information, which is
   not a control at all. When the audio lands, the buttons appear on exactly
   the entries this set already governs and nothing else changes. */
let unlocked = new Set();

function buildPlay(block) {
  if (!unlocked.has(block.id)) return buildLocked(block);
  if (!block.audio) return null;

  const btn = el("button", "lore__play");
  btn.type = "button";
  btn.setAttribute("aria-label", `Play the entry for ${block.title}`);
  btn.append(el("span", "lore__play-icon"), el("span", "lore__play-label", "Listen"));

  const audio = new Audio(block.audio);
  audio.preload = "none";

  const stop = () => {
    btn.classList.remove("is-playing");
    btn.querySelector(".lore__play-label").textContent = "Listen";
  };
  audio.addEventListener("ended", stop);
  audio.addEventListener("pause", stop);
  /* A missing or undecodable file takes the button away rather than leaving
     one that fails silently — the same bargain as the card back's art. */
  audio.addEventListener("error", () => btn.remove(), { once: true });

  btn.addEventListener("click", () => {
    if (playing && playing !== audio) playing.pause();
    if (audio.paused) {
      playing = audio;
      audio.play().catch(() => btn.remove());
      btn.classList.add("is-playing");
      btn.querySelector(".lore__play-label").textContent = "Playing";
    } else {
      audio.pause();
    }
  });

  return btn;
}

/**
 * A locked entry says who opens it.
 *
 * Shown on hover as a `title` and, on a touch screen where there is no hover,
 * printed — so the answer is not behind a gesture a phone cannot make. It is a
 * `<p>`, not a button: there is nothing to press and pretending otherwise
 * would be the dead control this file has always refused.
 */
function buildLocked(block) {
  const { by, held } = Campaign.unlockedBy(block.id);
  if (!by.length && !held) return null; // nothing unlocks it yet — say nothing

  const parts = [];
  if (by.length) parts.push(`beating ${by.join(" or ")}`);
  if (held) parts.push(`holding ${held}`);
  const how = `Unlocked by ${parts.join(", or by ")}.`;

  const note = el("p", "lore__locked");
  note.append(el("span", "lore__locked-icon"), el("span", "lore__locked-text", how));
  note.title = how;
  return note;
}

/* ----------------------------------------------------------------- cards --
   THE NAMED ONES ARE SPECIFIC CARDS, and each level is the width its own
   entry states — that is the point of listing them here rather than seeding
   them. The Gauge's paragraph describes a pinned, all-attack extreme, so a
   seeded 12/12 would have the card contradicting the copy beside it; the same
   trap the home page's gold card documents.

   Every roll below is legal: level inside the species' band, atk + def = 2 x
   level. validateRoll() re-checks all of them in dev, so a band moving under
   one of these is reported rather than printed.

     The First      Carapip, blue. "freed from a width-three block"  -> level 3
     The Rejected   Terrorbyte, red. "a width-thirteen block"        -> level 13
     The Gauge      Overvolt, gold. "width-twelve", "Twenty-four and
                    nothing" — the home page's card, exactly          -> 12, 24/0
     The Work       Forgekin, blue. "a width-fifteen block"          -> level 15

   Where the copy states a width but no split, the split is even. Where it
   states the split, it is quoted. Nothing here invents a number the entry
   does not support. */
const NAMED_CARDS = {
  "named-first": { species: "carapip", finish: "plain", roll: { level: 3, atk: 3, def: 3 } },
  "named-rejected": { species: "terrorbyte", finish: "red", roll: { level: 13, atk: 13, def: 13 } },
  "named-gauge": { species: "overvolt", finish: "gold", roll: { level: 12, atk: 24, def: 0 } },
  "named-work": { species: "forgekin", finish: "plain", roll: { level: 15, atk: 15, def: 15 } },
};

/* Full-art cards animate their foil forever, and this page has one on every
   named entry plus whatever the catalogue's finishes come out as. Same
   mechanism every paged grid uses — pause the foil of anything scrolled out
   of view. */
const foils = watchFoils();

function buildCard(sp, roll, finish, opts = {}) {
  const errs = validateRoll(sp, roll);
  if (errs.length) console.warn(`[lore] illegal roll for ${sp.id}:`, errs, roll);
  const card = createCard(sp, roll, {
    finish,
    season,
    number: numberOf(sp.id),
    showcase: true,
    ...opts,
  });
  if (opts.animate !== false) foils.observe(card);
  return card;
}

/* ------------------------------------------------------ the lazy catalogue --
   THE CATALOGUE'S CARDS ARE BUILT NEAR THE SCREEN AND LET GO FAR FROM IT.
   122 entries built up front was one 3.6 s task on a throttled phone before the
   page would answer a tap (perf:lore, HANDOFF §16). Every row's TEXT is built
   at once — the page is a read, the TOC and every #entry-NNN anchor must land,
   and find-in-page must find — but its card is a fixed 5:7 slot until it comes
   within NEAR of the viewport, and is removed again past FAR, so the DOM holds
   the cards around the reader and not the whole roster. The slot keeps its
   size either way, so building or dropping a card never moves the text.

   They are STILL cards: staticScene (no tilt) and animate:false (no foil), the
   grid rule — a 190px card beside a paragraph is scanned, not handled — and
   400px art only (`thumbOnly`); opening one in the showcase still fetches the
   full art. The named four further down stay tilted: four illustrations, not
   a grid. */
const NEAR = 1000;
const FAR = 3000;
const slotBuild = new WeakMap();
let nearIO = null;
let farIO = null;

function lazySlots() {
  nearIO?.disconnect();
  farIO?.disconnect();
  if (typeof IntersectionObserver !== "function") {
    return { add: (slot) => slotBuild.get(slot)?.() };
  }
  /* ONE CARD PER FRAME. A fling brings several rows inside NEAR in one
     callback, and building them all there was a 55 ms task on the throttled
     phone; queued, each frame pays for one card and the scroll never waits. */
  const near = new Set();
  let pumping = false;
  const pump = () => {
    pumping = false;
    for (const slot of near) {
      near.delete(slot);
      if (slot.isConnected && !slot.firstChild) {
        slotBuild.get(slot)?.();
        break;
      }
    }
    if (near.size && !pumping) { pumping = true; requestAnimationFrame(pump); }
  };
  nearIO = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) near.add(e.target);
      else near.delete(e.target);
    }
    if (near.size && !pumping) { pumping = true; requestAnimationFrame(pump); }
  }, { rootMargin: `${NEAR}px 0px` });
  farIO = new IntersectionObserver((entries) => {
    for (const e of entries) {
      // Never under an open showcase: its card is on loan, and the hole it
      // left is where it goes back.
      if (!e.isIntersecting && e.target.firstChild && !e.target.querySelector(".dc-showcase__hole")) {
        e.target.textContent = "";
      }
    }
  }, { rootMargin: `${FAR}px 0px` });
  return { add: (slot) => { nearIO.observe(slot); farIO.observe(slot); } };
}

/* ---------------------------------------------------------------- layouts */

function proseSection(section) {
  const wrap = el("div", "lore__prose");
  for (const id of section.blocks) wrap.append(...prose(blockById.get(id).text));
  return wrap;
}

function catalogueSection(section) {
  const list = el("div", "lore__entries");
  const lazy = lazySlots();
  for (const id of section.blocks) {
    const block = blockById.get(id);
    const sp = speciesForEntry(id);
    if (!sp) continue;

    const row = el("article", "lore__entry");
    row.id = `entry-${id}`;
    /* A provisional species (the 2026-09 intake) is on the page to be read and
       corrected, and says so — the same amber tag Daglabs puts on its cell. */
    if (block.provisional) row.classList.add("lore__entry--provisional");

    /* The card side. A canonical BLUE example of the species — the plain
       finish, the windowed layout, the card a reader would actually pull —
       with the roll seeded from the species id like every other example on
       the site, so this page and Daglabs show the same individual. */
    const art = el("div", "lore__art");
    const slot = el("div", "lore__slot");
    slotBuild.set(slot, () =>
      slot.append(staticScene(buildCard(sp, rollFor(sp), "plain", { animate: false, thumbOnly: true })))
    );
    art.append(slot);
    lazy.add(slot);
    const play = buildPlay(block);
    if (play) art.append(play);

    const body = el("div", "lore__text");
    const head = el("h3", "lore__entry-h");
    head.append(
      el("span", "lore__num", id),
      el("span", "lore__entry-name", sp.name),
      ...(block.provisional ? [el("span", "lore__prov", "Provisional")] : [])
    );
    body.append(head, ...prose(block.text));

    row.append(art, body);
    list.append(row);
  }
  return list;
}

function namedSection(section) {
  const list = el("div", "lore__named");
  for (const id of section.blocks) {
    const block = blockById.get(id);
    const spec = NAMED_CARDS[id];

    const row = el("article", "lore__one");
    row.id = `entry-${id}`;

    const art = el("div", "lore__art lore__art--named");
    const sp = spec && byId.get(spec.species);
    if (sp) {
      /* `redFlag: false` — these cards are ILLUSTRATIONS IN AN ARTICLE, not
         entries in a collection. The Rejected is a red Terrorbyte because the
         copy says so, and if a named species ever lacks red art, a "Red art
         missing" debug label across an in-world entry is a worse lie than the
         stand-in art. See the note in js/card.js. Daglabs still shows the
         flag, which is where a reader looking at the collection needs it. */
      art.append(
        tilted(buildCard(sp, spec.roll, spec.finish, { sizes: "(max-width: 760px) 225px, 263px", redFlag: false }))
      );
    }
    const play = buildPlay(block);
    if (play) art.append(play);

    const body = el("div", "lore__text lore__text--named");
    body.append(el("h3", "lore__one-h", block.title), ...prose(block.text));

    row.append(art, body);
    list.append(row);
  }
  return list;
}

/* The closing list. Each paragraph is one question — a bolded question and the
   argument under it — so each becomes its own item rather than running
   together as prose. */
function questionsSection(section) {
  const wrap = el("div", "lore__prose");
  for (const id of section.blocks) {
    const paras = blockById.get(id).text.split("\n\n");
    const lead = [];
    const items = [];
    const tail = [];
    for (const p of paras) {
      if (p.startsWith("**")) items.push(p);
      else if (items.length) tail.push(p);
      else lead.push(p);
    }
    for (const p of lead) wrap.append(...prose(p));
    if (items.length) {
      const ol = el("ol", "lore__questions");
      for (const p of items) {
        const li = el("li", "lore__question");
        li.innerHTML = inline(p);
        ol.append(li);
      }
      wrap.append(ol);
    }
    for (const p of tail) wrap.append(...prose(p, "lore__p lore__p--close"));
  }
  return wrap;
}

const LAYOUTS = {
  prose: proseSection,
  catalogue: catalogueSection,
  named: namedSection,
  questions: questionsSection,
};

/* -------------------------------------------------------------------- go -- */

const body = document.getElementById("lore-body");
const tocList = document.getElementById("toc-list");

function renderAll() {
  body.textContent = "";
  tocList.textContent = "";

  for (const section of lore.sections) {
    const id = `sec-${section.numeral ? section.numeral.toLowerCase() : section.blocks[0]}`;

    const node = el("section", `lore__section lore__section--${section.kind}`);
    node.id = id;
    node.dataset.tocSection = "";

    const head = el("header", "lore__head");
    if (section.numeral) head.append(el("p", "lore__numeral", section.numeral));
    head.append(el("h2", "lore__h", section.title));
    if (section.intro) head.append(...prose(section.intro, "lore__standfirst"));
    node.append(head);

    node.append((LAYOUTS[section.kind] ?? proseSection)(section));
    body.append(node);

    const li = el("li");
    const a = el("a", null, section.title);
    a.href = `#${id}`;
    li.append(a);
    tocList.append(li);
  }

  mountToc({ sections: ".lore__section[id]" });
}

/* The campaign decides which entries are open, so the page waits for it — but
   only just: a failure to load it leaves `unlocked` empty, which shows every
   entry as locked WITH ITS PROSE STILL THERE. The lock governs the recording,
   never the reading; nothing on this page is hidden behind the ladder. */
try {
  await Campaign.loadCampaign();
} catch {
  /* No campaign data: every entry simply says nothing about how it opens. */
}

/* Re-rendered on a wallet change rather than computed once, because the two
   held-card unlocks depend on what the wallet holds and someone can connect
   while reading. Cheap enough — this is a static page of text and cards. */
let lastKey = null;
onWallet(async (state) => {
  const holdings = state.connected ? await getHoldings() : [];
  unlocked = Campaign.unlockedBlocks(holdings, state.address);
  /* Only redraw when the answer actually changed. wallet.subscribe fires on
     every state transition, and rebuilding 35 cards on "connecting" would be a
     visible stutter for no change. */
  const key = [...unlocked].sort().join(",");
  if (key === lastKey) return;
  lastKey = key;
  renderAll();
});
