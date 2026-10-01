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
 *
 * ==========================================================================
 * A CARD IS BUILT ONCE AND THEN MOVED, NEVER REBUILT.
 *
 * Every tap in here changes the deck, and `render()` redraws both panes. That
 * used to mean throwing away every card node and constructing fifty-odd new
 * ones — each a deep subtree with its own listeners, its own tilt and its own
 * foil — and it got worse every tap, because nothing was torn down: the tilt
 * left a listener on a page-lifetime media query that held the detached card
 * alive. Measured over twenty taps (`npm run perf:deck`): +8,830 listeners,
 * +1,210 of them on the media query, and +2,460 DOM nodes that SURVIVED A
 * FORCED COLLECTION. That last number is the one that says "leak" rather than
 * "garbage".
 *
 * So the node for a serial is cached per pane and reused. `render()` still
 * rebuilds the panes' structure — that is cheap and keeps sorting, grouping
 * and paging as one simple path — but appending a node that already exists
 * MOVES it, so the cards themselves are never constructed twice. What changes
 * about a card between renders (in-deck, the badges, the label) is written
 * onto the node it already has.
 *
 * Two consequences worth knowing if you edit this:
 *
 *   1. A CACHED NODE'S LISTENER IS ATTACHED ONCE, so it must not close over
 *      the deck, the holdings or anything else that changes. It closes over
 *      the SERIAL and reads the rest at call time. A closure over `deck` here
 *      would go stale the first time the deck changed and the bug would look
 *      like "the wrong card came out".
 *   2. THE CACHE IS EVICTED WHEN HOLDINGS CHANGE, or a card that left the
 *      wallet would keep its node forever.
 *
 * And the cards here are STILL: no cursor tilt, no idle sway, no travelling
 * foil. See `staticScene` in js/tilt.js and `animate: false` in js/card.js.
 * ==========================================================================
 */

import { createCard } from "./card.js";
import { staticScene } from "./tilt.js";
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
  clearDraft,
  commitDeck,
  createDeck,
  deleteDeck,
  duplicateDeck,
  loadDecks,
  readDraft,
  saveDraft,
  setActiveDeck,
  validateDeck,
} from "./decks.js";
import { PER_PAGE, buildPager, pageFromUrl, setPageInUrl, slicePage } from "./paginate.js";
import { el } from "./dom.js";

/** The collection pane's page lives in ?cpage=, so it cannot collide with
    My cards' own ?page=. Both tabs are on one URL. */
const PAGE_PARAM = "cpage";

function button(label, className, onClick, { disabled = false, title = "" } = {}) {
  const b = el("button", className, label);
  b.type = "button";
  b.disabled = disabled;
  if (title) b.title = title;
  /* ALWAYS ATTACHED, even when it starts disabled. A disabled button fires no
     click, so the guard was doing nothing the platform was not already doing —
     and it broke the moment a button could be enabled later without being
     rebuilt. Save starts disabled (nothing to save yet) and is enabled in
     place by syncSave(); with the old guard it became pressable and inert. */
  b.addEventListener("click", onClick);
  return b;
}

/**
 * @param {{host: HTMLElement, speciesById: Map, order: string[], season: number}} ctx
 */
