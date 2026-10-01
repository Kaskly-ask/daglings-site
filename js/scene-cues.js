/**
 * DAGLINGS — scene staging: what each beat of a cutscene DOES.
 *
 * js/cutscene.js draws; this file decides. It is pure — no DOM, no fetch — so
 * the staging of every scene in data/campaign.json can be checked in node
 * (scripts/scene-cues.test.mjs) without a browser.
 *
 * TWO SOURCES, ONE ANSWER. A beat's staging is:
 *
 *   1. an EXPLICIT cue, if the dialogue doc wrote one — `line.cue = {…}` in
 *      data/campaign.json (flat keys on the line are read too), and
 *   2. otherwise a DEFAULT derived from data that already exists: who is
 *      speaking, which scene this is, which species and duelists the line
 *      names, and — for caption scenes — the bracketed stage direction.
 *
 * An explicit cue always wins, key by key. So the dialogue rewrite can add
 * cues one line at a time with no code change, and a line with none still
 * gets sensible staging. The vocabulary is `CUE_KEYS` below and is written up
 * in docs/private/ops/AUDIT_CUTSCENES.md and HANDOFF §33; the test fails on a cue key or
 * value that is not in it, so a typo in the doc is loud rather than inert.
 *
 * THE DEFAULTS READ THE WORDS, THEY NEVER CHANGE THEM. Nothing here edits a
 * line. And because the defaults are derived, a rewritten line re-derives:
 * rename the creature in a line and the creature on stage follows it.
 */

/** Every cue key, with the values it accepts (null = free-form). */
export const CUE_KEYS = {
  side: ["left", "right"],
  expression: ["neutral", "pleased", "rattled", "defeated", "ready"],
  motion: ["breathe", "lean", "shake", "still"],
  beat: "ms",
  reveal: "bool",
  flash: "bool",
  push: "bool",
  species: null, // a roster id or name; "none" clears the stage
  as: ["cutout", "card", "silhouette"],
  pose: null, // a pose slot name: assets/scene-src/poses/<species>_<pose>.png
  mention: null, // a duelist id, shown small at the far side
  bg: ["dag", "void", "black", "through"],
  still: null, // a still slot name: assets/scene-src/stills/<name>.png
  dag: "1-16",
  block: ["wrong", "crack"],
  flicker: "bool",
  title: null,
  sound: ["advance", "reveal", "crack", "hit", "none"],
  cast: ["ladder"], // the nine ladder duelists' portraits, in a row
  voice: ["left", "right"], // which half of a SHARED portrait is speaking (the Colts)
  figure: null, // a duelist id, stood alone as a silhouette
};

/** Words that are not worth matching as a duelist mention. */
const NAME_STOP = new Set(["dr", "brother", "and", "the"]);

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * A name as it can appear in prose: whole word, optionally plural, optionally
 * possessive. "Pinchills" names Pinchill; "Kindling's" names Kindling. The
 * old matcher took the bare word only, so Pell's "It's mostly Pinchills"
 * named nothing and the card never came.
 */
const nameRe = (name) => new RegExp(`\\b${escape(name.toLowerCase())}(?:e?s)?(?:'s|’s)?\\b`, "i");

/** Explicit cue on a line: `line.cue` merged over any flat keys. */
export function explicitCue(line) {
  const out = {};
  for (const k of Object.keys(CUE_KEYS)) if (line?.[k] !== undefined && k !== "species") out[k] = line[k];
  // `species` flat on a line could be anything a future doc means by it, so
  // only the nested form is read for that one key.
  return { ...out, ...(line?.cue ?? {}) };
}

/**
 * Check a cue against the vocabulary. Returns a list of problems (empty = ok).
 * Used by the test; the player itself tolerates anything and ignores what it
 * does not know, because a scene must still play with a bad cue in it.
 */
export function cueProblems(cue) {
  const bad = [];
  for (const [k, v] of Object.entries(cue ?? {})) {
    const rule = CUE_KEYS[k];
    if (rule === undefined) { bad.push(`unknown cue "${k}"`); continue; }
    if (Array.isArray(rule) && !rule.includes(v) && !(k === "expression" && typeof v === "string"))
      bad.push(`cue ${k}: "${v}" is not one of ${rule.join("|")}`);
    if (rule === "bool" && typeof v !== "boolean") bad.push(`cue ${k} must be true/false`);
    if (rule === "ms" && !(Number.isFinite(v) && v >= 0 && v <= 4000)) bad.push(`cue beat must be 0–4000ms`);
    if (rule === "1-16" && !(Number.isInteger(v) && v >= 1 && v <= 16)) bad.push(`cue dag must be 1–16`);
  }
  return bad;
}

