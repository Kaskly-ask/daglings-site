/**
 * DAGLINGS — home page.
 * Hero, the Tangling, the DAGnight strip. The roster and the finish showcase
 * live on roster.html; this page sells the world, that page sells the cards.
 */

import { createCard, FINISHES, squareThumbUrl, watchFoils } from "./card.js";
import { rollFor } from "./roll.js";
import { loadRoster } from "./data.js";
import { mountChrome } from "./chrome.js";
import { mountDagFlow } from "./dag-flow.js";
import { addTilt, tilted } from "./tilt.js";
import { mountBurnCounter } from "./burn.js";
import { subscribe as onWallet } from "./wallet.js";
import { GUEST_ADDRESS } from "./loaner.js";
import { mountJournal } from "./journal-panel.js";

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const rand = (lo, hi) => lo + Math.random() * (hi - lo);

mountChrome("home");

/* The pointer tilt lives in js/tilt.js. home.js used to carry its own copy
   — it was the second of four — and the hero now needs the pause handle that
   shared one returns, so the duplicate is gone. */

/* ------------------------------------------------------------ red glitch
   The blocks the chain nearly threw away. Red is used here and on red/gold
   finishes only — two of them, drifting, so the strip reads as the same void
   running the wrong colour. */
function sowGlitch(host, count) {
  if (!host) return;
  for (let i = 0; i < count; i++) {
    const b = document.createElement("i");
    b.style.setProperty("--x", `${rand(8, 88).toFixed(2)}%`);
    b.style.setProperty("--y", `${rand(20, 80).toFixed(2)}%`);
    b.style.setProperty("--s", `${rand(9, 18).toFixed(1)}px`);
    b.style.setProperty("--dx", `${rand(-14, 14).toFixed(1)}px`);
    b.style.setProperty("--dur", `${rand(26, 44).toFixed(1)}s`);
    b.style.setProperty("--delay", `${(-rand(0, 26)).toFixed(1)}s`);
    host.append(b);
  }
}

/* ============================================================== bootstrap
   The drifting block field is mounted by mountChrome() — it is one continuous
   field behind the whole page now, shared with the roster, rather than a
   hero-only layer plus a separate page layer. */

sowGlitch(document.getElementById("glitch"), 2);

let roster = [];
let season = 1;

try {
  ({ species: roster, season } = await loadRoster());
} catch {
  /* The hero card is decoration; the page still reads without it. */
}

/* ---------------------------------------------------------------- reveal
   Sections fade up as they arrive. Under reduced motion nothing is observed
   at all — everything is marked visible up front, so there is no scroll
   coupling rather than a faster version of it. */
function revealOnScroll() {
  const marks = document.querySelectorAll("[data-reveal]");
  if (reduced || !("IntersectionObserver" in window)) {
    for (const m of marks) m.classList.add("is-in");
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("is-in");
        io.unobserve(e.target); // one-way: nothing re-hides on scroll back up
      }
    },
    { rootMargin: "0px 0px -12% 0px", threshold: 0.08 }
  );
  for (const m of marks) io.observe(m);
}
revealOnScroll();

/* Every full-art card on this page animates its foil forever, and this page
   is long: the hero, three story cards, three in the name fan and one in the
   chain record. On a phone that is eight foils repainting while you scroll
   past copy, most of them nowhere near the viewport. Paused for whatever is
   off screen — the same mechanism the card grids use.

   DECLARED HERE, ABOVE THE FIRST CARD. `const` does not hoist, and the hero
   below is built during module evaluation — reading `foils` from there with
   this sited lower down would hit its temporal dead zone and take the whole
   module out. card.js has the same note on its own `let devServer` for the
   same reason. */
const foils = watchFoils();

