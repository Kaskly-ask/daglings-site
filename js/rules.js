/**
 * DAGLINGS — the rules page.
 *
 * rules.html carries the prose; this file carries everything the prose points
 * at. Three jobs, and the first one is the reason the page exists at all:
 *
 *  1. THE WORKED EXAMPLES ARE COMPUTED, NOT TYPED. Every battle example on the
 *     page is a pair of real cards built with createCard(), and every number
 *     in its caption comes out of the ENGINE'S OWN modAtk() (js/battle-engine.js).
 *     A rules page whose arithmetic is hand-written is a rules page that goes
 *     quietly wrong the first time a constant moves — and the type bonus is
 *     exactly the sort of constant that moves. Change CONFIG.typeBonus and the
 *     captions on this page change with it, or the page is lying, and there is
 *     no third option where nobody notices.
 *
 *  2. REAL CARDS, NEVER DRAWN ONES. Every card here is the site's own
 *     component printing a LEGAL individual — level inside the species' band,
 *     atk + def = 2 x level, checked by validateRoll() below in dev. A mocked
 *     card on the rules page would teach a player to read a card that does not
 *     exist.
 *
 *  3. The two diagrams come from js/rules-diagrams.js, which is deliberately
 *     not part of this file — the battle tab is meant to reuse them.
 *
 * WHERE THE DOCS AND THE ENGINE DISAGREE, THE ENGINE WINS. Each such point is
 * commented at the place it lands, in rules.html or here, and collected in
 * HANDOFF §19d. The doc is not edited from this page; it is simply not the thing a
 * player is shown.
 */

import { mountChrome, isDevServer } from "./chrome.js";
import { loadRoster } from "./data.js";
import { createCard, watchFoils } from "./card.js";
import { tilted } from "./tilt.js";
import { validateRoll } from "./roll.js";
import { oddsRows, oneInPhrase, packOdds } from "./odds.js";
import { modAtk, CONFIG } from "./battle-engine.js";
import { typeWheel, turnOrderStrip, WHEEL } from "./rules-diagrams.js";
import { mountToc } from "./toc.js";

mountChrome("rules");

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

const { species, season } = await loadRoster();
const byId = new Map(species.map((sp) => [sp.id, sp]));
const numberOf = (id) => species.findIndex((sp) => sp.id === id) + 1;
const foils = watchFoils();

/* Card art is small on this page and there is a lot of it, so every card asks
   for the ~400px WebP derivative rather than the full PNG. */
const SIZES = "(max-width: 700px) 42vw, 220px";

/**
 * One card, built from a species id and an explicit roll.
 *
 * THE ROLL IS ALWAYS WRITTEN OUT, never seeded. Every roll on this page is
 * quoted in a caption beside it, and a seeded roll that shifted — because a
 * band moved, because the rng changed — would leave the caption describing a
 * card that is no longer there. The home page's chain-record panel learned
 * this the same way.
 */
function card(spec, { tilt = true, showcase = true } = {}) {
  const sp = byId.get(spec.id);
  if (!sp) return null;
  const node = createCard(sp, spec.roll, {
    finish: spec.finish ?? "plain",
    season,
    number: numberOf(spec.id),
    sizes: SIZES,
    showcase,
  });
  foils.observe(node);
  return tilt ? tilted(node, 7, { sway: false }) : node;
}

/* Dev-only: every roll printed on this page must be one the game could
   actually produce. Gated on the dev server like every other dev affordance,
   so it costs production nothing. */
isDevServer().then((dev) => {
  if (!dev) return;
  const seen = new Set();
  const check = (spec) => {
    const key = `${spec.id}-${spec.roll.level}-${spec.roll.atk}`;
    if (seen.has(key)) return;
    seen.add(key);
    const sp = byId.get(spec.id);
    if (!sp) return console.warn(`[rules] no such species: ${spec.id}`);
    const errs = validateRoll(sp, spec.roll);
    if (errs.length) console.warn(`[rules] illegal roll for ${spec.id}:`, errs);
  };
  for (const eg of EXAMPLES) {
    eg.attackers.forEach(check);
    check(eg.defender);
  }
  FINISH_CARDS.forEach((f) => check(f.spec));
  check(ANATOMY);
});

