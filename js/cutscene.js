/**
 * DAGLINGS — the cutscene player.
 *
 * A visual novel, which is to say: a portrait on one side, a box of text at the
 * bottom, and a tap to go on. No video, no timeline, no assets beyond the ones
 * the site already has. Everything it draws is a portrait WebP, a rendered card
 * and the DAG canvas that is already on the home page.
 *
 * ONE COMPONENT FOR BOTH KINDS OF SCENE, because they differ by less than they
 * look. The opening and the ladder-complete scenes are captions over a moving
 * background; a duelist's intro is speech over a portrait. Both are a list of
 * beats the reader advances through one at a time, so both are the same player
 * with a different beat type, rather than two players that will drift apart.
 *
 * WHAT IT NEVER DOES: rewrite a line. The text comes out of data/campaign.json,
 * which comes out of the dialogue doc, which is final copy. The typewriter
 * reveals characters; it does not choose them.
 *
 * THE STAGE DIRECTIONS ARE READ AND NEVER SHOWN. The doc writes each caption as
 * `[A column resolves; one block in it pulses, wrong] Caption: *…*`. The square
 * bracket is a note to whoever builds the scene — this file — so it is used as
 * a CUE (which background, whether a card slides in) and is not put on screen.
 *
 * ACCESSIBILITY AND THE SKIP BUTTON. Skip is always visible, not revealed on
 * hover and not hidden after the first beat: a player who has seen the opening
 * three times must be able to leave on the first frame. Escape does the same.
 * The whole scene is one `role="dialog"` with focus moved into it, and the text
 * is in an `aria-live` region so a reader hears each beat as it lands rather
 * than hearing the typewriter.
 */

import { createCard } from "./card.js";
import { mountDagFlow } from "./dag-flow.js";

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Characters per second for the typewriter. Fast enough to read past. */
const CPS = 55;

/* ======================================================================
   Beats
   ====================================================================== */

/**
 * Turn a scene from campaign.json into beats.
 *
 * A `you` line is not speech — the doc's own note calls it "the player's silent
 * prompt line" — so it becomes a CHOICE beat and is rendered as the one button
 * the player presses, not as a fourth voice in the conversation.
 */
export function beatsFromScene(lines, speakers = {}) {
  return lines.map((l) =>
    l.who === "you"
      ? { kind: "choice", text: l.text }
      : { kind: "line", who: l.who, name: speakers[l.who] ?? l.who, text: l.text }
  );
}

/** Turn a caption cutscene from campaign.json into beats. */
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
 * @param {object[]} o.beats
 * @param {object} [o.portrait]    { src, name, frame } — frame is blue|red|gold
 * @param {string} [o.background]  "dag" for the chain canvas, else the void
 * @param {Map} [o.speciesByName]  lowercase species name -> roster entry, for
 *                                 the card that slides in when one is named
 * @param {string} [o.label]       accessible name for the dialog
 * @returns {Promise<{skipped: boolean}>}
 */