/**
 * Turn the hero card over.
 *
 * All the 3D already exists in the component: `.dc-card__flip` is a
 * preserve-3d box with the front and the back half a thickness apart, both
 * backface-hidden, and `dc-card--flipped` rotates it. This adds the
 * transition (`dc-card--flippable`) and a control.
 *
 * The holo foil needs no special handling — it lives inside
 * `.dc-card__front`, whose backface is hidden, so it is simply not there once
 * the card is round the other way.
 *
 * TILT IS PAUSED FOR THE DURATION. The tilt writes its own rotateY onto
 * `.tilt`, one element above the flip holder; left running, a cursor moving
 * across the card during the turn fights the flip for the whole 600ms.
 */
const FLIP_MS = 600;

function mountHeroFlip(card, tilt) {
  const btn = document.getElementById("hero-flip");
  if (!btn || !card) return;

  card.classList.add("dc-card--flippable");
  btn.hidden = false;

  let busy = false;
  btn.addEventListener("click", () => {
    // Ignore taps mid-turn: a second flip halfway through leaves the label
    // and the card disagreeing about which way round it is.
    if (busy) return;
    busy = true;
    tilt?.pause();

    const flipped = card.classList.toggle("dc-card--flipped");
    btn.textContent = flipped ? "Flip back" : "Flip";
    btn.setAttribute("aria-pressed", String(flipped));

    setTimeout(() => {
      busy = false;
      tilt?.resume();
    }, FLIP_MS + 40);
  });
}

/**
 * The flagship card that fronts the site. This is a presentation choice, not
 * a roster one — collection numbers still come from file order, so Carapip
 * remains 001 regardless of what the hero shows.
 */
const HERO_ID = "coaxolotl";

const heroIndex = roster.findIndex((s) => s.id === HERO_ID);
const lead = heroIndex >= 0 ? roster[heroIndex] : roster[0];
const heroMount = document.getElementById("hero-card");

if (lead && heroMount) {
  // The hero prints its species as a stable example individual: the roll is
  // seeded by species id, so the same card shows on every load.
  heroMount.append(
    createCard(lead, rollFor(lead), {
      finish: "holo",
      season,
      number: (heroIndex >= 0 ? heroIndex : 0) + 1,
      eager: true,
      sizes: "(max-width: 420px) 86vw, 360px", // measured: 306–358px
    })
  );
  const heroCard = heroMount.lastElementChild;
  /* `sway` is the tilt for a phone: no cursor, so the pointer tilt can never
     play and the hero would sit flat on the device most readers arrive on.
     mountHeroFlip pauses it through the same handle the pointer tilt uses. */
  const heroTilt = addTilt(heroMount.closest(".tilt-scene"), 8, { sway: true });
  foils.observe(heroCard);
  mountHeroFlip(heroCard, heroTilt);
  const cap = document.getElementById("hero-caption");
  if (cap) cap.textContent = `${lead.name} · blue holo`;
}

/* ====================================================== the story cards
   Each section prints a REAL card — same component, so tilt and the
   click-to-showcase come with it and cannot drift from the roster's.
   Mounting is by id and every one is optional: a missing species or a
   failed roster load leaves the story readable, just unillustrated. */

const byId = new Map(roster.map((s) => [s.id, s]));
const numberOf = (id) => roster.findIndex((s) => s.id === id) + 1;

function mountStoryCard(mountId, speciesId, finish, roll) {
  const mount = document.getElementById(mountId);
  const sp = byId.get(speciesId);
  if (!mount || !sp) return;
  mount.append(
    createCard(sp, roll ?? rollFor(sp), {
      finish,
      season,
      number: numberOf(speciesId),
      sizes: "(max-width: 420px) 86vw, 340px",
    })
  );
  // One showcased card per section, so each one sways on touch — see js/tilt.js.
  addTilt(mount.closest(".tilt-scene"), 8, { sway: true });
  foils.observe(mount.lastElementChild);
}

/* THE FIRST — Carapip, windowed blue, seeded so it is the same specimen on
   every load. Its sub-line claims 001 and widths 1-5; both come from the
   data (file position and band), so the caption cannot drift from the card. */
mountStoryCard("card-first", "carapip", "plain");

/* THE ONES THAT ALMOST WEREN'T — a red. Seeded roll: a red needs no gate, it
   just has to be red. */
mountStoryCard("card-red", "staticling", "red");

