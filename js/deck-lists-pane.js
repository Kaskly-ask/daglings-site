/**
 * DAGLINGS — the Community decks pane.
 *
 * The view for `js/decklists.js`. Published lists, each with how much of it this
 * wallet is already holding, and one button that turns a list into a deck in the
 * builder.
 *
 * ==========================================================================
 * IT NEVER POINTS AT THE SHOP.
 * ==========================================================================
 *
 * "You own 34/50" is one step from "buy the other 16", and taking that step would
 * turn rec 18 — which is about lowering the builder's barrier — into the in-flow
 * purchase prompt rec 9 exists to remove. So the missing cards are listed as
 * things to look out for, there is no price anywhere, and the only action is
 * "start this in the builder". `scripts/decklists.test.mjs` fails on a shop link
 * or a money-shaped string in here.
 *
 * ==========================================================================
 * AND IT BUILDS WHAT YOU HAVE, NOT WHAT YOU DO NOT.
 * ==========================================================================
 *
 * Starting a list creates a real deck containing the cards this wallet actually
 * holds — 34 of 50 if that is what there is. `js/decks.js` stores an invalid deck
 * on purpose ("building is a process, and a builder that refused to remember 37
 * cards until you found the other 13 would be unusable"), so a partial deck is a
 * starting point rather than a failure, and the builder's own count already says
 * where it stands.
 */

import { ownedAgainst, serialsFor } from "./decklists.js";
import { createDeck, commitDeck, DECK_SIZE } from "./decks.js";
import { squareThumbUrl } from "./card.js";

const el = (tag, className, text) => {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
};

/**
 * @param {object} o
 * @param {HTMLElement} o.mount
 * @param {Array} o.decks            from loadDecklists()
 * @param {Array} o.holdings         this wallet's cards
 * @param {Map} o.speciesById
 * @param {string|null} o.address
 * @param {(deckId: string) => void} o.onStarted  called after a list is copied
 *   into the builder, so the page can switch tabs to it
 */
export function renderLists({ mount, decks, holdings, speciesById, address, onStarted }) {
  if (!mount) return;

  const head = el("div", "lists__head");
  head.append(
    el("h3", "lists__title", "Decks to start from"),
    el(
      "p",
      "lists__lead",
      "Fifty-card lists that play. Each one shows how much of it you are already " +
        "holding — start one and the builder fills in what you have."
    )
  );

  const wrap = el("div", "lists");
  for (const deck of decks) {
    wrap.append(card(deck, { holdings, speciesById, address, onStarted }));
  }

  if (!decks.length) {
    wrap.append(el("p", "lists__none", "No lists to show."));
  }

  /* The submission half of rec 18 is not built, and the pane says so rather than
     implying these three are all there will ever be. */
  const note = el(
    "p",
    "lists__note",
    "These are house lists. Player-submitted decks are not open yet — when they " +
      "are, they will be moderated before they land here."
  );

  mount.replaceChildren(head, wrap, note);
}

function card(deck, { holdings, speciesById, address, onStarted }) {
  const own = ownedAgainst(deck, holdings);

  const box = el("article", "lists__deck framed cut");
  const inner = el("div", "framed__in cut");

  inner.append(
    el("h4", "lists__name", deck.name),
    el("p", "lists__by", `by ${deck.author}`),
    el("p", "lists__blurb", deck.blurb)
  );

  /* THE OVERLAY. A count of slots, a bar, and nothing about money. */
  const meter = el("div", "lists__meter");
  meter.setAttribute("role", "img");
  meter.setAttribute("aria-label", `You hold ${own.owned} of ${own.size} cards in this list`);
  const fill = el("i", "lists__meter-fill");
  fill.style.width = `${Math.round((own.owned / own.size) * 100)}%`;
  meter.append(fill);

  const count = el("p", "lists__count");
  count.append(
    el("strong", null, `${own.owned}/${own.size}`),
    document.createTextNode(
      own.complete
        ? " — you can build all of it."
        : ` — ${own.needed} still to find.`
    )
  );
  inner.append(count, meter);

  /* The species in the list, as thumbnails, so it is a deck somebody can look at
     rather than a name and a number. The ones this wallet is short of are dimmed
     and titled with how many — a thing to look out for, not a thing to go and
     buy. */
  const short = new Map(own.missing.map((m) => [m.speciesId, m.short]));
  const strip = el("ul", "lists__strip");
  for (const [id, want] of Object.entries(deck.cards)) {
    const sp = speciesById.get(id);
    if (!sp) continue;
    const li = el("li", "lists__chip");
    if (short.has(id)) li.classList.add("is-short");
    const img = el("img", "lists__art");
    img.src = squareThumbUrl(sp);
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.width = 48;
    img.height = 48;
    li.append(img);
    if (want > 1) li.append(el("span", "lists__x", `x${want}`));
    li.title = short.has(id)
      ? `${sp.name} — ${short.get(id)} of ${want} still to find`
      : `${sp.name} — you have ${want}`;
    strip.append(li);
  }
  inner.append(strip);

  const start = el("button", "btn btn--primary cut", "Start this in the builder");
  start.type = "button";
  start.disabled = !address;
  start.addEventListener("click", () => {
    start.disabled = true;
    start.textContent = "Starting…";
    const made = startList(address, deck, holdings);
    if (!made) {
      start.textContent = "Couldn't start it";
      start.disabled = false;
      return;
    }
    onStarted?.(made);
  });
  inner.append(start);

  if (!address) {
    inner.append(
      el("p", "lists__hint", "Connect a wallet to start a deck from this list.")
    );
  }

  box.append(inner);
  return box;
}

/**
 * Copy a list into a new deck of this wallet's own cards.
 *
 * WHAT IT CAN FILL AND NOTHING ELSE. `js/decks.js` stores a short deck
 * deliberately, so 34 of 50 is a real starting point — and the builder's own count
 * says where it stands, which is better than this pane inventing a second place to
 * say it.
 *
 * @returns {string|null} the new deck's id
 */
function startList(address, deck, holdings) {
  try {
    /* `createDeck` answers `{ state, deck }`, not a deck — and it is the only
       function in js/decks.js that does, because it has to report the new deck AND
       the state it landed in (making the FIRST deck also makes it active). */
    const { deck: made } = createDeck(address, deck.name) ?? {};
    if (!made?.id) return null;

    /* `commitDeck` takes a WORKING COPY — `{ name, cards }` — rather than a bare
       serial list, because it is the builder's save and a save carries the name
       too. Handing it an array would set `deck.cards` to an array's spread and
       leave the name undefined. */
    const serials = serialsFor(deck, holdings).slice(0, DECK_SIZE);
    commitDeck(address, made.id, { name: made.name, cards: serials });
    return made.id;
  } catch (e) {
    console.warn(`[decklists] could not start "${deck.name}": ${e.message}`);
    return null;
  }
}
