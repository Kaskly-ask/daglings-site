/**
 * DAGLINGS — pointer tilt for a card.
 *
 * The scene carries the perspective, an inner `[data-tilt]` element carries
 * the rotation, and the card sits inside that — three elements, because the
 * showcase's spin and the card's own 3D chain both compose with this rather
 * than overwriting it (see the preserve-3d note in css/card.css).
 *
 * The handler writes two custom properties on a rAF, so a grid of fifty cards
 * costs what one does. It does nothing at all under prefers-reduced-motion —
 * checked per call rather than once at module load, so a reader who changes
 * the setting gets the new answer on the next render.
 *
 * This was four copies of the same eight lines (roster, home, open, pack).
 * The three card ones are here now; js/pack.js keeps its own because a pack
 * is a different shape with a different pivot.
 */

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ==========================================================================
   IDLE SWAY — the tilt for a device with no cursor

   A touch device fires no usable hover, so everything below the pointer
   listener never runs and a showcased card sits dead flat: the one place the
   card is meant to read as an object is the one place it reads as a picture.
   Those cards get a slow continuous sway instead — the same three-dimensional
   read, driven by a clock rather than by a cursor that is not there.

   It is OPT-IN (`{ sway: true }`) and belongs only to cards that are being
   shown off. A grid does not get it: sixteen cards in Daglabs or a battle
   board all breathing at once is a page that will not hold still, and on the
   board a moving card is a card you are trying to aim at.
   ========================================================================== */

/** Degrees at the extremes, and one full there-and-back. */
const SWAY_Y = 6;
const SWAY_X = 3;
const SWAY_MS = 7000;
const TAU = Math.PI * 2;

/**
 * Does this device want the sway instead of the tilt?
 *
 * `pointer: coarse` reports the PRIMARY pointer, which is what makes it the
 * right question: a laptop with a touchscreen answers `fine` and keeps the
 * tilt, which works there. The second clause is for the device that reports
 * no pointer capability at all but does have a digitiser — it has touch and
 * nothing fine, so it cannot hover either.
 */
function coarseOnly() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  if (matchMedia("(pointer: coarse)").matches) return true;
  return (navigator.maxTouchPoints ?? 0) > 0 && !matchMedia("(pointer: fine)").matches;
}

/* ONE rAF FOR THE WHOLE PAGE, the same economy the pointer tilt buys with its
   single delegated listener: three cards in the name fan cost what one does.
   The loop stops itself the moment nothing is both on-screen and unpaused, so
   a card scrolled away costs nothing at all rather than costing a cheap frame. */
const swayers = new Set();
let swayRaf = 0;

function tickSway(now) {
  swayRaf = 0;
  let live = false;
  for (const s of swayers) if (s.tick(now)) live = true;
  if (live) swayRaf = requestAnimationFrame(tickSway);
}

function wakeSway() {
  if (!swayRaf && swayers.size) swayRaf = requestAnimationFrame(tickSway);
}

/* Off-screen is off. One observer for every swaying card, and a generous
   margin so a card does not visibly start moving as it crosses the fold. */
const swayScenes = new Map();
const swayIO =
  typeof IntersectionObserver === "function"
    ? new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            const s = swayScenes.get(e.target);
            if (s) s.onScreen = e.isIntersecting;
          }
          wakeSway();
        },
        { rootMargin: "20% 0px" }
      )
    : null;

/**
 * PHASES ARE SPREAD BY THE GOLDEN RATIO, not by a fixed step. A row of cards
 * moving in unison is one swaying slab rather than three cards, and 0.618 of
 * a cycle apart stays spread for any number of them — a fixed step lines them
 * up again as soon as the count divides the cycle. (The name fan's own float
 * uses hand-picked negative delays for the same reason; it is a different
 * layer, so the two compose.)
 */
const PHI = 0.6180339887;
let swayIndex = 0;

