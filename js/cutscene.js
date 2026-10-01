/**
 * DAGLINGS — the cutscene player.
 *
 * A visual novel: a stage, a box of text at the bottom, and a tap to go on.
 * No video and no timeline. Everything it draws is art the site already has —
 * a duelist's portrait, a creature standing as itself (a cutout from
 * data/scene.json), a card where there is no cutout yet, the master voids and
 * the DAG canvas from the home page.
 *
 * ONE COMPONENT FOR BOTH KINDS OF SCENE, because they differ by less than they
 * look. The opening and the ladder-complete scenes are captions over a moving
 * chain; a duelist's scene is speech over a portrait. Both are a list of beats
 * advanced one at a time, so both are this player with a different beat type.
 *
 * THIS FILE DRAWS; js/scene-cues.js DECIDES. What each beat does — which side
 * the speaker stands on, their expression, whether a creature walks on, a
 * held breath before a reveal, the block cracking in the opening — is staged
 * there, from explicit cues in data/campaign.json when the dialogue doc writes
 * them and from defaults derived from the data when it does not. This file
 * never looks at the words of a line to decide anything.
 *
 * WHAT IT NEVER DOES: rewrite a line. The text comes out of data/campaign.json,
 * which comes out of the dialogue doc. The typewriter reveals characters; it
 * does not choose them. The stage directions are read (by scene-cues.js) and
 * never shown.
 *
 * NOTHING WAITS ON ART. Every image slot — a creature's cutout, a duelist's
 * expression, a pose, a still — is looked up in data/scene.json, and an absent
 * entry falls back to what exists: the card for a creature, a brightness and
 * tilt shift for an expression, the neutral cutout for a pose, the void or the
 * chain for a still. docs/private/ops/AUDIT_CUTSCENES.md lists the slots by filename.
 *
 * INPUT STAYS AS FAST AS IT WAS. A tap during a typed line completes it; a tap
 * during a held beat (the pause before a reveal) skips the pause and shows the
 * line whole. The staging never makes a reader wait to advance.
 *
 * ACCESSIBILITY AND THE SKIP BUTTON. Skip is always visible: a player who has
 * seen the opening three times must be able to leave on the first frame.
 * Escape does the same. The scene is one `role="dialog"` with focus moved
 * into it, and the text is in an `aria-live` region so a reader hears each
 * beat as it lands rather than the typewriter. Under prefers-reduced-motion
 * nothing moves, no beat is held and nothing flashes — and every creature,
 * portrait and title is still on screen, because the content is not motion.
 */

import { createCard } from "./card.js";
import { mountDagFlow } from "./dag-flow.js";
import * as sound from "./sound.js";
import { stageCaptions, stageDuel, speciesIndex, poseFor } from "./scene-cues.js";
import { el } from "./dom.js";

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Characters per second for the typewriter. Fast enough to read past. */
const CPS = 55;

/* ======================================================================
   The scene manifest
   ====================================================================== */

let manifestP = null;

/**
 * data/scene.json — every cutout, pose, expression, still and void that
 * exists, written by scripts/cut-scene-cutouts.mjs. One fetch per session. A
 * failure is an empty manifest, which means every slot takes its fallback:
 * the scene still plays, with cards where the creatures would stand.
 */
export function sceneManifest() {
  manifestP ??= fetch("data/scene.json")
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}));
  return manifestP;
}

let silhouettesP = null;

/**
 * assets/daglings/silhouettes/index.json — every species with a silhouette,
 * in collection order, and each file's versioned URL (scripts/make-silhouettes.mjs).
 * A failure is an empty list, and the flicker falls back to the scene cutouts.
 */
export function silhouetteIndex() {
  silhouettesP ??= fetch("assets/daglings/silhouettes/index.json")
    .then((r) => (r.ok ? r.json() : { ids: [] }))
    .catch(() => ({ ids: [] }));
  return silhouettesP;
}

/** The cutout entry for a species, preferring the blue variant. */
const figureOf = (man, id, variant = "blue") =>
  man.creatures?.[id]?.[variant] ?? Object.values(man.creatures?.[id] ?? {})[0] ?? null;

/** A master void for a frame colour: the widest one of that colour. */
function voidFor(man, colour) {
  const all = Object.values(man.voids ?? {})
    .map((v) => v[colour])
    .filter(Boolean)
    .sort((a, b) => b.aspect - a.aspect);
  return all[0] ?? null;
}

