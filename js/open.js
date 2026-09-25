/**
 * DAGLINGS — the pack opening sequence.
 *
 * Four stages behind one overlay:
 *
 *   TEAR    three rips along the printed tear guide, with the pack shaking
 *           between them. The pauses are the point — see BEATS.
 *   GLOW    a hold while teal light blooms from the opening. IDENTICAL for
 *           every pack — see runGlow().
 *   REVEAL  the deck rises, the pack drops, and each card is turned FACE UP
 *           one click at a time, then flies to a grid.
 *   SUMMARY what came out, and what to do with it.
 *
 * WHAT IS REAL HERE. The cards are rolled by js/roll.js at the documented
 * rates and minted into the connected wallet's holdings before the first card
 * is shown. Opening consumes a sealed pack from the ledger. If the mint fails
 * nothing is shown and the pack is put back — the sequence never plays over a
 * result that did not happen, because then My Deck would disagree with it.
 *
 * The tear works on ONE pack for the first two beats, with a ragged dark
 * opening drawn over the tear line; the strip only becomes a separate layer at
 * the final rip, when it has to fly away. Splitting the pack in two from the
 * start means keeping two copies in sync through every shake for no visible
 * gain.
 *
 * ==========================================================================
 * THE REVEAL IS DELIBERATELY HONEST, AND THAT IS A CONSTRAINT ON THIS FILE
 * ==========================================================================
 *
 * This sequence used to telegraph rarity three separate ways, and every one of
 * them is a pattern the research literature names. See
 * docs/RESEARCH_TCG_RETENTION.md §2 and rec 8.
 *
 *   IT HAD NO FLIP AT ALL. `seatNext()` built the card face-up, so the finish
 *   was simply on screen from the moment it was dealt off the deck and the
 *   "reveal" was a card that had already been revealed moving sideways.
 *
 *   THE GLOW BEAT NAMED THE BEST CARD IN THE PACK BEFORE ANY CARD WAS SEEN.
 *   It flashed `is-${best}` and played `sound.bloom(best)` — a colour-coded
 *   pre-reveal spike, which is precisely the stimulus Larche, Chini, Lee, Dixon
 *   & Fernandes (Journal of Gambling Studies, 2021) used when they measured
 *   rarer items as more arousing and more urge-inducing, with longer
 *   post-reinforcement pauses mirroring slot-machine big wins.
 *
 *   THE ANTICIPATION ONLY HAPPENED FOR RARE CARDS. A hold of 520ms for a holo
 *   and 900ms for a red or better, and nothing whatsoever for a blue — so the
 *   pause itself said what was coming.
 *
 * So the rules this file now keeps, and they are not stylistic:
 *
 *   1. ONE ANTICIPATION, IDENTICAL FOR EVERY CARD. `ANTICIPATION_MS`, one
 *      class, no branch on finish. A blue and a gold are indistinguishable
 *      until the card turns over.
 *   2. THE FINISH IS VISIBLE ONLY ON THE FLIP. The card is seated face-down and
 *      `dc-card--flipped` comes off at the flip and not before.
 *   3. NOTHING BEFORE THE FLIP READS THE PACK'S CONTENTS. No colour, no sound,
 *      no duration, no ember count. `this.best` does not exist any more, which
 *      is the cheapest way to keep that true: there is nothing to read.
 *   4. SOUND AND HAPTICS ESCALATE **AFTER** THE FLIP, and so may the hold. Once
 *      the card is face-up the finish is information the player already has, so
 *      responding to it is a reaction rather than a tell. That is the line the
 *      research draws and it is the whole difference.
 *   5. THERE IS A WAY OUT. "Reveal all" turns the rest over at once, and it is
 *      uniform too — no per-card anticipation, so it cannot become a tell.
 *   6. NO "OPEN ANOTHER" ON THIS SCREEN. The summary offers what to do with the
 *      cards; buying and opening another pack is a decision that belongs on the
 *      shop, away from the moment a rare card is still on the table. A 2026
 *      sequential study of 490 livestreamed openings (PMC) found 93.1% happened
 *      inside multi-opening streaks, and that the streaks formed in response to
 *      monetisation cues rather than to rarity — an "Open another" button under
 *      a fresh pull is exactly such a cue.
 *
 * If a future change wants to make any beat of the reveal depend on what is in
 * the pack, that is the thing to not do.
 */

import { createPack, TEAR_Y } from "./pack.js";
import { createCard, enableShowcase, squareThumbUrl } from "./card.js";
import { openPack, PACK_SIZE } from "./roll.js";
import * as sound from "./sound.js";

/* The three rips: how far across, how long the pack shakes, and — the part
   that matters — how long everything is completely still afterwards. The
   suspense lives in the stillness, so these hold values are generous and
   should not be trimmed to make the sequence "snappier". */
const BEATS = [
  // `to` is where the TEAR-FRONT reaches. z/y/lift are how far the freed part
  // of the strip has peeled back by then: it rotates up in-plane, swings away
  // out-of-plane, and rises. Each beat peels harder than the last, because
  // the longer the free flap gets the further it falls back.
  /* `z` is POSITIVE. CSS rotate() is clockwise on screen, and the free part
     of the strip lies to the LEFT of the hinge, so a positive angle is what
     lifts the torn corner. Negative dropped that corner and raised the still
     -sealed end instead, which reads as the pack tearing from the wrong side.
     `y` stays negative: that swings the flap back, away from the pack face.

     THERE IS NO LIFT TRANSLATION any more. Translating the peel was what made
     the strip look like separate pieces: it moved the flap off its own hinge,
     so the seam with the sealed part opened by exactly the lift distance. All
     the separation now comes from rotation about a hinge the two halves
     share, which is the only way the join can stay closed. */
  /* `y` is the CUMULATIVE swing at the free end, and it has a ceiling. The
     segments rotate about vertical axes, so the strip foreshortens by
     cos(angle): past about 65 degrees the free end compresses into a sliver,
     and past 90 it turns its back and disappears. These stop well short. */
  { to: 0.35, shake: 350, hold: 620, z: 16, y: -24 },
  { to: 0.75, shake: 420, hold: 700, z: 30, y: -44 },
  { to: 1.0, shake: 300, hold: 0, z: 44, y: -64 },
];

/* The curl is faked with hinged segments, because a clipped copy is flat and
   cannot bend. Each segment is NESTED inside the one before it, so their
   rotations add: the piece at the tear-front has barely started to turn, the
   free end has folded furthest, and the joins between them are hinges rather
   than cuts. Three is enough to read as a curve and cheap enough to keep. */