function startSway(scene, target) {
  const phase = (swayIndex++ * PHI) % 1;
  let card = null;

  const entry = {
    onScreen: true,
    paused: false,

    tick(now) {
      /* A scene that has left the document takes its swayer with it.
         js/card-viewer.js builds a fresh scene on every open, so without this
         the set would grow for as long as the page is up. */
      if (!scene.isConnected) {
        entry.stop();
        return false;
      }
      if (entry.paused || !entry.onScreen) return false;

      card ??= scene.querySelector(".dc-card");
      const th = ((now / SWAY_MS + phase) % 1) * TAU;
      /* A quarter cycle apart, so the card traces a shallow ellipse rather
         than rocking along one line. Sine is the easing as well as the
         motion: it is slowest at the extremes, which is where a hanging
         object dwells. */
      const y = Math.sin(th);
      const x = Math.cos(th);
      target.style.setProperty("--ry", `${(y * SWAY_Y).toFixed(2)}deg`);
      target.style.setProperty("--rx", `${(x * SWAY_X).toFixed(2)}deg`);

      /* THE LIGHT FOLLOWS THE SWAY THE WAY IT FOLLOWS THE CURSOR, and this is
         the arithmetic that makes that literally true rather than merely
         similar. card.js derives --edge-x/--edge-y from where the pointer sits
         across the card, and the tilt above derives --ry/--rx from the same
         two numbers: ry = edgeX * max, rx = -edgeY * max. Inverting that hands
         the slab and the back's sheen exactly the reading they would have had
         if a cursor were sitting wherever the sway has the card pointing.
         (The foil's travelling glare is an autonomous CSS sweep in both modes
         and needs nothing from here.) */
      card?.style.setProperty("--edge-x", y.toFixed(3));
      card?.style.setProperty("--edge-y", (-x).toFixed(3));
      return true;
    },

    /* The 0.14s ease-out on .tilt and on the card's slab exists to smooth a
       pointer that jumps. Against a 60fps clock it is a transition restarted
       every frame, which damps the amplitude below the stated 6deg and costs
       real work — so the sway turns it off while it is driving, and turns it
       back on to hand the element over (see pause()). */
    mark(on) {
      target.classList.toggle("tilt--sway", on);
      (card ??= scene.querySelector(".dc-card"))?.classList.toggle("dc-card--swaying", on);
    },

    stop() {
      swayers.delete(entry);
      swayScenes.delete(scene);
      swayIO?.unobserve(scene);
    },
  };

  swayers.add(entry);
  swayScenes.set(scene, entry);
  swayIO?.observe(scene);
  entry.mark(true);
  wakeSway();
  return entry;
}

/**
 * @param {HTMLElement} scene   the .tilt-scene, which owns the pointer events
 * @param {number} [max]        degrees at the far edge
 * @param {{sway?: boolean}} [opts]
 *   `sway` gives the card a slow idle sway on a device with no cursor, where
 *   the pointer tilt can never play. For showcased cards only — see the block
 *   comment above.
 * @returns {{pause: () => void, resume: () => void}} a handle. Pause it while
 *   something else is driving the same element's transform — the hero's flip
 *   rotates the card on Y, and a tilt writing its own rotateY into the middle
 *   of that fights it for the whole 600ms.
 */
export function addTilt(scene, max = 8, opts = {}) {
  const noop = { pause() {}, resume() {} };
  // A missing scene is a caller whose card did not mount; the handle is still
  // returned so the caller does not have to special-case it.
  if (!scene || reduced()) return noop;
  const target = scene.querySelector("[data-tilt]") ?? scene;

  /* No cursor: sway instead, and do not wire the pointer at all. The two
     would fight — one writes on a clock, the other on an event. */
  if (opts.sway && coarseOnly()) {
    const sway = startSway(scene, target);
    return {
      pause() {
        sway.paused = true;
        /* Back to square, and eased rather than snapped: putting the
           transition back before writing rest means the card settles into the
           flip instead of jumping into it. */
        sway.mark(false);
        target.style.setProperty("--rx", "0deg");
        target.style.setProperty("--ry", "0deg");
        scene.querySelector(".dc-card")?.style.removeProperty("--edge-x");
        scene.querySelector(".dc-card")?.style.removeProperty("--edge-y");
      },
      resume() {
        sway.paused = false;
        sway.mark(true);
        wakeSway();
      },
    };
  }

  let raf = 0;
  let rx = 0;
  let ry = 0;
  let paused = false;
  const apply = () => {
    raf = 0;
    target.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
    target.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
  };
  const queue = () => {
    if (!raf) raf = requestAnimationFrame(apply);
  };
  scene.addEventListener("pointermove", (e) => {
    // Touch has no hover, so a "tilt" there would just be the card lurching
    // under the finger that is trying to tap it.
    if (paused || e.pointerType === "touch") return;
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

  return {
    pause() {
      paused = true;
      // Back to square before handing the element over, so the flip starts
      // from rest rather than from wherever the cursor left it.
      rx = 0;
      ry = 0;
      queue();
    },
    resume() {
      paused = false;
    },
  };
}

/**
 * Wrap a card in a tilt scene and return the scene.
 * @param {HTMLElement} cardEl
 * @param {number} [max]
 * @param {{sway?: boolean}} [opts]
 * @returns {HTMLElement}
 */
export function tilted(cardEl, max = 8, opts = {}) {
  const scene = document.createElement("div");
  scene.className = "tilt-scene";
  const inner = document.createElement("div");
  inner.className = "tilt";
  inner.setAttribute("data-tilt", "");
  inner.append(cardEl);
  scene.append(inner);
  addTilt(scene, max, opts);
  return scene;
}