/** The smallest delivered size that covers `cssPx` at this screen's density. */
function pick(entry, cssPx) {
  const sizes = Object.keys(entry)
    .filter((k) => /^w\d+$/.test(k))
    .map((k) => Number(k.slice(1)))
    .sort((a, b) => a - b);
  const want = cssPx * Math.min(2, window.devicePixelRatio || 1);
  const n = sizes.find((s) => s >= want) ?? sizes[sizes.length - 1];
  return entry[`w${n}`];
}

/* ======================================================================
   Beats (kept for callers that stage nothing)
   ====================================================================== */

/**
 * Turn a scene from campaign.json into bare beats. A `you` line is the
 * player's own — rendered as the one button they press, not a fourth voice.
 * playScene stages lines itself when it is given them; these remain for any
 * caller that only has beats.
 */
export function beatsFromScene(lines, speakers = {}) {
  return lines.map((l) =>
    l.who === "you"
      ? { kind: "choice", text: l.text }
      : { kind: "line", who: l.who, name: speakers[l.who] ?? l.who, text: l.text }
  );
}

/** Turn a caption cutscene from campaign.json into bare beats. */
export function beatsFromCaptions(lines) {
  return lines.map((l) => ({ kind: "caption", text: l.caption, stage: l.stage ?? "" }));
}

/* ======================================================================
   The player
   ====================================================================== */

/**
 * Play a scene. Resolves when it ends, whether it was read or skipped.
 *
 * @param {object} o
 * @param {object[]} o.beats        bare beats (used when `lines` is absent)
 * @param {object[]} [o.lines]      the scene's raw lines, to be staged
 * @param {string}   [o.kind]       opening | complete | intro | rematch | win | loss
 * @param {object}   [o.duelist]    the campaign duelist, for a duelist's scene
 * @param {object}   [o.portrait]   { src, name, frame } — frame is blue|red|gold
 * @param {object[]} [o.roster]     every species
 * @param {Map}      [o.speciesById]
 * @param {object[]} [o.duelists]   every duelist, for mentions
 * @param {object}   [o.first]      the species "the First" refers to
 * @param {string[]} [o.speciesOrder]  roster ids, for a card's collection number
 * @param {string}   [o.label]      accessible name for the dialog
 * @returns {Promise<{skipped: boolean}>}
 */
