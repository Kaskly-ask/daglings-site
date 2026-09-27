/**
 * DAGLINGS — the showcase: click any card to bring it forward.
 *
 * Split out of js/card.js, which wires it into every card it builds and
 * re-exports what pages use. It must never import js/card.js: the card imports
 * this, and the showcase needs nothing of the card's but the element it is
 * handed.
 */

import { el } from "./dom.js";
import { isDevServer } from "./dev.js";

/* ========================================================================
   Showcase — click any card to bring it forward.

   Lives in the component, so every page that renders a card gets it with no
   wiring of its own. The card is MOVED into the overlay rather than cloned,
   which is what keeps its running foil and its tilt listeners alive; a
   placeholder of the same size holds its place so the grid does not reflow.

   The fly-in is a FLIP: measure the card where it sits, drop it into the
   centred stage, transform it back to where it was, then release. One full
   360 Y-rotation runs alongside, so the back passes the camera mid-flight and
   the card lands face-front.
   ======================================================================== */

/* The fly-in and the spin run on different elements — the unit carries the
   translate/scale, the flip holder carries the rotation — so they can have
   different durations. The card arrives quickly and keeps turning after it
   lands, which gives the back roughly twice as long in front of the camera
   as a single combined 900ms did. */
const SHOWCASE_MS = 900;
const SHOWCASE_SPIN_MS = 1800;
const SHOWCASE_EASE = "cubic-bezier(.2,.8,.25,1)";

/* The spin ran slowly through side-on for a while — keyframes pinned at the
   70/110 and 250/290 boundaries, each segment separately eased, ~280ms spent
   inside each profile window instead of 74ms across the whole turn. That was
   DIAGNOSTIC. It was built to prove a human could see the edge planes, back
   when the card vanished at 90deg; the actual fault turned out to be a broken
   CSS comment that deleted .dc-card__side entirely, so nothing was drawn to
   linger over. With the planes drawing, the thickness reads at normal speed
   and the spin is back to one ease across the turn.

   ?freeze= is the diagnostic surface that stays. Use ?freeze=90 to inspect
   side-on at leisure and ?freeze=pause&t= to hold a real frame of the spin —
   neither needs the easing bent to be useful. */

/* A hand-flipped card does not turn on a perfect axis. The Y angles are
   deliberately off the even quarters, a little X wobble eases through and
   settles level at the landing, and the card swells slightly as it comes
   past the camera. The spin runs on the Web Animations API rather than a
   transition because a transition can only interpolate between two states,
   and a wobble needs the middle of the turn to be somewhere the ends are
   not. */
const SPIN_KEYS = [
  { transform: "rotateY(0deg) rotateX(0deg) scale(1)" },
  { transform: "rotateY(97deg) rotateX(-4.6deg) scale(1.035)", offset: 0.26 },
  { transform: "rotateY(185deg) rotateX(2.9deg) scale(1.05)", offset: 0.52 },
  { transform: "rotateY(277deg) rotateX(-1.7deg) scale(1.025)", offset: 0.77 },
  { transform: "rotateY(360deg) rotateX(0deg) scale(1)" },
];

let openCard = null;

/* ---------------------------------------------------------------- freeze --
   ?freeze=<degrees> opens the first card on the page and HOLDS it at that
   rotation instead of spinning. The spin crosses side-on in roughly 50ms —
   about three frames — so "the planes are rendered" and "a human can see
   them" are not the same claim, and this is how to tell them apart.
   ?freeze=90 is dead side-on. Add &wobble=<deg> for X. */
const FREEZE = (() => {
  if (typeof location === "undefined") return null;
  const p = new URLSearchParams(location.search);
  if (!p.has("freeze")) return null;
  const raw = p.get("freeze");
  // ?freeze=spin auto-opens and runs the REAL spin — for watching it.
  if (raw === "spin") return { spin: true };
  /* ?freeze=pause&t=<ms> runs the real WAAPI spin and PAUSES it mid-flight.
     This is the one that answers "is it flat only while animating": the
     animation is live and applied, not a hand-set transform standing in for
     it. t defaults to 430ms, which is about where the spin passes 90deg. */
  if (raw === "pause") return { pause: Number(p.get("t")) || 430 };
  return { y: Number(raw) || 0, x: Number(p.get("wobble")) || 0 };
})();

/* ---- thickness that answers the pointer ---------------------------------
   One delegated listener for every card on the page, not one per card: it
   writes two numbers on a rAF, so a grid of twenty-one costs what one does.
   The slab offset is modulated by these, which is what makes the edge grow
   on the side tilting away instead of sitting there as a fixed border. */
let edgeCard = null;
let edgeRaf = 0;
let edgeX = 0;
let edgeY = 0;

function clearEdge(card) {
  card?.style.removeProperty("--edge-x");
  card?.style.removeProperty("--edge-y");
}

function writeEdge() {
  edgeRaf = 0;
  if (!edgeCard) return;
  edgeCard.style.setProperty("--edge-x", edgeX.toFixed(3));
  edgeCard.style.setProperty("--edge-y", edgeY.toFixed(3));
}

