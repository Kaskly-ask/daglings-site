/**
 * Story Mode scene staging: js/scene-cues.js against synthetic scenes and the
 * real data/campaign.json.
 *
 *   node scripts/scene-cues.test.mjs
 *
 * WHAT IS NOT CHECKED, ON PURPOSE: which creature appears on which line of
 * the current dialogue. The dialogue is being rewritten and the staging is
 * meant to follow it, so a test pinned to today's words would fail on the
 * first rewrite for no fault. The rules are checked on synthetic lines; the
 * real campaign is checked for things that must hold whatever it says —
 * every scene stages, every explicit cue is in the vocabulary, every file the
 * scene manifest names exists and is versioned.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CUE_KEYS,
  cueProblems,
  explicitCue,
  speciesIndex,
  speciesNamed,
  stageCaptions,
  stageDuel,
  poseFor,
} from "../js/scene-cues.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));

const fails = [];
let passes = 0;
const ok = (cond, what) => (cond ? passes++ : fails.push(what));
const eq = (got, want, what) => ok(got === want, `${what} — expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);

const roster = read("data/daglings.json");
const campaign = read("data/campaign.json");
const index = speciesIndex(roster);
const byId = new Map(roster.map((s) => [s.id, s]));
const sp = (id) => byId.get(id);

// --- 1. naming -------------------------------------------------------------
eq(speciesNamed("It's mostly Pinchills.", index)?.id, "pinchill", "a plural names the species");
eq(speciesNamed("the Kindling's lantern", index)?.id, "kindling", "a possessive names the species");
eq(speciesNamed("a Carapex, not a Carapace", index)?.id, "carapex", "the first name in the line wins");
eq(speciesNamed("nothing here", index), null, "no name, no species");

// --- 2. caption scenes -----------------------------------------------------
{
  const beats = stageCaptions(
    [
      { stage: "Chain running, one block wide", caption: "a" },
      { stage: "one block pulses, wrong", caption: "b" },
      { stage: "the block cracks; a silhouette lifts out", caption: "c" },
      { stage: "the Carapip settles", caption: "d" },
      { stage: "canvas widens to 10, 16; silhouettes flicker", caption: "e" },
      { stage: "Cut to black; the word DAGNIGHT resolves", caption: "f" },
    ],
    { index }
  );
  eq(beats[0].dag, 1, "narrow sets the chain to one block");
  eq(beats[0].still, "opening-rig", "the quiet opening beat offers the rig still slot");
  eq(beats[1].block, "wrong", "a wrong pulse shows the block");
  ok(beats[1].beat > 0, "the wrong block is held a beat");
  eq(beats[2].block, "crack", "a crack cracks it");
  eq(beats[2].sound, "crack", "with the crack sound");
  ok(beats[2].flash, "and a flash");
  eq(beats[2].species?.id, "carapip", "the silhouette is the scene's subject, named later");
  eq(beats[2].as, "silhouette", "shown as a silhouette before it is named");
  eq(beats[3].as, null, "and as itself once named");
  eq(beats[4].dag, 16, "widening takes the widest number");
  ok(beats[4].flicker, "silhouettes flicker in the tangle");
  eq(beats[5].bg, "black", "cut to black");
  eq(beats[5].species, null, "and the stage is cleared");
  eq(beats[5].title, "DAGNIGHT", "a title word is read from the direction");
  eq(beats[5].still, "opening-notebook", "the title beat offers the notebook still slot");
}
{
  const beats = stageCaptions(
    [{ stage: "The First's card, alone on black", caption: "x" }, { stage: "Slow push in", caption: "y" }],
    { index, first: sp("carapip"), scene: "complete" }
  );
  eq(beats[0].species?.id, "carapip", "\"the First\" resolves to the opening's subject");
  eq(beats[1].species?.id, "carapip", "and stays on stage through the next beat");
  ok(beats[1].push, "a push is a push");
}

// --- 3. duelist scenes -----------------------------------------------------
const twins = {
  id: "twins", name: "Ash and Ember Colt", speakers: { ash: "Ash", ember: "Ember" },
  deck: { signature: { species: "forgekin" } },
};
{
  const beats = stageDuel(
    [
      { who: "ash", text: "One." },
      { who: "ember", text: "Two, and a longer line than that." },
      { who: "you", text: "Both." },
    ],
    { kind: "intro", duelist: twins, index, speciesById: byId, duelists: [] }
  );
  // One portrait, two voices: it stays put; only the lit half changes.
  eq(beats[0].side, "left", "the first voice stands left");
  eq(beats[1].side, "left", "and so does the second: a shared portrait never crosses");
  eq(beats[0].voice, "left", "the first voice lights the left half");
  eq(beats[1].voice, "right", "the second lights the right half");
  eq(beats[2].kind, "choice", "the player's line is a choice");
  eq(beats[2].side, "right", "on the player's side");
  eq(beats[0].species?.id, "forgekin", "an intro brings the signature creature on");
  eq(beats[0].motion, "lean", "a short line is said close");
}
{
  // Ember opening a scene still lights the RIGHT half: the half belongs to
  // the speaker (Ash left, Ember right in the portrait), not to speaking first.
  const beats = stageDuel(
    [
      { who: "ember", text: "We are rooting for you." },
      { who: "ash", text: "Quietly." },
    ],
    { kind: "rematch", duelist: twins, index, speciesById: byId, duelists: [] }
  );
  eq(beats[0].voice, "right", "Ember lights the right half even when she speaks first");
  eq(beats[1].voice, "left", "and Ash the left");
}
{
  const d = { id: "x", name: "Someone", speakers: { x: "Someone" }, deck: {} };
  const others = [
    { id: "pell", name: "Pell", hidden: false },
    { id: "wren", name: "Wren Achterberg", hidden: true },
  ];
  const beats = stageDuel(
    [
      { who: "x", text: "…Fine. You won." },
      { who: "x", text: "Here is the thing I know about the Kiwatt." },
      { who: "x", text: "Wren is somewhere. Pell is next." },
    ],
    { kind: "win", duelist: d, index, speciesById: byId, duelists: others }
  );
  eq(beats[0].expression, "defeated", "a win scene opening on a pause is defeated");
  ok(beats[0].beat > 0, "and the pause is held");
  ok(beats[1].reveal && beats[1].push && beats[1].flash, "the line after the concession is the reveal");
  eq(beats[1].species?.id, "kiwatt", "a named creature walks on");
  eq(beats[2].mention, "pell", "a mentioned duelist is shown");
  ok(!beats.some((b) => b.mention === "wren"), "a hidden duelist is never shown by a mention");
}
{
  const d = { id: "x", name: "X", speakers: { x: "X" }, deck: {} };
  const [lost] = stageDuel([{ who: "x", text: "Told you." }], { kind: "loss", duelist: d, index, speciesById: byId });
  eq(lost.expression, "pleased", "a duelist who beat you is pleased");
  const [cued] = stageDuel(
    [{ who: "x", text: "Told you.", cue: { expression: "rattled", side: "right", species: "carapip", beat: 900 } }],
    { kind: "loss", duelist: d, index, speciesById: byId }
  );
  eq(cued.expression, "rattled", "an explicit expression wins over the default");
  eq(cued.side, "right", "an explicit side wins");
  eq(cued.species?.id, "carapip", "an explicit species id resolves");
  eq(cued.beat, 900, "an explicit beat wins");
}

// --- 4. poses ----------------------------------------------------------------
eq(poseFor("It set its shell down. And waited.", ["shell-down"]), "shell-down", "a pose is chosen by its words");
eq(poseFor("It waited.", ["shell-down"]), null, "and not without them");

// --- 5. the vocabulary guards the doc --------------------------------------
ok(cueProblems({ expresion: "pleased" }).length > 0, "a misspelt cue key is reported");
ok(cueProblems({ bg: "purple" }).length > 0, "an unknown cue value is reported");
ok(cueProblems({ dag: 20 }).length > 0, "an out-of-range chain width is reported");
eq(cueProblems({ expression: "smug", side: "left", beat: 400 }).length, 0, "a new expression name is allowed (a file may exist for it)");

// --- 6. the real campaign ----------------------------------------------------
const first = (() => {
  for (const l of campaign.cutscenes.find((c) => c.id === "opening")?.lines ?? []) {
    const s = speciesNamed(`${l.stage ?? ""} ${l.caption ?? ""}`, index);
    if (s) return s;
  }
  return null;
})();
for (const sc of campaign.cutscenes ?? []) {
  let beats = [];
  try {
    beats = stageCaptions(sc.lines, { index, first, scene: sc.id });
  } catch (e) {
    fails.push(`cutscene ${sc.id} failed to stage: ${e.message}`);
  }
  eq(beats.length, sc.lines.length, `cutscene ${sc.id}: one beat per line`);
  for (const l of sc.lines) for (const p of cueProblems(explicitCue(l))) fails.push(`cutscene ${sc.id}: ${p}`);
}
for (const d of campaign.duelists ?? []) {
  for (const [kind, lines] of Object.entries(d.scenes ?? {})) {
    if (!Array.isArray(lines) || !lines.length || !lines.every((l) => typeof l?.who === "string")) continue;
    let beats = [];
    try {
      beats = stageDuel(lines, { kind, duelist: d, index, speciesById: byId, duelists: campaign.duelists });
    } catch (e) {
      fails.push(`${d.id} ${kind} failed to stage: ${e.message}`);
      continue;
    }
    ok(beats.every((b) => CUE_KEYS.side.includes(b.side)), `${d.id} ${kind}: every beat has a side`);
    for (const l of lines) for (const p of cueProblems(explicitCue(l))) fails.push(`${d.id} ${kind}: ${p}`);
  }
}

// --- 7. the scene manifest is real ------------------------------------------
const man = read("data/scene.json");
const ids = new Set(roster.map((s) => s.id));
for (const id of Object.keys(man.creatures ?? {})) ok(ids.has(id), `cutout "${id}" is not a roster species`);
for (const id of Object.keys(man.poses ?? {})) ok(ids.has(id), `pose for "${id}" is not a roster species`);
const duelIds = new Set(campaign.duelists.map((d) => d.id));
for (const id of Object.keys(man.expressions ?? {})) ok(duelIds.has(id), `expression for "${id}" is not a duelist id`);
const urls = [];
const walk = (o) => {
  for (const [k, v] of Object.entries(o ?? {})) {
    if (typeof v === "string" && /^w\d+$/.test(k)) urls.push(v);
    else if (v && typeof v === "object") walk(v);
  }
};
walk({ creatures: man.creatures, poses: man.poses, expressions: man.expressions, stills: man.stills, voids: man.voids });
ok(urls.length > 0, "the scene manifest lists some art");
for (const u of urls) {
  ok(/\?v=[0-9a-f]{6,}$/.test(u), `${u} carries no content hash`);
  ok(fs.existsSync(path.join(ROOT, u.split("?")[0])), `${u} does not exist`);
}

if (fails.length) {
  console.error(`scene cues: ${fails.length} failure(s)\n${fails.map((f) => `  - ${f}`).join("\n")}`);
  process.exit(1);
}
console.log(`scene cues ok — ${passes} checks, ${urls.length} manifest files, ${Object.keys(man.creatures ?? {}).length} species with cutouts`);