/* GILDED — a gold, and it has to be a LEGAL one.
   The paragraph beside it says "everything it has poured into attack, or
   everything into defense", so a seeded roll that happened to be 6/6 would
   have the card contradicting its own copy. This roll is built to the gate in
   DAGLINGS_RULES.md 3c: level 10 or deeper, a true extreme split, and inside
   the species' band. Overvolt's band is 10-16, so level 12 is legal for it,
   and atk + def = 2 x level holds. */
const GILDED_ID = "overvolt";
const gilded = byId.get(GILDED_ID);
if (gilded) {
  const level = Math.min(12, gilded.band.max);
  mountStoryCard("card-gold", GILDED_ID, "gold", { level, atk: level * 2, def: 0 });
}

/* ======================================================== the name fan
   Three real cards beside "The names", fanned. The species and finishes are
   declared in index.html rather than chosen here — see the comment on the
   markup for why the list has to be fixed.

   Each card gets three transform layers of its own, which is what lets the
   fan, the float and the pointer tilt all apply at once instead of the last
   one winning:

     .namefan__slot    the fan itself — the rotation and offset (CSS)
     .namefan__float   the idle drift (CSS animation)
     .tilt-scene/.tilt the pointer tilt (js/tilt.js)

   Rolls are seeded from the species id, so these are the same three
   individuals on every load. */
function mountNameFan() {
  const host = document.getElementById("name-fan");
  if (!host) return;

  for (const slot of host.querySelectorAll(".namefan__slot")) {
    const sp = byId.get(slot.dataset.species);
    // A missing species leaves an empty slot rather than shifting the other
    // two: the fan is decoration, and a half-built fan is better than a
    // rearranged one.
    if (!sp) continue;

    const card = createCard(sp, rollFor(sp), {
      finish: slot.dataset.finish || "plain",
      season,
      number: numberOf(sp.id),
      sizes: "(max-width: 900px) 30vw, 190px",
    });

    const float = document.createElement("div");
    float.className = "namefan__float";
    /* The fan is the one place three cards sway at once, which is why
       js/tilt.js spreads their phases: three cards rocking in unison would be
       one swaying slab rather than a hand of cards. Its own float is a
       separate layer with its own stagger, and the two compose. */
    float.append(tilted(card, 10, { sway: true }));
    foils.observe(card);
    slot.append(float);
  }
}
mountNameFan();

/* ===================================================== the chain record
   One card, and the record it would have on Kaspa, wired together.

   ONE SOURCE. The card and every row in the panel are built from RECORD
   below, so the panel cannot describe a different card than the one it is
   pointing at. The roll is written out rather than seeded because the copy
   and the callout both quote it — a seeded roll that changed would leave the
   panel lying about the card beside it. It is legal: Carapip's band is 1–5,
   and atk + def = 2 x level.

   TODO(chain): MINTED and HOLDER are placeholders. Nothing on this site
   stores a block height or an owning address for a species example — the
   wallet is a stub (see CLAUDE.md) and these are not real values. They are
   rendered in the dimmed `is-todo` style so nobody reads them as live data.
   Fill them in when there is a chain to read them from. */
const RECORD = {
  speciesId: "carapip",
  finish: "holo",
  roll: { level: 3, atk: 4, def: 2 },
};