/**
 * Longest names first, so "Carapace" is not found inside "Carapex"'s line.
 *
 * A species is found by its NAME and by its ROSTER ID. The id is what stays
 * put: the 2026-09 intake added species whose names are placeholders ("Angel
 * MK1") until /dev/intake.html promotes them, so a scene written against
 * `angelmk1` keeps staging the same creature through the rename. An id is
 * matched as a whole word only, never pluralised — nobody writes "angelmk1s".
 * @param {object[]} roster  data/daglings.json species
 */
export function speciesIndex(roster) {
  const out = [];
  for (const sp of roster) {
    out.push({ sp, re: nameRe(sp.name), len: sp.name.length });
    if (sp.id !== sp.name.toLowerCase()) out.push({ sp, re: new RegExp(`\\b${escape(sp.id)}\\b`, "i"), len: sp.id.length });
  }
  return out.sort((a, b) => b.len - a.len);
}

/** The first species a piece of text names, or null. */
export function speciesNamed(text, index) {
  if (!text) return null;
  let best = null;
  let at = Infinity;
  for (const { sp, re } of index) {
    const m = re.exec(text);
    if (m && m.index < at) { at = m.index; best = sp; }
  }
  return best;
}

/** Duelist name tokens that a line might use to mention them ("Marrow", "Colts"). */
function duelistIndex(duelists) {
  const out = [];
  for (const d of duelists ?? []) {
    if (d.hidden) continue; // a concealed duelist is never shown by a mention
    for (const w of d.name.split(/\s+/)) {
      const t = w.replace(/[^A-Za-z]/g, "");
      if (t.length < 3 || NAME_STOP.has(t.toLowerCase())) continue;
      out.push({ id: d.id, re: nameRe(t) });
    }
  }
  return out;
}

const words = (s) => (s ?? "").trim().split(/\s+/).filter(Boolean).length;
const opensOnPause = (s) => /^\s*(…|\.\.\.)/.test(s ?? "");

/**
 * Stage a caption scene (the opening, ladder-complete).
 *
 * The stage direction is a note to whoever builds the scene, and this is that
 * reader: it is scanned for a handful of plain-English cues and nothing else.
 * If the doc rewrites a direction so none of them match, the beat simply
 * plays with less staging — never with the wrong staging.
 *
 * @param {object[]} lines        [{stage, caption, cue?}]
 * @param {object}   ctx
 * @param {object[]} ctx.index    speciesIndex(roster)
 * @param {object}   [ctx.first]  the species "the First" refers to — the
 *                                opening's subject — so the ladder-complete
 *                                scene can put it back on stage
 * @param {string}   [ctx.scene]  the scene's id, which names its still slots
 * @param {object[]} [ctx.duelists] every duelist, so a direction can name one
 *
 * Four cues added for the v3.2 opening, read the same way as the rest:
 *   "stage clears"        the creature leaves (the canvas beats after it)
 *   "portraits"           the nine ladder duelists appear in a row (cast)
 *   "<Name>'s silhouette" that duelist stands alone, blacked out (figure)
 *   "Daglabs interior"    that still, behind the beat
 */