export function playScene(o) {
  return new Promise((resolve) => {
    const captions =
      o.kind === "opening" || o.kind === "complete" || (!o.lines && o.background === "dag");
    const index = speciesIndex(o.roster ?? [...(o.speciesByName?.values() ?? [])]);
    let beats;
    if (o.lines && captions) {
      beats = stageCaptions(o.lines, {
        index,
        first: o.first ?? null,
        scene: o.kind ?? "opening",
        duelists: o.duelists ?? [],
      });
    } else if (o.lines && o.duelist) {
      beats = stageDuel(o.lines, {
        kind: o.kind ?? "intro",
        duelist: o.duelist,
        index,
        speciesById: o.speciesById ?? new Map(),
        duelists: o.duelists ?? [],
      });
    } else {
      beats = (o.beats ?? []).map((b) => ({
        side: b.kind === "choice" ? "right" : "left",
        expression: "neutral",
        motion: "breathe",
        beat: 0,
        bg: captions ? "dag" : "void",
        species: null,
        ...b,
      }));
    }
    if (!beats.length) return resolve({ skipped: false });

    const root = el("div", "dg-cut");
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", o.label ?? "Story scene");
    root.dataset.kind = o.kind ?? (captions ? "caption" : "scene");
    if (captions) root.classList.add("dg-cut--captions");
    if (o.portrait?.frame) root.classList.add(`dg-cut--${o.portrait.frame}`);

    /* ---- the layers, back to front -----------------------------------------
       `stage` holds everything that can be pushed in on; the box and Skip sit
       outside it so a slow push never moves the text being read. */
    const stage = el("div", "dg-cut__stage");
    stage.setAttribute("aria-hidden", "true");
    const bg = el("div", "dg-cut__bg");
    const still = el("div", "dg-cut__still");
    const flicker = el("div", "dg-cut__flicker");
    const block = el("div", "dg-cut__block");
    for (let k = 0; k < 3; k++) block.append(el("span", `dg-cut__cube${k === 1 ? " is-odd" : ""}`));
    const title = el("p", "dg-cut__title");
    const mention = el("div", "dg-cut__mention");
    const cast = el("div", "dg-cut__cast");
    const solo = el("div", "dg-cut__solo");
    const actors = el("div", "dg-cut__actors");
    stage.append(still, bg, flicker, block, title, mention, cast, solo, actors);
    root.append(stage);

    let dagCanvas = null;
    let dag = null;
    if (captions) {
      dagCanvas = el("canvas", "dg-cut__dag");
      dagCanvas.setAttribute("aria-hidden", "true");
      bg.append(dagCanvas);
    }

    /* ---- the portrait: three nested boxes, so position, pose and breath are
       three transforms the browser composes instead of one overwriting
       another (the trap HANDOFF §3 records for the card showcase). */
    let portrait = null;
    let face = null;
    if (o.portrait?.src) {
      portrait = el("div", `dg-cut__portrait dg-cut__portrait--${o.portrait.frame ?? "blue"} is-left`);
      const pose = el("div", "dg-cut__pose");
      const breath = el("div", "dg-cut__breath");
      face = el("img", "dg-cut__face");
      face.src = o.portrait.src;
      face.alt = ""; // the name is in the speaker chip; this is decoration
      face.decoding = "async";
      breath.append(face);
      pose.append(breath);
      portrait.append(pose);
      actors.append(portrait);
    }

    // ---- the box ----------------------------------------------------------
    const box = el("div", "dg-cut__box");
    const who = el("p", "dg-cut__who");
    const text = el("p", "dg-cut__text");
    text.setAttribute("aria-live", "polite");
    const choice = el("button", "dg-cut__choice");
    choice.type = "button";
    choice.hidden = true;
    /* Hidden until the first line has finished revealing. Left visible it
       flashes "Tap to continue" over an empty box — and invites a tap that
       skips the line it is inviting a tap on. */
    const more = el("span", "dg-cut__more", "Tap to continue");
    more.hidden = true;
    box.append(who, text, choice, more);
    root.append(box);

    const flash = el("div", "dg-cut__flash");
    flash.setAttribute("aria-hidden", "true");
    root.append(flash);

    const skip = el("button", "dg-cut__skip", "Skip");
    skip.type = "button";
    root.append(skip);

    document.body.append(root);
    /* Told, not reached into: js/music.js fades out under a scene's typewriter
       (and keeps a duelist's own track under their intro). */
    dispatchEvent(new CustomEvent("dg:scene", { detail: { open: true, kind: o.kind ?? null, duelist: o.duelist?.id ?? null } }));
    document.body.classList.add("dg-cut-open");
    sound.preload(...sound.SCENE_SAMPLE_NAMES);

    let man = {};
    /* The silhouette index, for the flicker beat. Asked for at once, never
       waited on: the flicker is several beats in, and without it the beat
       draws the cutouts instead. */
    let sil = { ids: [] };
    silhouetteIndex().then((s) => (sil = s ?? sil));
    let i = -1;
    let typing = null;   // the interval while characters are appearing
    let holding = null;  // the timeout of a held beat before a line
    let full = "";       // the whole line, so a tap can complete it
    let done = false;
    let figure = null;   // the creature (or card) on stage

    const finish = (skipped) => {
      if (done) return;
      done = true;
      clearInterval(typing);
      clearTimeout(holding);
      try { dag?.destroy(); } catch { /* the canvas is going away anyway */ }
      root.classList.add("is-leaving");
      const bye = () => {
        root.remove();
        document.body.classList.remove("dg-cut-open");
        dispatchEvent(new CustomEvent("dg:scene", { detail: { open: false, kind: o.kind ?? null, duelist: o.duelist?.id ?? null } }));
        resolve({ skipped });
      };
      if (reduced()) bye();
      else setTimeout(bye, 180);
    };

    /* ======================================================================
       Staging
       ====================================================================== */

    const stageH = () =>
      Math.max(200, stage.getBoundingClientRect().height - box.getBoundingClientRect().height);

    const retire = (node) => {
      node.classList.add("is-out");
      setTimeout(() => node.remove(), reduced() ? 0 : 420);
    };

    /** The background for a beat: the chain, a void, black, or the page. */
    const setBackground = (b) => {
      root.dataset.bg = b.bg ?? (captions ? "dag" : "void");
      const stillEntry = b.still ? man.stills?.[b.still] : null;
      if (stillEntry) still.style.backgroundImage = `url("${pick(stillEntry, window.innerWidth)}")`;
      still.classList.toggle("is-on", !!stillEntry);
      root.classList.toggle("has-still", !!stillEntry);
      if (dag && b.dag) {
        dag.setMaxWidth(b.dag);
        /* Narrow is slow and wide is fast: the chain running wide should feel
           like it, and a one-block chain should feel like waiting. */
        dag.setSpeed(b.dag <= 1 ? 0.45 : b.dag >= 10 ? 2.6 : 1);
      }
    };

    /** The opening's block: nothing, the wrong one, or the crack. */
    const setBlock = (b) => {
      block.classList.toggle("is-on", !!b.block);
      block.classList.toggle("is-wrong", b.block === "wrong");
      if (b.block === "crack" && !block.classList.contains("is-crack")) {
        block.classList.add("is-crack");
        sound.blockCrack();
      }
      if (!b.block) block.classList.remove("is-crack");
    };

    /** A creature on stage: its cutout, or its card if it has none yet. */
    const setFigure = (b) => {
      const sp = b.species;
      if (!sp) {
        if (figure) retire(figure);
        figure = null;
        return;
      }
      const cut = figureOf(man, sp.id);
      const poses = man.poses?.[sp.id] ?? {};
      const pose = b.pose && poses[b.pose] ? b.pose : poseFor(`${b.text} ${b.stage ?? ""}`, Object.keys(poses));
      const art = pose ? poses[pose] : cut;
      /* Cutout when one exists; the card when it does not. A silhouette needs
         a cutout to be the shape of — without one it is the card too. */
      const as = !art || b.as === "card" ? "card" : b.as === "silhouette" ? "silhouette" : "cutout";

      if (figure && figure.dataset.species === sp.id) {
        const was = figure.dataset.as;
        // Same creature, same medium: it stays, lighting up or changing pose
        // in place rather than walking off and on again.
        if ((was === "card") === (as === "card")) {
          figure.dataset.as = as;
          figure.classList.toggle("is-silhouette", as === "silhouette");
          const img = figure.querySelector("img.dg-cut__creature");
          if (img && art) img.src = pick(art, stageH() * 0.6);
          figure.dataset.pose = pose ?? "";
          if (was === "silhouette" && as === "cutout") sound.sceneReveal();
          return;
        }
      }

      if (figure) retire(figure);
      const wrap = el("div", "dg-cut__actor");
      wrap.dataset.species = sp.id;
      wrap.dataset.as = as;
      wrap.dataset.pose = pose ?? "";
      /* SCALE FROM THE BAND. A creature's band is the only size the data
         knows: a 1–5 Carapip stands small beside a 10–16 Forgekin. Set as a
         variable, so the page's CSS decides what "small" means per layout. */
      const reach = Math.max(1, Math.min(16, sp.band?.max ?? 8));
      wrap.style.setProperty("--reach", String(reach / 16));
      if (as === "card") {
        wrap.classList.add("dg-cut__card");
        /* A representative individual, not a specific one: the card is here
           to show what the creature LOOKS like while it is being talked about.
           The band's floor, split evenly, is the least made-up roll there is. */
        const lv = sp.band?.min ?? 1;
        wrap.append(
          createCard(sp, { level: lv, atk: lv, def: lv }, {
            finish: "plain",
            number: (o.speciesOrder?.indexOf(sp.id) ?? -1) + 1,
            sizes: "190px",
            showcase: false,
            animate: false,
          })
        );
      } else {
        const img = el("img", "dg-cut__creature");
        img.alt = "";
        img.decoding = "async";
        img.src = pick(art, stageH() * 0.6);
        wrap.append(img);
        wrap.classList.toggle("is-silhouette", as === "silhouette");
      }
      if (captions && b.block === "crack") wrap.classList.add("is-rising");
      actors.append(wrap);
      figure = wrap;
      /* A forced reflow, not an awaited frame: the same fix js/card.js and
         js/open.js use, because an awaited rAF never resolves in a
         background tab and the creature would never arrive. */
      void wrap.offsetWidth;
      wrap.classList.add("is-in");
      if (as !== "silhouette") sound.sceneReveal();
    };

    /** The duelist a line mentions, small and dim at the far side. */
    const setMention = (b) => {
      const d = b.mention ? (o.duelists ?? []).find((x) => x.id === b.mention && !x.hidden) : null;
      if (!d) {
        mention.classList.remove("is-on");
        return;
      }
      if (mention.dataset.duelist !== d.id) {
        mention.textContent = "";
        mention.dataset.duelist = d.id;
        mention.className = `dg-cut__mention dg-cut__mention--${d.frame ?? "blue"}`;
        const img = el("img", "dg-cut__mention-face");
        img.src = d.portrait?.w360 ?? d.portrait?.png ?? "";
        img.alt = "";
        img.decoding = "async";
        mention.append(img, el("span", "dg-cut__mention-name", d.name));
      }
      void mention.offsetWidth;
      mention.classList.add("is-on");
    };

    /** The ladder's nine, in a row: the people the opening says to go and beat. */
    const setCast = (b) => {
      if (b.cast === "ladder" && !cast.childElementCount) {
        for (const d of (o.duelists ?? []).filter((x) => !x.hidden)) {
          const img = el("img", `dg-cut__cast-face dg-cut__cast-face--${d.frame ?? "blue"}`);
          img.src = d.portrait?.w360 ?? d.portrait?.png ?? "";
          img.alt = "";
          img.decoding = "async";
          cast.append(img);
        }
      }
      cast.classList.toggle("is-on", b.cast === "ladder");
    };

    /** One duelist alone, blacked out with a lit rim: Wren, before he is met. */
    const setSolo = (b) => {
      const d = b.figure ? (o.duelists ?? []).find((x) => x.id === b.figure) : null;
      if (d && solo.dataset.duelist !== d.id) {
        solo.textContent = "";
        solo.dataset.duelist = d.id;
        const img = el("img", "dg-cut__solo-face");
        img.src = d.portrait?.w720 ?? d.portrait?.png ?? "";
        img.alt = "";
        img.decoding = "async";
        solo.append(img);
      }
      solo.classList.toggle("is-on", !!d);
    };

    /** Flickering silhouettes in the tangle — the chain catching others. */
    const setFlicker = (b) => {
      if (b.flicker && !flicker.childElementCount) {
        /* The WHOLE ROSTER, in collection order, minus the one on stage — every
           species with a silhouette file, new ones included — taken at a fixed
           stride: a fixed pick rather than a random one, so two viewings of
           the opening look the same. Without the silhouette index (a failed
           fetch) it falls back to the scene cutouts, as it used to. */
        const fromSil = (sil.ids ?? []).length > 0;
        const ids = (fromSil ? sil.ids : Object.keys(man.creatures ?? {})).filter((id) => id !== b.species?.id);
        const n = Math.min(7, ids.length);
        for (let k = 0; k < n; k++) {
          const id = ids[Math.floor((k * ids.length) / n)];
          const img = el("img", "dg-cut__ghost");
          img.src = fromSil ? sil.files?.[id] ?? `assets/daglings/silhouettes/${id}.png` : pick(figureOf(man, id), 160);
          img.dataset.species = id;
          img.alt = "";
          img.style.setProperty("--k", String(k));
          img.style.setProperty("--x", `${4 + ((k * 37) % 84)}%`);
          img.style.setProperty("--y", `${14 + ((k * 23) % 40)}%`);
          flicker.append(img);
        }
      }
      flicker.classList.toggle("is-on", !!b.flicker);
    };

    /** The duelist's face and body for this beat. */
    const setPortrait = (b) => {
      if (!portrait) return;
      const speaking = b.kind === "line";
      if (speaking) {
        portrait.classList.toggle("is-left", b.side !== "right");
        portrait.classList.toggle("is-right", b.side === "right");
        root.dataset.speaker = b.side === "right" ? "right" : "left";
      }
      portrait.classList.toggle("is-speaking", speaking);
      portrait.classList.toggle("is-yielding", b.kind === "choice");
      // Two voices, one portrait (the Colts): light the half that is talking.
      portrait.dataset.voice = speaking && b.voice ? b.voice : "";

      const expr = speaking ? b.expression ?? "neutral" : portrait.dataset.expression ?? "neutral";
      const variant = man.expressions?.[o.duelist?.id]?.[expr];
      portrait.dataset.expression = expr;
      /* A real expression file when there is one; the brightness-and-tilt
         fake when there is not. `has-variant` switches the fake off so the
         two never stack. */
      portrait.classList.toggle("has-variant", !!variant);
      const src = variant ? pick(variant, 480) : o.portrait.src;
      if (face.getAttribute("src") !== src) face.src = src;

      portrait.dataset.motion = speaking ? b.motion ?? "breathe" : "breathe";
      if (speaking && b.motion === "shake" && !reduced()) {
        portrait.classList.remove("is-shaking");
        void portrait.offsetWidth; // restart the one-shot
        portrait.classList.add("is-shaking");
        sound.sceneHit();
      }
    };

    const applyStage = (b) => {
      root.dataset.side = b.side ?? "left";
      root.classList.toggle("is-choice", b.kind === "choice");
      root.classList.toggle("is-caption", b.kind === "caption");
      setBackground(b);
      setBlock(b);
      setFlicker(b);
      setMention(b);
      setCast(b);
      setSolo(b);
      setFigure(b);
      setPortrait(b);
      title.textContent = b.title ?? "";
      title.classList.toggle("is-on", !!b.title);
      stage.classList.toggle("is-push", !!b.push && !reduced());
      if (b.flash && !reduced()) {
        flash.classList.remove("is-on");
        void flash.offsetWidth;
        flash.classList.add("is-on");
      }
    };

    /* ======================================================================
       Text
       ====================================================================== */

    /** Reveal the whole of the current line at once. */
    const complete = () => {
      clearInterval(typing);
      clearTimeout(holding);
      typing = null;
      holding = null;
      text.textContent = full;
      more.hidden = false;
    };

    const type = (s) => {
      full = s;
      text.textContent = "";
      more.hidden = true;
      if (reduced()) return complete();
      let n = 0;
      clearInterval(typing);
      typing = setInterval(() => {
        n += 1;
        text.textContent = s.slice(0, n);
        if (n >= s.length) complete();
      }, 1000 / CPS);
    };

    const next = () => {
      // A line still typing — or still held — completes rather than advancing.
      if (typing || holding) return complete();
      i += 1;
      if (i >= beats.length) return finish(false);
      const b = beats[i];
      if (i > 0) sound.sceneAdvance();

      choice.hidden = b.kind !== "choice";
      applyStage(b);

      if (b.kind === "choice") {
        // The player's own line. Shown as the thing they press, and nothing
        // is typed — they are not being read to, they are answering.
        who.textContent = "";
        text.textContent = "";
        more.hidden = true;
        choice.textContent = b.text;
        choice.focus();
        return;
      }

      who.textContent = b.kind === "line" ? b.name : "";
      who.hidden = b.kind !== "line";

      if (b.reveal) sound.sceneReveal();
      /* THE HELD BEAT. The box empties and the stage moves first; the line
         arrives after. A tap cuts it short — `holding` is what `next` checks —
         so a reader who wants to go on is never made to wait for it. */
      if (b.beat > 0 && !reduced()) {
        full = b.text;
        text.textContent = "";
        more.hidden = true;
        holding = setTimeout(() => {
          holding = null;
          if (!done) type(b.text);
        }, b.beat);
        return;
      }
      type(b.text);
    };

    // ---- input ------------------------------------------------------------
    /* One handler on the overlay, and the buttons are found by what they ARE
       rather than by stopping the event — the same rule the battle board
       follows (CLAUDE.md): no stopPropagation, one place that decides. */
    root.addEventListener("click", (e) => {
      if (e.target.closest(".dg-cut__skip")) return finish(true);
      next();
    });
    root.addEventListener("keydown", (e) => {
      if (e.key === "Escape") return finish(true);
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        next();
      }
    });

    root.tabIndex = -1;
    root.focus();

    /* The manifest is awaited before the first beat — it is precached and
       small — but never for long: after 600ms the scene starts without it and
       every creature is its card. Nothing waits on art. */
    Promise.race([sceneManifest(), new Promise((r) => setTimeout(() => r({}), 600))]).then((m) => {
      man = m ?? {};
      if (done) return;
      if (!captions) {
        const v = voidFor(man, o.portrait?.frame === "red" ? "red" : "blue");
        if (v) bg.style.backgroundImage = `url("${pick(v, window.innerWidth)}")`;
      }
      if (dagCanvas) {
        /* The chain fills the stage rather than a strip across its top: the
           canvas's data-height is a MINIMUM (js/dag-flow.js), so the lattice
           is drawn centred in whatever height it is given. */
        dagCanvas.dataset.height = String(Math.round(stageH() * 0.8));
        try {
          dag = mountDagFlow(dagCanvas, { maxWidth: beats[0]?.dag ?? 16 });
        } catch {
          /* No chain behind the captions. The scene still reads. */
        }
      }
      // Warm every image the scene will want, so nothing pops in mid-line.
      for (const b of beats) {
        const cut = b.species && figureOf(man, b.species.id);
        if (cut) new Image().src = pick(cut, stageH() * 0.6);
        const v = man.expressions?.[o.duelist?.id]?.[b.expression];
        if (v) new Image().src = pick(v, 480);
      }
      root.classList.add("is-in");
      next();
    });
  });
}
