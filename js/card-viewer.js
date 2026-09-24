/**
 * DAGLINGS — look at one card, from a page whose cards are controls.
 *
 * Most of the site gives a card's click to the showcase, which createCard()
 * wires by itself. Two pages cannot: on the battle table a click plays the
 * card, and in the deck builder a click adds it to the deck. Those pages
 * build their cards with `showcase: false` and offer the enlarged view from
 * a separate control, which calls in here.
 *
 * It builds a SECOND card rather than showcasing the one on the page. That is
 * the whole point: the card on the table keeps its click, its selection
 * outline and its place in the layout while this copy flies, spins and tilts.
 * It also settles face-down cleanly — a copy is always face-up, and a page
 * only ever offers the viewer for a card the reader is entitled to see.
 *
 * The showcase's fly-in measures where the card is and transforms back to
 * there, so the copy needs somewhere real to start from. That is the stage: a
 * fixed, invisible, pointer-transparent box at the middle of the viewport.
 * One of them, reused, because the showcase puts the card back where it found
 * it when it closes — tearing the stage down underneath it would strand it.
 */

import { createCard, openShowcase } from "./card.js";
import { tilted } from "./tilt.js";

let stage = null;

function getStage() {
  if (stage?.isConnected) return stage;
  stage = document.createElement("div");
  stage.className = "cardviewer-stage";
  stage.setAttribute("aria-hidden", "true");
  document.body.append(stage);
  return stage;
}

/**
 * @param {object} species  an entry from data/daglings.json
 * @param {{level: number, atk: number, def: number}} roll
 * @param {object} [opts]   passed to createCard (finish, season, number)
 */
export function viewCard(species, roll, opts = {}) {
  if (!species) return;
  const host = getStage();
  const card = createCard(species, roll, { ...opts, eager: true });
  /* A showcased card, so it sways on a cursorless device — which is the one
     this viewer exists for: on touch it is reached by a long press, because
     the table card's tap is a move. The showcase's own spin is on
     `.dc-card__flip` and the fly-in is on the scene, so the sway on `.tilt`
     between them composes with both instead of fighting either. */
  host.replaceChildren(tilted(card, 10, { sway: true }));
  openShowcase(card);
}