if (typeof document !== "undefined") {
  document.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType === "touch") return;
      const card = e.target?.closest?.(".dc-card") ?? null;
      if (card !== edgeCard) {
        clearEdge(edgeCard);
        edgeCard = card;
      }
      if (!card) return;
      const r = card.getBoundingClientRect();
      edgeX = ((e.clientX - r.left) / r.width - 0.5) * 2;
      edgeY = ((e.clientY - r.top) / r.height - 0.5) * 2;
      if (!edgeRaf) edgeRaf = requestAnimationFrame(writeEdge);
    },
    { passive: true }
  );
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function closeShowcase() {
  if (!openCard) return;
  const { overlay, unit, placeholder, flip, reduced } = openCard;
  const state = openCard;
  openCard = null;

  const finish = () => {
    unit.style.transition = "";
    unit.style.transform = "";
    // A filled animation keeps applying after it ends, so it has to be
    // cancelled or the card stays stuck at the landing transform once it is
    // back in the grid.
    state.spin?.cancel();
    state.unspin?.cancel();
    if (flip) {
      flip.style.transition = "";
      flip.style.transform = "";
    }
    placeholder.replaceWith(unit);
    overlay.remove();
    state.trigger?.focus?.({ preventScroll: true });
  };

  if (reduced) return finish();

  // Reverse: back to the hole it came from, unwinding the spin.
  const from = placeholder.getBoundingClientRect();
  const to = unit.getBoundingClientRect();
  const scale = from.width / to.width;
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);

  overlay.classList.remove("is-open");
  unit.style.transition = `transform 380ms ${SHOWCASE_EASE}`;
  unit.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;
  if (flip) {
    // Unwind from wherever the spin has got to — read the matrix first,
    // because cancelling removes it — so closing mid-turn eases back to
    // face-front instead of snapping.
    const at = getComputedStyle(flip).transform;
    state.spin?.cancel();
    state.unspin = flip.animate(
      [{ transform: at === "none" ? "rotateY(0deg)" : at }, { transform: "none" }],
      { duration: 380, easing: SHOWCASE_EASE, fill: "forwards" }
    );
  }
  unit.addEventListener("transitionend", finish, { once: true });
  setTimeout(finish, 600); // belt and braces if the transition never fires
}

/**
 * Bring a card forward into the full-screen showcase.
 *
 * Exported because a card is not always its own trigger. On the battle table
 * and in the deck builder a card's click is a MOVE — play it, add it to the
 * deck — so those pages build a second card for looking at and open it
 * directly. See js/card-viewer.js, which is the wrapper they use.
 *
 * The card must be in the document: the fly-in measures where it is now and
 * transforms back to there, so a detached node has nowhere to come from.
 */
/**
 * Swap a grid card's thumb for its full-resolution art, for the showcase.
 *
 * The full PNG is fetched and DECODED off-screen first and only then swapped
 * in, so the card never blanks or flashes a half-painted image mid-flight; if
 * it fails, the thumb simply stays. Once upgraded the card keeps the full art —
 * it is already downloaded, and going back would be a second request for
 * worse pixels.
 */
function upgradeArt(card) {
  for (const img of card.querySelectorAll("img.dc-card__art[data-full]")) {
    const full = img.dataset.full;
    delete img.dataset.full;
    const pre = new Image();
    pre.decoding = "async";
    pre.src = full;
    pre.decode().then(
      () => {
        img.removeAttribute("srcset");
        img.removeAttribute("sizes");
        img.src = full;
      },
      () => {
        img.dataset.full = full; // not fetched; a later open may try again
      }
    );
  }
}