/* ==========================================================================
   1. What a card is — the anatomy diagram
   ========================================================================== */

/* A plain blue card, which is the WINDOWED layout: name bar, art window, type
   line, text box, stat plates, footer. Full art floats the same information
   over the art as chips, which is a better object and a worse diagram — the
   windowed card has every part in its own box, which is exactly what a labelled
   drawing needs. Carapip because its band is 1-5, so a level 3 specimen is an
   ordinary card rather than an extreme one. */
const ANATOMY = { id: "carapip", roll: { level: 3, atk: 4, def: 2 }, finish: "plain" };

/**
 * The callouts, in reading order.
 *
 * `sel` is a card-internal class. THIS FILE MEASURES THOSE ELEMENTS AND STYLES
 * NONE OF THEM — page CSS reaching inside .dc-card is the rule that has bitten
 * this codebase twice (CLAUDE.md). Reading a getBoundingClientRect is not
 * styling; if a marker ever needs the card to look different, the answer is a
 * different marker, not a rule in css/rules.css.
 *
 * `side` is which gutter the marker sits in. They alternate down the card, so
 * no two leader lines ever run parallel into the same edge.
 */
const CALLOUTS = [
  { sel: ".dc-name__name", side: "left", label: "Name",
    text: "The species. Everything except the three numbers is shared by every copy of it." },
  { sel: ".dc-lv", side: "right", label: "Level — and cost",
    text: "The block width it was mined from, and what it costs to play. One number, both jobs." },
  { sel: ".dc-type", side: "right", label: "Type",
    text: "One of five. Decides the ±33% in every fight this card is in." },
  { sel: ".dc-typeline__text", side: "left", label: "Block width",
    text: "The range this species can surface from. This one can only ever be level 1 to 5." },
  { sel: ".dc-textbox", side: "left", label: "Ability, or flavour",
    text: "A card with an ability prints it here. A card without one prints its flavour instead." },
  { sel: ".dc-emblems", side: "right", label: "Attack / defense",
    text: "Always adds up to twice the level. This is the individual, not the species." },
  { sel: ".dc-footer__left", side: "left", label: "Finish",
    text: "Blue, holo, red, gold or purple. Red, gold and purple also print a HOLOGRAPHIC badge." },
];