export function playScene(o) {
  return new Promise((resolve) => {
    const beats = o.beats ?? [];
    if (!beats.length) return resolve({ skipped: false });

    const root = el("div", "dg-cut");
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", o.label ?? "Story scene");
    if (o.background === "dag") root.classList.add("dg-cut--dag");

    // ---- background -------------------------------------------------------
    let dagCanvas = null;
    let dag = null;
    if (o.background === "dag") {
      dagCanvas = el("canvas", "dg-cut__dag");
      dagCanvas.setAttribute("aria-hidden", "true");
      root.append(dagCanvas);
      /* Mounted after the overlay is in the document, below — the canvas has
         no size until it has been laid out, and mountDagFlow measures it. */
    }

    // ---- portrait ---------------------------------------------------------
    let portraitEl = null;
    if (o.portrait?.src) {
      const stage = el("div", `dg-cut__portrait dg-cut__portrait--${o.portrait.frame ?? "blue"}`);
      const img = el("img", "dg-cut__face");
      img.src = o.portrait.src;
      img.alt = ""; // the name is in the speaker chip; this is decoration
      img.decoding = "async";
      stage.append(img);
      root.append(stage);
      portraitEl = stage;
    }

    // ---- the card that slides in when a species is named ------------------
    const cardSlot = el("div", "dg-cut__cards");
    cardSlot.setAttribute("aria-hidden", "true");
    root.append(cardSlot);
    const shown = new Set();

    // ---- the box ----------------------------------------------------------
    const box = el("div", "dg-cut__box");
    const who = el("p", "dg-cut__who");
    const text = el("p", "dg-cut__text");
    text.setAttribute("aria-live", "polite");
    const choice = el("button", "dg-cut__choice");
    choice.type = "button";
    choice.hidden = true;
    /* Hidden until the first line has finished revealing. Left visible it
       flashes "Tap to continue" over an empty box for the frame between the
       overlay mounting and the first beat — small, but it invites a tap that
       skips the line it is inviting a tap on. */
    const more = el("span", "dg-cut__more", "Tap to continue");
    more.hidden = true;
    box.append(who, text, choice, more);
    root.append(box);

    const skip = el("button", "dg-cut__skip", "Skip");
    skip.type = "button";
    root.append(skip);

    document.body.append(root);
    document.body.classList.add("dg-cut-open");
    if (dagCanvas) {
      try {
        dag = mountDagFlow(dagCanvas);
      } catch {
        /* No chain behind the captions. The scene still reads. */
      }
    }

    // ---- running ----------------------------------------------------------
    let i = -1;
    let typing = null;     // the interval while characters are appearing
    let full = "";         // the whole line, so a tap can complete it
    let done = false;

    const finish = (skipped) => {
      if (done) return;
      done = true;
      clearInterval(typing);
      try { dag?.destroy(); } catch { /* the canvas is going away anyway */ }
      root.classList.add("is-leaving");
      const bye = () => {
        root.remove();
        document.body.classList.remove("dg-cut-open");
        resolve({ skipped });
      };
      if (reduced()) bye();
      else setTimeout(bye, 180);
    };

    /** Reveal the whole of the current line at once. */
    const complete = () => {
      clearInterval(typing);
      typing = null;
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

    /* A named species slides its card in. Matched on the roster's own names so
       a renamed creature simply stops matching rather than showing the wrong
       card, and only ONCE per scene per species — the twins say "Kindling"
       three times and three Kindlings stacking up would be a mess. */
    const maybeCard = (...sources) => {
      if (!o.speciesByName?.size) return;
      const hay = sources.filter(Boolean).join(" ").toLowerCase();
      for (const [name, sp] of o.speciesByName) {
        if (shown.has(name)) continue;
        if (!new RegExp(`\\b${name}\\b`).test(hay)) continue;
        shown.add(name);
        /* A representative individual, not a specific one: the card is here to
           show what the creature LOOKS like while it is being talked about, and
           inventing a particular roll for it would be inventing a card. The
           band's floor, split evenly, is the least made-up thing available. */
        const lv = sp.band?.min ?? 1;
        const card = createCard(sp, { level: lv, atk: lv, def: lv }, {
          finish: "plain",
          number: (o.speciesOrder?.indexOf(sp.id) ?? -1) + 1,
          sizes: "160px",
          showcase: false,
        });
        const wrap = el("div", "dg-cut__card");
        wrap.append(card);
        cardSlot.append(wrap);
        // Only ever one on screen; the previous one leaves as this one lands.
        while (cardSlot.children.length > 1) cardSlot.firstChild.remove();
        requestAnimationFrame(() => wrap.classList.add("is-in"));
        return;
      }
    };

    const next = () => {
      // A line still typing completes rather than advancing. One tap, one job.
      if (typing) return complete();
      i += 1;
      if (i >= beats.length) return finish(false);
      const b = beats[i];

      choice.hidden = b.kind !== "choice";
      root.classList.toggle("is-choice", b.kind === "choice");
      root.classList.toggle("is-caption", b.kind === "caption");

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
      if (portraitEl) portraitEl.classList.toggle("is-speaking", b.kind === "line");
      maybeCard(b.text, b.stage);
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
    requestAnimationFrame(() => {
      root.classList.add("is-in");
      next();
    });
  });
}