const SEGMENTS = 3;
/** Share of the total peel angle taken by each segment, hinge outward. */
const SEG_SHARE = [0.22, 0.33, 0.45];

const GLOW_MS = 600;
const RARE = new Set(["holo", "red", "gold", "purple"]);

/* ------------------------------------------------------- the reveal's clock --
   THE FIRST TWO ARE THE SAME FOR EVERY CARD AND MUST STAY THAT WAY. They are
   what a player sees and hears before they know what they have, so a branch on
   `finish` anywhere between the click and the flip landing is the bug this whole
   section exists to prevent. */

/** The identical wind-up. One number, no per-finish variant. */
const ANTICIPATION_MS = 420;

/** The turn itself. Matches `.dc-card--flippable`'s transition in card.css. */
const FLIP_MS = 600;

/* AFTER THE FLIP THE FINISH IS ALREADY ON SCREEN, so these may differ — and
   this is the one place in the reveal where differing is correct. A player
   looking at a gold has been told it is a gold; holding on it a beat longer is
   the sequence reacting to something they can already see, not hinting at
   something they cannot. The research draws the line in exactly this place:
   "Haptics and sound escalate only *after* the reveal." */
const SETTLE_MS = { plain: 260, holo: 620, red: 900, gold: 1100, purple: 1300 };

/**
 * Haptics, escalating, and only ever after the card is face-up.
 *
 * `navigator.vibrate` patterns in ms — one buzz for a blue, a double for a holo,
 * and progressively longer bursts above that. Unsupported on iOS Safari and on
 * every desktop, where it is simply absent; there is no fallback because there
 * is nothing to fall back to and nothing depends on it.
 */
const HAPTICS = {
  plain: [12],
  holo: [18, 40, 18],
  red: [26, 50, 26, 50, 26],
  gold: [30, 50, 30, 50, 40, 60, 60],
  purple: [34, 50, 34, 50, 44, 60, 80],
};

/** Between cards when "Reveal all" is turning the rest over. */
const REVEAL_ALL_STAGGER = 140;
/* FOUR, not five. At five across the grid dealt cards at ~105px, and a card
   under 150px drops its flavor text while one under 90px drops its type pill
   and stats (the compact tiers at the end of card.css) — so a pack opened to
   ten bald art rectangles. Four across lands them at ~187px on a desktop.
   css/open.css reads this through --g-cols rather than hardcoding it.

   THREE ON A PHONE, because four cannot be made to work there: 94vw of a
   390px screen is 367px, which four columns divide into 81px cards — below
   the 90px floor, so they would lose the type pill and stats that this whole
   change is about. Three divide it into 113px, which keeps them. */
const COLS_WIDE = 4;
const COLS_NARROW = 3;
const narrowGrid = matchMedia("(max-width: 700px)");
const gridCols = () => (narrowGrid.matches ? COLS_NARROW : COLS_WIDE);

const reduced = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/* No nextFrame() helper here on purpose. Awaiting requestAnimationFrame to
   step a sequence along means the sequence stops dead whenever frames stop —
   a backgrounded tab, or a headless render — and leaves the player looking at
   a half-torn pack. Where a style change has to be committed before the next
   one, `void el.offsetWidth` does it synchronously instead. */

function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}

/**
 * A buzz, escalating with the finish — only ever called after a card is face-up.
 *
 * GATED ON THE SOUND TOGGLE, deliberately, rather than getting a switch of its
 * own. The overlay already carries one control for "do not give me feedback" and
 * a player who has pressed it does not want to be buzzed either; two toggles for
 * one intention is worse than one that covers both. If haptics ever need to be
 * separable from audio, that is a real preference and wants a real setting, not
 * a second guess here.
 *
 * Absent on iOS Safari and on every desktop. There is no fallback because there
 * is nothing to fall back to, and nothing in the sequence depends on it firing.
 */
function haptic(finish) {
  if (!sound.isEnabled()) return;
  const pattern = HAPTICS[finish];
  if (!pattern) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* Some engines throw rather than returning false when vibration is
       disallowed by a permissions policy. Nothing here is worth a broken
       reveal. */
  }
}

/**
 * Pointer tilt on a .tilt-scene, for the cards that have landed in the grid.
 *
 * NOTE: this is the fourth copy of this eight-line handler — roster.js,
 * home.js and deck.js each carry their own. They should be folded into one
 * shared export; it was not done here because it would mean touching three
 * working pages in the middle of building a fifth.
 */
function addTilt(scene, max = 8) {
  if (reduced()) return;
  const target = scene.querySelector("[data-tilt]") ?? scene.firstElementChild;
  if (!target) return;
  let raf = 0;
  let rx = 0;
  let ry = 0;
  const apply = () => {
    raf = 0;
    target.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
    target.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
  };
  const queue = () => {
    if (!raf) raf = requestAnimationFrame(apply);
  };
  scene.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const r = scene.getBoundingClientRect();
    ry = ((e.clientX - r.left) / r.width - 0.5) * max * 2;
    rx = -((e.clientY - r.top) / r.height - 0.5) * max * 2;
    queue();
  });
  scene.addEventListener("pointerleave", () => {
    rx = 0;
    ry = 0;
    queue();
  });
}

/* ---------------------------------------------------------------- the tear */

/**
 * The ragged boundary between the strip and the pack, as points in percent.
 *
 * Torn film does not part on a straight line, so the boundary wanders either
 * side of the guide. The jitter is deterministic per pack so the tear does not
 * reshuffle between beats — the second rip has to continue the first one's
 * edge, not draw a new one.
 */
function tearPoints(progress, seed = 7) {
  const pts = [];
  const steps = 48;
  let s = seed >>> 0;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * 100;
    const torn = x <= progress * 100;
    // Untorn film sits exactly on the guide; torn film wanders.
    const j = torn ? (rnd() - 0.5) * 2.4 : (rnd() - 0.5) * 0.12;
    pts.push([x, TEAR_Y + j]);
  }
  return pts;
}

const fmt = (pts) =>
  pts.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(", ");

/* The pack, below the tear line: everything that never comes away. */
const belowPolygon = (pts) => `polygon(${fmt(pts)}, 100% 100%, 0% 100%)`;

/**
 * The tear line's height at an arbitrary x, interpolated between samples.
 *
 * THIS IS WHAT KEEPS THE SEAM SHUT. The line is sampled at 48 points, roughly
 * every 2% of the width, and segment boundaries almost never land on one.
 * Clipping each piece to the nearest sample leaves a sliver of unpainted pack
 * up to 2% wide at every join — which is exactly what made the strip read as
 * separate pieces. Every boundary is now cut at an interpolated point ON the
 * same polyline, so adjacent pieces share an identical edge: zero gap, zero
 * overlap, whatever the angles do.
 */
