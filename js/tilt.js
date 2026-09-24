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
 * DESKTOP IS `(hover: hover) and (pointer: fine)`, asked as ONE query.
 *
 * Both halves matter and neither is enough alone. `hover` says the device can
 * hold a pointer over something without committing to it, which is the whole
 * premise of a cursor tilt; `pointer: fine` says the pointer is precise. A
 * machine that answers yes to both has a cursor, so the cursor is the motion
 * and the sway must not run.
 *
 * THE PREVIOUS VERSION OF THIS ASKED THE QUESTION BACKWARDS and shipped a
 * desktop regression. It tested `(pointer: coarse)` first and then fell back
 * to `maxTouchPoints > 0 && !(pointer: fine)` — so any machine that reported
 * a digitiser could take the touch path, the showcased cards swayed on a
 * desktop, and because the two modes were exclusive the pointer listeners
 * were never attached at all: the cards stopped answering the cursor
 * entirely. Asking "is this a desktop?" directly, and treating everything
 * else as touch, has no such gap.
 *
 * `navigator.maxTouchPoints` is deliberately NOT consulted. A touchscreen
 * laptop has one and is still a desktop; the media query already says so.
 */
const DESKTOP_QUERY = "(hover: hover) and (pointer: fine)";

/* The mobile budget, asked as a live query so docking a laptop or opening the
   device toolbar takes effect without a reload — the same lesson as the mode
   switch below. Only `tickSway` reads it. */
const COARSE =
  typeof window !== "undefined" && window.matchMedia
    ? matchMedia("(pointer: coarse)")
    : null;

/* ONE MediaQueryList FOR THE WHOLE MODULE, AND ONE LISTENER ON IT.
   ==================================================================
   This was `matchMedia(DESKTOP_QUERY)` per call plus an `addEventListener` per
   call, and NOTHING EVER REMOVED THEM. Every card ever rendered left a live
   listener on a page-lifetime object, and that listener closed over the card's
   scene — so the whole detached card subtree was retained, by design, forever.

   Measured on the deck builder (`npm run perf:deck`), twenty taps: 1,210 extra
   media-query listeners, 8,830 extra listeners in total, 2,460 DOM nodes that
   survived a forced collection. The nodes are the tell. They were unreachable
   from the document and still uncollectable, because this held them.

   A shared query with a Set of subscribers costs one listener for the life of
   the page however many cards are drawn, and unsubscribing is a Set delete. */
const DESKTOP_MQ =
  typeof window !== "undefined" && window.matchMedia ? matchMedia(DESKTOP_QUERY) : null;

/* AND THE SET HAS TO FORGET, or the leak has only moved house.
   A Set of closures on a module-level object retains exactly what a listener on
   the media query retained: the closure, its scene, and the card inside it. No
   caller on this site currently calls `destroy()`, so the set sweeps itself —
   an entry whose scene has left the document is an entry whose card is gone.

   `everConnected` is the guard that makes that safe. `tilted()` calls `addTilt`
   BEFORE the scene is appended anywhere, so a sweep landing in that window
   would prune a watcher that was about to be perfectly alive. An entry is only
   ever pruned once it has been seen in the document and then left it. */
const modeWatchers = new Set();

function sweepWatchers() {
  for (const w of modeWatchers) {
    if (w.scene.isConnected) w.everConnected = true;
    else if (w.everConnected) modeWatchers.delete(w);
  }
}

let sinceSweep = 0;
DESKTOP_MQ?.addEventListener?.("change", () => {
  sweepWatchers();
  for (const w of modeWatchers) w.choose();
});

/* ONE rAF FOR THE WHOLE PAGE, the same economy the pointer tilt buys with its
   single delegated listener: three cards in the name fan cost what one does.
   The loop stops itself the moment nothing is both on-screen and unpaused, so
   a card scrolled away costs nothing at all rather than costing a cheap frame. */
const swayers = new Set();
let swayRaf = 0;

/**
 * ONE CARD SWAYS AT A TIME, and it is the one nearest the middle of the
 * screen.
 *
 * The loop was already shared and already parked off-screen cards, so this is
 * not about rAF callbacks — it is about STYLE INVALIDATION. Every ticking
 * swayer writes four custom properties into its own subtree every frame, and
 * a card is a deep subtree: eight of them on the home page is eight style
 * recalculations a frame, which showed up as the second-largest cost in the
 * profile (2.4s of UpdateLayoutTree across a seven-second scroll).
 *
 * Nearest the viewport centre rather than "the first one" because that is the
 * card the reader is looking at, and it changes as they scroll — so the
 * motion follows them down the page instead of living on whichever card
 * happened to mount first.
 *
 * The others are not frozen mid-sway: `rest()` puts them back to square, so a
 * card that loses the focus settles rather than stopping at an angle.
 */