function mountAnatomy() {
  const stage = document.getElementById("anatomy-card");
  const legend = document.getElementById("anatomy-legend");
  const host = document.getElementById("anatomy");
  if (!stage || !legend || !host) return;

  /* No showcase: the callouts are pinned to this card's own geometry, and the
     showcase MOVES the card into a centred overlay. Clicking it would fly the
     diagram's subject out of the diagram and leave seven markers pointing at
     an empty box. */
  stage.append(card(ANATOMY, { tilt: false, showcase: false }));
  const cardEl = stage.querySelector(".dc-card");

  const wires = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  wires.setAttribute("class", "anatomy__wires");
  wires.setAttribute("aria-hidden", "true");
  stage.append(wires);

  const markers = [];
  CALLOUTS.forEach((co, i) => {
    const m = el("span", `anatomy__marker anatomy__marker--${co.side}`, String(i + 1));
    m.dataset.i = String(i);
    stage.append(m);
    markers.push(m);

    const li = el("li", "anatomy__item");
    li.dataset.i = String(i);
    li.append(
      el("span", "anatomy__num", String(i + 1)),
      el("div", "anatomy__copy")
    );
    li.lastElementChild.append(
      el("strong", null, co.label),
      el("span", null, co.text)
    );
    legend.append(li);

    /* Pointing at a legend row lights its marker and vice versa, which is the
       whole reason to number them — a diagram with seven unlinked numbers is
       seven lookups. Done with a class on the host rather than :hover in CSS,
       because the link is between two elements that are not related in the
       tree and there is no selector for that. */
    const on = () => host.dataset.lit = String(i);
    const off = () => delete host.dataset.lit;
    for (const node of [li, m]) {
      node.addEventListener("pointerenter", on);
      node.addEventListener("pointerleave", off);
      node.addEventListener("focusin", on);
      node.addEventListener("focusout", off);
    }
  });

  /* THE MEASUREMENT.
     Markers sit in the stage's gutters at the vertical centre of the card part
     they name, with a hairline running in to that part's near edge. Everything
     is read from live geometry rather than written down as a percentage: the
     card is sized in container-query units, so every row inside it moves when
     the card's own width changes, and a hardcoded 62% would be right at one
     breakpoint and nowhere else.

     Under the stacking breakpoint the wires and markers are display:none and
     this does nothing — the legend's own numbers carry the diagram there. */
  function place() {
    if (!cardEl || getComputedStyle(wires).display === "none") return;
    const box = stage.getBoundingClientRect();
    const cardBox = cardEl.getBoundingClientRect();
    if (!cardBox.width) return;
    wires.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
    wires.replaceChildren();

    CALLOUTS.forEach((co, i) => {
      const anchor = cardEl.querySelector(co.sel);
      const m = markers[i];
      if (!anchor) { m.hidden = true; return; }
      m.hidden = false;
      const a = anchor.getBoundingClientRect();
      const y = a.top + a.height / 2 - box.top;
      const left = co.side === "left";
      // The marker's own box is centred on the gutter by CSS; only its y moves.
      m.style.top = `${y}px`;
      const mx = left
        ? cardBox.left - box.left - 12
        : cardBox.right - box.left + 12;
      const ax = left ? a.left - box.left : a.right - box.left;
      const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
      line.setAttribute("d", `M ${mx.toFixed(1)} ${y.toFixed(1)} L ${ax.toFixed(1)} ${y.toFixed(1)}`);
      line.setAttribute("class", "anatomy__wire");
      line.dataset.i = String(i);
      wires.append(line);
    });
  }

  place();
  addEventListener("resize", place);
  document.fonts?.ready.then(place);
  // The art landing changes nothing about the rows' positions in theory and
  // everything about them in practice, because the window is sized from the
  // image's own box until it has one.
  cardEl?.querySelectorAll("img").forEach((img) => {
    if (!img.complete) img.addEventListener("load", place, { once: true });
  });
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(place).observe(stage);
  }
}

/* ==========================================================================
   2. The type wheel
   ========================================================================== */

function mountWheel() {
  const mount = document.getElementById("wheel-mount");
  const key = document.getElementById("wheel-key");
  if (mount) mount.append(typeWheel({ size: 340 }));
  if (!key) return;
  WHEEL.forEach((w, i) => {
    const beaten = WHEEL[(i + 1) % WHEEL.length].type;
    const li = el("li", "figure__keyrow");
    const dot = el("span", "figure__dot");
    dot.style.background = w.color;
    const line = el("span", "figure__keytext");
    line.append(
      el("strong", null, w.type),
      document.createTextNode(` ${w.verb} `),
      el("strong", null, beaten)
    );
    li.append(dot, line);
    key.append(li);
  });
  const pct = Math.round(CONFIG.typeBonus * 100);
  const note = el("li", "figure__keynote",
    `Everything not on this list is neutral: no bonus either way. The bonus is ${pct}% of the attacker's attack stat.`);
  key.append(note);
}

/* ==========================================================================
   3. The turn
   ========================================================================== */

function mountStrip() {
  const mount = document.getElementById("strip-mount");
  if (mount) mount.append(turnOrderStrip());
}

/* ==========================================================================
   4. Battle — the worked examples
   ========================================================================== */