function yAt(pts, x) {
  for (let i = 1; i < pts.length; i++) {
    if (pts[i][0] >= x) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const t = (x - x0) / (x1 - x0 || 1);
      return y0 + (y1 - y0) * t;
    }
  }
  return pts[pts.length - 1][1];
}

/* One segment of the strip: above the tear line, between two x boundaries. */
const segPolygon = (pts, lo, hi) => {
  const l = lo * 100;
  const h = hi * 100;
  if (h - l < 0.01) return "polygon(0% 0%, 0% 0%, 0% 0%)";
  const chain = [
    [l, yAt(pts, l)],
    ...pts.filter(([x]) => x > l && x < h),
    [h, yAt(pts, h)],
  ];
  return `polygon(${l.toFixed(2)}% 0%, ${h.toFixed(2)}% 0%, ${fmt([...chain].reverse())})`;
};

/* The part of the strip still stuck down, from the tear-front to the right
   edge. It never moves — it is the reference the curl is measured against. */
const sealedPolygon = (pts, f) => {
  const fx = f * 100;
  if (fx > 99.99) return "polygon(0% 0%, 0% 0%, 0% 0%)";
  const chain = [[fx, yAt(pts, fx)], ...pts.filter(([x]) => x > fx)];
  return `polygon(${fx.toFixed(2)}% 0%, 100% 0%, ${fmt([...chain].reverse())})`;
};

/* ------------------------------------------------------------------ stage */

export class PackOpening {
  /**
   * @param {object} opts
   * @param {HTMLElement} opts.mount   where the overlay goes
   * @param {Array} opts.species       the roster
   * @param {object} opts.front        { art, name } for the pack face
   * @param {() => boolean} opts.take  consume one sealed pack; false to abort
   * @param {(cards) => {ok: boolean, cards?: Array, error?: string}} opts.mint
   * @param {string} [opts.force]      dev: force the best card's finish
   * @param {() => void} [opts.onDone]
   */
  constructor(opts) {
    this.o = opts;
    this.cards = [];
    this.index = 0;
    this.slots = [];
  }

  async start() {
    const { mount, species, front, take, mint, force, onDone } = this.o;

    const overlay = el("div", "opening");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Opening a booster pack");
    this.overlay = overlay;

    const stage = el("div", "opening__stage");
    overlay.append(stage);
    this.stage = stage;


    // Audio toggle. Lives on the overlay because this is the only place the
    // site makes noise.
    const mute = el("button", "opening__mute");
    mute.type = "button";
    const paint = () => {
      const on = sound.isEnabled();
      mute.textContent = on ? "Sound on" : "Sound off";
      mute.setAttribute("aria-pressed", String(on));
    };
    mute.addEventListener("click", (e) => {
      e.stopPropagation();
      sound.setEnabled(!sound.isEnabled());
      paint();
    });
    paint();
    overlay.append(mute);

    mount.append(overlay);
    this.onDone = onDone;
    document.addEventListener("keydown", this.onKey);

    /* NOTHING PLAYS ON ARRIVAL. The pack sits sealed until it is asked to
       open. The tear is the payoff of this screen, and starting it while the
       player is still arriving spends it on an empty room — they land already
       halfway through the one moment they came for. */
    if (!(await this.runSealed(front))) return;

    /* CONSUMED AT THE TAP, NOT ON ARRIVAL. The original order took and minted
       in start(), which was right when start() *was* the opening — but a pack
       that can now be looked at and walked away from must not be spent by
       looking at it. Take still precedes mint, and both still precede any
       card being drawn, which is the property that ordering was protecting:
       rolling a pack we cannot pay for would show cards the player does not
       own. */
    if (!take()) {
      this.close();
      this.fail(mount, "No sealed packs.");
      return;
    }

    const rolled = openPack(species, force ? { force } : {});
    const result = mint(rolled);
    if (!result.ok) {
      this.close();
      this.fail(mount, result.error ?? "Could not mint the pack.");
      return;
    }
    this.cards = result.cards;
    /* NO `this.best` HERE, AND THAT ABSENCE IS THE MECHANISM. It used to be
       computed on this line and read by runGlow() to colour the bloom and pick
       the swell, which told the player the best card in the pack before they had
       seen a single one. The cheapest way to keep a pre-reveal beat honest is to
       give it nothing to be dishonest with, so the value simply does not exist
       until the cards are all face-up and finish() tallies them. */

    await this.runTear(front);
    await this.runGlow();
    this.runReveal();
  }

  /* ---- stage 1: sealed --------------------------------------------------
     The pack, centred and closed, with an idle and a prompt.

     THE IDLE IS THE SAME TRADE js/tilt.js MAKES FOR A CARD: the pack's own
     pointer tilt where there is a pointer, a slow float where there is not,
     because a touch device fires no hover and the tilt would never play. Both
     are idle motion — something resting, not something playing out. Neither
     runs under prefers-reduced-motion, which leaves the pack simply present.

     Resolves TRUE when the player asks to open it and FALSE when they leave,
     which is why Done is built here rather than only on the summary bar: this
     is a state a player can sit in, so it needs its own way out. Leaving from
     here costs nothing — nothing has been taken or minted yet. */
  runSealed(front) {
    const coarse = matchMedia("(pointer: coarse)").matches;
    const still = reduced();

    const holder = el("button", "opening__unopened");
    holder.type = "button";
    holder.setAttribute("aria-label", "Open this pack");
    holder.append(createPack({ ...front, tilt: !coarse && !still }));
    if (coarse && !still) holder.classList.add("is-floating");

    const prompt = el(
      "p",
      "opening__hint opening__prompt",
      // The site already says "Click to reveal" on the next beat, so the verb
      // follows the device rather than being one word on both.
      coarse ? "Tap to open" : "Click to open"
    );

    const leave = el("button", "opening__done opening__leave", "Done");
    leave.type = "button";

    this.stage.append(holder, prompt, leave);
    this.stage.classList.add("is-unopened");

    return new Promise((resolve) => {
      let settled = false;
      const go = (opening) => {
        if (settled) return;
        settled = true;
        this.stage.removeEventListener("click", onStage);
        this.stage.classList.remove("is-unopened");
        holder.remove();
        prompt.remove();
        leave.remove();
        if (!opening) this.close();
        resolve(opening);
      };

      /* The whole stage opens it, not just the pack — the pack is a small
         target on a phone and there is nothing else on this screen to hit.
         The two buttons that mean something else are excluded by name rather
         than by stopPropagation, so neither has to know this listener is here. */
      const onStage = (e) => {
        if (e.target.closest(".opening__done, .opening__mute")) return;
        go(true);
      };
      this.stage.addEventListener("click", onStage);
      leave.addEventListener("click", () => go(false));

      /* Escape closes from here too, and it goes through close(), which knows
         nothing about this promise — so hand it the way to settle one. Without
         it the awaited start() would sit pending forever on a torn-down
         overlay: harmless, but a leak that outlives the screen. */
      this.abortSealed = () => {
        if (settled) return;
        settled = true;
        this.stage.removeEventListener("click", onStage);
        resolve(false);
      };
    });
  }

