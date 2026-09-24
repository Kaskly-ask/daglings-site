/**
 * DAGLINGS — the deck builder.
 *
 * Two panes over one wallet: everything you hold on the left, the deck you
 * are building on the right, tap to move a card between them. Nothing is
 * actually moved — a decklist is a list of serials (see js/decks.js), so a
 * card in a deck is still sitting in your wallet and can be listed in another
 * deck at the same time. The collection pane marks what the current deck has
 * rather than hiding it, so the answer to "where did that card go" is always
 * on screen.
 *
 * A card's click here is ADD or REMOVE, so the cards are built with
 * `showcase: false` and the enlarged view is offered from its own control —
 * the same seam the battle table uses, via js/card-viewer.js.
 *
 * This module owns no truth. Holdings come from the page, which reads the
 * wallet; decklists come from js/decks.js. It renders them and calls back.
 */

import { createCard, watchFoils } from "./card.js";
import { tilted } from "./tilt.js";
import { viewCard } from "./card-viewer.js";
import {
  DEFAULT_SORT,
  TYPE_ORDER,
  buildSortControl,
  groupByType,
  sortCards,
} from "./card-sort.js";
import {
  DECK_SIZE,
  addCard,
  createDeck,
  deleteDeck,
  duplicateDeck,
  loadDecks,
  removeCard,
  renameDeck,
  setActiveDeck,
  validateDeck,
} from "./decks.js";
import { PER_PAGE, buildPager, pageFromUrl, setPageInUrl, slicePage } from "./paginate.js";

/** The collection pane's page lives in ?cpage=, so it cannot collide with
    My cards' own ?page=. Both tabs are on one URL. */
const PAGE_PARAM = "cpage";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function button(label, className, onClick, { disabled = false, title = "" } = {}) {
  const b = el("button", className, label);
  b.type = "button";
  b.disabled = disabled;
  if (title) b.title = title;
  if (!disabled) b.addEventListener("click", onClick);
  return b;
}

/**
 * @param {{host: HTMLElement, speciesById: Map, order: string[], season: number}} ctx
 */