/**
 * Every example is real species, legal rolls, and a matchup chosen to make one
 * rule visible on its own. The arithmetic is done below by the engine; nothing
 * in this table is a number that has to agree with a sentence somewhere else.
 *
 * `mode` is the DEFENDER's battle position. `faceDown` sets the defender face
 * down, which changes what the example is about rather than what it computes.
 */
const EXAMPLES = [
  {
    id: "atk-atk",
    title: "Attack vs attack",
    lead: "Both upright. Compare the two attack stats. The higher one wins, the loser dies, and the difference goes straight off the loser's owner.",
    attackers: [{ id: "weldpeck", roll: { level: 6, atk: 8, def: 4 } }],
    defender: { id: "huskrit", roll: { level: 4, atk: 5, def: 3 }, mode: "attack" },
    tail: "Heat beats Root, so Weldpeck's 8 comes in as 11. This is the only shape of fight that bleeds life.",
  },
  {
    id: "atk-atk-tie",
    title: "Attack vs attack, level",
    lead: "Equal numbers and both cards are upright: they take each other out. Neither player loses life.",
    attackers: [{ id: "bramblet", roll: { level: 5, atk: 7, def: 3 } }],
    defender: { id: "brontle", roll: { level: 5, atk: 7, def: 3 }, mode: "attack" },
    tail: "Root and Coolant are neutral to each other, so nothing is added and the two 7s meet exactly.",
  },
  {
    id: "atk-def",
    title: "Attack vs defense",
    lead: "The defender is sideways, so the attack is compared against its DEFENSE. If the wall is higher, the attacker dies on it — and still nobody takes damage.",
    attackers: [{ id: "kiwatt", roll: { level: 3, atk: 5, def: 1 } }],
    defender: { id: "rublet", roll: { level: 4, atk: 2, def: 6 }, mode: "defense" },
    tail: "Ground beats Surge, so Kiwatt arrives smaller than it left. Defense mode is a full shield: no life is lost in either direction, whoever wins.",
  },
  {
    id: "def-tie",
    title: "Attack vs defense, level",
    lead: "Equal against a wall is a stalemate. Nothing is destroyed and nothing is dealt — the attack simply did not get through.",
    attackers: [{ id: "bramblet", roll: { level: 5, atk: 7, def: 3 } }],
    defender: { id: "clatter", roll: { level: 5, atk: 3, def: 7 }, mode: "defense" },
    tail: "Note the difference from the tie above: equal against an upright card kills both, equal against a wall kills neither.",
  },
  {
    id: "facedown",
    title: "A face-down card, revealed",
    lead: "Attacking a face-down Dagling flips it up. Its on-reveal ability fires, and then the fight resolves as normal against whatever was under there.",
    attackers: [{ id: "weldpeck", roll: { level: 6, atk: 8, def: 4 } }],
    defender: { id: "barrelice", roll: { level: 3, atk: 2, def: 4 }, mode: "defense", faceDown: true },
    tail: "Barrelice is a Coolant trap: on reveal it pays 1 block and freezes the attacker. The freeze lands on Weldpeck's NEXT attack — this one still goes through in full, which is why Barrelice does not survive it.",
  },
  {
    id: "double",
    title: "Double-team",
    lead: "Two of your attack-mode Daglings may go at one target together. Their attacks are summed, each with its own type bonus worked out against that target.",
    attackers: [
      { id: "kindling", roll: { level: 4, atk: 6, def: 2 } },
      { id: "scaldra", roll: { level: 9, atk: 12, def: 6 } },
    ],
    defender: { id: "ruckus", roll: { level: 9, atk: 2, def: 16 }, mode: "defense" },
    tail: "Two is the maximum, and both spend their attack for the turn. This is the answer to a wall you cannot beat with one card — and if the total had fallen short, BOTH attackers would have died and you would have taken nothing.",
  },
  {
    id: "guard",
    title: "Guard",
    lead: "A Dagling with Guard cannot be double-teamed. Against a face-up Guard the declaration is simply refused before anything happens, and neither attacker spends its turn — so one attacker on its own is all a Guard ever has to answer.",
    attackers: [{ id: "kindling", roll: { level: 4, atk: 6, def: 2 } }],
    defender: { id: "gravern", roll: { level: 7, atk: 4, def: 10 }, mode: "defense" },
    tail: "Against a face-down Guard the double-team is legal to declare, because nobody could know. On reveal the second attacker is pushed back out and KEEPS its attack for the turn; the first one resolves alone, which is the fight shown here.",
  },
];

