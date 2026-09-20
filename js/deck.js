/**
 * DAGLINGS — My Deck.
 *
 * The first page that renders INDIVIDUALS rather than species examples.
 * Everywhere else the site seeds a roll from the species id so a card is
 * stable across loads; here each card carries the roll and finish it was
 * actually minted with, straight from the holding. This is what the
 * species/individual split was built for.
 *
 * Wallet state is read only through js/wallet.js. This page does not know,
 * and must not care, whether there is a chain behind it.
 */

import { createCard, setArtManifest } from "./card.js";
import { loadRoster } from "./data.js";
import { mountChrome } from "./chrome.js";
import {
  connect,
  getHoldings,
  subscribe,
  truncateAddress,
} from "./wallet.js";
import { validateRoll } from "./roll.js";

const countEl = document.getElementById("deck-count");
const bodyEl = document.getElementById("deck-body");

mountChrome("deck");

let speciesById = new Map();
let season = 1;
let order = [];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/* -------------------------------------------------------- empty state --
   "Wallet" is product vocabulary, not lore. The copy can use the tangle for
   what the creatures ARE, but must not imply the reader mines them. */
function renderDisconnected() {
  countEl.textContent = "";
  bodyEl.replaceChildren();

  const panel = el("div", "deck-empty framed cut");
  const inner = el("div", "framed__in cut");

  const mark = el("div", "deck-empty__mark");
  mark.setAttribute("aria-hidden", "true");

  inner.append(
    mark,
    el("h3", null, "Connect your wallet to see what you've pulled from the tangle"),
    el(
      "p",
      null,
      "Your Daglings live on Kaspa, not on this site — connect and this page " +
        "reads them straight off the chain."
    )
  );

  const btn = el("button", "btn btn--primary cut", "Connect Wallet");
  btn.type = "button";
  btn.addEventListener("click", () => connect().catch(() => {}));
  inner.append(btn);

  panel.append(inner);
  bodyEl.append(panel);
}

/* ------------------------------------------------------------ holdings -- */
async function renderConnected(address) {
  const holdings = await getHoldings();

  countEl.textContent =
    `${holdings.length} ${holdings.length === 1 ? "Dagling" : "Daglings"} · ` +
    `connected as ${truncateAddress(address)}`;

  bodyEl.replaceChildren();

  if (!holdings.length) {
    bodyEl.append(
      el(
        "p",
        "empty",
        "Nothing here yet. Daglings you open will show up on this page."
      )
    );
    return;
  }

  const grid = el("div", "grid");
  for (const holding of holdings) {
    const species = speciesById.get(holding.speciesId);
    if (!species) continue; // a holding for a species this build does not know

    // The component renders whatever roll it is handed, so a bad holding
    // would print silently. Say so in the console instead.
    const errors = validateRoll(species, holding.roll);
    if (errors.length) {
      console.warn(`[deck] illegal roll on ${holding.serial}:`, errors.join("; "));
    }

    const cell = el("div", "deck-cell");
    const card = createCard(species, holding.roll, {
      finish: holding.finish,
      season,
      number: order.indexOf(holding.speciesId) + 1,
    });

    const scene = el("div", "tilt-scene");
    const tilt = el("div", "tilt");
    tilt.setAttribute("data-tilt", "");
    tilt.append(card);
    scene.append(tilt);

    cell.append(scene, el("p", "deck-cell__serial", holding.serial));
    grid.append(cell);
  }
  bodyEl.append(grid);
}

/* ----------------------------------------------------------- bootstrap -- */
try {
  const data = await loadRoster();
  season = data.season;
  order = data.species.map((s) => s.id);
  speciesById = new Map(data.species.map((s) => [s.id, s]));
} catch (err) {
  setArtManifest({});
  countEl.textContent = `Could not read the roster — ${err.message}`;
}

// Re-renders on connect, disconnect and the restored-session bootstrap.
subscribe((state) => {
  if (state.connected) renderConnected(state.address);
  else renderDisconnected();
});