  onKey = (e) => {
    if (e.key !== "Escape") return;
    // A showcased card is a modal on top of this one. card.js stops the event
    // reaching here while one is open; this is the second line of defence, so
    // the behaviour does not depend on which listener was registered first.
    if (document.querySelector(".dc-showcase")) return;
    this.close();
  };

  fail(mount, message) {
    const note = el("div", "opening opening--failed");
    note.append(el("p", "opening__error", message));
    mount.append(note);
    setTimeout(() => note.remove(), 2600);
  }

  /* ---- stage 2: the tear ------------------------------------------------ */

  async runTear(front) {
    const holder = el("div", "opening__pack");
    // The dark inside of the pouch, seen through the gap the peel leaves.
    holder.append(el("div", "opening__interior"));

    /* Copies of the wrapper, clipped into complementary pieces that tile the
       whole pack with no gaps: everything below the tear, the strip still
       stuck down, and the curling strip in SEGMENTS.

       The segments nest — segment 0 hinges on the tear-front, segment 1 hinges
       inside it, and so on — so their rotations compose into a curve instead
       of one rigid flap snapped off at an angle. */
    const base = createPack({ ...front, tilt: false });
    const sealed = createPack({ ...front, tilt: false });
    base.classList.add("opening__base");
    sealed.classList.add("opening__sealed");

    // The flap wraps the whole curl: it carries the struggle, so the tug can
    // oscillate around the same hinge without disturbing the peel angles.
    const flap = el("div", "opening__flap");
    const segs = [];
    let host = flap;
    for (let i = 0; i < SEGMENTS; i++) {
      const seg = el("div", "opening__seg");
      const copy = createPack({ ...front, tilt: false });
      copy.classList.add("opening__segpack");
      seg.append(copy);
      host.append(seg);
      segs.push({ seg, copy });
      host = seg; // the next segment lives inside this one
    }

    holder.append(base, sealed, flap);
    // Kept because the reveal slides the deck in BEHIND it — the pack front is
    // what hides the bottom of the stack while it is still inside.
    this.base = base;

    // One source for the tear line's height: every hinge sits on it and the
    // glow blooms from it.
    holder.style.setProperty("--tear", `${TEAR_Y}%`);
    this.stage.append(holder);
    this.holder = holder;
    this.flap = flap;

    /** Move the tear-front to `f`, and curl the freed part back by `a`. */
    const advance = (f, a) => {
      const pts = tearPoints(f);
      base.style.clipPath = belowPolygon(pts);
      sealed.style.clipPath = sealedPolygon(pts, f);
      // The flap and segment 0 share the tear-front as their origin, so the
      // strip pivots exactly where the foil is still joined.
      flap.style.setProperty("--front", `${(f * 100).toFixed(2)}%`);

      for (let i = 0; i < SEGMENTS; i++) {
        // Segment 0 is nearest the tear-front; the last one is the free end.
        const hi = (f * (SEGMENTS - i)) / SEGMENTS;
        const lo = (f * (SEGMENTS - i - 1)) / SEGMENTS;
        segs[i].copy.style.clipPath = segPolygon(pts, lo, hi);
        segs[i].seg.style.setProperty("--hinge", `${(hi * 100).toFixed(2)}%`);
        if (a) {
          segs[i].seg.style.setProperty("--sz", `${(a.z * SEG_SHARE[i]).toFixed(2)}deg`);
          segs[i].seg.style.setProperty("--sy", `${(a.y * SEG_SHARE[i]).toFixed(2)}deg`);
        }
      }
    };

    advance(0, { z: 0, y: 0 });

    // Give the wrapper a moment to decode, or the first rip plays over a
    // blank box.
    await wait(reduced() ? 60 : 300);

    if (reduced()) {
      advance(1, { z: 0, y: 0 });
      await wait(240);
      flap.style.transition = "opacity 240ms ease-out";
      requestAnimationFrame(() => (flap.style.opacity = "0"));
      await wait(260);
      flap.remove();
      sealed.remove();
      return;
    }

    for (let i = 0; i < BEATS.length; i++) {
      const beat = BEATS[i];

      // The sound runs with the tear, so it fires as the front starts moving.
      sound.rip(i / (BEATS.length - 1));
      advance(beat.to, beat);

      holder.style.setProperty("--shake-ms", `${beat.shake}ms`);
      holder.classList.add("is-shaking");
      await wait(beat.shake);
      holder.classList.remove("is-shaking");
      // Force a reflow so the class can be re-added for the next beat.
      void holder.offsetWidth;

      if (i < BEATS.length - 1) {
        // Complete stillness. This is the suspense.
        await wait(beat.hold);
      }
    }

    /* The front has reached the right edge, so the strip is holding on by its
       last point of attachment and nothing else. Let it hang there for a beat
       — the release has to be SEEN as a release, and a strip that starts
       tumbling the instant the tear completes reads as a cut, not a letting
       go. Then it drops off the corner and tumbles away. */
    sealed.remove();
    await wait(220);
    flap.classList.add("is-loose");
    await wait(180);
    flap.classList.add("is-gone");
    setTimeout(() => sound.thump(), 380);
    await wait(860);
    flap.remove();
  }

  /* ---- stage 3: the glow ------------------------------------------------ */