function pickSwayer() {
  const mid = innerHeight / 2;
  let best = null;
  let bestDist = Infinity;
  for (const s of swayers) {
    if (s.paused || !s.onScreen || !s.scene.isConnected) continue;
    const r = s.scene.getBoundingClientRect();
    const d = Math.abs(r.top + r.height / 2 - mid);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

/* Re-picked on a slow beat rather than every frame: a getBoundingClientRect
   per swayer per frame is exactly the kind of work this is meant to remove,
   and the card nearest the middle of the screen does not change six times a
   second. */
const PICK_EVERY_MS = 250;
let pickedAt = -Infinity;
let picked = null;

function tickSway(now) {
  swayRaf = 0;
  let live = false;

  if (COARSE?.matches) {
    if (now - pickedAt > PICK_EVERY_MS) {
      const next = pickSwayer();
      if (next !== picked) {
        picked?.rest();
        // Takes the smoothing transition back off, so the sway it is about to
        // drive is not damped by a 0.14s ease restarted every frame.
        next?.mark(true);
      }
      picked = next;
      pickedAt = now;
    }
    for (const s of swayers) {
      // Everything else still has to report whether it COULD run, or the loop
      // stops the moment the chosen card scrolls away.
      if (s === picked) live = s.tick(now) || live;
      else if (!s.paused && s.onScreen && s.scene.isConnected) live = true;
    }
    if (live) swayRaf = requestAnimationFrame(tickSway);
    return;
  }

  picked = null;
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
    scene,
    onScreen: true,
    paused: false,

    /* Back to square, keeping the swayer registered. Used when this card
       stops being the one nearest the middle of the screen — it settles
       rather than freezing at whatever angle it was passing through. The
       0.14s ease is put back first, which is what makes it a settle and not a
       snap; `mark(true)` on the next pick takes it off again. */
    rest() {
      entry.mark(false);
      target.style.setProperty("--rx", "0deg");
      target.style.setProperty("--ry", "0deg");
      (card ??= scene.querySelector(".dc-card"))?.style.removeProperty("--edge-x");
      card?.style.removeProperty("--edge-y");
    },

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
      /* Leave nothing behind. A swayer can now be torn down mid-life when the
         device turns out to be a desktop after all (see the mode switch in
         addTilt), and a card still wearing `tilt--sway` would have its
         transition suppressed for good — the cursor tilt would snap instead
         of easing, with nothing to explain it. */
      entry.mark(false);
      target.style.removeProperty("--rx");
      target.style.removeProperty("--ry");
      const c = scene.querySelector(".dc-card");
      c?.style.removeProperty("--edge-x");
      c?.style.removeProperty("--edge-y");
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
 * @returns {{pause: () => void, resume: () => void, destroy: () => void}} a
 *   handle. Pause it while something else is driving the same element's
 *   transform — the hero's flip rotates the card on Y, and a tilt writing its
 *   own rotateY into the middle of that fights it for the whole 600ms.
 *
 *   DESTROY IT WHEN THE CARD GOES. Nothing used to, because there was nothing
 *   to call; see the note on DESKTOP_MQ above for what that cost. `destroyTilt`
 *   below finds the handle from the scene, so a caller tearing down a grid does
 *   not have to have kept one.
 */
export function addTilt(scene, max = 8, opts = {}) {
  const noop = { pause() {}, resume() {}, destroy() {} };
  // A missing scene is a caller whose card did not mount; the handle is still
  // returned so the caller does not have to special-case it.
  if (!scene || reduced()) return noop;
  const target = scene.querySelector("[data-tilt]") ?? scene;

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
  const onMove = (e) => {
    // Touch has no hover, so a "tilt" there would just be the card lurching
    // under the finger that is trying to tap it.
    if (paused || e.pointerType === "touch") return;
    const r = scene.getBoundingClientRect();
    ry = ((e.clientX - r.left) / r.width - 0.5) * max * 2;
    rx = -((e.clientY - r.top) / r.height - 0.5) * max * 2;
    queue();
  };
  const onLeave = () => {
    rx = 0;
    ry = 0;
    queue();
  };

  /* THE TWO MODES ARE EXCLUSIVE AND THE CHOICE IS RE-EVALUATED, not frozen at
     mount. They cannot both run — one writes the same two custom properties on
     a clock and the other on an event, so whichever wrote last wins and the
     card judders.

     Re-evaluating matters because the answer genuinely changes under a live
     page: toggling Chrome's device toolbar flips this query without a reload,
     and so does docking a laptop or pairing a mouse. Deciding once at mount is
     how the desktop regression stayed invisible — the page had to be reloaded
     to see the right mode, so whichever mode you landed in looked permanent. */
  const mq = DESKTOP_MQ;
  let sway = null;

  function useSway() {
    scene.removeEventListener("pointermove", onMove);
    scene.removeEventListener("pointerleave", onLeave);
    if (!sway) sway = startSway(scene, target);
    sway.paused = paused;
    wakeSway();
  }

  function usePointer() {
    if (sway) {
      sway.stop();
      sway = null;
    }
    // Re-adding an identical (type, listener) pair is a no-op, so switching
    // modes repeatedly cannot stack duplicate handlers.
    scene.addEventListener("pointermove", onMove);
    scene.addEventListener("pointerleave", onLeave);
    rx = 0;
    ry = 0;
    queue();
  }

  // No `sway` opt, or no matchMedia to ask: the cursor tilt is all there is.
  const wantsSway = () => Boolean(opts.sway) && mq !== null && !mq.matches;
  const choose = () => (wantsSway() ? useSway() : usePointer());
  choose();
  const watcher = { scene, choose, everConnected: scene.isConnected };
  modeWatchers.add(watcher);
  /* Amortised: a page that draws a grid of fifty adds fifty watchers and pays
     for one sweep, and a page that draws one pays for none. */
  if (++sinceSweep >= 64) {
    sinceSweep = 0;
    sweepWatchers();
  }

  const handle = {
    destroy() {
      modeWatchers.delete(watcher);
      scene.removeEventListener("pointermove", onMove);
      scene.removeEventListener("pointerleave", onLeave);
      if (sway) {
        sway.stop();
        sway = null;
      }
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      handles.delete(scene);
    },
    pause() {
      paused = true;
      if (sway) {
        /* Put the transition back BEFORE writing rest, so the card eases to
           square and settles into the flip instead of snapping into it. */
        sway.paused = true;
        sway.mark(false);
        const c = scene.querySelector(".dc-card");
        c?.style.removeProperty("--edge-x");
        c?.style.removeProperty("--edge-y");
      }
      // Back to square before handing the element over, so the flip starts
      // from rest rather than from wherever the cursor — or the clock — left it.
      rx = 0;
      ry = 0;
      queue();
    },
    resume() {
      paused = false;
      if (sway) {
        sway.paused = false;
        sway.mark(true);
        wakeSway();
      }
    },
  };
  handles.set(scene, handle);
  return handle;
}

/* Scene -> handle, so a caller tearing down a grid of fifty cards does not have
   to have kept fifty handles. Weak, so a scene that is simply dropped without
   anyone calling destroy is still collectable — which is what this map has to
   be, given that forgetting to call destroy is the bug it exists to fix. */
const handles = new WeakMap();

/**
 * Tear down the tilt on one scene, or on every scene inside an element.
 *
 * @param {HTMLElement} node  a `.tilt-scene`, or any ancestor of some
 */
export function destroyTilt(node) {
  if (!node) return 0;
  let n = 0;
  const one = (scene) => {
    const h = handles.get(scene);
    if (h) {
      h.destroy();
      n++;
    }
  };
  if (node.classList?.contains("tilt-scene")) one(node);
  for (const scene of node.querySelectorAll?.(".tilt-scene") ?? []) one(scene);
  return n;
}

/**
 * The same three-element scene, with NO tilt on it at all.
 *
 * For grids. A cursor tilt on a card in a fifty-card grid buys very little —
 * the card is 170px wide and the reader is scanning, not admiring — and it
 * costs two pointer listeners, a rAF and a mode subscription per card, on
 * exactly the screen where there are the most of them. The markup is identical
 * so the CSS does not have to know the difference.
 */
export function staticScene(cardEl) {
  const scene = document.createElement("div");
  scene.className = "tilt-scene";
  const inner = document.createElement("div");
  inner.className = "tilt";
  inner.setAttribute("data-tilt", "");
  inner.append(cardEl);
  scene.append(inner);
  return scene;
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