export function createBuilder({ host, speciesById, order, season, dev = false, seedDev = null }) {
  let address = null;
  let connected = false;
  let holdings = [];
  let lockedSerials = new Set();

  let state = { decks: [], activeId: null };
  let currentId = null;

  let collSort = DEFAULT_SORT;
  /** The collection pane's find box. In memory, like the sort. */
  let collQuery = "";
  let deckSort = DEFAULT_SORT;
  let grouped = false;

  /* ================================================================
   * SAVE IS AUTHORITATIVE. The builder edits a WORKING COPY.
   * ================================================================
   * Tapping a card changes `working` and nothing else. The stored deck —
   * js/decks.js, and therefore the battle tab, the campaign and every other
   * reader — does not move until Save is pressed. So "Unsaved" means what it
   * says: this edit exists only here, and closing the tab would lose it.
   *
   * THREE CONSEQUENCES, and each is a place this can go wrong:
   *
   *  1. EVERY READ OF "the deck being edited" MUST BE `working`, not
   *     `current()`. `current()` is the stored deck and is now a different
   *     thing — it is what Save would overwrite and what My decks lists. Mixing
   *     them is how a builder shows you one deck and plays another.
   *  2. THE DRAFT IS NOT THE DECK. `working` is mirrored to localStorage on
   *     every change purely so a crash cannot eat the edit, and it is offered
   *     back on reopen rather than applied. See js/decks.js.
   *  3. LEAVING HAS TO ASK. Switching decks, switching tabs, closing the
   *     page — each is a way to lose an in-memory edit, so each prompts.
   */
  let working = null;      // { id, name, cards[], labels{} } or null
  let savedFlashUntil = 0;
  let savedTimer = 0;

  /** The stored deck as a working copy. */
  const toWorking = (d) =>
    d ? { id: d.id, name: d.name, cards: [...d.cards], labels: { ...(d.labels ?? {}) } } : null;

  /** What an edit can change, compared by value. Order matters; a deck is a list. */
  const shape = (d) => (d ? JSON.stringify({ name: d.name, cards: d.cards }) : null);

  /** Is there an edit that only exists in memory? */
  const isDirty = () => !!working && shape(working) !== shape(current());

  /** The deck the panes render: the working copy, falling back to the store. */
  const editing = () => working ?? current();

  /** Mirror the working copy, so a crash cannot eat it. Never the stored deck. */
  function mirror() {
    if (working && address) saveDraft(address, working.id, working);
  }

  /**
   * Load a stored deck into the builder, offering any draft back first.
   *
   * THE DRAFT IS OFFERED, NEVER APPLIED. Silently restoring would mean a deck
   * that looks different from the one the reader saved, with nothing to say
   * why — and they may well have abandoned that edit on purpose.
   */
  function loadWorking(id, { offerDraft = true } = {}) {
    const stored = state.decks.find((d) => d.id === id) ?? null;
    working = toWorking(stored);
    if (!stored || !offerDraft) return;

    const draft = readDraft(address, id);
    if (!draft || shape(draft) === shape(stored)) {
      // Nothing to offer, or the draft says exactly what the store already does.
      if (draft) clearDraft(address, id);
      return;
    }
    const when = new Date(draft.at ?? Date.now()).toLocaleString();
    const ok = confirm(
      `"${stored.name}" has unsaved changes from ${when}.\n\n` +
        `Stored: ${stored.cards.length} cards. Unsaved: ${draft.cards.length} cards.\n\n` +
        `Restore the unsaved changes?`
    );
    if (ok) working = { id, name: draft.name, cards: [...draft.cards], labels: { ...(stored.labels ?? {}) } };
    else clearDraft(address, id);
  }

  /** Is the My decks panel showing? Docked on a wide screen, a drawer below. */
  let decksOpen = false;

  /* The built card nodes, per pane, keyed by serial. A card can be in both
     panes at once — the collection shows it badged rather than hiding it — so
     the two panes need their own node for the same serial. */
  const cache = { coll: new Map(), deck: new Map() };

  /** Drop nodes for serials that are no longer held. */
  function evict(keep) {
    for (const map of [cache.coll, cache.deck]) {
      for (const serial of [...map.keys()]) {
        if (!keep.has(serial)) map.delete(serial);
      }
    }
  }

  /* ------------------------------------------------------------ helpers */
  const bySerial = () => new Map(holdings.map((h) => [h.serial, h]));
  const current = () => state.decks.find((d) => d.id === currentId) ?? null;

  function reload() {
    state = loadDecks(address);
    if (!state.decks.some((d) => d.id === currentId)) {
      currentId = state.activeId ?? state.decks[0]?.id ?? null;
      loadWorking(currentId);
    } else if (!working || working.id !== currentId) {
      loadWorking(currentId);
    }
  }

  /** Write the working copy to the store. What Save does, and only Save. */
  function saveNow() {
    if (!working) return;
    state = commitDeck(address, working.id, working);
    working = toWorking(state.decks.find((d) => d.id === working.id));
    clearTimeout(savedTimer);
    savedFlashUntil = Date.now() + 1500;
    render();
    savedTimer = setTimeout(() => {
      savedFlashUntil = 0;
      render();
    }, 1500);
  }

  /**
   * Anything that would leave this edit behind has to come through here.
   *
   * SAVE, DISCARD OR STAY — three answers, so it is two prompts rather than a
   * confirm(). `confirm` has two buttons and this question has three, and
   * collapsing "discard" into "cancel" is how somebody loses an edit by
   * pressing the thing that looked like "no".
   *
   * @returns {boolean} true if it is safe to go on
   */
  function leaveGuard(what = "leave this deck") {
    if (!isDirty()) return true;
    const d = current();
    const save = confirm(
      `"${working.name}" has unsaved changes — ${working.cards.length} cards ` +
        `against ${d?.cards.length ?? 0} stored.\n\n` +
        `OK to SAVE them, or Cancel to decide what else to do.`
    );
    if (save) {
      saveNow();
      return true;
    }
    const discard = confirm(
      `Discard the unsaved changes to "${working.name}" and ${what}?\n\n` +
        `OK to DISCARD, Cancel to keep editing.`
    );
    if (!discard) return false;
    clearDraft(address, working.id);
    working = toWorking(current());
    return true;
  }

  /** Open a deck in the builder, asking first if the current one has an edit. */
  function openDeck(id, { ask = true } = {}) {
    if (id === currentId) return true;
    if (ask && !leaveGuard("open the other deck")) return false;
    currentId = id;
    loadWorking(id);
    // A different deck is a different collection view; page 1 of it.
    setPageInUrl(1, { param: PAGE_PARAM, replace: true });
    render();
    return true;
  }

  /** What a card was, remembered so a deck can name one it has since lost. */
  function labelFor(h) {
    const sp = speciesById.get(h.speciesId);
    const finish = h.finish === "plain" ? "Blue" : h.finish[0].toUpperCase() + h.finish.slice(1);
    return `${sp?.name ?? h.speciesId} · Lv ${h.roll.level} · ${finish}`;
  }

  /**
   * The node for one card in one pane. Built once, then updated in place.
   *
   * @param {"coll"|"deck"} pane
   * @param {object} h        the holding
   * @param {boolean} inDeck  is this serial in the current deck
   */
  function cardNode(pane, h, inDeck) {
    const species = speciesById.get(h.speciesId);
    if (!species) return el("div", "dkcard dkcard--gone", h.serial);

    const markInDeck = pane === "coll";
    const existing = cache[pane].get(h.serial);
    if (existing) {
      update(existing, inDeck, markInDeck, h);
      return existing.wrap;
    }

    const card = createCard(species, h.roll, {
      finish: h.finish,
      season,
      number: order.indexOf(h.speciesId) + 1,
      sizes: "(max-width: 1200px) 150px, 181px", // measured: 101–181px
      // The click is the move. The viewer is the button below.
      showcase: false,
      // A grid of fifty. See the note at the top of this file.
      animate: false,
    });

    const wrap = el("div", "dkcard");
    const scene = staticScene(card);
    wrap.append(scene);

    // The whole card is the control, so it carries the role and the label —
    // not a wrapper around it, which screen readers would announce twice.
    card.setAttribute("role", "button");
    card.tabIndex = 0;

    /* THE LISTENER IS ATTACHED ONCE AND MUST NOT CLOSE OVER STATE. It knows
       the serial and asks for everything else when it fires — the deck it is
       acting on is whichever deck is current at the moment of the tap, not
       whichever one was current when this node happened to be built. */
    const fire = () => pick(pane, h.serial);
    card.addEventListener("click", fire);
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fire();
      }
    });

    /* Only the COLLECTION pane badges this. In the deck pane every card is in
       the deck, so the badge would say nothing and cover the name saying it. */
    const mark = el("span", "dkcard__in", "In deck");
    mark.setAttribute("aria-hidden", "true");
    mark.hidden = true;
    scene.append(mark);

    const trade = el("span", "dkcard__trade", "In trade");
    trade.title = "Committed to an active trade. Still yours, so it can still be in a deck.";
    trade.hidden = true;
    scene.append(trade);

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

    const entry = { wrap, card, mark, trade };
    cache[pane].set(h.serial, entry);
    update(entry, inDeck, markInDeck, h);
    return wrap;
  }

  /** Everything about a cached node that can change between renders. */
  function update(entry, inDeck, markInDeck, h) {
    entry.wrap.classList.toggle("is-in", inDeck);
    entry.card.setAttribute("aria-pressed", String(inDeck));
    entry.card.setAttribute(
      "aria-label",
      `${inDeck ? "Remove from deck" : "Add to deck"}: ${labelFor(h)}`
    );
    entry.mark.hidden = !(inDeck && markInDeck);
    entry.trade.hidden = !lockedSerials.has(h.serial);
  }

  /**
   * A tap on a card in either pane.
   *
   * One place, reading current state, so the two panes cannot disagree about
   * what a tap means — and so the listener above can be attached once.
   */
  function pick(pane, serial) {
    if (!working) return;
    const inDeck = working.cards.includes(serial);
    /* The collection toggles; the deck pane only ever removes. Tapping a card
       in the deck to add it again would be a no-op the reader could not see. */
    const removing = pane === "deck" || inDeck;
    /* IN MEMORY. Nothing here touches js/decks.js — Save does that, and only
       Save. The mirror below is crash protection and is never read back
       without being offered first. */
    if (removing) working.cards = working.cards.filter((s) => s !== serial);
    else {
      working.cards = [...working.cards, serial];
      const h = bySerial().get(serial);
      if (h) working.labels[serial] = labelFor(h);
    }
    mirror();
    // A tap moves ONE card. Redraw that, or fall back to the whole builder.
    if (!patch(serial, !removing)) render();
  }

  /**
   * The fast path: one card moved, so touch one card.
   *
   * A tap changes exactly one thing, and rebuilding both panes to show it means
   * detaching and re-inserting every card on screen — which is a full layout of
   * several thousand nodes for a class change and one insertion. That is what
   * "it gets slower with each click" felt like even after the cards themselves
   * stopped being rebuilt.
   *
   * RETURNS FALSE RATHER THAN GUESSING. Grouped-by-type, an empty deck, a deck
   * that has just become empty, a card the wallet no longer holds: each of them
   * changes the pane's STRUCTURE, not just its contents, and each hands back to
   * `render()`. A patch that tried to cover those would be a second renderer,
   * and the two would drift.
   */
  function patch(serial, added) {
    // THE WORKING COPY, not the store. See the note at the top of this file.
    const deck = editing();
    if (!deck || grouped) return false;

    const deckPane = host.querySelector(".pane--deck");
    const grid = deckPane?.querySelector(".dkgrid--deck");
    if (!deckPane || !grid) return false; // no grid yet: the empty state

    const owned = bySerial();
    const h = owned.get(serial);
    if (!h) return false;

    const held = deck.cards.map((s) => owned.get(s)).filter(Boolean);
    const sorted = sortCards(held, deckSort, speciesById);

    if (added) {
      const i = sorted.findIndex((x) => x.serial === serial);
      if (i < 0) return false;
      /* The grid is in `sorted` order and is one short, so the child sitting at
         index i right now is exactly the card this one goes in front of. */
      grid.insertBefore(cardNode("deck", h, true), grid.children[i] ?? null);
    } else {
      cache.deck.get(serial)?.wrap.remove();
      if (!grid.children.length) return false; // now empty: let render() say so
    }

    // The same card in the collection pane, if this page of it is showing.
    const inColl = cache.coll.get(serial);
    if (inColl?.wrap.isConnected) update(inColl, added, true, h);

    // The two places the count is printed, and the shape of the deck below it.
    const check = validateDeck(deck, new Set(owned.keys()));
    const count = deckPane.querySelector(".pane__count");
    if (count) {
      count.textContent = `${check.size}/${DECK_SIZE}`;
      count.classList.toggle("is-ok", check.valid);
      count.classList.toggle("is-bad", !check.valid);
    }
    const sticky = host.querySelector(".builder__sticky");
    if (sticky) {
      sticky.classList.toggle("is-ok", check.valid);
      sticky.classList.toggle("is-bad", !check.valid);
      const b = sticky.querySelector("b");
      if (b) b.textContent = `${check.size}/${DECK_SIZE}`;
    }
    /* THE SUMMARY IS REBUILT OFF THE TAP'S CRITICAL PATH.
       It is a few dozen bars and no cards, so it is cheap to build — but it
       sits below the grid, and replacing it in the click handler puts its
       layout in the same frame as the card the player is actually waiting to
       see. Deferred by a frame, the card lands immediately and the stats catch
       up; and COALESCED, so someone adding ten cards quickly rebuilds it once
       rather than ten times. Nobody is reading a bar chart mid-tap. */
    queueSummary();
    /* The Save button lives in the bar, which the fast path deliberately does
       not rebuild — so it has to be told, exactly as the two counts are. Miss
       this and the indicator only ever updates when something else forces a
       full render, which is the same class of bug as a stale count. */
    syncSave();
    return true;
  }

  /** Bring the Save button in line with whether there is anything to save. */
  function syncSave() {
    const b = host.querySelector(".dksave");
    if (!b) return;
    const dirty = isDirty();
    const flashing = Date.now() < savedFlashUntil;
    b.classList.toggle("is-dirty", dirty);
    b.classList.toggle("is-saved", flashing);
    b.disabled = !dirty && !flashing;
    b.title = dirty
      ? "Write these changes to the deck. Until you do, they are only in this tab."
      : "Nothing to save.";
    /* The two other places the unsaved state is printed. Same reason as the
       counts: the fast path does not rebuild them. */
    const sticky = host.querySelector(".builder__sticky");
    if (sticky) {
      sticky.classList.toggle("is-dirty", dirty);
      let tag = sticky.querySelector(".builder__sticky-unsaved");
      if (dirty && !tag) sticky.append(el("span", "builder__sticky-unsaved", "Unsaved"));
      else if (!dirty && tag) tag.remove();
    }
    const status = host.querySelector(".builder__status");
    if (status) {
      let note = status.querySelector(".builder__unsaved");
      if (dirty && !note) status.append(el("span", "builder__unsaved", "Unsaved — not yet the stored deck"));
      else if (!dirty && note) note.remove();
    }
    const dot = b.querySelector(".dksave__dot");
    if (dirty && !dot) {
      b.textContent = "Save deck";
      b.append(el("span", "dksave__dot", ""));
    } else if (!dirty) {
      b.textContent = flashing ? "Saved" : "Save deck";
    }
  }

  let summaryRaf = 0;
  function queueSummary() {
    if (summaryRaf) return;
    summaryRaf = requestAnimationFrame(() => {
      summaryRaf = 0;
      const deck = editing();
      const pane = host.querySelector(".pane--deck");
      const box = pane?.querySelector(".dksummary");
      if (!deck || !box) return;
      const owned = bySerial();
      const held = deck.cards.map((s) => owned.get(s)).filter(Boolean);
      box.replaceWith(renderSummary(sortCards(held, deckSort, speciesById)));
    });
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

    // The deck being EDITED. The select below lists the stored ones.
    const deck = editing();

    const pick = el("select", "builder__select cut");
    pick.setAttribute("aria-label", "Which deck to edit");
    for (const d of state.decks) {
      /* STORED counts, even for the deck that is open — this is a list of what
         is saved, and the open deck's live count is on the pane and the sticky
         bar. A working count here would make the list disagree with itself the
         moment an edit was outstanding. */
      const o = el("option", null, `${d.name} · ${d.cards.length}/${DECK_SIZE}${d.id === state.activeId ? " · active" : ""}`);
      o.value = d.id;
      o.selected = d.id === currentId;
      pick.append(o);
    }
    pick.addEventListener("change", () => {
      // Refused? Put the select back, or it shows a deck that is not open.
      if (!openDeck(pick.value)) pick.value = currentId;
    });

    const actions = el("div", "builder__actions");
    actions.append(
      button("New", "btn btn--small cut", () => {
        if (!leaveGuard("start a new deck")) return;
        const { deck: made } = createDeck(address);
        reload();
        openDeck(made.id, { ask: false });
      }),
      button("Rename", "btn btn--small cut", () => {
        const next = prompt("Name this deck", deck.name);
        if (next == null) return;
        // An edit like any other: it lands on Save, not on OK.
        working.name = String(next).trim().slice(0, 40) || working.name;
        mirror();
        render();
      }),
      button("Duplicate", "btn btn--small cut", () => {
        if (!leaveGuard("duplicate it")) return;
        const { deck: copy } = duplicateDeck(address, currentId);
        reload();
        if (copy) openDeck(copy.id, { ask: false });
        else render();
      }),
      button("Delete", "btn btn--small cut", () => {
        if (!confirm(`Delete "${deck.name}"? The cards stay in your wallet.`)) return;
        clearDraft(address, currentId);
        deleteDeck(address, currentId);
        currentId = null;
        working = null;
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
    /* An unsaved deck is not the deck the battle tab will play, and "Ready to
       play" beside 50/50 would say the opposite. */
    if (isDirty()) status.append(el("span", "builder__unsaved", "Unsaved — not yet the stored deck"));

    /* SAVE, AND WHETHER THERE IS ANYTHING TO SAVE.
       It is the only thing that writes a card change to the store, so its
       three states are the whole state of the edit: nothing outstanding,
       something outstanding and only in memory, and just written. */
    const dirty = isDirty();
    const flashing = Date.now() < savedFlashUntil;
    const save = button(
      flashing ? "Saved" : "Save deck",
      `btn btn--small cut dksave${dirty ? " is-dirty" : ""}${flashing ? " is-saved" : ""}`,
      saveNow,
      {
        disabled: !dirty && !flashing,
        title: dirty
          ? "Write these changes to the deck. Until you do, they are only in this tab."
          : "Nothing to save.",
      }
    );
    if (dirty) save.append(el("span", "dksave__dot", ""));

    const decksBtn = button(
      "My decks",
      `btn btn--small cut dkdecks__toggle${decksOpen ? " is-on" : ""}`,
      () => {
        decksOpen = !decksOpen;
        render();
      },
      { title: "Every deck in this wallet" }
    );

    const chooseRow = el("div", "builder__row");
    chooseRow.append(decksBtn, pick, actions, save);

    // The active-deck control reads as part of the status — "this many cards,
    // ready or not, and this is the one the battle tab will play" — so the
    // two share a row rather than the button sitting with the edit actions.
    const statusRow = el("div", "builder__row builder__row--status");
    statusRow.append(status, activeBtn);

    inner.append(chooseRow, statusRow);
    bar.append(inner);
    return bar;
  }

  /* ----------------------------------------------------- my decks panel */

  /**
   * Every deck in this wallet, with what you can do to each.
   *
   * DOCKED ON A WIDE SCREEN, A DRAWER BELOW — one component, and CSS decides
   * which. A separate mobile implementation would be a second list to keep in
   * step with this one.
   *
   * The whole row is not a button: it carries four controls of its own, and a
   * row that is itself a button cannot hold them without nesting buttons. The
   * NAME is the control that opens it.
   */
  function renderDecksPanel() {
    const panel = el("aside", `dkdecks${decksOpen ? " is-open" : ""}`);
    panel.setAttribute("aria-label", "My decks");

    const head = el("div", "dkdecks__head");
    head.append(el("h3", null, "My decks"), el("span", "dkdecks__n", String(state.decks.length)));
    const close = button("Close", "btn btn--small cut dkdecks__close", () => {
      decksOpen = false;
      render();
    });
    head.append(close);
    panel.append(head);

    if (!state.decks.length) {
      panel.append(el("p", "empty", "No decks yet."));
      return panel;
    }

    const owned = new Set(bySerial().keys());
    const list = el("ul", "dkdecks__list");

    for (const d of state.decks) {
      const check = validateDeck(d, owned);
      const isActive = state.activeId === d.id;
      const isOpen = d.id === currentId;

      const row = el("li", `dkdecks__row${isOpen ? " is-open" : ""}${isActive ? " is-active" : ""}`);

      const open = button(d.name, "dkdecks__name", () => openDeck(d.id));
      open.setAttribute("aria-current", String(isOpen));
      open.title = isOpen ? "Open in the builder" : `Open "${d.name}" in the builder`;

      const meta = el("p", "dkdecks__meta");
      meta.append(
        el("span", `dkdecks__count${check.valid ? " is-ok" : " is-bad"}`, `${check.size}/${DECK_SIZE}`),
        el("span", "dkdecks__why", check.valid ? "Ready to play" : check.reason)
      );
      if (isActive) meta.append(el("span", "dkdecks__active", "Active"));

      const acts = el("div", "dkdecks__acts");
      acts.append(
        button(
          isActive ? "Active" : "Set active",
          `btn btn--small cut${isActive ? " is-on" : ""}`,
          () => {
            setActiveDeck(address, d.id);
            reload();
            render();
          },
          {
            disabled: isActive,
            title: isActive ? "The battle tab plays this deck." : "The battle tab will play this deck.",
          }
        ),
        button("Duplicate", "btn btn--small cut", () => {
          /* Duplicating the deck being edited would copy the STORED one, not
             what is on screen, so the edit has to be settled first. */
          if (d.id === currentId && !leaveGuard("duplicate it")) return;
          const { deck: copy } = duplicateDeck(address, d.id);
          reload();
          if (copy) openDeck(copy.id, { ask: false });
          else render();
        }),
        button("Delete", "btn btn--small cut", () => {
          if (!confirm(`Delete "${d.name}"? The cards stay in your wallet.`)) return;
          clearDraft(address, d.id);
          deleteDeck(address, d.id);
          if (d.id === currentId) {
            currentId = null;
            working = null;
          }
          reload();
          render();
        })
      );

      row.append(open, meta, acts);
      list.append(row);
    }

    panel.append(list);
    panel.append(
      button("New deck", "btn btn--small cut dkdecks__new", () => {
        if (!leaveGuard("start a new deck")) return;
        const { deck: made } = createDeck(address);
        reload();
        openDeck(made.id, { ask: false });
      })
    );
    return panel;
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

    /* FIND — a text filter over name, type and class. Added for a roster past
       130 species, where "the Carapip I want" is a scroll through pages of
       everything else. It is a FILTER, so it sits where CLAUDE.md puts
       filters: filter → sort → paginate, and a change goes back to page 1 with
       replaceState (page 1 of a new filter is not somewhere you have been).

       Typing re-draws only what sits BELOW the box. render() rebuilds the whole
       pane, and a rebuilt pane is a new input — which drops focus, and on a
       phone drops the keyboard, after every letter. */
    const find = el("label", "dkfind");
    const box = el("input", "dkfind__input");
    box.type = "search";
    box.value = collQuery;
    box.placeholder = "Name, type or class";
    box.autocomplete = "off";
    box.spellcheck = false;
    box.setAttribute("aria-label", "Find in your collection");
    find.append(el("span", "sortbar__label", "Find"), box);
    pane.append(find);

    const count = head.querySelector(".pane__count");
    const body = () => {
      const matched = holdings.filter((h) => matches(h, collQuery));
      count.textContent = collQuery
        ? `${matched.length} of ${holdings.length} card${holdings.length === 1 ? "" : "s"}`
        : `${holdings.length} card${holdings.length === 1 ? "" : "s"}`;
      if (!matched.length) {
        return [el("p", "empty", `Nothing in your collection matches “${collQuery}”.`)];
      }

      const sorted = sortCards(matched, collSort, speciesById);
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
      for (const h of page.items) grid.append(cardNode("coll", h, inDeck.has(h.serial)));

      const top = buildPager(page, go, { label: "Collection pages, top", noun: "cards" });
      const bottom = buildPager(page, go, { label: "Collection pages, bottom", noun: "cards" });
      return [top, grid, bottom].filter(Boolean);
    };

    box.addEventListener("input", () => {
      collQuery = box.value.trim();
      setPageInUrl(1, { param: PAGE_PARAM, replace: true });
      while (find.nextSibling) find.nextSibling.remove();
      pane.append(...body());
    });

    pane.append(...body());
    return pane;
  }

  /** Does a holding match every word of the find box? Name, type or class. */
  function matches(h, query) {
    if (!query) return true;
    const sp = speciesById.get(h.speciesId);
    if (!sp) return false;
    const hay = [sp.name, sp.type, ...(sp.classes ?? (sp.class ? [sp.class] : []))]
      .join(" ")
      .toLowerCase();
    return query
      .toLowerCase()
      .split(/\s+/)
      .every((w) => hay.includes(w));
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
            // An edit like any other: in memory, saved on Save.
            working.cards = working.cards.filter((s) => s !== serial);
            mirror();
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
      for (const h of items) grid.append(cardNode("deck", h, true));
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
    /* The panes are rebuilt; the CARDS in them are not. `replaceChildren` here
       detaches the card nodes, and appending them again below moves them back
       — which is why no tilt handle or observer has to be torn down: there are
       none to tear down, and the nodes themselves are the cache's, not the
       document's. See the note at the top of this file. */
    host.replaceChildren();

    /* DEV ONLY, and gated at the call site on /__assets.json — only
       tools/serve.py answers it, so this cannot reach production. It is the
       `?demo=60&demodeck=50` pair as a button, because testing the battle tab
       or the campaign needs a legal deck and typing a URL for it every time is
       how a check stops being run. DELETE with the rest of the stub.

       ABOVE THE CONNECTED CHECK, deliberately: a cold browser with no wallet is
       exactly the state you want the button from, and behind that check it
       would only appear once you no longer needed it. `seedDev` connects. */
    if (dev && seedDev) {
      const devRow = el("div", "builder__dev");
      const go = button(
        "Dev deck",
        "btn btn--small cut",
        async () => {
          go.disabled = true;
          go.textContent = "Seeding…";
          try {
            await seedDev();
          } finally {
            reload();
            currentId = state.activeId ?? state.decks[0]?.id ?? null;
            loadWorking(currentId, { offerDraft: false });
            render();
          }
        },
        { title: "60 demo cards and a legal 50-card active deck, in one tap" }
      );
      devRow.append(el("span", "builder__dev-tag", "DEV"), go);
      host.append(devRow);
    }

    if (!connected) {
      host.append(
        el("p", "empty", "Connect your wallet to build a deck from what you hold.")
      );
      return;
    }

    // THE WORKING COPY is what the panes show and what the counts count.
    const deck = editing();
    const owned = new Set(bySerial().keys());

    host.append(renderBar());

    if (deck) {
      // Mobile stacks the two panes, so the count has to follow you down the
      // collection. Sticky rather than fixed: it belongs to the builder, not
      // to the viewport, and must not sit over the page footer.
      const check = validateDeck(deck, owned);
      const dirty = isDirty();
      const sticky = el(
        "div",
        `builder__sticky${check.valid ? " is-ok" : " is-bad"}${dirty ? " is-dirty" : ""}`
      );
      sticky.append(
        el("b", null, `${check.size}/${DECK_SIZE}`),
        el("span", null, deck.name)
      );
      if (dirty) sticky.append(el("span", "builder__sticky-unsaved", "Unsaved"));
      host.append(sticky);
    }

    /* The decks panel is a SIBLING of the two card panes, in one grid, so the
       wide layout can dock it as a third column and the narrow one can lift it
       out as a drawer — without this file knowing which is happening. */
    const panes = el("div", `builder__panes${decksOpen ? " is-decks-open" : ""}`);
    panes.append(renderDecksPanel(), renderCollection(deck), renderDeckPane(deck));
    host.append(panes);

    /* The drawer's scrim. Only while it is a drawer — the CSS hides it where
       the panel is docked — and tapping it closes, which is the gesture
       everyone tries first. */
    if (decksOpen) {
      const scrim = el("div", "dkdecks__scrim");
      scrim.addEventListener("click", () => {
        decksOpen = false;
        render();
      });
      host.append(scrim);
    }
  }

  /* NO `beforeunload` HANDLER, deliberately.
     It is the obvious thing to add here and it would be the wrong one. The
     draft is already written on every change, so closing the tab loses
     nothing — the edit is offered back the next time that deck is opened. A
     browser-level "leave site?" dialog on top of that would warn about a risk
     that no longer exists, and it blocks every navigation away from the page
     including the ones nobody wants interrupted. The prompts that DO exist are
     the ones where an edit would really be abandoned: switching deck,
     switching tab, duplicating, starting a new deck. */

  /* ---------------------------------------------------------------- api */
  return {
    setWallet(next) {
      connected = next.connected;
      address = next.address;
      if (!connected) {
        holdings = [];
        state = { decks: [], activeId: null };
        currentId = null;
        working = null;
        cache.coll.clear();
        cache.deck.clear();
      } else {
        reload();
      }
    },
    /** Is there an edit that exists only in this tab? The page asks before
     *  it switches tabs, which is another way to walk away from one. */
    isDirty,
    /** Settle an outstanding edit. @returns {boolean} safe to proceed */
    confirmLeave: (what) => leaveGuard(what),
    setHoldings(next, locked = new Set()) {
      holdings = next;
      lockedSerials = locked;
      // A card that has left the wallet must not keep its node — see the
      // eviction note at the top of this file.
      evict(new Set(next.map((h) => h.serial)));
    },
    render,
    /** So the page can re-page the collection from a popstate. */
    pageParam: PAGE_PARAM,
  };
}