  async runGlow() {
    const glow = el("div", "opening__glow");
    glow.style.setProperty("--tear-y", `${TEAR_Y}%`);
    this.holder.append(glow);

    if (!reduced()) {
      /* ONE SWELL, THE SAME EVERY TIME. `bloom()` with no argument is its
         "plain" two-note figure, and that is now the only thing this beat ever
         plays. It used to be `bloom(this.best)`, a five-rung ladder up to a
         five-note purple chord — so a player learned to hear what was in the
         pack before the first card turned over. */
      sound.bloom();
      // Embers: the same block language as the page field, drifting up out of
      // the pack rather than the void. A FIXED COUNT — fourteen, whatever is
      // inside. Scaling it with the pull would be the same tell in a different
      // medium.
      for (let i = 0; i < 14; i++) {
        const b = el("i", "opening__ember");
        b.style.setProperty("--x", `${20 + Math.random() * 60}%`);
        b.style.setProperty("--s", `${3 + Math.random() * 5}px`);
        b.style.setProperty("--dx", `${(Math.random() - 0.5) * 60}px`);
        b.style.setProperty("--dur", `${900 + Math.random() * 700}ms`);
        b.style.setProperty("--delay", `${Math.random() * 420}ms`);
        glow.append(b);
      }
      /* THE COLOUR FLASH IS GONE, AND IT IS NOT COMING BACK.
         This used to add `is-holo` / `is-red` / `is-gold` / `is-purple` to the
         glow, mid-bloom, read off the best card in the pack. The reasoning at
         the time was honesty — the bloom "told the truth" about what was inside,
         so a player could learn to trust it — and that reasoning is exactly
         backwards. A pre-reveal signal a player learns to trust is a pre-reveal
         signal that works: it is the colour-coded rarity tell Larche et al.
         (2021) used to produce measurably higher arousal and urge to continue,
         and rec 8 names it as the single most-cited manipulative pattern in
         pack design.

         What is left is one teal bloom, identical for every pack. The truth
         about what is inside is told by the cards, when they turn over.

         The `.opening__glow.is-*` filter rules went out of css/open.css with
         this: they were only ever applied from here, so leaving them would have
         left four rules nothing could reach and a reader wondering which code
         path still used them. */
    }

    await wait(reduced() ? 200 : GLOW_MS);
  }

  /* ---- stage 4: the reveal ---------------------------------------------- */

  async runReveal() {
    const deck = el("div", "opening__deck");
    const stack = el("div", "opening__stack");
    for (let i = 0; i < 4; i++) stack.append(el("i", "opening__slab"));
    deck.append(stack);

    const seat = el("div", "opening__seat");
    deck.append(seat);
    this.seat = seat;

    const count = el("p", "opening__count");
    deck.append(count);
    this.count = count;

    const grid = el("div", "opening__grid");
    this.grid = grid;
    this.stage.append(grid);
    this.deck = deck;

    /* The grid's shape, published to CSS — open.css sizes the slots, the grid
       box and the summary bar off --g-cols/--g-rows, so the column count has
       one definition instead of being re-typed into three calcs. Has to run
       after this.grid exists, because it also places any slots already in it. */
    this.relayoutGrid();
    narrowGrid.addEventListener("change", this.relayoutGrid);

    /* Seat the first card BEFORE the deck moves. Two reasons, and the first
       is not cosmetic: the seat is what gives the deck its height, so an
       empty one emerges as a sliver and the rise distance measures to almost
       nothing. It also gives the card's art the whole emergence to decode
       instead of appearing blank at the top of the reveal. */
    this.seatNext();

    if (reduced()) {
      this.stage.append(deck);
      this.holder.style.transition = "opacity 300ms linear";
      requestAnimationFrame(() => (this.holder.style.opacity = "0"));
      await wait(320);
      this.holder.remove();
    } else {
      await this.emerge(deck);
    }

    this.stage.classList.add("is-revealing");
    const hint = el("p", "opening__hint", "Click to reveal");
    this.stage.append(hint);
    this.hint = hint;
    this.stage.addEventListener("click", this.onAdvance);

    /* REVEAL ALL — rec 8's "skip/reveal all", and it is on screen from the
       first card rather than appearing once somebody has sat through nine.

       It is a plain control in the corner, not a temptation and not a dare. The
       sequence is worth watching and most people will; the point is that nobody
       is held in it, and that a player opening their tenth pack of the evening
       is not made to earn the contents one click at a time. */
    const all = el("button", "opening__all", "Reveal all");
    all.type = "button";
    // No stopPropagation: onAdvance excludes this button by name instead. See
    // the note there.
    all.addEventListener("click", () => this.revealAll());
    this.stage.append(all);
    this.allBtn = all;
  }

  /**
   * Turn every remaining card face-up at once.
   *
   * UNIFORM, LIKE THE SINGLE-CARD PATH, AND FOR THE SAME REASON. No per-card
   * anticipation — not a shorter one, none — so there is no per-card beat left
   * that could vary with a finish. Each card is turned, waits out the flip, and
   * lands, on a fixed stagger.
   *
   * THE STINGERS DO NOT ALL PLAY. Ten overlapping reveal samples is noise, and
   * playing them in sequence would rebuild the ladder card by card. So the flips
   * are silent apart from the landing ticks, and the best finish in the pack
   * plays ONCE at the end — by which time every card is already face-up, so it
   * is a summary of what happened rather than a forecast of it. That is the same
   * test every other sound in this file has to pass; this one passes it because
   * of when it fires, not because of what it is.
   */
  async revealAll() {
    if (this.index >= this.cards.length) return;

    /* The button always disappears on the first press, whether or not the run
       can start yet — a control that looks unpressed after a press is a control
       people press again. */
    this.allBtn?.remove();
    this.allBtn = null;
    if (this.hint) this.hint.remove(), (this.hint = null);

    /* MID-FLIGHT IS THE NORMAL CASE, NOT AN EDGE CASE. A card takes about two
       seconds from click to landing, and "Reveal all" is most likely to be
       pressed during one — that is the moment somebody decides they have seen
       enough. Bailing out on `busy` (which is what this did first) meant the
       press did nothing at all perhaps half the time it was made, silently.

       So it QUEUES. flyCurrent() checks this flag when it finishes and runs the
       rest itself, which also keeps the two paths from ever overlapping — the
       alternative, polling until `busy` clears, has two reveals live at once for
       however long the poll's granularity is. */
    if (this.busy) {
      this.wantAll = true;
      return;
    }

    this.busy = true;

    const remaining = this.cards.slice(this.index);

    while (this.index < this.cards.length) {
      const card = this.cards[this.index];
      const node = this.current;
      if (!node) break;
      /* `react: false` — the per-card sound and buzz are suppressed here, not
         the turn. */
      this.turnUp(node, card.finish, false);
      if (!reduced()) await wait(FLIP_MS);
      await this.land(node);
      this.index += 1;
      this.seatNext(false);
      if (!reduced()) await wait(REVEAL_ALL_STAGGER);
    }

    /* One sound for the pack, after every card is face-up. */
    const best = remaining.reduce(
      (b, c) => (rank(c.finish) > rank(b) ? c.finish : b),
      "plain"
    );
    sound.shine(best);
    haptic(best);

    this.busy = false;
    this.finish();
  }

