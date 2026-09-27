/**
 * Build data/campaign.json from the two campaign docs.
 *
 *   node scripts/build-campaign.mjs [--check]
 *
 * SAME BARGAIN AS scripts/build-lore.mjs, for the same reason. The dialogue is
 * final copy — some 250 lines of it — and copy that is retyped into JSON is copy
 * that gets quietly reworded by whoever is next in the file, with nobody able to
 * tell. So every character of speech in the output comes out of the doc verbatim
 * and this script's only job is to find where each line begins and ends.
 * It also writes docs/CAMPAIGN_SCRIPT.txt: the whole script as plain text, in
 * play order, one line per box with the speaker's name — generated from the
 * built JSON, so it is exactly what plays (see scriptText below).
 *
 * `--check` rebuilds in memory and fails if the JSON has drifted, and `npm test`
 * runs it. Edit a doc, run the script, commit both.
 *
 * TWO DOCS, AND THEY ARE NOT INTERCHANGEABLE:
 *
 *   DAGLINGS_CAMPAIGN_CAST.md      who they are, ladder order, tier, unlocks,
 *                                  and the DECK THEME — the prose description
 *                                  of what each duelist plays.
 *   DAGLINGS_CAMPAIGN_DIALOGUE.md  every spoken line, the trigger each during-
 *                                  line fires on, the portrait path, and the
 *                                  two caption-only cutscenes.
 *
 * Where they overlap they are cross-checked rather than merged, and the CAST doc
 * wins — it is the one that says it is the register. They disagree in exactly
 * one place today and the script prints it rather than picking silently: the
 * cast doc gives Wren `discovery` as his last unlock, the dialogue doc gives him
 * `opening`, and `opening` is not a lore block, it is the id of the opening
 * cutscene. See UNLOCK_OVERRIDES.
 *
 * THE DECKS ARE PLACEHOLDERS AND SAY SO IN THE DATA. Every deck carries
 * `"placeholder": true`. What is real about them is the SHAPE: 50 cards, the
 * duelist's own species, a curve you can actually play out of, and one card
 * marked as the signature so the `signature` dialogue trigger has something to
 * fire on. What is not real is the specific list — nobody has designed these.
 * The field is a plain array of card specs exactly as `newGame` takes them, so
 * replacing a placeholder with a designed decklist is a data edit and touches no
 * code. That is the whole point of generating them rather than inventing a
 * format for them.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rollFor, makeRng, rollSplit, isGoldRoll, validateRoll } from "../js/roll.js";
import { TRIGGERS, FLAGS, REMATCH_STATES } from "../js/campaign-triggers.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CAST = path.join(ROOT, "docs/DAGLINGS_CAMPAIGN_CAST.md");
const DIALOGUE = path.join(ROOT, "docs/DAGLINGS_CAMPAIGN_DIALOGUE.md");
const ROSTER = path.join(ROOT, "data/daglings.json");
const LORE = path.join(ROOT, "data/lore.json");
const OUT = path.join(ROOT, "data/campaign.json");
const SCRIPT_OUT = path.join(ROOT, "docs/CAMPAIGN_SCRIPT.txt");

/** RULES §7. */
const DECK_SIZE = 50;

/* ======================================================================
   The prose the docs use that is not a species name

   The cast doc describes decks the way a person describes a deck — "the
   Wattson line", "Bedrock-type walls", "Guard walls". Those are not roster
   ids and no amount of regex makes them into roster ids, so they are written
   down here once, deliberately, where they can be read and argued with.

   WHAT IS *NOT* GUESSED: anything the doc names as a species. Those are matched
   against the roster by name and the build FAILS if one does not resolve, so a
   renamed creature breaks this loudly instead of quietly dropping out of
   somebody's deck.
   ====================================================================== */

/** Evolution lines, by the name of the card they start from. */
const LINES = {
  "carapip line": ["carapip", "carapace", "carapex"],
  "wattson line": ["wattson", "galvin", "overvolt"],
  "megabyte line": ["megabyte", "gigabyte", "terrorbyte"],
  "scalder line": ["scalder", "scaldra", "eruptide"],
  "kindling line": ["kindling", "forgeling", "forgekin"],
  "rublet line": ["rublet", "dredgill", "dredgmaw"],
};

/** Descriptions of a ROLE rather than of a card. */
const ROLES = {
  // Ground is the wall type (RULES §9: Ground→Guard). "Bedrock" is not a
  // roster name; in the cast doc it always appears as a stand-in for Ground.
  "bedrock-type walls": ["gravern", "thumper", "ruckus"],
  "bedrock types": ["gravern", "thumper", "ruckus"],
  "guard walls": ["gravern", "dredgmaw"],
  // Root is the Blocks type. "Wispire" is likewise not a roster name.
  "wispire-type": ["bramblet", "sapsik"],
  "blocks primitives": ["sapsik", "bramblet"],
  "freeze and reveal": ["barrelice", "clatter", "carapex"],
};

/**
 * Phrases that describe HOW a deck plays rather than what is in it.
 *
 * "double-team heavy", "all-attack rolls", "walls that never move" are not
 * cards and never will be, so they are not an unresolved species — they are
 * kept as `deck.style`, where a designed decklist can be checked against them
 * later. They earn their place in the data because two of them are the
 * difference between a deck that matches its duelist and one that does not:
 * the twins' `double-team` dialogue trigger needs a deck that can double-team,
 * and Seraphine says "this deck has no defence. None." out loud.
 */