/**
 * The comparison, mirroring doAttack()'s tail in js/battle-engine.js.
 *
 * The bonus arithmetic — the part with a constant in it — is not reimplemented
 * here: modAtk() is imported and called. This function is only the branch
 * table from RULES §8, which is settled and has not moved since it was
 * written. If it ever does move, the engine is the copy to change and this is
 * the copy to check.
 */
function resolve(eg) {
  const mods = eg.attackers.map((a) => {
    const sp = byId.get(a.id);
    const c = { type: sp.type, atk: a.roll.atk, def: a.roll.def, shifts: [] };
    return { name: sp.name, ...modAtk(c, byId.get(eg.defender.id).type) };
  });
  const sum = mods.reduce((n, m) => n + m.val, 0);
  const vsAtk = eg.defender.mode === "attack";
  const t = byId.get(eg.defender.id);
  const tNum = vsAtk ? eg.defender.roll.atk : eg.defender.roll.def;

  // Exactly the engine's own log grammar, so a player who reads this page and
  // then reads the battle log is reading one format, not two.
  const desc = mods
    .map((m) => `${m.name} ${m.base}${m.bonus ? (m.bonus > 0 ? ` +${m.bonus}` : ` −${-m.bonus}`) : ""}`)
    .join(" + ");
  const lhs = `${desc}${mods.length > 1 || mods[0].bonus ? ` = ${sum}` : ""}`;
  const rhs = `${t.name} ${vsAtk ? "ATK" : "DEF"} ${tNum}`;

  let out;
  if (mods.length === 1) {
    if (sum > tNum) out = `${t.name} destroyed${vsAtk ? `, your rival takes ${sum - tNum}` : ", nobody takes damage"}.`;
    else if (sum < tNum) out = `${mods[0].name} destroyed${vsAtk ? `, you take ${tNum - sum}` : ", nobody takes damage"}.`;
    else if (vsAtk) out = "Both destroyed. No damage.";
    else out = "Blocked — both survive.";
  } else {
    if (sum > tNum) out = `${t.name} destroyed${vsAtk ? `, your rival takes ${sum - tNum}` : ", nobody takes damage"}.`;
    else if (sum < tNum) out = "Double-team fails — both attackers destroyed, no damage.";
    else out = "Even — nothing happens.";
  }
  return { lhs, rhs, out };
}

function mountExamples() {
  const host = document.getElementById("battle-examples");
  if (!host) return;

  for (const eg of EXAMPLES) {
    const fig = el("figure", "eg");
    fig.id = `eg-${eg.id}`;
    fig.append(el("h4", "eg__h", eg.title), el("p", "eg__lead", eg.lead));

    const table = el("div", "eg__table");
    const side = (cards, role, caption) => {
      const wrap = el("div", `eg__side eg__side--${role}`);
      wrap.append(el("p", "eg__role", caption));
      const row = el("div", "eg__cards");
      for (const spec of cards) {
        const node = card(spec);
        if (node) row.append(node);
      }
      wrap.append(row);
      return wrap;
    };

    const att = side(
      eg.attackers,
      "att",
      eg.attackers.length > 1 ? "Attacking together" : "Attacking"
    );
    const def = side(
      [eg.defender],
      "def",
      `Defending · ${eg.defender.faceDown ? "set face-down, " : ""}${eg.defender.mode} mode`
    );
    /* DEFENSE MODE IS DRAWN THE WAY IT IS PLAYED: the card lies down. The
       battle board turns a defending Dagling sideways, so a reader meets the
       same tell in the rules and on the table rather than learning it twice.

       The rotation goes on the .tilt-scene WRAPPER, never on .dc-card — page
       CSS may not reach inside the component (CLAUDE.md, twice bitten), and
       the wrapper is free because js/tilt.js writes its transform on the inner
       .tilt element instead. */
    if (eg.defender.mode === "defense") def.classList.add("is-defending");

    table.append(att, el("span", "eg__v", "vs"), def);
    fig.append(table);

    const { lhs, rhs, out } = resolve(eg);
    const cap = el("figcaption", "eg__cap");
    cap.append(
      el("p", "eg__maths", `${lhs} vs ${rhs} → ${out}`),
      el("p", "eg__tail", eg.tail)
    );
    fig.append(cap);
    host.append(fig);
  }
}