export function createBuilder({ host, speciesById, order, season }) {
  let address = null;
  let connected = false;
  let holdings = [];
  let lockedSerials = new Set();

  let state = { decks: [], activeId: null };
  let currentId = null;

  let collSort = DEFAULT_SORT;
  let deckSort = DEFAULT_SORT;
  let grouped = false;

  const foils = watchFoils();

  /* ------------------------------------------------------------ helpers */
  const bySerial = () => new Map(holdings.map((h) => [h.serial, h]));
  const current = () => state.decks.find((d) => d.id === currentId) ?? null;

  function reload() {
    state = loadDecks(address);
    if (!state.decks.some((d) => d.id === currentId)) {
      currentId = state.activeId ?? state.decks[0]?.id ?? null;
    }
  }

  /** What a card was, remembered so a deck can name one it has since lost. */
  function labelFor(h) {
    const sp = speciesById.get(h.speciesId);
    const finish = h.finish === "plain" ? "Blue" : h.finish[0].toUpperCase() + h.finish.slice(1);
    return `${sp?.name ?? h.speciesId} · Lv ${h.roll.level} · ${finish}`;
  }

  function cardNode(h, { inDeck, onPick, pickLabel, markInDeck = false }) {
    const species = speciesById.get(h.speciesId);
    if (!species) return el("div", "dkcard dkcard--gone", h.serial);

    const card = createCard(species, h.roll, {
      finish: h.finish,
      season,
      number: order.indexOf(h.speciesId) + 1,
      sizes: "170px",
      // The click is the move. The viewer is the button below.
      showcase: false,
    });

    const wrap = el("div", `dkcard${inDeck ? " is-in" : ""}`);
    const scene = tilted(card);
    wrap.append(scene);

    // The whole card is the control, so it carries the role and the label —
    // not a wrapper around it, which screen readers would announce twice.
    card.setAttribute("role", "button");
    card.tabIndex = 0;
    card.setAttribute("aria-pressed", String(inDeck));
    card.setAttribute("aria-label", `${pickLabel}: ${labelFor(h)}`);
    const fire = () => onPick(h);
    card.addEventListener("click", fire);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fire();
      }
    });

    /* Only the COLLECTION pane badges this. In the deck pane every card is in
       the deck, so the badge would say nothing and cover the name saying it. */
    if (inDeck && markInDeck) {
      const mark = el("span", "dkcard__in", "In deck");
      mark.setAttribute("aria-hidden", "true");
      scene.append(mark);
    }
    if (lockedSerials.has(h.serial)) {
      const t = el("span", "dkcard__trade", "In trade");
      t.title = "Committed to an active trade. Still yours, so it can still be in a deck.";
      scene.append(t);
    }

    const view = button("View", "dkcard__view", (e) => {
      // Never let looking at a card also move it.
      e.stopPropagation();
      viewCard(species, h.roll, {
        finish: h.finish,
        season,
        number: order.indexOf(h.speciesId) + 1,
      });
    });
    view.setAttribute("aria-label", `Look at ${labelFor(h)} up close`);
    scene.append(view);

    wrap.append(el("p", "dkcard__serial", h.serial));
    foils.observe(card);
    return wrap;
  }

  /* ------------------------------------------------------------- the bar */
  function renderBar() {
    const bar = el("div", "builder__bar framed cut");
    const inner = el("div", "framed__in cut");

    if (!state.decks.length) {
      inner.append(
        el("h3", null, "No decks yet"),
        el(
          "p",
          "builder__note",
          `A play deck is exactly ${DECK_SIZE} cards. Start one and add cards from your collection below.`
        ),
        button("Start a deck", "btn btn--primary cut", () => {
          const { deck } = createDeck(address);
          currentId = deck.id;
          reload();
          render();
        })
      );
      bar.append(inner);
      return bar;
    }

    const deck = current();

    const pick = el("select", "builder__select cut");
    pick.setAttribute("aria-label", "Which deck to edit");
    for (const d of state.decks) {
      const o = el("option", null, `${d.name} · ${d.cards.length}/${DECK_SIZE}${d.id === state.activeId ? " · active" : ""}`);
      o.value = d.id;
      o.selected = d.id === currentId;
      pick.append(o);
    }
    pick.addEventListener("change", () => {
      currentId = pick.value;
      // A different deck is a different collection view; page 1 of it.
      setPageInUrl(1, { param: PAGE_PARAM, replace: true });
      render();
    });

    const actions = el("div", "builder__actions");
    actions.append(
      button("New", "btn btn--small cut", () => {
        const { deck: made } = createDeck(address);
        currentId = made.id;
        reload();
        render();
      }),
      button("Rename", "btn btn--small cut", () => {
        const next = prompt("Name this deck", deck.name);
        if (next == null) return;
        renameDeck(address, deck.id, next);
        reload();
        render();
      }),
      button("Duplicate", "btn btn--small cut", () => {
        const { deck: copy } = duplicateDeck(address, deck.id);
        if (copy) currentId = copy.id;
        reload();
        render();
      }),
      button("Delete", "btn btn--small cut", () => {
        if (!confirm(`Delete "${deck.name}"? The cards stay in your wallet.`)) return;
        deleteDeck(address, deck.id);
        currentId = null;
        reload();
        render();
      })
    );

    const owned = new Set(bySerial().keys());
    const check = validateDeck(deck, owned);
    const isActive = state.activeId === deck.id;

    const activeBtn = button(
      isActive ? "Active deck" : "Set as active",
      `btn btn--small cut${isActive ? " is-on" : ""}`,
      () => {
        setActiveDeck(address, deck.id);
        reload();
        render();
      },
      {
        disabled: isActive,
        title: isActive
          ? "The battle tab plays this deck."
          : "The battle tab will play this deck.",
      }
    );

    const status = el("div", `builder__status${check.valid ? " is-ok" : " is-bad"}`);
    status.append(
      el("b", "builder__count", `${check.size}/${DECK_SIZE}`),
      el("span", null, check.valid ? "Ready to play" : check.reason)
    );

    const chooseRow = el("div", "builder__row");
    chooseRow.append(pick, actions);

    // The active-deck control reads as part of the status — "this many cards,
    // ready or not, and this is the one the battle tab will play" — so the
    // two share a row rather than the button sitting with the edit actions.
    const statusRow = el("div", "builder__row builder__row--status");
    statusRow.append(status, activeBtn);

    inner.append(chooseRow, statusRow);
    bar.append(inner);
    return bar;
  }

  /* ------------------------------------------------- collection (left) */
  function renderCollection(deck) {
    const pane = el("section", "pane pane--collection");
    const inDeck = new Set(deck?.cards ?? []);

    const head = el("div", "pane__head");
    head.append(
      el("h3", null, "Your collection"),
      el("span", "pane__count", `${holdings.length} card${holdings.length === 1 ? "" : "s"}`)
    );
    pane.append(head);

    pane.append(
      buildSortControl(collSort, (id) => {
        collSort = id;
        // A re-sort makes the current page mean something different, so it
        // goes back to the top rather than stranding the reader mid-order.
        setPageInUrl(1, { param: PAGE_PARAM, replace: true });
        render();
      })
    );

    if (!holdings.length) {
      pane.append(el("p", "empty", "Nothing to build with yet. Open a pack and it will show up here."));
      return pane;
    }
    if (!deck) {
      pane.append(el("p", "empty", "Start a deck above, then tap cards here to add them."));
      return pane;
    }

    const sorted = sortCards(holdings, collSort, speciesById);
    const page = slicePage(sorted, pageFromUrl(PAGE_PARAM), PER_PAGE);
    if (page.clamped) setPageInUrl(page.page, { param: PAGE_PARAM, replace: true });

    const go = (n) => {
      setPageInUrl(n, { param: PAGE_PARAM });
      render();
      // render() rebuilds the pane, so `pane` above is detached by now —
      // scroll the NEW one, or nothing moves.
      host.querySelector(".pane--collection")?.scrollIntoView({ block: "start" });
    };

    const grid = el("div", "dkgrid");
    for (const h of page.items) {
      grid.append(
        cardNode(h, {
          inDeck: inDeck.has(h.serial),
          markInDeck: true,
          pickLabel: inDeck.has(h.serial) ? "Remove from deck" : "Add to deck",
          onPick: (card) => {
            if (inDeck.has(card.serial)) removeCard(address, deck.id, card.serial);
            else addCard(address, deck.id, card.serial, labelFor(card));
            reload();
            render();
          },
        })
      );
    }

    const top = buildPager(page, go, { label: "Collection pages, top", noun: "cards" });
    const bottom = buildPager(page, go, { label: "Collection pages, bottom", noun: "cards" });
    if (top) pane.append(top);
    pane.append(grid);
    if (bottom) pane.append(bottom);
    return pane;
  }

  /* ------------------------------------------------------- deck (right) */
  function renderDeckPane(deck) {
    const pane = el("section", "pane pane--deck");
    if (!deck) return pane;

    const owned = bySerial();
    const check = validateDeck(deck, new Set(owned.keys()));

    const head = el("div", "pane__head");
    head.append(
      el("h3", null, deck.name),
      el("span", `pane__count${check.valid ? " is-ok" : " is-bad"}`, `${check.size}/${DECK_SIZE}`)
    );
    pane.append(head);

    pane.append(
      buildSortControl(
        deckSort,
        (id) => {
          deckSort = id;
          render();
        },
        {
          extra: [
            {
              id: "group",
              label: "Group by type",
              on: grouped,
              onToggle: () => {
                grouped = !grouped;
                render();
              },
            },
          ],
        }
      )
    );

    if (!deck.cards.length) {
      pane.append(el("p", "empty", "Empty. Tap cards in your collection to add them."));
      return pane;
    }

    /* Cards the wallet no longer holds come FIRST and loudly. They are the
       only thing standing between this deck and being playable, and burying
       them in sort order would hide the one thing to act on. */
    if (check.missing.length) {
      const warn = el("div", "dkgone");
      warn.append(
        el("h4", null, `${check.missing.length} card${check.missing.length === 1 ? "" : "s"} no longer in your wallet`),
        el(
          "p",
          null,
          "Traded away or otherwise moved. The deck cannot be played until each one is removed or replaced."
        )
      );
      const list = el("div", "dkgone__list");
      for (const serial of check.missing) {
        const row = el("div", "dkgone__row");
        row.append(
          el("span", "dkgone__name", deck.labels[serial] ?? "Unknown card"),
          el("span", "dkgone__serial", serial),
          button("Remove", "btn btn--small cut", () => {
            removeCard(address, deck.id, serial);
            reload();
            render();
          })
        );
        list.append(row);
      }
      warn.append(list);
      pane.append(warn);
    }

    const held = deck.cards.map((s) => owned.get(s)).filter(Boolean);
    const sorted = sortCards(held, deckSort, speciesById);

    const makeGrid = (items) => {
      const grid = el("div", "dkgrid dkgrid--deck");
      for (const h of items) {
        grid.append(
          cardNode(h, {
            inDeck: true,
            pickLabel: "Remove from deck",
            onPick: (card) => {
              removeCard(address, deck.id, card.serial);
              reload();
              render();
            },
          })
        );
      }
      return grid;
    };

    if (grouped) {
      for (const g of groupByType(sorted, speciesById)) {
        const h4 = el("h4", "dkgroup", g.type);
        h4.append(el("span", "dkgroup__n", String(g.items.length)));
        pane.append(h4, makeGrid(g.items));
      }
    } else {
      pane.append(makeGrid(sorted));
    }

    pane.append(renderSummary(held));
    return pane;
  }

  /* ------------------------------------------------------------ summary */
  function renderSummary(held) {
    const box = el("div", "dksummary framed cut");
    const inner = el("div", "framed__in cut");
    inner.append(el("h4", null, "This deck"));

    if (!held.length) {
      inner.append(el("p", "builder__note", "Nothing to summarise yet."));
      box.append(inner);
      return box;
    }

    /* --- by type --- */
    const byType = new Map(TYPE_ORDER.map((t) => [t, 0]));
    for (const h of held) {
      const t = speciesById.get(h.speciesId)?.type;
      if (byType.has(t)) byType.set(t, byType.get(t) + 1);
    }
    const peakType = Math.max(1, ...byType.values());
    const types = el("div", "dkstat");
    types.append(el("p", "dkstat__title", "Types"));
    for (const [t, n] of byType) {
      const row = el("div", "dkstat__row");
      const bar = el("span", "dkstat__bar");
      bar.style.setProperty("--w", `${(n / peakType) * 100}%`);
      bar.style.setProperty("--tone", `var(--t-${t.toLowerCase()})`);
      row.append(el("span", "dkstat__key", t), bar, el("span", "dkstat__n", String(n)));
      types.append(row);
    }

    /* --- level curve --- */
    const curve = new Array(16).fill(0);
    for (const h of held) {
      const l = h.roll.level;
      if (l >= 1 && l <= 16) curve[l - 1] += 1;
    }
    const peakLevel = Math.max(1, ...curve);
    const levels = el("div", "dkstat");
    levels.append(el("p", "dkstat__title", "Level curve"));
    const bars = el("div", "dkcurve");
    curve.forEach((n, i) => {
      const b = el("i", n ? "is-on" : null);
      b.style.setProperty("--h", `${n ? 8 + (n / peakLevel) * 92 : 4}%`);
      b.title = `Level ${i + 1}: ${n} card${n === 1 ? "" : "s"}`;
      bars.append(b);
    });
    const scaleEnds = el("div", "dkcurve__ends");
    scaleEnds.append(el("span", null, "1"), el("span", null, "16"));
    levels.append(bars, scaleEnds);

    /* --- roll shape ---
       atk > def is a striker, def > atk is a wall, equal is neither. The
       third bucket is shown rather than folded into one side, because an
       even split is a real and common roll and hiding it would make the
       other two numbers lie. */
    let attack = 0;
    let defense = 0;
    let even = 0;
    for (const h of held) {
      if (h.roll.atk > h.roll.def) attack += 1;
      else if (h.roll.def > h.roll.atk) defense += 1;
      else even += 1;
    }
    const shape = el("div", "dkstat");
    shape.append(el("p", "dkstat__title", "Roll shape"));
    const split = el("div", "dkshape");
    for (const [label, n, tone] of [
      ["Attack-heavy", attack, "var(--t-heat)"],
      ["Even", even, "var(--faint)"],
      ["Defense-heavy", defense, "var(--t-coolant)"],
    ]) {
      const cell = el("div", "dkshape__cell");
      cell.style.setProperty("--tone", tone);
      cell.append(el("b", null, String(n)), el("span", null, label));
      split.append(cell);
    }
    shape.append(split);

    inner.append(types, levels, shape);
    box.append(inner);
    return box;
  }

  /* ------------------------------------------------------------- render */
  function render() {
    foils.disconnect();
    host.replaceChildren();

    if (!connected) {
      host.append(
        el("p", "empty", "Connect your wallet to build a deck from what you hold.")
      );
      return;
    }

    const deck = current();
    const owned = new Set(bySerial().keys());

    host.append(renderBar());

    if (deck) {
      // Mobile stacks the two panes, so the count has to follow you down the
      // collection. Sticky rather than fixed: it belongs to the builder, not
      // to the viewport, and must not sit over the page footer.
      const check = validateDeck(deck, owned);
      const sticky = el("div", `builder__sticky${check.valid ? " is-ok" : " is-bad"}`);
      sticky.append(
        el("b", null, `${check.size}/${DECK_SIZE}`),
        el("span", null, deck.name)
      );
      host.append(sticky);
    }

    const panes = el("div", "builder__panes");
    panes.append(renderCollection(deck), renderDeckPane(deck));
    host.append(panes);
  }

  /* ---------------------------------------------------------------- api */
  return {
    setWallet(next) {
      connected = next.connected;
      address = next.address;
      if (!connected) {
        holdings = [];
        state = { decks: [], activeId: null };
        currentId = null;
      } else {
        reload();
      }
    },
    setHoldings(next, locked = new Set()) {
      holdings = next;
      lockedSerials = locked;
    },
    render,
    /** So the page can re-page the collection from a popstate. */
    pageParam: PAGE_PARAM,
  };
}
