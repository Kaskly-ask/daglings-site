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

/**
 * @param {HTMLElement} scene   the .tilt-scene, which owns the pointer events
 * @param {number} [max]        degrees at the far edge
 * @returns {{pause: () => void, resume: () => void}} a handle. Pause it while
 *   something else is driving the same element's transform — the hero's flip
 *   rotates the card on Y, and a tilt writing its own rotateY into the middle
 *   of that fights it for the whole 600ms.
 */
export function addTilt(scene, max = 8) {
  const noop = { pause() {}, resume() {} };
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
 * @returns {HTMLElement}
 */
export function tilted(cardEl, max = 8) {
  const scene = document.createElement("div");
  scene.className = "tilt-scene";
  const inner = document.createElement("div");
  inner.className = "tilt";
  inner.setAttribute("data-tilt", "");
  inner.append(cardEl);
  scene.append(inner);
  addTilt(scene, max);
  return scene;
}