/* ==========================================================================
   5. Abilities
   ========================================================================== */

/** RULES §9's vocabulary, in its order. Ten, and there is no eleventh. */
const PRIMITIVES = [
  ["Reveal", "Flip a face-down card face-up. No battle."],
  ["Flip", "Force a Dagling to switch mode."],
  ["Freeze", "It skips its next attack and cannot change mode."],
  ["Shift", "A fixed + or − to attack or defense, for a turn or for good."],
  ["Burn", "Fixed damage straight to your rival's life, past the board entirely."],
  ["Draw / Discard", "Take cards, or make your rival lose them."],
  ["Blocks", "Gain, drain or steal a fixed number of banked blocks."],
  ["Destroy", "Remove a Dagling with no battle. Rare, and high level only."],
  ["Bounce", "Return a Dagling to its owner's hand."],
  ["Guard", "Cannot be double-teamed."],
];

/** RULES §9: each type owns one primitive that appears on no other type. */
const SIGNATURES = [
  ["Heat", "Burn", "The only way through a full wall besides a double-team."],
  ["Root", "Blocks", "Drain the bank your rival was saving."],
  ["Ground", "Guard", "The wall type. It cannot be ganged up on."],
  ["Surge", "Flip", "The wall-breaker: turn a defender face-up into attack mode."],
  ["Coolant", "Freeze", "Lockdown. Stop the thing that was about to hit you."],
];

function mountAbilities() {
  const prims = document.getElementById("prims");
  if (prims) {
    for (const [name, text] of PRIMITIVES) {
      const li = el("li", "prims__item");
      li.append(el("strong", "prims__name", name), el("span", null, text));
      prims.append(li);
    }
  }

  const sigs = document.getElementById("sigs");
  if (!sigs) return;
  for (const [type, prim, text] of SIGNATURES) {
    const li = el("li", "sigs__item");
    const w = WHEEL.find((x) => x.type === type);
    li.style.setProperty("--sig", w ? w.color : "var(--teal)");
    li.append(
      el("span", "sigs__type", type),
      el("span", "sigs__prim", prim),
      el("span", "sigs__text", text)
    );
    sigs.append(li);
  }
}

/* ==========================================================================
   6. Finishes
   ========================================================================== */

/**
 * One real render of each finish.
 *
 * The two graded ones have to be LEGAL individuals, not a label stuck on a
 * card: gold needs a red at level 10-15 with a true extreme split, and purple
 * needs level 16 exactly. Eruptide's band is 10-14 and Overvolt's is 10-16,
 * which is why those two and not a prettier pair — Overvolt is one of only two
 * species in the game that can produce a purple at all.
 *
 * Weldpeck is the red because it HAS red art. Most species do not, and a red
 * finish without it prints a "Red art missing" flag, which is right on Daglabs
 * and wrong in a figure explaining what red is. Check assets/daglings/*_red.png
 * before changing it.
 */