export function openShowcase(card) {
  if (openCard) return;
  upgradeArt(card);

  // Move the whole tilt unit when there is one, so tilt keeps working while
  // the card is showcased.
  const unit = card.closest(".tilt-scene") ?? card;
  const from = unit.getBoundingClientRect();

  const overlay = el("div", "dc-showcase");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", card.getAttribute("aria-label") ?? "Card");
  const stage = el("div", "dc-showcase__stage");
  overlay.append(stage);

  const placeholder = el("div", "dc-showcase__hole");
  placeholder.style.width = `${from.width}px`;
  placeholder.style.height = `${from.height}px`;
  unit.replaceWith(placeholder);
  stage.append(unit);
  document.body.append(overlay);
  attachThicknessDial(overlay);

  const flip = card.querySelector(".dc-card__flip");
  const reduced = prefersReducedMotion();
  openCard = { overlay, unit, placeholder, flip, reduced, trigger: card };

  if (reduced) {
    overlay.classList.add("is-open");
  } else {
    const to = unit.getBoundingClientRect();
    const scale = from.width / to.width;
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);

    unit.style.transition = "none";
    unit.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;

    /* Commit the start state, then release — synchronously.
       This used to release inside a requestAnimationFrame, which has two
       problems. A backgrounded tab produces no frames, so the card would be
       left stuck at its shrunken fly-in transform until the tab came back.
       And the one-frame gap was a real race: the showcase could be closed
       inside it by a fast Escape or a second click, leaving openCard null and
       throwing on the spin handle. Forcing layout does the same job with no
       gap for either to happen in. */
    void unit.offsetWidth;
    overlay.classList.add("is-open");
    unit.style.transition = `transform ${SHOWCASE_MS}ms ${SHOWCASE_EASE}`;
    unit.style.transform = "translate(0, 0) scale(1)";
    if (flip && FREEZE && FREEZE.pause) {
      openCard.spin = flip.animate(SPIN_KEYS, {
        duration: SHOWCASE_SPIN_MS,
        easing: SHOWCASE_EASE,
        fill: "forwards",
      });
      openCard.spin.pause();
      openCard.spin.currentTime = FREEZE.pause;
    } else if (flip && FREEZE && !FREEZE.spin) {
      // Held, not spun. Inspecting side-on at leisure.
      flip.style.transition = "none";
      flip.style.transform = `rotateY(${FREEZE.y}deg) rotateX(${FREEZE.x}deg)`;
    } else if (flip) {
      // The spin is on the flip holder, the fly on the unit and the pointer
      // tilt on the .tilt wrapper between them — three separate elements, so
      // the browser composes them instead of one overwriting another. That is
      // what keeps the cursor live: moving it mid-spin nudges the axis the
      // card is turning on.
      openCard.spin = flip.animate(SPIN_KEYS, {
        duration: SHOWCASE_SPIN_MS,
        easing: SHOWCASE_EASE,
        fill: "forwards",
      });
    }
  }

  overlay.addEventListener("click", (e) => {
    // Backdrop only — clicks on the card itself stay in the showcase.
    if (!e.target.closest(".dc-card")) closeShowcase();
  });
}

// One document-level key handler, however many cards exist.
if (typeof document !== "undefined") {
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !openCard) return;
    // The showcase is the frontmost modal, so Escape belongs to it and must
    // not also reach whatever is underneath. Without this, pressing Escape on
    // a card showcased from the pack-opening reveal closed the showcase AND
    // tore down the whole opening sequence behind it.
    e.stopImmediatePropagation();
    closeShowcase();
  });
}

/* ---------------------------------------------------------- dev thickness --
   A live dial for --card-thickness and --card-edge-reveal, so the value can be
   found by looking at it rather than by round-tripping numbers. Gated on the
   same /__assets.json check as the stale-art banner — only the no-cache dev
   server answers it, so this cannot reach production.

   TEMPORARY. Delete this block and the .dc-dial rules once the thickness is
   settled; the variables stay. */
const REF_PX = 750; // the card spec's reference width, what the numbers mean

const toCqw = (px) => `${((px / REF_PX) * 100).toFixed(4)}cqw`;

async function attachThicknessDial(overlay) {
  if (!(await isDevServer())) return;
  if (!overlay.isConnected) return;

  const root = document.documentElement;
  const panel = el("div", "dc-dial");
  panel.addEventListener("click", (e) => e.stopPropagation());

  const row = (label, varName, value, max) => {
    const wrap = el("label", "dc-dial__row");
    const name = el("span", "dc-dial__name", label);
    const out = el("span", "dc-dial__val", `${value}px`);
    const input = document.createElement("input");
    input.type = "range";
    input.min = "0";
    input.max = String(max);
    input.step = "0.5";
    input.value = String(value);
    input.addEventListener("input", () => {
      const px = Number(input.value);
      out.textContent = `${px}px`;
      root.style.setProperty(varName, toCqw(px));
    });
    wrap.append(name, input, out);
    return wrap;
  };

  panel.append(
    el("p", "dc-dial__title", "Card thickness · dev"),
    row("Thickness", "--card-thickness", 14, 40),
    row("Edge at rest", "--card-edge-reveal", 7, 30),
    el("p", "dc-dial__note", "Values are px at the 750px reference.")
  );
  overlay.append(panel);
}

/* With ?freeze= set, open the first card on the page by itself — the point is
   to land on a URL and be looking at a side profile, not to have to catch one.
   Dev only. */
if (typeof document !== "undefined" && FREEZE) {
  isDevServer().then((dev) => {
    if (!dev) return;
    let tries = 0;
    const grab = () => {
      const card = document.querySelector(".dc-card:not(.dc-card--static)");
      if (card) return openShowcase(card);
      // Generous: a cold profile fetching webfonts and twenty-one card images
      // can render the grid well past the few seconds this used to allow, and
      // then the freeze silently never fires.
      if (tries++ < 150) setTimeout(grab, 100);
    };
    grab();
  });
}

/**
 * Make a card clickable-to-showcase after the fact.
 *
 * createCard wires this itself unless `showcase: false`. It is exported
 * because a card can start as a control and become an ordinary card later —
 * the pack reveal seats each card as a click target that advances the
 * sequence, then hands it its own click back once it has landed in the grid.
 */
export function enableShowcase(card) {
  if (card.dataset.showcase === "on") return;
  card.dataset.showcase = "on";
  card.classList.remove("dc-card--static");
  card.tabIndex = 0;
  card.addEventListener("click", () => openShowcase(card));
  card.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openShowcase(card);
    }
  });
}