export function stageCaptions(lines, { index, first = null, scene = "opening", duelists = [] } = {}) {
  /* The scene's SUBJECT: the first species it names anywhere. The opening
     introduces its creature as a silhouette before naming it, so the beat
     that shows "a small plated silhouette" needs to know whose it is from a
     line further down. */
  let subject = null;
  for (const l of lines) {
    subject = speciesNamed(`${l.stage ?? ""} ${l.caption ?? ""}`, index);
    if (subject) break;
  }
  if (!subject && first && lines.some((l) => /\bthe first\b/i.test(`${l.stage} ${l.caption}`))) subject = first;

  let bg = "dag";
  let dag = null;
  let onStage = null;
  let quiet = true; // nothing has happened yet
  return lines.map((l, i) => {
    const st = (l.stage ?? "").toLowerCase();
    const d = {};

    if (/\bcut to black\b|\bon black\b|\bblack\b/.test(st)) bg = "black";
    else if (/fades? in behind|\bladder\b/.test(st)) bg = "through";
    else if (/\bcanvas\b|\bblocks? stream|\bdag\b/.test(st)) bg = "dag";
    d.bg = bg;

    if (/one block wide|\bnarrow\b/.test(st)) dag = 1;
    const widen = st.match(/widen\w*\s+to\s+([\d,\s]+)/);
    if (widen) dag = Math.max(...widen[1].split(/[,\s]+/).filter(Boolean).map(Number));
    if (dag != null) d.dag = dag;

    if (/\bcracks?\b|\bbreaks? open\b/.test(st)) {
      d.block = "crack";
      d.flash = true;
      d.sound = "crack";
    } else if (/\bwrong\b|\bpulses?\b/.test(st)) {
      d.block = "wrong";
      d.beat = 350;
    }

    const named = speciesNamed(`${l.stage ?? ""} ${l.caption ?? ""}`, index);
    if (/silhouettes?\s+(lifts?|rises?|climbs?)|lifts? out/.test(st) && subject) {
      onStage = { sp: subject, as: "silhouette" };
    } else if (named) {
      onStage = { sp: named, as: null };
    } else if (/\bthe first\b/.test(st) && subject) {
      onStage = { sp: subject, as: null };
    }
    // A cut to black clears the stage; anything after it has to be named again.
    if (/\bcut to black\b/.test(st) && !named) onStage = null;
    if (/\bstage clears\b/.test(st)) onStage = null;

    /* People, not creatures: the ladder's nine, or one duelist as a silhouette.
       Either one takes the stage, so no creature stands with them. */
    if (/\bportraits\b/.test(st)) {
      d.cast = "ladder";
      onStage = null;
    }
    const alone = st.match(/\b([a-z][a-z-]*)(?:'s|’s)\s+silhouette\b/);
    const who = alone && duelists.find((x) => x.name.toLowerCase().split(/\s+/)[0] === alone[1]);
    if (who) {
      d.figure = who.id;
      onStage = null;
    }
    if (/silhouettes? flicker/.test(st)) d.flicker = true;
    d.species = onStage?.sp ?? null;
    d.as = onStage?.as ?? null;

    if (/\bpush/.test(st)) d.push = true;
    const title = (l.stage ?? "").match(/\bword\s+([A-Z][A-Z0-9]{2,})\b/);

    /* STILL SLOTS, by role rather than by line number, so a rewritten scene
       keeps them: `<scene>-rig` behind the beats before anything happens (the
       rig at night, the chain still narrow), `<scene>-notebook` behind a title
       beat (where the thing got its name). Used only if the file exists — the
       player checks the manifest — so naming a slot costs nothing. */
    if (d.block || onStage) quiet = false;
    if (quiet && bg === "dag") d.still = `${scene}-rig`;
    if (/\bdaglabs interior\b/.test(st)) d.still = "daglabs-interior";
    if (title) {
      d.title = title[1];
      d.still = `${scene}-notebook`;
    }

    return finalize({ kind: "caption", text: l.caption ?? "", stage: l.stage ?? "", index: i }, d, explicitCue(l), index);
  });
}

/**
 * Stage a duelist's scene (intro / rematch / win / loss).
 *
 * @param {object[]} lines   [{who, text, cue?}]
 * @param {object}   ctx
 * @param {string}   ctx.kind       intro | rematch | win | loss
 * @param {object}   ctx.duelist    the campaign.json duelist
 * @param {object[]} ctx.index      speciesIndex(roster)
 * @param {Map}      ctx.speciesById
 * @param {object[]} [ctx.duelists] every duelist, for mentions
 */
export function stageDuel(lines, { kind, duelist, index, speciesById, duelists = [] }) {
  const speakers = duelist?.speakers ?? {};
  /* SIDES. A portrait crosses the stage only when a DIFFERENT DUELIST speaks,
     never when a different voice from the same portrait does — and a duelist
     scene has one duelist. So every voice in it stands on the left, the Colt
     twins included: they share one portrait, and it used to swing across the
     stage every time Ash handed to Ember. Now it stays put, the nameplate
     changes, and `voice` says which half of the shared portrait is speaking
     (by the duelist's `speakers` order, which is the portrait's left-to-right order: Ash left, Ember right — so it holds whoever opens the scene), for a light dimming cue. The player's
     own line is still the right — the box faces them — but a choice beat never
     moves the portrait (cutscene.js moves it on spoken beats only). */
  const order = [];
  for (const l of lines) if (l.who !== "you" && !order.includes(l.who)) order.push(l.who);
  const sideOf = (who) => (who === "you" ? "right" : "left");

  const mentions = duelistIndex(duelists.filter((x) => x.id !== duelist?.id));
  const signature = speciesById?.get(duelist?.deck?.signature?.species) ?? null;
  const speaking = lines.filter((l) => l.who !== "you");

  let onStage = null;
  return lines.map((l, i) => {
    const d = {};
    const text = l.text ?? "";
    const spoken = l.who !== "you";
    const nth = speaking.indexOf(l); // index among spoken lines

    d.side = sideOf(l.who);
    const voices = Object.keys(speakers);
    if (spoken && voices.length > 1) d.voice = voices.indexOf(l.who) === 0 ? "left" : "right";

    // --- the face ---------------------------------------------------------
    if (kind === "loss") d.expression = "pleased";
    else if (kind === "win" && nth === 0) d.expression = opensOnPause(text) ? "defeated" : "rattled";
    else d.expression = "neutral";
    if (/^\s*(ha|heh|oh good)\b/i.test(text) && kind !== "win") d.expression = "pleased";
    /* The challenge: the last thing said before the player answers an intro
       is said with the cards in hand. `ready` has no fake — without its file
       (<duelist>_ready.png) the face simply stays neutral — so this costs
       nothing until the art exists, and then it is the pose that says "deal". */
    if ((kind === "intro" || kind === "rematch") && spoken && nth === speaking.length - 1 && d.expression === "neutral")
      d.expression = "ready";

    // --- the body ---------------------------------------------------------
    d.motion = "breathe";
    if (d.expression === "rattled") d.motion = "shake";
    else if (spoken && (/!/.test(text) || words(text) <= 4)) d.motion = "lean"; // said close

    // --- timing -----------------------------------------------------------
    if (opensOnPause(text)) d.beat = 500;
    /* THE REVEAL. A win scene concedes, then tells you something: the line
       after the concession is where the lore lands, so it gets the held
       breath, the flash and the push. Only when the scene is long enough to
       have a concession AND a sign-off around it. */
    if (kind === "win" && nth === 1 && speaking.length >= 3) {
      d.reveal = true;
      d.beat = Math.max(d.beat ?? 0, 650);
    }

    // --- who else is on stage --------------------------------------------
    const named = speciesNamed(text, index);
    if (named) onStage = named;
    /* Every duelist scene opens with their signature beside them — the intro
       because it is the threat, the win and loss because the scene comes
       straight off the board where it just stood. Without it a win scene's
       five lines played to an empty two-thirds of the screen. */
    else if (i === 0 && signature) onStage = signature;
    d.species = onStage;

    if (spoken) {
      for (const m of mentions) if (m.re.test(text)) { d.mention = m.id; break; }
    }

    const beat = spoken
      ? { kind: "line", who: l.who, name: speakers[l.who] ?? l.who, text, index: i }
      : { kind: "choice", text, index: i };
    return finalize(beat, { bg: "void", ...d }, explicitCue(l), index);
  });
}

/** Merge explicit over derived, resolve a species cue, fill the defaults. */
function finalize(beat, derived, explicit, index) {
  const cue = { ...derived, ...explicit };
  let sp = cue.species ?? null;
  if (typeof sp === "string") {
    sp = sp === "none" ? null : index.find(({ sp: s }) => s.id === sp || s.name.toLowerCase() === sp.toLowerCase())?.sp ?? null;
  }
  return {
    ...beat,
    side: cue.side ?? "left",
    expression: cue.expression ?? "neutral",
    motion: cue.motion ?? "breathe",
    beat: cue.beat ?? 0,
    reveal: !!cue.reveal,
    flash: !!(cue.flash ?? cue.reveal),
    push: !!(cue.push ?? cue.reveal),
    species: sp,
    as: cue.as ?? null,
    pose: cue.pose ?? null,
    mention: cue.mention ?? null,
    bg: cue.bg ?? "void",
    still: cue.still ?? null,
    dag: cue.dag ?? null,
    block: cue.block ?? null,
    flicker: !!cue.flicker,
    title: cue.title ?? null,
    sound: cue.sound ?? (cue.reveal ? "reveal" : null),
    cast: cue.cast ?? null,
    voice: cue.voice ?? null,
    figure: cue.figure ?? null,
  };
}

/**
 * Which pose, if any, a beat's words call for — `carapip_shell-down` is used
 * on a beat where Carapip is on stage and the line says "shell down". Poses
 * are optional art (see the audit doc), so this only ever picks from what the
 * manifest says exists.
 *
 * @param {string} text           the line and its stage direction
 * @param {string[]} poseNames    the poses that exist for the species on stage
 */
export function poseFor(text, poseNames = []) {
  const hay = (text ?? "").toLowerCase();
  for (const p of poseNames) {
    const phrase = p.replace(/[-_]+/g, " ").trim();
    if (phrase && new RegExp(`\\b${escape(phrase)}\\b`).test(hay)) return p;
  }
  return null;
}