function mountChainRecord() {
  const cardHost = document.getElementById("record-card");
  const rowsHost = document.getElementById("record-rows");
  const svg = document.getElementById("record-wires");
  const sp = byId.get(RECORD.speciesId);
  if (!cardHost || !rowsHost || !svg || !sp) return;

  const card = createCard(sp, RECORD.roll, {
    finish: RECORD.finish,
    season,
    number: numberOf(sp.id),
    eager: true,
    sizes: "(max-width: 600px) 120px, 176px", // measured: 110–176px
  });
  /* NO SWAY HERE, deliberately, and it is the one showcased card that goes
     without. The connector lines are measured off this card's own
     `.dc-name__name`, `.dc-lv`, `.dc-stats` and footer and redrawn on resize,
     font load and art load — not per frame. A card that never stops moving
     would walk its anchors out from under wires that are not following them,
     and the panel's whole claim is that each line lands on the thing it
     describes. The pointer tilt is safe because it returns to rest. */
  cardHost.append(tilted(card, 7));
  foils.observe(card);

  /* Label, value, and the part of the CARD the value came off. A row with no
     anchor simply gets no line — TOKEN, MINTED and HOLDER have nothing on the
     card to point at.

     FINISH points at the footer, not at a badge: a blue holo prints no
     HOLOGRAPHIC badge (that is red and gold only), it is tagged in the footer
     — so the footer is where the word "HOLO" actually is. */
  /* `at` is a LIST of candidate anchors on the card, first one actually
     rendered wins. That matters because the card is compact on a phone: below
     150px it stops printing its footer, so FINISH falls back to the frame —
     the holo surface IS the finish, and it is the honest thing left to point
     at. `fy` is where up the anchor the line leaves from, as a fraction of its
     height, one per candidate; the frame is a whole card, so its wire leaves
     low rather than through the middle of the art.

     `compact` is a shorter value for the narrow layout. `.record__val` is
     `overflow: hidden`, so a value too wide for its column is not wrapped, it
     is silently cut — "block ####### · Kaspa L1" became "block ####### · Kas"
     in a 390px panel. The suffix is the redundant half: the panel's own title
     already says Kaspa. */
  const rows = [
    { label: "Token", value: `#${String(numberOf(sp.id)).padStart(4, "0")} · 1 of 1` },
    { label: "Species", value: sp.name, at: [".dc-name__name"] },
    { label: "Level", value: `${RECORD.roll.level} (width ${RECORD.roll.level})`, at: [".dc-lv"] },
    { label: "Roll", value: `${RECORD.roll.atk} / ${RECORD.roll.def}`, at: [".dc-stats", ".dc-emblems"] },
    { label: "Finish", value: FINISHES[RECORD.finish].label, at: [".dc-footer__left", ".dc-card__frame"], fy: [0.5, 0.9] },
    { label: "Minted", value: "block ####### · Kaspa L1", compact: "block #######", todo: true },
    { label: "Holder", value: "kaspa:qq…3xk", todo: true },
  ];

  /* The breakpoint the compact record layout uses. Kept in step with the
     `@media (max-width: 600px)` block in css/site.css by hand — there is no
     build step to share a number through. */
  const narrow = matchMedia("(max-width: 600px)");

  const links = [];
  rows.forEach((row, i) => {
    const dt = document.createElement("dt");
    dt.textContent = row.label;
    const dd = document.createElement("dd");
    if (row.todo) dd.className = "is-todo";
    const val = document.createElement("span");
    val.className = "record__val";
    val.style.setProperty("--i", String(i));
    dd.append(val);
    rowsHost.append(dt, dd);
    row.val = val;
    if (row.at) links.push({ at: row.at, fy: row.fy, dd });
  });

  /* The type-in is a width animation in `ch`, which is exact because the panel
     is monospace — no per-character timer, and the row is already at its full
     width when the animation is switched off. Re-run on a breakpoint change so
     a rotate swaps the long and short forms rather than clipping one. */
  function setValues() {
    for (const row of rows) {
      const text = (narrow.matches && row.compact) || row.value;
      row.val.textContent = text;
      row.val.style.setProperty("--ch", `${text.length}ch`);
    }
  }
  setValues();

  /* --- the connector lines ---------------------------------------------
     Drawn from live geometry rather than written as fixed coordinates: the
     card is fluid, the panel wraps at different widths, and a hardcoded path
     would only be right at one viewport. */
  const NS = "http://www.w3.org/2000/svg";
  for (const link of links) {
    link.wire = document.createElementNS(NS, "path");
    link.wire.setAttribute("class", "record__wire");
    link.dot = document.createElementNS(NS, "circle");
    link.dot.setAttribute("class", "record__dot");
    link.dot.setAttribute("r", "2");
    link.pulse = document.createElementNS(NS, "path");
    link.pulse.setAttribute("class", "record__pulse");
    svg.append(link.wire, link.dot, link.pulse);
  }

  const panel = document.querySelector(".record__panel");

  /* First candidate anchor that is actually BOXED. `display: none` on an
     ancestor leaves an element's own computed display alone, so asking the
     style is the wrong question — getClientRects() is the one that knows
     whether the compact card printed its footer. */
  function resolve(link) {
    const list = Array.isArray(link.at) ? link.at : [link.at];
    for (let i = 0; i < list.length; i++) {
      const el = card.querySelector(list[i]);
      if (el && el.getClientRects().length) {
        return { el, fy: link.fy?.[i] ?? 0.5 };
      }
    }
    return null;
  }

  function draw() {
    /* The record no longer stacks at any width, so there is always something
       to draw — but the guard stays: print, and anything that hides the
       overlay, would otherwise get a viewBox computed from a zero box. */
    if (getComputedStyle(svg).display === "none") return;
    const box = svg.getBoundingClientRect();
    if (!box.width || !panel) return;
    svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);

    /* Lines STOP AT THE PANEL'S EDGE, at the height of the row they belong
       to. Running them on to the value itself means crossing the label
       column, and a hairline through the middle of the word SPECIES reads as
       a strikethrough, not a callout. The row alignment does the pointing. */
    const edge = panel.getBoundingClientRect().left - box.left - 7;

    for (const link of links) {
      const hit = resolve(link);
      // A row whose anchor is not on the card at this size draws no line
      // rather than a line to nowhere.
      const on = Boolean(hit);
      link.wire.style.display = on ? "" : "none";
      link.dot.style.display = on ? "" : "none";
      link.pulse.style.display = on ? "" : "none";
      if (!on) continue;

      const a = hit.el.getBoundingClientRect();
      const b = link.dd.getBoundingClientRect();
      const x1 = Math.min(a.right - box.left + 5, edge - 4);
      const y1 = a.top + a.height * hit.fy - box.top;
      const y2 = b.top + b.height / 2 - box.top;
      // Right angles, not a curve: this is a spec callout, and the elbow is
      // what makes it read as one.
      const mid = x1 + (edge - x1) * 0.45;
      const d = `M${x1} ${y1} H${mid} V${y2} H${edge}`;
      link.wire.setAttribute("d", d);
      link.pulse.setAttribute("d", d);
      link.dot.setAttribute("cx", String(x1));
      link.dot.setAttribute("cy", String(y1));
      link.pulse.style.setProperty("--len", `${link.pulse.getTotalLength()}px`);
    }
  }

  /* THE TYPE-IN IS GATED ON THE PANEL, NOT THE SECTION.
     `#mined` carries `data-reveal`, so it gets `.is-in` as soon as its TOP
     edge appears — but on a phone the section is 1205px tall and the panel
     sits 811px inside it, which means the rows typed themselves out while
     still a viewport and a half below the fold and were long finished by the
     time anyone scrolled to them. Measured, not guessed.

     Its own observer, on its own element, works the same in both layouts. */
  const record = document.getElementById("chain-record");
  if (record) {
    // The class always lands on the record (the CSS gates on `.record.is-live`)
    // even though what is WATCHED is the panel — on mobile the card is above
    // it, and waiting for the panel is the point.
    const live = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        record.classList.add("is-live");
        live.disconnect(); // one-way: it types once
      },
      { threshold: 0.25 }
    );
    // Reduced motion never animates, so there is nothing to wait for; mark it
    // live immediately and let the CSS decline to animate.
    if (reduced) record.classList.add("is-live");
    else live.observe(panel ?? record);
  }

  /* EVERY LINE IS MEASURED, NEVER WRITTEN DOWN, so the only job here is to
     re-measure whenever anything could have moved. A window resize is the
     obvious one and the least reliable: the panel reflows when a row's value
     swaps at the breakpoint, the card's height lands when its art decodes,
     and both chips and rows shift when the webfonts arrive — none of which
     fires `resize`. A ResizeObserver on the three boxes that matter catches
     all of it, including an orientation change, which on iOS can report the
     old viewport to a resize handler and the new one a frame later. */
  const redraw = () => requestAnimationFrame(draw);
  draw();
  addEventListener("resize", redraw);
  addEventListener("orientationchange", redraw);
  narrow.addEventListener("change", () => {
    setValues();
    redraw();
  });
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(redraw);
    for (const el of [record, cardHost, panel]) if (el) ro.observe(el);
  }
  // The panel is monospace and the card's chips are Chakra Petch; both move
  // when the webfonts land, and a line drawn before that points at where the
  // text used to be.
  document.fonts?.ready.then(draw);
  // The art is `eager`, but the card only reaches its final height once the
  // image has a size to give it.
  card.querySelector("img")?.addEventListener("load", redraw, { once: true });
}
mountChainRecord();