const STYLE = [
  "double-team heavy",
  "all-attack rolls",
  "walls that never move",
  "one hammer",
  "freeze and reveal",
];

/** Which types a theme's filler comes from, by the words the theme opens with. */
const THEME_TYPES = {
  pell: ["Coolant"],
  "marrow-vey": ["Ground"],
  "odile-rask": ["Surge"],
  /* Root and Ground. Root alone would be a three-species pool — huskrit,
     bramblet, sapsik, none of whose bands reach past 7 — so a pure Root deck
     cannot put a single card above level 9 on the board and Tam would be the
     one rung on the ladder that cannot fight back. Ground is what Root beats
     (RULES §4), so walls to stall behind while the drain does its work is the
     natural second colour rather than an arbitrary one. */
  "brother-tam": ["Root", "Ground"],
  halloran: ["Heat"],
  "ilse-varga": ["Ground"],
  "colt-twins": ["Heat"],
  "seraphine-okoro": ["Surge"],
  "kestrel-duane": ["Coolant", "Surge"],
  /* Coolant only, even though his signature Forgekin is Heat. His theme is
     "walls that never move, one hammer" — ONE. Letting Heat into the filler
     pool gave him twenty Heat cards and turned the last duel on the ladder into
     a generic aggro deck; the Forgekin stays because the theme names it, and
     naming it is what keeps it in the pool. */
  "wren-achterberg": ["Coolant"],
};

/**
 * The signature card, and what it has to be.
 *
 * Three of these are named in the docs as the thing the duelist is known for,
 * and two of those carry a finish: Halloran freed the red Terrorbyte and
 * Seraphine freed the gold Overvolt, which are the same two cards the lore page
 * unlocks `named-rejected` and `named-gauge` for. The rest get the deck's
 * deepest card, which is the one a `signature` line would want to fire on.
 */
const SIGNATURES = {
  pell: { species: "barrelice" },
  "marrow-vey": { species: "thumper" },
  "odile-rask": { species: "kiwatt" },
  "brother-tam": { species: "bramblet" },
  halloran: { species: "terrorbyte", finish: "red" },
  "ilse-varga": { species: "dredgmaw" },
  "colt-twins": { species: "forgekin" },
  "seraphine-okoro": { species: "overvolt", finish: "gold" },
  "kestrel-duane": { species: "clatter" },
  "wren-achterberg": { species: "forgekin" },
};

/** What the button at the end of a loss scene may say (the dialogue doc's rule). */
const LOSS_BUTTONS = ["Again.", "One more."];

/**
 * Where the two docs disagree, and the decision.
 *
 * Only one entry, and it is here rather than fixed in a doc because neither doc
 * is this script's to edit. The dialogue doc lists `opening` among Wren's
 * unlocks; there is no lore block called `opening` (it is the id of the opening
 * cutscene), and the cast doc's UNLOCK MAP gives `discovery` in that slot, which
 * is a real block and is the one the ladder's last reveal is about.
 */
const UNLOCK_OVERRIDES = {
  "wren-achterberg": { drop: ["opening"], add: ["discovery"] },
};

/* ======================================================================
   Parsing
   ====================================================================== */

const lf = (s) => s.replace(/\r\n/g, "\n");

/** `Pell — Jar Keeper` / `Ash and Ember Colt — the Twins` */
function splitHeading(h) {
  const m = h.match(/^(?:\d+\.\s*)?(.+?)\s+[—–-]\s+(.+)$/);
  return m ? { name: m[1].trim(), title: m[2].trim() } : { name: h.trim(), title: "" };
}