const FINISH_CARDS = [
  { finish: "plain", name: "Blue",
    text: "The default, and the only finish with the windowed frame. Every card is this unless a rarer roll took it.",
    spec: { id: "carapip", roll: { level: 4, atk: 5, def: 3 }, finish: "plain" } },
  { finish: "holo", name: "Blue holo",
    text: "Any blue card can roll holo whatever its level. Full art, rainbow foil, and the word HOLO in the footer — there is no badge on a blue holo.",
    spec: { id: "kiwatt", roll: { level: 4, atk: 5, def: 3 }, finish: "holo" } },
  { finish: "red", name: "Red",
    text: "A much rarer roll, and every red is holo. A red card prints the type its species normally beats — same stats, same ability, a different place on the wheel. Weldpeck is a Heat Dagling; its red prints Root, and plays as Root.",
    spec: { id: "weldpeck", roll: { level: 5, atk: 7, def: 3 }, finish: "red" } },
  { finish: "gold", name: "Gold",
    text: "Not a roll. A red that happens to be level 10 to 15 with every point on one side. Red art under a gold grade, and the only finish with its own foil besides purple.",
    spec: { id: "eruptide", roll: { level: 12, atk: 24, def: 0 }, finish: "gold" } },
  { finish: "purple", name: "Purple",
    text: "The same thing at level 16 exactly — instead of gold, not above it. Sixteen is Kaspa's real maximum block parents, so this is a card the chain can only make at its widest.",
    spec: { id: "overvolt", roll: { level: 16, atk: 0, def: 32 }, finish: "purple" } },
];

function mountFinishes() {
  const host = document.getElementById("finishes-grid");
  if (!host) return;
  for (const f of FINISH_CARDS) {
    const item = el("div", `finrow finrow--${f.finish}`);
    const art = el("div", "finrow__art");
    const node = card(f.spec);
    if (node) art.append(node);
    const copy = el("div", "finrow__copy");
    copy.append(el("h4", "finrow__name", f.name), el("p", null, f.text));
    item.append(art, copy);
    host.append(item);
  }
}

/* ==========================================================================
   7. The table of contents
   ========================================================================== */

/* Moved to js/toc.js when lore.html wanted the same rail — the whole of it,
   including the scrollspy margins, which are the part that is easy to get
   subtly wrong. `.toc*` styling moved to css/site.css with it. This page's
   sections are `.rule[id]`; everything else is the module's default. */

/* ---- go ---------------------------------------------------------------- */
mountAnatomy();
/* ==========================================================================
   8. The pack odds — the full disclosure the shop panel links to
   ==========================================================================

   NOT ONE FIGURE HERE IS TYPED. `packOdds()` derives every rate from
   js/roll.js's constants and the roster's bands, and the shop's panel calls the
   same function — so the summary above a Buy button and the full table it points
   at are the same arithmetic, not two prose accounts of it.

   That equality is the point, not a nicety. The Korea Fair Trade Commission's
   ₩11.6B fine against Nexon in January 2024 was for disclosing *incorrect*
   probabilities, and the commonest way to do that honestly is to keep a summary
   and a full table in two places and let one of them go stale.

   THE GATES ARE EXPLAINED AS WELL AS PRICED. Gold and purple have no rates of
   their own — they are what a red is called when the individual underneath it
   clears a level and split gate — so a bare percentage beside them would be a
   number with no mechanism. Each rare row gets its working shown. */