/* ================================================== the evolution bands
   One lineage laid against the 1-16 scale. The grid template is the bands'
   own spans in blocks (4fr / 5fr / 7fr for 1-4, 5-9, 10-16), so the chips
   align with the chart above by construction — change a band in the data and
   the chart alignment follows rather than drifting.

   The accent warms as the bands deepen. That is the progression cue: the
   direction of the line is readable from colour before the labels are. */
const LINEAGE = ["kindling", "forgeling", "forgekin"];
const BAND_ACCENT = ["#7fd8c8", "#e6b455", "#ff7a3d"]; // shallow -> deep

function mountBands() {
  const host = document.getElementById("bands");
  if (!host) return;
  const line = LINEAGE.map((id) => byId.get(id)).filter(Boolean);
  if (line.length !== LINEAGE.length) return; // partial data: show nothing

  host.style.gridTemplateColumns = line
    .map((s) => `${s.band.max - s.band.min + 1}fr`)
    .join(" ");

  line.forEach((sp, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "band";
    btn.style.setProperty("--band-accent", BAND_ACCENT[i] ?? BAND_ACCENT.at(-1));
    btn.setAttribute(
      "aria-label",
      `${sp.name}, widths ${sp.band.min} to ${sp.band.max}. Show the card.`
    );

    const chip = document.createElement("span");
    chip.className = "band__chip";
    const img = document.createElement("img");
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    // Native square where one exists, the generated crop otherwise — decided
    // from the manifest by the card module, so this cannot be served a stale
    // derivative the pipeline left behind after a rename.
    img.src = squareThumbUrl(sp);
    const cardHost = document.createElement("span");
    cardHost.className = "band__host";
    chip.append(img, cardHost);

    const name = document.createElement("span");
    name.className = "band__name";
    name.textContent = sp.name;
    const widths = document.createElement("span");
    widths.className = "band__w";
    widths.textContent = `Widths ${sp.band.min}–${sp.band.max}`;

    /* The band's own span, carried on the element. The DAG flow highlights a
       stage by asking each chip what it covers, so the ranges live in exactly
       one place — data/daglings.json — and a band edited there moves the
       highlight with it. Nothing downstream hardcodes 1-4 / 5-9 / 10-16. */
    btn.dataset.min = String(sp.band.min);
    btn.dataset.max = String(sp.band.max);

    btn.append(chip, name, widths);

    /* Click opens the species in the SAME showcase the roster uses. The card
       is built into the chip's own box, so the fly-in measures the chip and
       the card grows out of it; createCard wires the showcase itself, so this
       only has to forward the click. Rebuilt per open: the showcase moves the
       card out and leaves a placeholder, and a fresh one is cheaper than
       tracking when it comes back. */
    let opening = false;
    btn.addEventListener("click", () => {
      /* RE-ENTRANCY GUARD, and it is load-bearing. The card is built inside
         the chip — which is inside this button — so the synthetic click
         dispatched below BUBBLES back up to this very handler while it is
         still running. Without the guard the second pass wipes the
         placeholder the showcase just left behind and builds a second card,
         so the page ends up with two of the same card and the chip never
         gets its hole back. card.click() is synchronous, so the flag is
         still set when the bubbled event arrives. */
      if (opening) return;
      opening = true;
      cardHost.replaceChildren();
      const scene = document.createElement("div");
      scene.className = "tilt-scene";
      const tilt = document.createElement("div");
      tilt.className = "tilt";
      tilt.append(
        createCard(sp, rollFor(sp), {
          finish: "plain",
          season,
          number: numberOf(sp.id),
          eager: true,
        })
      );
      scene.append(tilt);
      cardHost.append(scene);
      tilt.firstElementChild.click();
      opening = false;
    });

    host.append(btn);
  });
}
mountBands();