/** The `key: value · key: value` meta line under a heading. */
function metaLine(line) {
  const out = {};
  const flags = [];
  for (const part of line.split("·")) {
    const t = part.trim().replace(/^`|`$/g, "").trim();
    const kv = t.match(/^`?([a-z]+)`?:\s*(.+)$/i);
    if (kv) out[kv[1].toLowerCase()] = kv[2].replace(/`/g, "").trim();
    else if (t) flags.push(t);
  }
  out._flags = flags;
  return out;
}

/**
 * Every `who: "text"` on one line, in order.
 *
 * A bullet can carry two speakers — the twins finish each other's sentences and
 * the doc writes that as `ash: "Together—" / ember: "—now."` — so this returns a
 * list rather than a single line, and a scene is the concatenation.
 */
function speechOn(line) {
  const out = [];
  const re = /([a-z][a-z-]*):\s*"([^"]*)"/g;
  let m;
  while ((m = re.exec(line))) out.push({ who: m[1], text: m[2] });
  return out;
}

/** `[stage direction] Caption: *the caption*` */
function captionOn(line) {
  const m = line.match(/^\s*(?:\d+\.|-)\s*(?:\[(.+?)\]\s*)?Caption:\s*\*(.+?)\*\s*$/);
  return m ? { stage: m[1] ?? null, caption: m[2] } : null;
}

/* ======================================================================
   The box rule

   DAGLINGS_CAMPAIGN_DIALOGUE.md defines a box and how it is measured, and
   this is that definition, word for word, and nothing looser: a lint that
   rounded up would let through exactly the boxes that wrap to a fourth line
   on a phone. If the doc's definition changes, this changes with it.

   THREE LINES since v3.1. The limit was two, and the v3.1 rewrite had 29
   boxes on three; splitting or trimming them cost more than the third line
   did. The cutscene box and the bark bubble are sized for three lines at 390px
   (css/story.css), and a box over three is the real problem.
   ====================================================================== */

export const BOX_WIDTH = 38;
export const BOX_LINES = 3;
export const BUTTON_WORDS = 6;

/**
 * Greedy word-wrap, in code points, splitting on spaces only.
 * @returns {string[]|null} the wrapped lines, or null if a word cannot fit
 */
export function wrapBox(text) {
  const len = (s) => [...s].length;
  const out = [];
  let cur = "";
  for (const w of text.trim().split(/ +/)) {
    if (len(w) > BOX_WIDTH) return null;
    const next = cur ? `${cur} ${w}` : w;
    if (len(next) <= BOX_WIDTH) cur = next;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** Why a box breaks the rule, or null if it does not. */
export function boxProblem(text, { button = false } = {}) {
  const lines = wrapBox(text);
  if (!lines) return `has a word longer than ${BOX_WIDTH} characters`;
  if (lines.length > BOX_LINES) return `wraps to ${lines.length} lines (max ${BOX_LINES}): ${lines.join(" | ")}`;
  if (text.trim().endsWith(",")) return "ends on a comma";
  if (button && text.trim().split(/ +/).length > BUTTON_WORDS) return `is a button of more than ${BUTTON_WORDS} words`;
  return null;
}

/** Parse the dialogue doc into cutscenes and duelists. */
function parseDialogue(md) {
  const lines = lf(md).split("\n");
  const cutscenes = [];
  const duelists = [];

  let cur = null;      // the duelist or cutscene being filled
  let scene = null;    // "intro" | "during" | "win" | "loss" | "rematch"
  let pendingHeading = null;

  const close = () => {
    if (!cur) return;
    (cur._cutscene ? cutscenes : duelists).push(cur);
    cur = null;
    scene = null;
  };

  for (const line of lines) {
    const h2 = line.match(/^##\s+(.+?)\s*$/);
    if (h2) {
      close();
      pendingHeading = h2[1];
      continue;
    }

    // The meta line always follows its heading and always starts with `id:`.
    if (pendingHeading && /^`id:/.test(line.trim())) {
      const meta = metaLine(line);
      const isCutscene = !/·\s*tier:/.test(line) && !meta.tier;
      if (isCutscene) {
        cur = { _cutscene: true, id: meta.id, title: pendingHeading, note: meta._flags.join(" · "), lines: [] };
      } else {
        const { name, title } = splitHeading(pendingHeading);
        cur = {
          id: meta.id,
          name,
          title,
          portrait: meta.portrait,
          tier: meta.tier,
          unlocksRaw: meta.unlocks ?? "",
          flags: meta._flags,
          scenes: { intro: [], during: [], win: [], loss: [], rematch: [] },
        };
      }
      pendingHeading = null;
      continue;
    }

    if (!cur) continue;

    const sec = line.match(/^\*\*([a-z]+)\*\*\s*$/);
    if (sec && cur.scenes && sec[1] in cur.scenes) {
      scene = sec[1];
      continue;
    }

    if (cur._cutscene) {
      const cap = captionOn(line);
      if (cap) cur.lines.push(cap);
      continue;
    }

    if (!scene || !/^\s*-\s/.test(line)) continue;

    if (scene === "during") {
      /* `- <trigger> [flag] → who: "text" [/ who: "text"]`. The flag is the
         only thing allowed between the trigger and the arrow; anything else
         there stays part of the trigger, so the unknown-trigger check names
         the typo rather than dropping it. */
      const [left, right] = line.replace(/^\s*-\s*/, "").split("→");
      if (!right) continue;
      const m = left.trim().match(/^(\S+)(?:\s+\[([a-z-]+)\])?$/);
      const trigger = m ? m[1] : left.trim();
      const flag = m?.[2] ?? null;
      const said = speechOn(right);
      if (said.length) cur.scenes.during.push({ trigger, ...(flag ? { flag } : {}), lines: said });
    } else if (scene === "rematch") {
      /* `- <state> → who: "text"`. A pool of three, one per state. The state
         rides on each line so the scene stays a plain list of lines, which is
         what everything that plays a scene already takes. */
      const [left, right] = line.replace(/^\s*-\s*/, "").split("→");
      const state = right ? left.trim() : null;
      for (const l of speechOn(right ?? line)) cur.scenes.rematch.push({ ...l, state });
    } else {
      const said = speechOn(line);
      if (said.length) cur.scenes[scene].push(...said);
    }
  }
  close();
  return { cutscenes, duelists };
}