  /**
   * THE KEY SHOT: the stack comes OUT of the pack, not out from behind it.
   *
   * The deck is put inside the holder and ordered BEFORE the pack front, so
   * the front — which is clipped to everything below the tear line — occludes
   * whatever part of the stack is still inside. No mask is needed: the pack
   * itself is the mask, and because it is the same clipped element the tear
   * produced, the cards emerge through the actual ragged opening.
   *
   * The pack also sinks as the deck rises. Half the travel each keeps the
   * whole move on screen, and it reads as the stack being drawn out rather
   * than as the pack being left behind.
   */
  async emerge(deck) {
    /* NOTHING HERE WAITS ON requestAnimationFrame.
       An earlier version stepped through the setup with four awaited rAFs,
       which hangs the whole sequence if frames are not being produced — a
       backgrounded tab would sit on a half-torn pack forever. Reading a
       layout property forces the style and layout the setup actually needs,
       synchronously, and getBoundingClientRect already does it. */
    deck.classList.add("opening__deck--emerging");
    deck.style.transition = "none"; // stage the setup without animating it
    this.holder.insertBefore(deck, this.base);

    const hr = this.holder.getBoundingClientRect();

    /* THE STACK HAS TO FIT THROUGH THE MOUTH.
       At display size the deck is about 90% of the pack's width (27vh against
       30vh), which is wider than the pack's own body at the neck — so its
       edges showed outside the silhouette and the illusion died. Scaled to
       MOUTH of the pack's width it sits well inside: the body never narrows
       past about 85% of the box, so a 62% deck keeps ~11% of clearance on
       each side and cannot peek, at any viewport.
       It grows back to full size during the glide, which reads as coming
       toward the camera and covers the change. */
    const MOUTH = 0.62;
    const natural = deck.getBoundingClientRect();
    const scale = Math.min(1, (hr.width * MOUTH) / natural.width);
    deck.style.setProperty("--emerge-scale", scale.toFixed(4));

    // Measured at the scale it will actually travel at, not guessed.
    const dr = deck.getBoundingClientRect();
    const tearY = hr.top + hr.height * (TEAR_Y / 100);
    const startRise = Math.round(tearY + 6 - dr.top); // fully inside
    const endRise = Math.round(tearY - 8 - dr.bottom); // bottom just clear
    deck.style.setProperty("--rise", `${startRise}px`);

    // Commit the start state before the transition comes back, or both writes
    // are coalesced into one style update and nothing animates.
    void deck.offsetWidth;
    deck.style.transition = ""; // hand it back to the stylesheet
    void deck.offsetWidth;

    deck.style.setProperty("--rise", `${endRise}px`);
    this.holder.classList.add("is-emptying");
    await wait(720);

    /* Out and clear. Hand the deck to the stage with a FLIP so the reparent
       is invisible — at this instant nothing of it is clipped, which is the
       one moment the swap can happen without a jump. The FLIP carries the
       scale too, so growing to display size IS the glide. */
    const from = deck.getBoundingClientRect();
    deck.classList.remove("opening__deck--emerging");
    deck.style.removeProperty("--rise");
    deck.style.removeProperty("--emerge-scale");
    this.stage.append(deck);
    const to = deck.getBoundingClientRect();
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    deck.style.transition = "none";
    deck.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;
    void deck.offsetWidth; // same reason as above, same fix
    deck.style.transition = "transform 560ms cubic-bezier(.2, .8, .25, 1)";
    deck.style.transform = "translate(0, 0) scale(1)";

    // And the pack is swept away, crinkling.
    this.holder.classList.add("is-swept");
    sound.crinkle();

    await wait(600);
    deck.style.transition = "";
    deck.style.transform = "";
    this.holder.remove();
  }

  onAdvance = (e) => {
    // Landed cards own their own clicks — they are live components down
    // there, and a click meant for a showcase must not also deal the next
    // card off the deck.
    if (e.target.closest?.(".opening__grid")) return;
    /* And so does Reveal all. EXCLUDED BY NAME rather than by a
       stopPropagation() in the button's own handler, which is the pattern
       runSealed() already uses for Done and the mute toggle: a stopPropagation
       inside a subtree that has a delegated listener on it is how the battle
       tab's play sheet stayed dead for its whole life (CLAUDE.md). The button
       does not have to know this listener exists; this listener knows what the
       button is.

       It is belt and braces either way — revealAll() sets `busy` synchronously,
       so the bubbled click would hit the guard below regardless — but "it
       happens to be fine because of an ordering" is not a thing to leave
       load-bearing. */
    if (e.target.closest?.(".opening__all")) return;
    if (this.busy || this.index >= this.cards.length) return;
    this.flyCurrent();
  };

  /**
   * Put the next card on the seat, face-down.
   *
   * @param {boolean} [finishWhenDone]  call finish() when the deck is empty.
   *   False from revealAll(), which finishes once itself after its closing
   *   sound — otherwise the summary bar appears mid-run and then again at the
   *   end.
   */
  seatNext(finishWhenDone = true) {
    if (this.index >= this.cards.length) {
      return finishWhenDone ? this.finish() : undefined;
    }
    const card = this.cards[this.index];
    const species = this.o.species.find((s) => s.id === card.speciesId);
    // No `eager`: that loads the full-resolution portrait, and twenty of those
    // in a row stalls decoding badly enough that cards land with empty art
    // windows. The seat is ~260px and the grid slots are under 100px, so the
    // thumbnail srcset is more than enough.
    const node = createCard(species, card.roll, {
      finish: card.finish,
      number: this.index + 1,
      showcase: false,
      // Without a sizes hint the browser assumes 100vw and picks the largest
      // srcset candidate — the multi-megabyte portrait — for a card that is
      // never drawn above 260px.
      sizes: "260px",
    });
    /* FACE DOWN, AND THIS IS THE WHOLE POINT OF THE REWRITE.
       The card used to be seated face-up, which meant the finish was on screen
       from the instant it came off the deck — there was nothing to reveal and no
       flip to reveal it at. Now it arrives turned over and `dc-card--flipped`
       comes off in flyCurrent(), once the identical anticipation has played.

       `--flippable` is what gives the turn its 600ms transition (card.css), and
       it already handles prefers-reduced-motion by dropping to an instant flip —
       so a reduced-motion reader still gets a turn, just not an animated one.

       THE FACE IS IN THE DOM BEHIND THE BACK, and that is fine here, unlike on
       the battle board where `createCardBack()` exists precisely so a rival's
       card carries nothing to read. The difference is whose card it is: this one
       has already been minted to this wallet, so there is no opponent and
       nothing to protect. What rec 8 is about is the PRESENTATION not spiking
       anticipation before the turn, not about hiding data from the card's own
       owner two seconds early. */
    node.classList.add("opening__card", "dc-card--flipped", "dc-card--flippable");
    this.seat.replaceChildren(node);
    this.current = node;
    this.count.textContent = `${this.cards.length - this.index} left`;
    if (this.hint && this.index > 0) this.hint.remove(), (this.hint = null);
  }