function mountOdds() {
  const host = document.getElementById("odds-table");
  const odds = packOdds(species);
  const rows = oddsRows(odds);
  const g = odds.gates;

  /* The per-card table. A real <table>, because it is one: five rows of
     comparable figures with headers, and a screen reader should be able to say
     "Gold, 0.00086%, about 1 in 110,000". */
  if (host) {
    const table = el("table", "odds-table");
    const head = el("thead");
    const hr = el("tr");
    for (const [label, cls] of [
      ["Finish", "odds-table__finish"],
      ["Per card", "odds-table__num"],
      ["In plain terms", ""],
      ["How it is decided", ""],
    ]) {
      const th = el("th", cls, label);
      th.scope = "col";
      hr.append(th);
    }
    head.append(hr);

    /* The gate column. Written from the constants, so "10 to 15" is
       `gates.goldLevels` and moves if PURPLE_LEVEL does. */
    const [goldLo, goldHi] = g.goldLevels;
    const extreme = oneInPhrase(g.extremeRate);
    const GATE = {
      plain:
        "The default. Every card is blue unless the finish roll takes it, and only blue prints the windowed frame.",
      holo: "Its own flat rate, at any level. Full art and a rainbow foil.",
      red: `Its own flat rate, at any level. Every red is holo, and prints the type its species normally beats.`,
      gold:
        `Not a roll. A red whose individual came out at level ${goldLo} to ${goldHi} ` +
        `with every point on one side — a true extreme split, which is ${extreme} cards.`,
      purple:
        `The same thing at level ${g.purpleLevel} exactly. Instead of gold, not above it, ` +
        `which is where gold's ceiling comes from.`,
    };

    const body = el("tbody");
    for (const row of rows) {
      const tr = el("tr", `odds-table__row odds-table__row--${row.finish}`);
      const name = el("th", "odds-table__finish");
      name.scope = "row";
      name.append(el("span", `odds__swatch odds__swatch--${row.finish}`), document.createTextNode(row.label));
      tr.append(
        name,
        el("td", "odds-table__num", row.percent),
        el(
          "td",
          null,
          row.impossible
            ? "Nothing can roll it yet"
            : row.common
              ? "Most cards"
              : `${cap(row.phrase)} cards`
        ),
        el("td", "odds-table__gate", GATE[row.finish] ?? "")
      );
      body.append(tr);
    }

    table.append(head, body);

    /* Per pack, separately, because "1 in 110,000 cards" and "1 in 11,000
       packs" are the two questions a buyer actually has and only one of them is
       answered by the per-card column. */
    const pack = el("ul", "odds-pack");
    const packRow = (label, text) => {
      const li = el("li");
      li.append(el("strong", null, label), document.createTextNode(` ${text}`));
      return li;
    };
    pack.append(
      packRow(
        `${Math.round(odds.perPack.noFoil * 100)}%`,
        `of packs contain no foil at all. That is the commonest outcome of a purchase.`
      ),
      packRow(
        `${Math.round(odds.perPack.holo * 100)}%`,
        "of packs contain at least one holo."
      ),
      packRow(
        `${Math.round(odds.perPack.redOrBetter * 1000) / 10}%`,
        "of packs contain at least one red or better."
      ),
      packRow(
        cap(oneInPhrase(odds.perPack.gold) ?? ""),
        "packs contains a gold."
      )
    );
    if (odds.perPack.purple > 0) {
      pack.append(
        packRow(cap(oneInPhrase(odds.perPack.purple) ?? ""), "packs contains a purple.")
      );
    }

    const caption = el(
      "p",
      "odds-caption",
      `A pack is ${odds.packSize} cards and each one is rolled independently, so ` +
        `these pack figures are simply the per-card rates over ${odds.packSize} tries.`
    );

    host.replaceChildren(table, el("h4", "odds-pack__h", "Per pack"), pack, caption);
  }

  /* And the sentence in the Finishes section about how many species can reach
     purple at all — generated for the same reason, having already been wrong
     once on daglabs.html. */
  const reach = document.getElementById("purple-reach");
  if (reach) {
    const n = g.purpleSpecies;
    reach.textContent = n === 0
      ? `No species has a width band that reaches ${g.purpleLevel}, so a purple cannot currently be pulled at all. The finish exists, renders and is legal; it is waiting for a band.`
      : n === 1
        ? `Exactly one species has a width band that reaches ${g.purpleLevel}, so a purple can only ever come out of that one. Every other Dagling in the game tops out at gold.`
        : `${n} of the ${g.speciesCount} species have a width band that reaches ${g.purpleLevel}, so a purple can only ever come out of those ${n}. Every other Dagling in the game tops out at gold.`;
  }
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

mountWheel();
mountStrip();
mountExamples();
mountAbilities();
mountFinishes();
mountOdds();
mountToc({ sections: ".rule[id]" });