/** Parse the cast doc for the register: order, tier, unlocks, deck theme. */
function parseCast(md) {
  const lines = lf(md).split("\n");
  const out = [];
  let pendingHeading = null;
  let cur = null;
  let inLadder = false;

  for (const line of lines) {
    const h2 = line.match(/^##\s+(.+?)\s*$/);
    if (h2) {
      inLadder = /THE LADDER/i.test(h2[1]);
      if (cur) { out.push(cur); cur = null; }
      continue;
    }
    const h3 = line.match(/^###\s+(.+?)\s*$/);
    if (h3) {
      if (cur) { out.push(cur); cur = null; }
      pendingHeading = inLadder ? h3[1] : null;
      continue;
    }
    if (pendingHeading && /^`id:/.test(line.trim())) {
      const meta = metaLine(line);
      const { name, title } = splitHeading(pendingHeading);
      cur = { id: meta.id, name, title, tier: (meta.tier ?? "").toLowerCase(), deckTheme: meta.deck ?? "" };
      pendingHeading = null;
      continue;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * The cast doc's UNLOCK MAP table — the register of what a win unlocks.
 *
 * Read from the TABLE rather than from each duelist's prose line, because the
 * prose writes the same facts three different ways ("field-notes (block 1)",
 * "catalogue 033, 014", a trailing full stop) while the table writes them once,
 * in one form, in ladder order. Keyed by position and sanity-checked by
 * surname, since the table and the headings do not agree on how to name a
 * person — "Ilse Varga" against "Dr. Ilse Varga", "Colt Twins" against
 * "The Twins".
 *
 * @returns {{ who: string, raw: string }[]} in ladder order
 */
function parseUnlockMap(md) {
  const rows = [];
  let inMap = false;
  for (const line of lf(md).split("\n")) {
    if (/^##\s/.test(line)) { inMap = /UNLOCK MAP/i.test(line); continue; }
    if (!inMap) continue;
    const m = line.match(/^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*$/);
    if (!m) continue;
    if (/^-+$/.test(m[1]) || /^beat$/i.test(m[1])) continue; // header and rule
    rows.push({ who: m[1], raw: m[2] });
  }
  return rows;
}

/**
 * `field-notes¶1, 033, 014` -> [{ id, para, qualifier }]
 *
 * One representation, not two: the lore page wants the block ids and takes
 * `.map(u => u.id)`, and the paragraph and the "(part)" / "(full)" qualifiers
 * are kept beside them because they are the difference between unlocking a
 * paragraph and unlocking a section, and throwing that away here would make it
 * unrecoverable later.
 */
function parseUnlocks(raw, loreIds, who, problems) {
  const out = [];
  for (const chunk of String(raw).split(",")) {
    const t = chunk.trim();
    if (!t) continue;
    const m = t
      .replace(/\.$/, "")            // the prose lines end in a full stop
      .replace(/^catalogue\s+/i, "") // "catalogue 033" is block 033
      .match(/^([a-z0-9-]+)\s*(?:¶\s*(\d+))?\s*(?:\((.+?)\))?$/i);
    if (!m) { problems.push(`${who}: could not read unlock "${t}"`); continue; }
    const id = m[1];
    if (!loreIds.has(id)) { problems.push(`${who}: "${id}" is not a lore block id`); continue; }
    out.push({ id, para: m[2] ? Number(m[2]) : null, qualifier: m[3] ?? null });
  }
  return out;
}

/* ======================================================================
   The placeholder decks
   ====================================================================== */

/**
 * Resolve a deck theme into the species it names, with counts.
 *
 * Returns `{ named: Map<id, count>, unresolved: string[] }`. Anything the theme
 * says that is neither a roster name, an evolution line nor a listed role comes
 * back in `unresolved` and is REPORTED — a theme that mentions a creature this
 * cannot find is a theme that will silently build the wrong deck.
 */
function resolveTheme(theme, byName) {
  const named = new Map();
  const unresolved = [];
  const style = [];
  const add = (id, n) => named.set(id, Math.max(named.get(id) ?? 0, n));

  // Only the parenthesised part lists cards; the words before it are the style.
  const inner = (theme.match(/\((.+)\)\s*$/)?.[1] ?? theme).trim();

  for (const rawPart of inner.split(/[;,]/)) {
    let part = rawPart.trim();
    if (!part) continue;

    // `... x8` / `... ×3` — the count belongs to whatever precedes it.
    const count = part.match(/[x×]\s*(\d+)\s*$/i);
    const n = count ? Number(count[1]) : 1;
    if (count) part = part.slice(0, count.index).trim();

    const key = part.toLowerCase().replace(/^(?:the|a)\s+/, "").trim();

    /* A description of play style. Recorded, not resolved — and checked first,
       because "freeze and reveal" is both a style and a set of cards and the
       cards are what a deck is built from, so it has to reach ROLES as well. */
    if (STYLE.includes(key)) {
      style.push(key);
      if (!ROLES[key]) continue;
    }

    // An evolution line, named by its first card.
    const lineKey = Object.keys(LINES).find((k) => key.startsWith(k.replace(/ line$/, "")) && /\bline\b/.test(key));
    if (lineKey) {
      /* "Rublet line to Dredgmaw" means the whole line; "Wattson line to GOLD
         Overvolt" likewise. The "to X" is where it ends up, and it always ends
         at the line's top, so the whole line is right either way. */
      for (const id of LINES[lineKey]) add(id, n);
      continue;
    }

    if (ROLES[key]) {
      for (const id of ROLES[key]) add(id, n);
      continue;
    }

    // A plain species name, possibly with a finish shouted in front of it.
    const bare = key.replace(/^(red|gold|purple|holo)\s+/, "").replace(/[^a-z-]/g, "");
    if (byName.has(bare)) { add(byName.get(bare), n); continue; }

    // A role phrase that carries a type word — "Bedrock-type walls" variants.
    const role = Object.keys(ROLES).find((k) => key.includes(k.split(" ")[0]));
    if (role) { for (const id of ROLES[role]) add(id, n); continue; }

    unresolved.push(part);
  }
  return { named, unresolved, style };
}

/**
 * The curve a 50-card deck wants.
 *
 * Blocks come in at `blocksPerTurn` (2) and a card costs its level, so a deck
 * whose cards are mostly deep is a deck that sits in hand for six turns doing
 * nothing. This is the same principle as the generated deck in js/battle-pool.js
 * — "a second copy of the fifteen cheapest, so the early turns have something to
 * spend two blocks on" — written as an explicit target because these decks are
 * themed and cannot simply take the cheapest thing on the roster.
 */
const CURVE = [
  { max: 3, want: 16 },   // turns 1-3
  { max: 6, want: 16 },   // the middle
  { max: 9, want: 11 },
  { max: 99, want: 7 },   // what the game is played to reach
];

const bucketOf = (level) => CURVE.findIndex((b) => level <= b.max);

/**
 * One deck. Deterministic: the same doc produces the same fifty cards forever,
 * which matters because these are the cards a campaign duel is replayed with.
 */
function buildDeck(duelist, theme, roster, byName, problems) {
  const byId = new Map(roster.map((sp) => [sp.id, sp]));
  const { named, unresolved, style } = resolveTheme(theme, byName);
  for (const u of unresolved) {
    problems.push(`${duelist}: deck theme mentions "${u}", which is not a species, a line or a listed role`);
  }

  const sig = SIGNATURES[duelist];
  if (!sig) problems.push(`${duelist}: no signature card is declared`);
  if (sig && !byId.has(sig.species)) problems.push(`${duelist}: signature "${sig.species}" is not on the roster`);
  if (sig && !named.has(sig.species)) named.set(sig.species, Math.max(1, named.get(sig.species) ?? 1));

  /* The filler pool: the theme's own types, plus anything the theme named, so a
     Coolant deck with one Surge card in it can still draw more of both. */
  const types = THEME_TYPES[duelist] ?? [];
  const pool = roster
    .filter((sp) => types.includes(sp.type) || named.has(sp.id))
    .map((sp) => sp.id);
  if (!pool.length) problems.push(`${duelist}: nothing in the roster matches this theme`);

  const rng = makeRng(`campaign:${duelist}`);
  const cards = [];
  const filled = CURVE.map(() => 0);

  /** Roll a card, steering the level into `bucket` where the band allows. */
  const make = (speciesId, bucket, finish) => {
    const sp = byId.get(speciesId);
    let best = null;
    /* Up to 24 seeded attempts to land in the wanted bucket, then take the
       closest. Deterministic because the attempt index is part of the seed. */
    for (let attempt = 0; attempt < 24; attempt++) {
      const roll = rollFor(sp, `campaign:${duelist}:${speciesId}:${cards.length}:${attempt}`);
      if (bucket == null || bucketOf(roll.level) === bucket) { best = roll; break; }
      if (!best) best = roll;
    }
    const spec = { species: speciesId, level: best.level, atk: best.atk, def: best.def, finish: finish ?? "plain" };
    const errs = validateRoll(sp, best);
    if (errs.length) problems.push(`${duelist}: ${speciesId} rolled illegally — ${errs.join("; ")}`);
    cards.push(spec);
    filled[bucketOf(best.level)]++;
    return spec;
  };

  // ---- the cards the doc names, at the counts it gives them ---------------
  for (const [id, n] of named) {
    for (let i = 0; i < n && cards.length < DECK_SIZE; i++) make(id, null);
  }

  // ---- fill to fifty, steering the curve ----------------------------------
  /* Which bucket is furthest from its target decides the next card, and the
     species is whichever of the theme's own can reach that bucket and has the
     FEWEST COPIES SO FAR.

     Round-robin rather than a random draw, and that is not a detail: picking
     uniformly at random gave Brother Tam fourteen Bramblets and thirteen cards
     above level 8, because a small pool sampled fifty times clumps badly. A
     deck that is a quarter one creature is not a themed deck, it is an
     accident. Ties break on roster order, so the result is stable. */
  const count = new Map(pool.map((id) => [id, 0]));
  for (const c of cards) count.set(c.species, (count.get(c.species) ?? 0) + 1);

  let guard = 0;
  while (cards.length < DECK_SIZE && guard++ < 500) {
    let bucket = 0;
    let worst = -Infinity;
    CURVE.forEach((b, i) => {
      const short = b.want - filled[i];
      if (short > worst) { worst = short; bucket = i; }
    });
    const lo = bucket === 0 ? 1 : CURVE[bucket - 1].max + 1;
    const hi = CURVE[bucket].max;
    const reachable = pool.filter((id) => {
      const b = byId.get(id).band;
      return b.max >= lo && b.min <= hi;
    });
    const from = reachable.length ? reachable : pool;
    let pick = from[0];
    for (const id of from) if ((count.get(id) ?? 0) < (count.get(pick) ?? 0)) pick = id;
    make(pick, reachable.length ? bucket : null);
    count.set(pick, (count.get(pick) ?? 0) + 1);
  }

  // ---- the signature, made into what it has to be -------------------------
  let signatureIndex = -1;
  if (sig) {
    signatureIndex = cards.findIndex((c) => c.species === sig.species);
    if (signatureIndex < 0) {
      cards[cards.length - 1] = { species: sig.species, level: 0, atk: 0, def: 0, finish: "plain" };
      signatureIndex = cards.length - 1;
    }
    const sp = byId.get(sig.species);
    if (sig.finish === "gold") {
      /* RULES §3b: gold is not a finish you roll, it is what a RED is called
         once the individual under it is level 10-15 with a true extreme split.
         So the card has to actually be one, or the name on it is a lie. */
      const level = Math.min(15, Math.max(10, sp.band.max));
      cards[signatureIndex] = { species: sig.species, level, atk: 2 * level, def: 0, finish: "gold" };
      if (!isGoldRoll(cards[signatureIndex])) {
        problems.push(`${duelist}: the gold signature does not satisfy isGoldRoll`);
      }
    } else if (sig.finish) {
      const roll = rollFor(sp, `campaign:${duelist}:signature`);
      cards[signatureIndex] = { species: sig.species, ...roll, finish: sig.finish };
    }
  }

  if (cards.length !== DECK_SIZE) problems.push(`${duelist}: built ${cards.length} cards, not ${DECK_SIZE}`);

  /* A deck with nothing at the top of the curve cannot win a long game, and a
     deck with nothing at the bottom cannot survive a short one. Both are
     failures of the theme rather than of the generator — the fix is a wider
     type list above, or a real decklist — so both are reported. */
  if (!filled[CURVE.length - 1]) {
    problems.push(`${duelist}: no card above level ${CURVE[CURVE.length - 2].max} — this deck cannot close a game`);
  }
  if (filled[0] < 8) {
    problems.push(`${duelist}: only ${filled[0]} cards at level 1-${CURVE[0].max} — nothing to play on turn one`);
  }

  const curve = CURVE.map((b, i) => filled[i]);
  return {
    placeholder: true,
    theme,
    style,
    size: cards.length,
    signature: sig ? { species: sig.species, index: signatureIndex } : null,
    curve,
    cards,
  };
}

/* ======================================================================
   Build
   ====================================================================== */

function build() {
  const problems = [];
  const roster = JSON.parse(fs.readFileSync(ROSTER, "utf8"));
  const lore = JSON.parse(fs.readFileSync(LORE, "utf8"));
  const loreIds = new Set(lore.blocks.map((b) => b.id));
  const byName = new Map(roster.map((sp) => [sp.name.toLowerCase(), sp.id]));

  const { cutscenes, duelists: spoken } = parseDialogue(fs.readFileSync(DIALOGUE, "utf8"));
  const castMd = fs.readFileSync(CAST, "utf8");
  const cast = parseCast(castMd);
  const castById = new Map(cast.map((c) => [c.id, c]));
  const unlockMap = parseUnlockMap(castMd);
  if (unlockMap.length !== cast.length) {
    problems.push(
      `the cast doc's UNLOCK MAP has ${unlockMap.length} rows for ${cast.length} ladder duelists`
    );
  }
  const surname = (s) => s.trim().split(/\s+/).pop().toLowerCase().replace(/[^a-z]/g, "");
  cast.forEach((c, i) => {
    const row = unlockMap[i];
    if (row && surname(row.who) !== surname(c.name)) {
      problems.push(
        `UNLOCK MAP row ${i + 1} is "${row.who}" but ladder position ${i + 1} is "${c.name}"`
      );
    }
    if (row) c.unlocksRaw = row.raw;
  });

  const duelists = spoken.map((d, i) => {
    const c = castById.get(d.id);
    if (!c) {
      problems.push(`${d.id}: in the dialogue doc but not in the cast doc's ladder`);
      return null;
    }

    // Cross-check the two docs where they overlap. The cast doc wins.
    if (c.tier && d.tier && c.tier !== d.tier) {
      problems.push(`${d.id}: tier is "${c.tier}" in the cast doc and "${d.tier}" in the dialogue doc`);
    }

    const over = UNLOCK_OVERRIDES[d.id];
    let raw = c.unlocksRaw ?? d.unlocksRaw;
    if (over) {
      const dropped = over.drop.filter((x) => new RegExp(`\\b${x}\\b`).test(d.unlocksRaw));
      if (dropped.length) {
        console.log(
          `  note  ${d.id}: dialogue doc says "${dropped.join(", ")}", ` +
            `cast doc says "${over.add.join(", ")}" — taking the cast doc`
        );
      }
    }
    const unlocks = parseUnlocks(raw, loreIds, d.id, problems);

    const flags = [...(d.flags ?? [])].join(" ").toLowerCase();
    const frame = /gold frame/.test(flags) ? "gold" : /red/.test(flags) ? "red" : "blue";
    const hidden = /hidden until/.test(flags);

    // The portrait's derivatives, named exactly as scripts/cut-portraits.mjs
    // writes them. Both files are checked to exist below.
    const stem = d.portrait.replace(/\.png$/i, "");
    const deck = buildDeck(d.id, c.deckTheme, roster, byName, problems);

    /* The speakers on this duelist's lines. The twins speak as `ash` and
       `ember`, not as `colt-twins`, so a cutscene cannot assume the speaker id
       is the duelist id — it looks the label up here. */
    const said = new Set();
    for (const key of ["intro", "win", "loss", "rematch"]) for (const l of d.scenes[key]) said.add(l.who);
    for (const t of d.scenes.during) for (const l of t.lines) said.add(l.who);
    said.delete("you");
    const speakers = {};
    for (const who of said) {
      speakers[who] = who === d.id ? d.name : who.charAt(0).toUpperCase() + who.slice(1);
    }
    if (!said.size) problems.push(`${d.id}: no spoken lines were parsed`);

    return {
      id: d.id,
      order: i + 1,
      name: d.name,
      title: d.title,
      tier: c.tier,
      hidden,
      frame,
      portrait: { png: d.portrait, w360: `${stem}-360.webp`, w720: `${stem}-720.webp` },
      speakers,
      unlocks,
      deck,
      scenes: d.scenes,
    };
  }).filter(Boolean);

  // ---- things that would be silently wrong -------------------------------
  const order = duelists.map((d) => d.id);
  const castOrder = cast.map((c) => c.id);
  if (order.join(",") !== castOrder.join(",")) {
    problems.push(`ladder order differs: dialogue [${order}] vs cast [${castOrder}]`);
  }
  for (const d of duelists) {
    for (const f of [d.portrait.png, d.portrait.w360, d.portrait.w720]) {
      if (!fs.existsSync(path.join(ROOT, f))) problems.push(`${d.id}: ${f} does not exist`);
    }
    if (!d.scenes.intro.length) problems.push(`${d.id}: no intro scene`);
    if (!d.scenes.win.length) problems.push(`${d.id}: no win scene`);
  }
  /* Every during-trigger the dialogue doc uses has to be one the battle page
     actually emits, or the line is written and never heard. The pattern comes
     from js/campaign-triggers.js itself rather than being copied here, so the
     doc is checked against what the code really fires. */
  for (const d of duelists) {
    for (const t of d.scenes.during) {
      if (!TRIGGERS.test(t.trigger)) problems.push(`${d.id}: unknown during-trigger "${t.trigger}"`);
      const sp = t.trigger.match(/^(?:play|lost):(.+)$/);
      if (sp && !roster.some((r) => r.id === sp[1])) {
        problems.push(`${d.id}: trigger "${t.trigger}" names a species that is not on the roster`);
      }
      if (t.flag && !FLAGS.includes(t.flag)) problems.push(`${d.id}: unknown flag [${t.flag}] on "${t.trigger}"`);
    }

    /* The rematch pool: every state named, each exactly once, nothing else. */
    const states = d.scenes.rematch.map((l) => l.state);
    for (const s of states) {
      if (!REMATCH_STATES.includes(s)) problems.push(`${d.id}: rematch line with unknown state "${s}"`);
    }
    for (const s of REMATCH_STATES) {
      if (!states.includes(s)) problems.push(`${d.id}: no rematch line for "${s}"`);
    }

    /* A loss scene ends in the button that starts the duel again. */
    const last = d.scenes.loss[d.scenes.loss.length - 1];
    if (!last || last.who !== "you" || !LOSS_BUTTONS.includes(last.text)) {
      problems.push(`${d.id}: the loss scene must end in the button ${LOSS_BUTTONS.map((b) => `"${b}"`).join(" or ")}`);
    }
  }

  /* THE BOX RULE, on every box that reaches a screen: speech, buttons and
     captions. Named by duelist, scene and position so the fix is findable. */
  const lint = (where, text, opts) => {
    const why = boxProblem(text, opts);
    if (why) problems.push(`box too long — ${where}: "${text}" ${why}`);
  };
  for (const d of duelists) {
    for (const scene of ["intro", "win", "loss", "rematch"]) {
      d.scenes[scene].forEach((l, i) =>
        lint(`${d.id} / ${scene} / box ${i + 1}`, l.text, { button: l.who === "you" })
      );
    }
    d.scenes.during.forEach((t, i) =>
      t.lines.forEach((l) => lint(`${d.id} / during / ${t.trigger} (bark ${i + 1})`, l.text))
    );
  }
  for (const c of cutscenes) {
    c.lines.forEach((l, i) => lint(`${c.id} / caption ${i + 1}`, l.caption));
  }

  return {
    built: {
      _comment:
        "GENERATED by scripts/build-campaign.mjs from docs/DAGLINGS_CAMPAIGN_CAST.md and " +
        "docs/DAGLINGS_CAMPAIGN_DIALOGUE.md. Do not hand-edit — the docs are the copy. " +
        "Every deck is a PLACEHOLDER (deck.placeholder): the shape is real, the list is not. " +
        "Swap in a designed decklist by replacing deck.cards; no code changes.",
      cutscenes,
      duelists,
    },
    problems,
  };
}

/* ======================================================================
   The script as plain text — docs/CAMPAIGN_SCRIPT.txt
   ======================================================================
   For reading, not for the page. Built from the JSON this file just built, so
   it is exactly what plays: the same lines, the same speakers, in play order —
   the opening captions, then each duelist's intro, rematch lines, barks grouped
   by trigger, win and loss, then the ladder-complete captions.

   One line per box, "Speaker: text"; a caption box is "Caption:". A blank line
   between scenes. No JSON and no trigger syntax — a trigger is a short label in
   brackets, and a rematch line says which record earns it. Stage directions
   are not in it: they are the doc's notes to the artist, and nothing plays
   them as text. */

const REMATCH_LABEL = {
  "lost-1": "after one or two losses",
  "lost-3": "after three or more losses",
  beaten: "after you have beaten them",
};
const FLAG_LABEL = { "first-ever": "first time only" };

function triggerLabel(t, speciesName) {
  const [kind, arg] = t.split(":");
  if (kind === "play") return `${speciesName(arg)} enters face-up`;
  if (kind === "lost" && arg) return `their ${speciesName(arg)} is destroyed`;
  return (
    {
      start: "the duel starts",
      idle: "you take a long time over a turn",
      signature: "their signature card surfaces",
      lost: "they lose a card",
      kill: "they destroy one of yours",
      "player-wide": "you surface a wide card",
      "red-enters": "a red-block card enters",
      "finishing-blow": "they land the finishing blow",
      "attacked-direct": "a direct attack",
      "low-life": "their life runs low",
      "player-low-life": "your life runs low",
      "double-team": "two or more attack at once",
      rush: "a rush",
      reveal: "a face-down card is revealed",
      freeze: "a freeze",
      drain: "a drain",
      guard: "a guard",
      burn: "a burn",
      blocks: "a block",
      flip: "a flip",
      shift: "a shift",
    }[t] ?? t
  );
}

function scriptText(built, roster) {
  const names = new Map(roster.map((sp) => [sp.id, sp.name]));
  const speciesName = (id) => names.get(id) ?? id;
  const out = [];
  const scene = (title, lines) => {
    out.push(title, ...lines, "");
  };
  const speaker = (d) => (who) => (who === "you" ? "You" : d.speakers?.[who] ?? who);
  const say = (d) => (l) => `${speaker(d)(l.who)}: ${l.text}`;
  const captions = (id) => (built.cutscenes.find((c) => c.id === id)?.lines ?? []).map((l) => `Caption: ${l.caption}`);

  out.push(
    "DAGNIGHT — THE CAMPAIGN SCRIPT",
    "Generated from data/campaign.json by scripts/build-campaign.mjs (npm run campaign).",
    "Do not edit this file: edit the campaign docs and rebuild. npm test fails if it drifts.",
    "",
    ""
  );
  scene("== OPENING ==", captions("opening"));
  out.push("");

  for (const d of [...built.duelists].sort((a, b) => a.order - b.order)) {
    out.push(`==== ${d.order}. ${d.name.toUpperCase()} — ${d.title} (${d.tier})${d.hidden ? " — hidden until the other nine are beaten" : ""} ====`, "");
    scene("-- Intro --", d.scenes.intro.map(say(d)));
    // One scene per record state: rematchLines() plays every line that shares a
    // state together (the twins have two for "lost-1").
    for (const state of [...new Set(d.scenes.rematch.map((l) => l.state))]) {
      const lines = d.scenes.rematch.filter((l) => l.state === state);
      scene(`-- Rematch, ${REMATCH_LABEL[state] ?? state} --`, lines.map(say(d)));
    }
    // Barks, grouped by trigger in the order each trigger first appears.
    const groups = new Map();
    for (const b of d.scenes.during) {
      const key = triggerLabel(b.trigger, speciesName) + (b.flag ? `, ${FLAG_LABEL[b.flag] ?? b.flag}` : "");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(...b.lines.map(say(d)));
    }
    out.push("-- In-duel barks (one is said when the moment comes) --", "");
    for (const [label, lines] of groups) scene(`[${label}]`, lines);
    scene("-- Win --", d.scenes.win.map(say(d)));
    scene("-- Loss --", d.scenes.loss.map(say(d)));
    out.push("");
  }

  scene("== LADDER COMPLETE ==", captions("complete"));
  return out.join("\n").replace(/\n{3,}/g, "\n\n\n").trimEnd() + "\n";
}

/* ======================================================================
   Run
   ====================================================================== */

const { built, problems } = build();
const json = JSON.stringify(built, null, 2) + "\n";
const script = scriptText(built, JSON.parse(fs.readFileSync(ROSTER, "utf8")));

if (problems.length) {
  console.error("campaign: the docs and the data do not agree.\n");
  for (const p of problems) console.error(`  ✗ ${p}`);
  process.exit(1);
}

if (process.argv.includes("--check")) {
  let have = null;
  try {
    have = fs.readFileSync(OUT, "utf8");
  } catch {
    console.error("campaign: data/campaign.json is missing. Run: npm run campaign");
    process.exit(1);
  }
  /* Normalised, for the CRLF reason build-lore.mjs explains at length: this
     repo is worked on with core.autocrlf=true and a byte-exact check reports
     drift on a file nobody has touched. */
  const norm = (s) => s.replace(/\r\n/g, "\n");
  if (norm(have) !== norm(json)) {
    console.error(
      "campaign: data/campaign.json has drifted from the campaign docs.\n" +
        "          Run: npm run campaign"
    );
    process.exit(1);
  }
  let haveScript = null;
  try {
    haveScript = fs.readFileSync(SCRIPT_OUT, "utf8");
  } catch {
    /* reported below */
  }
  if (haveScript == null || norm(haveScript) !== norm(script)) {
    console.error(
      "campaign: docs/CAMPAIGN_SCRIPT.txt is missing or has drifted from data/campaign.json.\n" +
        "          Run: npm run campaign"
    );
    process.exit(1);
  }
  console.log(
    `campaign ok — ${built.duelists.length} duelists, ${built.cutscenes.length} cutscenes, in step with the docs`
  );
  process.exit(0);
}

fs.writeFileSync(OUT, json);
fs.writeFileSync(SCRIPT_OUT, script);
console.log(`\nwrote data/campaign.json and docs/CAMPAIGN_SCRIPT.txt`);
for (const d of built.duelists) {
  const lines =
    d.scenes.intro.length + d.scenes.win.length + d.scenes.loss.length + d.scenes.rematch.length +
    d.scenes.during.reduce((n, t) => n + t.lines.length, 0);
  console.log(
    `  ${String(d.order).padStart(2)}. ${d.id.padEnd(16)} ${d.tier.padEnd(6)} ${d.frame.padEnd(5)}` +
      ` ${String(lines).padStart(3)} lines  ${d.scenes.during.length} triggers` +
      `  deck ${d.deck.size} curve ${d.deck.curve.join("/")}  sig ${d.deck.signature?.species}` +
      (d.hidden ? "  HIDDEN" : "")
  );
}
console.log(`  cutscenes: ${built.cutscenes.map((c) => `${c.id} (${c.lines.length})`).join(", ")}`);