  /**
   * Turn one card face-up, and react once it is.
   *
   * SPLIT OUT so that the single-card path and "Reveal all" cannot drift into
   * two different ideas of what a reveal is. Both call this; the only thing
   * "Reveal all" skips is the anticipation, which it skips for every card
   * equally.
   *
   * @param {HTMLElement} node
   * @param {string} finish
   * @param {boolean} [react]  play the sound and haptics. False while several
   *   cards are being turned at once, where ten overlapping stingers is noise
   *   rather than feedback — the best one plays afterwards instead.
   */
  turnUp(node, finish, react = true) {
    node.classList.remove("dc-card--flipped");
    if (!react) return;
    /* AFTER THE FLIP. Both of these escalate with the finish, and both are
       started on the same line that turns the card over — so the sound arrives
       with the face, not before it. `shine` covers every finish including plain,
       which is the quietest rung rather than silence: a card that makes no noise
       at all is itself a signal about the card. */
    sound.shine(finish);
    haptic(finish);
  }

  async flyCurrent() {
    this.busy = true;
    const card = this.cards[this.index];
    const node = this.current;

    if (!reduced()) {
      /* ---- THE ANTICIPATION. IDENTICAL FOR EVERY CARD. ------------------
         One class, one duration, no reference to `card.finish` anywhere in this
         block. That is the rule, and it is worth stating as a rule because the
         previous version read perfectly reasonably: rare cards held centre stage
         for 520ms (holo) or 900ms (red and up) and blues did not pause at all,
         "because the moment should scale with the pull". The effect of that is
         that the PAUSE tells you what you have, before the card does — and a
         player who has opened a dozen packs reads it instantly.

         So the wind-up is the same 420ms whatever is on the other side, and the
         card is still face-down throughout it. */
      node.classList.add("is-winding");
      await wait(ANTICIPATION_MS);
      node.classList.remove("is-winding");

      /* ---- THE TURN. This is where the finish becomes visible. ----------- */
      this.turnUp(node, card.finish);
      await wait(FLIP_MS);

      /* ---- AND THE SETTLE, which MAY scale with the pull. ----------------
         By now the card is face-up and the player is looking at a gold. Holding
         on it is a reaction to information they already have, which is the line
         rec 8 draws — "haptics and sound escalate only after the reveal" — and
         it is what lets the moment still feel like something without any of it
         happening before the answer. */
      node.classList.add("is-shown");
      if (RARE.has(card.finish)) node.classList.add("is-grand");
      await wait(SETTLE_MS[card.finish] ?? SETTLE_MS.plain);
      node.classList.remove("is-shown", "is-grand");
    } else {
      // Reduced motion: still a turn, just not an animated one (card.css drops
      // the transition), and no wind-up or settle to sit through.
      this.turnUp(node, card.finish);
    }

    await this.land(node);

    this.index += 1;
    this.busy = false;
    this.seatNext();

    /* A "Reveal all" pressed while this card was in flight. Picked up here
       rather than by revealAll() polling on `busy`, so the two reveal paths can
       never be live at the same time. */
    if (this.wantAll && this.index < this.cards.length) {
      this.wantAll = false;
      this.revealAll();
    }
  }

  /**
   * Move a face-up card from the seat into its grid slot.
   *
   * ONE COPY, SHARED BY BOTH REVEAL PATHS. The single-card path and "Reveal all"
   * used to be one function, and splitting them invited exactly the drift this
   * file is trying to avoid — two ideas of what landing a card means, one of them
   * eventually forgetting to make the card live. It is a FLIP in the animation
   * sense: measure where it is, put it where it goes, transform it back to where
   * it was, release.
   */
  async land(node) {
    const slot = this.slotFor(this.index);
    this.grid.append(slot);
    const from = node.getBoundingClientRect();

    // Landed cards are live: tilt and showcase, the same component every
    // other page renders. The seat had its click taken by the sequence; the
    // grid gives it back.
    const scene = el("div", "tilt-scene");
    const inner = el("div", "tilt");
    inner.append(node);
    scene.append(inner);
    slot.append(scene);
    addTilt(scene);
    enableShowcase(node);

    const to = node.getBoundingClientRect();
    node.classList.remove("opening__card");
    node.classList.add("opening__landed");

    if (!reduced()) {
      const dx = from.left + from.width / 2 - (to.left + to.width / 2);
      const dy = from.top + from.height / 2 - (to.top + to.height / 2);
      const scale = from.width / to.width;
      node.style.transition = "none";
      node.style.transform = `translate(${dx}px, ${dy}px) scale(${scale}) rotate(0deg)`;
      requestAnimationFrame(() => {
        node.style.transition = "transform 420ms cubic-bezier(.22,.7,.2,1)";
        node.style.transform = "translate(0,0) scale(1) rotate(0deg)";
      });
      sound.tick();
      await wait(430);
      node.style.transition = "";
      node.style.transform = "";
    }
  }

  /** Grid slot: --g-cols across, rows growing UPWARD from the bottom. */
  slotFor(i) {
    const slot = el("div", "opening__slot");
    slot.dataset.i = String(i);
    this.placeSlot(slot);
    return slot;
  }

  placeSlot(slot) {
    const cols = gridCols();
    const total = this.cards?.length || PACK_SIZE;
    const i = Number(slot.dataset.i) || 0;
    const row = Math.floor(i / cols);
    /* The LAST row is centred, and --col is allowed to be fractional to do
       it. Ten cards divided four ways leaves two on the top row; left-aligned
       they read as a layout that ran out rather than as the top of a spread.
       At five columns this never came up, because ten filled two rows exactly. */
    const inRow = Math.min(cols, total - row * cols);
    const indent = (cols - inRow) / 2;
    slot.style.setProperty("--col", String((i % cols) + indent));
    slot.style.setProperty("--row", String(row));
  }

  /* A rotate mid-open changes the column count under cards that have already
     landed. Their positions are written once, so without this they would stay
     in the old grid's slots while the box around them resized. */
  relayoutGrid = () => {
    if (!this.grid || !this.stage) return;
    const cols = gridCols();
    this.stage.style.setProperty("--g-cols", String(cols));
    this.stage.style.setProperty(
      "--g-rows",
      String(Math.max(1, Math.ceil((this.cards?.length || PACK_SIZE) / cols)))
    );
    for (const slot of this.grid.children) this.placeSlot(slot);
  };