/* ================================================== the DAG over the scale
   The canvas paints a blockDAG whose width changes as it scrolls, and says so
   on a `dagwidth` event. Two things follow it: the marker on the 1-16 ruler
   directly beneath it, and whichever evolution stage covers that width.

   The widget does not know about either. It reports its own state and this
   page decides what that means — which is what lets the same canvas be
   dropped anywhere else without dragging the ruler along with it.

   Wired AFTER mountBands(), because the stages it lights do not exist until
   that has run. */
function wireDagFlow() {
  const canvas = document.querySelector("canvas.dag-flow");
  if (!canvas) return;

  const mark = document.getElementById("width-mark");
  const markNum = mark?.querySelector("b");
  const bands = [...document.querySelectorAll(".band")];

  let shown = null;

  canvas.addEventListener("dagwidth", (e) => {
    const w = e.detail?.width;
    if (!Number.isFinite(w) || w === shown) return;
    shown = w;

    if (mark) {
      // One custom property; css/site.css turns it into a position, and the
      // transition on it is what makes the marker slide rather than jump.
      mark.style.setProperty("--w", String(w));
      if (markNum) markNum.textContent = String(w);
    }

    /* Ranges come off the chips, not from constants here — see mountBands().
       A width outside every band lights nothing rather than guessing, which
       cannot happen with the current data but would be the honest answer if a
       band ever left a gap. */
    for (const b of bands) {
      const min = Number(b.dataset.min);
      const max = Number(b.dataset.max);
      const hit = Number.isFinite(min) && Number.isFinite(max) && w >= min && w <= max;
      b.classList.toggle("is-lit", hit);
      b.classList.toggle("is-dim", !hit);
    }
  });

  /* The ruler and the stage chips are what this canvas drives, and on a phone
     they sit 2.73 viewports below it — far enough that watching the canvas
     alone left the marker frozen for the whole time the ruler was on screen.
     Both count as "visible" now; it only parks when neither is. */
  const level = document.getElementById("level");
  mountDagFlow(canvas, { wakeWith: [level].filter(Boolean) });
}
wireDagFlow();

