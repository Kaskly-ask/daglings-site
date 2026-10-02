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
 * It also writes docs/private/story/CAMPAIGN_SCRIPT.txt: the whole script as plain text, in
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
 * THE DECKS ARE DESIGNED, from a third doc: DESIGN_CAMPAIGN_DECKS.md, one table
 * per duelist — species and counts, fixed signature rolls, the rig. The build
 * reads the tables (scripts/lib/campaign-decks.mjs) and fails on any deck that
 * is not a legal one, so a deck is edited in the doc, never in the JSON, the
 * same as a line of dialogue. Each deck carries `"placeholder": false` and the
 * section it came from. The cast doc's deck THEME is still parsed, as prose
 * about the duelist; it no longer builds anything.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseDeckDoc, buildDesignedDeck } from "./lib/campaign-decks.mjs";
import { boxProblem } from "./lib/campaign-box.mjs";
import { scriptText } from "./lib/campaign-script.mjs";
import { TRIGGERS, FLAGS, REMATCH_STATES } from "../js/campaign-triggers.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CAST = path.join(ROOT, "docs/private/story/DAGLINGS_CAMPAIGN_CAST.md");
const DIALOGUE = path.join(ROOT, "docs/private/story/DAGLINGS_CAMPAIGN_DIALOGUE.md");
const DECKS = path.join(ROOT, "docs/private/story/DESIGN_CAMPAIGN_DECKS.md");
const ROSTER = path.join(ROOT, "data/daglings.json");
const LORE = path.join(ROOT, "data/lore.json");
const OUT = path.join(ROOT, "data/campaign.json");
const SCRIPT_OUT = path.join(ROOT, "docs/private/story/CAMPAIGN_SCRIPT.txt");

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
  const deckSections = parseDeckDoc(fs.readFileSync(DECKS, "utf8"));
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
    const deck = buildDesignedDeck(d, deckSections.get(d.name), roster, problems);
    /* THE SIGNATURE LINE SHOULD NAME THE SIGNATURE CARD. The dialogue doc and
       the deck doc are written separately, and a `signature` line that names a
       different creature is heard over the wrong card. Printed, not failed: the
       two docs disagree and choosing between them is a writing decision. */
    if (deck?.signature) {
      const sigLines = d.scenes.during.filter((t) => t.trigger === "signature").flatMap((t) => t.lines.map((l) => l.text)).join(" ");
      const named = roster.filter((sp) => new RegExp(`\\b${sp.name}s?\\b`).test(sigLines)).map((sp) => sp.id);
      const sigIds = deck.signatures.map((x) => x.species);
      if (named.length && !named.some((id) => sigIds.includes(id))) {
        console.log(`  note  ${d.id}: the signature line names ${named.join(", ")}, the deck's signature is ${sigIds.join(" + ")}`);
      }
    }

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
        "GENERATED by scripts/build-campaign.mjs from docs/private/story/DAGLINGS_CAMPAIGN_CAST.md, " +
        "docs/private/story/DAGLINGS_CAMPAIGN_DIALOGUE.md and docs/private/story/DESIGN_CAMPAIGN_DECKS.md. " +
        "Do not hand-edit — the docs are the copy, and the decks are the tables in the third.",
      cutscenes,
      duelists,
    },
    problems,
  };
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
      "campaign: docs/private/story/CAMPAIGN_SCRIPT.txt is missing or has drifted from data/campaign.json.\n" +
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
console.log(`\nwrote data/campaign.json and docs/private/story/CAMPAIGN_SCRIPT.txt`);
for (const d of built.duelists) {
  const lines =
    d.scenes.intro.length + d.scenes.win.length + d.scenes.loss.length + d.scenes.rematch.length +
    d.scenes.during.reduce((n, t) => n + t.lines.length, 0);
  console.log(
    `  ${String(d.order).padStart(2)}. ${d.id.padEnd(16)} ${d.tier.padEnd(6)} ${d.frame.padEnd(5)}` +
      ` ${String(lines).padStart(3)} lines  ${d.scenes.during.length} triggers` +
      `  deck ${d.deck.size} curve ${d.deck.curve.join("/")}  sig ${d.deck.signatures.map((x) => x.species).join("+")}  rig ${d.deck.rig.length}` +
      (d.hidden ? "  HIDDEN" : "")
  );
}
console.log(`  cutscenes: ${built.cutscenes.map((c) => `${c.id} (${c.lines.length})`).join(", ")}`);