  /**
   * The summary bar.
   *
   * ==========================================================================
   * THERE IS NO "OPEN ANOTHER" HERE, AND THAT IS THE POINT OF THE SCREEN.
   * ==========================================================================
   *
   * It used to be the first and only primary button on this bar — teal, weighted
   * ahead of Done, directly under a card that might be a gold. A 2026 sequential
   * observational study of 490 livestreamed loot box openings (PMC) found 93.1%
   * of openings happened inside multi-opening STREAKS, and that streaks formed in
   * response to visible monetisation cues rather than to rarity or near-misses.
   * A buy-the-next-one button placed in the afterglow of a pull is that cue,
   * precisely.
   *
   * So the three options here are all about the cards that just came out — put
   * them in a deck, show somebody, go and look at them in the catalogue — and
   * buying another pack is a decision made on the shop, with a price and an odds
   * panel next to it, which is where a purchase decision belongs. The shop's
   * inventory already opens a held pack in one tap and now says "Open another"
   * outright; nothing is harder, it is just not *here*.
   */
  finish() {
    this.deck.classList.add("is-empty");
    setTimeout(() => this.deck.remove(), 420);
    this.allBtn?.remove();
    this.allBtn = null;

    const tally = {};
    for (const c of this.cards) tally[c.finish] = (tally[c.finish] ?? 0) + 1;
    /* Purple included — it was missing, so a purple pull tallied as "10 cards,
       all plain" unless something else in the pack was rare. */
    const parts = ["purple", "gold", "red", "holo"]
      .filter((k) => tally[k])
      .map((k) => `${tally[k]} ${k}`);

    const bar = el("div", "opening__summary");
    bar.append(
      el(
        "p",
        "opening__tally",
        parts.length ? parts.join(" · ") : `${PACK_SIZE} cards, all plain`
      )
    );

    /* The three post-pack options, in the order rec 9 lists them. All three are
       navigations to somewhere the cards are; none of them is a purchase. */
    const row = el("div", "opening__opts");

    const toDeck = el("a", "opening__opt", "Add to deck");
    toDeck.href = "deck.html?tab=build";

    /* SHOW OFF — an image of the pull, and it cannot carry a price.
       Pocket's 490M+ shared showcase galleries by October 2025 are the strongest
       single data point in the research for display driving engagement, and rec
       13 asks for exactly this.

       The image is DRAWN by js/share.js from species, rolls and finishes — the
       things a card prints. That module imports nothing that knows what anything
       costs, so there is no dollar figure, no KAS figure and no valuation in
       scope for it to leak. Rec 13's caution is explicit ("Share images must not
       show prices or 'worth'") and the first not-to-do is keeping the token price
       out of the game loop entirely.

       Loaded on demand rather than at the top of this file: the share renderer is
       only ever wanted on this one screen, at the end, and importing it eagerly
       would put a canvas module in front of every pack opening. */
    const show = el("button", "opening__opt", "Show off");
    show.type = "button";
    show.addEventListener("click", async (e) => {
      e.stopPropagation();
      show.disabled = true;
      show.textContent = "Drawing…";
      const said = await this.sharePull();
      show.textContent = said;
      show.disabled = false;
      setTimeout(() => (show.textContent = "Show off"), 2400);
    });

    const toLabs = el("a", "opening__opt", "View in Daglabs");
    toLabs.href = "daglabs.html";

    row.append(toDeck, show, toLabs);

    const done = el("button", "opening__done", "Done");
    done.type = "button";
    done.addEventListener("click", (e) => {
      e.stopPropagation();
      this.close();
    });
    bar.append(row, done);
    this.stage.append(bar);
    this.stage.removeEventListener("click", this.onAdvance);
  }

  /**
   * The pull, as a shareable image. No price anywhere in it, by construction.
   *
   * The cards are handed over as the things a card PRINTS — name, finish, roll,
   * art URL — and nothing else. js/share.js has no access to a price and this
   * method gives it none, which is what makes rec 13's caution structural rather
   * than remembered.
   *
   * @returns {Promise<string>} what to say on the button
   */
  async sharePull() {
    try {
      const { drawPull, handOver, HANDOVER_SAID } = await import("./share.js");
      const cards = this.cards.map((c) => {
        const sp = this.o.species.find((s) => s.id === c.speciesId);
        return {
          name: sp?.name ?? c.speciesId,
          finish: c.finish,
          level: c.roll.level,
          atk: c.roll.atk,
          def: c.roll.def,
          /* THE COMPONENT'S OWN SQUARE THUMB, not a fresh URL built here.
             `squareThumbUrl` is the choice a windowed card makes internally —
             generated `square/` where it exists, the `sq/` crop where it does not,
             decided from the manifest rather than by trying a URL — and it carries
             the `?v=` content hash, so the bytes come out of the cache this page
             has already filled rather than off the network.

             The 400px thumb rather than the full portrait on purpose: a card is
             drawn about 440px wide here, the full PNGs are megabytes each, and
             three of them fetched on a phone to make one picture is not a trade
             worth making for a 1.1x upscale nobody can see. */
          art: sp ? squareThumbUrl(sp) : null,
        };
      });

      const canvas = await drawPull({
        cards,
        /* Seeded off the pull itself, so the same pack draws the same background
           twice — two screenshots of one pull should not disagree. */
        seed: cards.reduce((a, c) => a + c.level * 31 + c.name.length, 7),
      });

      const rare = cards.filter((c) => c.finish !== "plain").length;
      const result = await handOver(canvas, {
        filename: "daglings-pull.png",
        title: "Daglings",
        /* THE CAPTION IS PRICE-FREE TOO. It is a count of cards and foils, which
           are facts about the pack, not about money. */
        text: rare
          ? `${cards.length} cards out of the tangle, ${rare} of them foil.`
          : `${cards.length} cards out of the tangle.`,
      });
      return HANDOVER_SAID[result] ?? "Done";
    } catch (e) {
      console.warn(`[open] could not draw the pull image: ${e.message}`);
      return "Couldn't make the image";
    }
  }

  close() {
    document.removeEventListener("keydown", this.onKey);
    narrowGrid.removeEventListener("change", this.relayoutGrid);
    // Settles the sealed screen's promise if that is where we were.
    this.abortSealed?.();
    this.overlay?.remove();
    this.onDone?.();
  }
}

function rank(finish) {
  return { plain: 0, holo: 1, red: 2, gold: 3, purple: 4 }[finish] ?? 0;
}