/* ========================================================== the burn total
   The Burned section's counter. THE SAME COMPONENT THE SHOP MOUNTS, printing
   the same number from the same call in js/burn.js — two counters that could
   disagree about what has been burned would be worse than one counter in one
   place.

   The label says "at the burn address" and not "burned by Daglings", and that
   is not hedging: the burn address is public and anyone can send to it, so the
   balance is everybody's total. Telling a reader it is ours would be a
   straightforwardly false claim about a number they can go and check — which
   the link beside it invites them to do. */
const burnHero = document.getElementById("burn-hero");
if (burnHero) {
  mountBurnCounter(burnHero, { label: "KAS at the burn address" });
}

/* ====================================================== the Field Journal
   Shown on the home page as well as on Battle, because a daily ritual belongs
   where somebody lands. It renders nothing at all until something has been
   logged — see mountJournal.

   IT FOLLOWS THE WALLET, and falls back to the loaner's guest key: the free game
   is what the journal is a record of, so a wallet-less player keeps one. Nothing
   here logs a day; the home page is not an activity. */
const journalHost = document.getElementById("journal-mount");
const journalBand = document.getElementById("journal-band");
if (journalHost) {
  onWallet((state) => {
    mountJournal(journalHost, state.connected ? state.address : GUEST_ADDRESS);
    // mountJournal hides its host when there is nothing to show; the band follows.
    if (journalBand) journalBand.hidden = journalHost.hidden;
  });
}
