/**
 * DAGLINGS — the pack opening sequence.
 *
 * Four stages behind one overlay:
 *
 *   TEAR    three rips along the printed tear guide, with the pack shaking
 *           between them. The pauses are the point — see BEATS.
 *   GLOW    a hold while teal light blooms from the opening.
 *   REVEAL  the deck rises, the pack drops, cards fly to a grid one click at
 *           a time.
 *   SUMMARY what came out, and a way to open another.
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
 */

import { createPack, TEAR_Y } from "./pack.js";
import { createCard, enableShowcase } from "./card.js";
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
    this.best = this.cards.reduce(
      (b, c) => (rank(c.finish) > rank(b) ? c.finish : b),
      "plain"
    );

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
      sound.bloom(this.best);
      // Embers: the same block language as the page field, drifting up out of
      // the pack rather than the void.
      for (let i = 0; i < 14; i++) {
        const b = el("i", "opening__ember");
        b.style.setProperty("--x", `${20 + Math.random() * 60}%`);
        b.style.setProperty("--s", `${3 + Math.random() * 5}px`);
        b.style.setProperty("--dx", `${(Math.random() - 0.5) * 60}px`);
        b.style.setProperty("--dur", `${900 + Math.random() * 700}ms`);
        b.style.setProperty("--delay", `${Math.random() * 420}ms`);
        glow.append(b);
      }
      /* THE BLOOM TELLS THE TRUTH. There is no pack guarantee any more, so
         the glow has to be able to say "nothing special in here" — plenty of
         packs have no foil at all and the light must not promise one.

           plain       plain teal, no pulse
           holo        a shimmer, only when a holo is genuinely inside
           red / gold  the colour flash, as before

         Reading this off `best` rather than off the pack's rarity in the
         abstract is the whole point: the player learns to trust it. */
      if (this.best !== "plain") {
        setTimeout(() => {
          glow.classList.add(`is-${this.best}`);
          setTimeout(
            () => glow.classList.remove(`is-${this.best}`),
            this.best === "holo" ? 480 : 320
          );
        }, GLOW_MS * 0.4);
      }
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
    if (this.busy || this.index >= this.cards.length) return;
    this.flyCurrent();
  };

  seatNext() {
    if (this.index >= this.cards.length) return this.finish();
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
    node.classList.add("opening__card");
    this.seat.replaceChildren(node);
    this.current = node;
    this.count.textContent = `${this.cards.length - this.index} left`;
    if (this.hint && this.index > 0) this.hint.remove(), (this.hint = null);
  }

  async flyCurrent() {
    this.busy = true;
    const card = this.cards[this.index];
    const node = this.current;
    const isRare = RARE.has(card.finish);
    const grand = rank(card.finish) >= 2; // red, gold, purple

    if (isRare && !reduced()) {
      // Hold centre so the foil can catch the light. Red and gold get longer
      // and larger than holo — the moment should scale with the pull.
      node.classList.add("is-shown", grand ? "is-grand" : "is-holo");
      sound.shine(card.finish);
      await wait(grand ? 900 : 520);
      node.classList.remove("is-shown", "is-grand", "is-holo");
    }

    // FLIP into the grid slot: measure, place, transform back, release.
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

    this.index += 1;
    this.busy = false;
    this.seatNext();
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

  finish() {
    this.deck.classList.add("is-empty");
    setTimeout(() => this.deck.remove(), 420);

    const tally = {};
    for (const c of this.cards) tally[c.finish] = (tally[c.finish] ?? 0) + 1;
    const parts = ["gold", "red", "holo"]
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
    const again = el("button", "opening__again", "Open another");
    again.type = "button";
    again.addEventListener("click", (e) => {
      e.stopPropagation();
      this.close();
      this.o.onAgain?.();
    });
    const done = el("button", "opening__done", "Done");
    done.type = "button";
    done.addEventListener("click", (e) => {
      e.stopPropagation();
      this.close();
    });
    bar.append(again, done);
    this.stage.append(bar);
    this.stage.removeEventListener("click", this.onAdvance);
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
