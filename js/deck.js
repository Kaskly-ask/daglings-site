/**
 * DAGLINGS — My Deck.
 *
 * Two tabs over one wallet:
 *
 *   My cards      every individual the wallet holds, paged at 50. The first
 *                 page on the site that renders INDIVIDUALS rather than
 *                 species examples — everywhere else seeds a roll from the
 *                 species id for stability, while this prints the roll and
 *                 finish each card was actually minted with. It is where the
 *                 species/individual split earns its keep.
 *   Build my decks  the deck builder (js/deck-build.js).
 *
 * Wallet state is read only through js/wallet.js. This page does not know,
 * and must not care, whether there is a chain behind it.
 *
 * Three URL parameters, which is two more than it looks like it needs:
 * `?tab=` for the tab, `?page=` for My cards, and `?cpage=` for the builder's
 * collection pane. The two lists page independently and are on the same URL,
 * so they cannot share a parameter.
 */

import { createCard, setArtManifest, watchFoils } from "./card.js";
import { tilted } from "./tilt.js";
import { loadRoster } from "./data.js";
import { mountChrome, isDevServer } from "./chrome.js";
import {
  connect,
  getHoldings,
  subscribe,
  truncateAddress,
} from "./wallet.js";
import { validateRoll } from "./roll.js";
import { lockedSerials, subscribe as onTrades } from "./trade.js";
import { PER_PAGE, buildPager, pageFromUrl, setPageInUrl, slicePage } from "./paginate.js";
import { DEFAULT_SORT, buildSortControl, sortCards } from "./card-sort.js";
import { createBuilder } from "./deck-build.js";
import { loadDecklists } from "./decklists.js";
import * as notes from "./notes.js";
import { renderLists } from "./deck-lists-pane.js";

const countEl = document.getElementById("deck-count");
const tabRow = document.getElementById("deck-tabs");
const cardsPane = document.getElementById("deck-cards");
const buildPane = document.getElementById("deck-build");
const listsPane = document.getElementById("deck-lists");

mountChrome("deck");

const TABS = [
  { id: "cards", label: "My cards" },
  { id: "build", label: "Build my decks" },
  /* Curated lists with a "you own X/50" overlay (research rec 18). LAST, because
     it is the answer to "I do not know what to build" and somebody who does know
     should not have to pass it. */
  { id: "lists", label: "Community decks" },
];

let speciesById = new Map();
let season = 1;
let order = [];

/** The last holdings read, so paging does not re-read the chain per click. */
let holdings = [];
let current = null;
let tab = "cards";
let sort = DEFAULT_SORT;

const foils = watchFoils();
let builder = null;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

/* ---------------------------------------------------------------- tabs -- */
function readTab() {
  const wanted = new URLSearchParams(location.search).get("tab");
  return TABS.some((t) => t.id === wanted) ? wanted : "cards";
}

function setTab(id, { push = true } = {}) {
  /* Leaving the builder is one of the ways to walk away from an in-memory
     edit, so it asks — the same guard as switching decks. Only on the way OUT
     of the builder; arriving at it can never lose anything. */
  if (tab === "build" && id !== "build" && builder?.isDirty?.()) {
    if (!builder.confirmLeave("switch tabs")) return;
  }
  tab = id;
  const url = new URL(location.href);
  if (id === "cards") url.searchParams.delete("tab");
  else url.searchParams.set("tab", id);
  /* Each tab's page number belongs to that tab. Carrying ?page=6 across to
     the builder would leave the collection pane on a page the reader never
     chose, so both are dropped on a tab change. */
  url.searchParams.delete("page");
  url.searchParams.delete("cpage");
  history[push ? "pushState" : "replaceState"](null, "", url);
  render();
}

function buildTabs() {
  tabRow.replaceChildren();
  for (const t of TABS) {
    const b = el("button", "tab cut", t.label);
    b.type = "button";
    b.setAttribute("role", "tab");
    b.dataset.tab = t.id;
    b.addEventListener("click", () => setTab(t.id));
    tabRow.append(b);
  }
}

function syncTabs() {
  for (const b of tabRow.querySelectorAll(".tab")) {
    const on = b.dataset.tab === tab;
    b.classList.toggle("is-current", on);
    b.setAttribute("aria-selected", String(on));
  }
  cardsPane.hidden = tab !== "cards";
  buildPane.hidden = tab !== "build";
  listsPane.hidden = tab !== "lists";
}

/* -------------------------------------------------------- empty state --
   "Wallet" is product vocabulary, not lore. The copy can use the tangle for
   what the creatures ARE, but must not imply the reader mines them. */
function renderDisconnected() {
  countEl.textContent = "";
  foils.disconnect();
  cardsPane.replaceChildren();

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
  cardsPane.append(panel);
}

/* ---------------------------------------------------------------- order --
   The list a page is cut out of: sorted, and filtered if there is ever a
   filter. Order is filter -> sort -> paginate, so that page 3 always means
   the third page of what is actually on screen. Anything added here that
   changes the result must also reset the page, or you land on page 7 of a
   four-card list. */
function visibleHoldings() {
  return sortCards(holdings, sort, speciesById);
}

function resetPage() {
  setPageInUrl(1, { replace: true });
}

/* ------------------------------------------------------------ holdings -- */
async function loadHoldings(address) {
  holdings = await getHoldings();

  countEl.textContent =
    `${holdings.length} ${holdings.length === 1 ? "Dagling" : "Daglings"} · ` +
    `connected as ${truncateAddress(address)}`;

  render();
}

function render() {
  syncTabs();
  if (!current?.connected) {
    renderDisconnected();
    builder?.setWallet({ connected: false, address: null });
    builder?.render();
    return;
  }
  builder?.setWallet(current);
  builder?.setHoldings(holdings, lockedSerials());
  if (tab === "build") builder?.render();
  else if (tab === "lists") renderCommunity();
  else renderCards();
}

/**
 * The Community decks pane.
 *
 * The lists are fetched ON FIRST VIEW rather than at boot. My cards is where
 * almost everybody lands, and a reader who never opens this tab should not pay for
 * a file they will not read — `loadDecklists()` caches its own promise, so a
 * second visit costs nothing.
 */
async function renderCommunity() {
  const { decks } = await loadDecklists();
  renderLists({
    mount: listsPane,
    decks,
    holdings,
    speciesById,
    address: current?.address ?? null,
    /* Starting a list makes a real deck, so the obvious next thing is the builder
       with it open. Switching tabs here rather than inside the pane keeps the
       pane a view — it knows about decklists, not about this page's tabs. */
    onStarted: () => setTab("build"),
  });
}

function renderCards() {
  const shown = visibleHoldings();
  const state = slicePage(shown, pageFromUrl(), PER_PAGE);

  // A ?page= past the end is put right in place rather than pushed, so the
  // back button does not have to walk through a page that never existed.
  if (state.clamped) setPageInUrl(state.page, { replace: true });

  // Every card on the outgoing page is about to be dropped, so the observer
  // goes with it. Keeping it would hold references to detached nodes.
  foils.disconnect();
  cardsPane.replaceChildren();

  cardsPane.append(
    buildSortControl(sort, (id) => {
      sort = id;
      // A re-sort makes the current page mean something else.
      resetPage();
      render();
    })
  );

  if (!shown.length) {
    cardsPane.append(
      el("p", "empty", "Nothing here yet. Daglings you open will show up on this page.")
    );
    return;
  }

  // Cards committed to an active trade are still yours — they just cannot be
  // offered twice, so the deck says so rather than letting you find out later.
  const locked = lockedSerials();

  const go = (n) => {
    setPageInUrl(n);
    render();
    cardsPane.scrollIntoView({ block: "start", behavior: "auto" });
  };

  const top = buildPager(state, go, { label: "Deck pages, top", noun: "Daglings" });
  const grid = el("div", "grid");

  for (const holding of state.items) {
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
    const scene = tilted(card);

    if (locked.has(holding.serial)) {
      cell.classList.add("deck-cell--locked");
      scene.append(el("span", "intrade", "In trade"));
    }

    /* THE NICKNAME REPLACES THE SERIAL AS THE HEADLINE, and keeps the serial
       underneath it. Research rec 15, and §4's finding that on-chain ownership
       retains collectors when it attaches to IDENTITY rather than to yield — a
       card called Pip is yours in a way that S1-000117 is not.

       The serial does not go away. It is what the ledger, the trade page and the
       decklists actually use, so hiding it behind a pet name would make a card
       hard to identify at the moment somebody most needs to. */
    const written = notes.get(current?.address ?? null, holding.serial);
    const label = el("p", "deck-cell__serial");
    if (written.nickname) {
      label.append(
        el("span", "deck-cell__nick", written.nickname),
        el("span", "deck-cell__id", holding.serial)
      );
    } else {
      label.textContent = holding.serial;
    }

    const name = el("button", "deck-cell__name");
    name.type = "button";
    name.textContent = written.nickname || written.note ? "Edit note" : "Name it";
    name.addEventListener("click", () => openNoteEditor(holding, species));

    cell.append(scene, label);
    if (written.note) cell.append(el("p", "deck-cell__note", written.note));
    cell.append(name);
    grid.append(cell);
    foils.observe(card);
  }

  const bottom = buildPager(state, go, { label: "Deck pages, bottom", noun: "Daglings" });

  if (top) cardsPane.append(top);
  cardsPane.append(grid);
  if (bottom) cardsPane.append(bottom);
}

/* ------------------------------------------------------ nicknames ------- */

/**
 * Name a card, and write a line about it.
 *
 * A BUILT DIALOGUE rather than `prompt()`, because there are two fields and
 * because this one has something to say: it has to be able to report that a price
 * was taken out of what was typed. (HANDOFF §9 notes rename and delete still use
 * `prompt()` and that they look like a different website; this does not add a
 * third one.)
 */
function openNoteEditor(holding, species) {
  const address = current?.address ?? null;
  const written = notes.get(address, holding.serial);

  const overlay = el("div", "noteedit");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", `Name your ${species.name}`);

  const box = el("div", "noteedit__box framed cut");
  const inner = el("div", "framed__in cut");
  inner.append(
    el("p", "noteedit__kicker", species.name),
    el("p", "noteedit__serial", holding.serial)
  );

  const form = el("form", "noteedit__form");

  const nickLabel = el("label", "care__label", `Nickname (${notes.MAX_NICKNAME} characters)`);
  const nick = el("input", "noteedit__input");
  nick.type = "text";
  nick.maxLength = notes.MAX_NICKNAME;
  nick.value = written.nickname;
  nick.id = "note-nick";
  nick.placeholder = species.name;
  nickLabel.htmlFor = nick.id;

  const noteLabel = el("label", "care__label", `Field note (${notes.MAX_NOTE} characters)`);
  const note = el("textarea", "noteedit__area");
  note.maxLength = notes.MAX_NOTE;
  note.rows = 3;
  note.value = written.note;
  note.id = "note-text";
  note.placeholder = "Where it came from, what it does, why you kept it.";
  noteLabel.htmlFor = note.id;

  /* SAID UP FRONT, not sprung after typing. The filter exists so a note cannot
     become a price tag on a trade listing, and a reader is owed the rule before
     they write rather than an edit afterwards. */
  const rule = el(
    "p",
    "noteedit__rule",
    "Prices are taken out — a note is about the card, not about what it is worth. " +
      "Nothing else is checked yet, and notes on a trade listing will be moderated " +
      "when trading goes live."
  );

  const said = el("p", "noteedit__said");
  said.hidden = true;

  const row = el("div", "cooldown__row");
  const save = el("button", "btn btn--primary cut", "Save");
  save.type = "submit";
  const cancel = el("button", "btn cut", "Cancel");
  cancel.type = "button";
  row.append(save, cancel);

  form.append(nickLabel, nick, noteLabel, note, rule, said, row);
  inner.append(form);
  box.append(inner);
  overlay.append(box);
  document.body.append(overlay);
  nick.focus();

  const close = () => overlay.remove();
  cancel.addEventListener("click", close);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const res = notes.set(address, holding.serial, {
      nickname: nick.value,
      note: note.value,
    });
    if (res.strippedMoney) {
      /* Shown rather than silently applied, and the dialogue stays open with the
         cleaned text in it so the writer can see what happened and decide. */
      nick.value = res.nickname;
      note.value = res.note;
      said.hidden = false;
      said.textContent =
        "A price was taken out. Saved without it — press Save again if that is fine.";
      return;
    }
    close();
    render();
  });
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

/* ------------------------------------------------------------ dev only --
   ?demo=400 mints that many legal cards into the stub ledger and connects,
   so paging and the builder can be exercised against a deck nobody has the
   patience to collect by hand. Gated on the same /__assets.json check as the
   stale-art banner and the trade page's "act as other side" toggle — only
   tools/serve.py answers it, so this cannot reach production.

   DELETE THIS BLOCK when the wallet is real; there will be nothing to seed. */
{
  const wanted = Number.parseInt(new URLSearchParams(location.search).get("demo") ?? "", 10);
  if (Number.isFinite(wanted) && wanted > 0 && (await isDevServer())) {
    const { seedDemoHoldings } = await import("./stub-ledger.js");
    const n = seedDemoHoldings(wanted, [...speciesById.values()]);
    // Not awaited: the subscription below picks up the connected state when
    // the stub's fake approval resolves.
    connect().catch(() => {});
    console.warn(`[deck] DEV: stub wallet seeded to ${n} holdings via ?demo=`);
  }

  /* ?demodeck=50 fills a deck from those holdings and makes it active, so the
     full builder — a valid 50, the summary, and the battle tab actually
     dealing your cards — can be looked at without 50 clicks. Only ever builds
     the FIRST deck, so it cannot trample real ones. */
  const wantDeck = Number.parseInt(new URLSearchParams(location.search).get("demodeck") ?? "", 10);
  if (Number.isFinite(wantDeck) && wantDeck > 0 && (await isDevServer())) {
    const { PLAYER_ADDRESS, holdingsOf } = await import("./stub-ledger.js");
    const decks = await import("./decks.js");
    if (!decks.loadDecks(PLAYER_ADDRESS).decks.length) {
      const { deck } = decks.createDeck(PLAYER_ADDRESS, "Demo deck");
      for (const h of holdingsOf(PLAYER_ADDRESS).slice(0, wantDeck)) {
        const sp = speciesById.get(h.speciesId);
        decks.addCard(PLAYER_ADDRESS, deck.id, h.serial, `${sp?.name ?? h.speciesId} · Lv ${h.roll.level}`);
      }
      decks.setActiveDeck(PLAYER_ADDRESS, deck.id);
      console.warn(`[deck] DEV: built "${deck.name}" with ${wantDeck} cards via ?demodeck=`);
    }
  }
}

/**
 * DEV ONLY — the `?demo=60&demodeck=50` pair, as one call.
 *
 * Gated on the same /__assets.json check as everything else dev here, so it
 * cannot reach production: only tools/serve.py answers that path. It exists
 * because testing the battle tab or the campaign needs a legal 50-card deck of
 * owned cards, and a test you have to type a URL for is a test that stops being
 * run. DELETE THIS with the rest of the stub.
 */
const devMode = await isDevServer();

async function seedDevDeckHere() {
  const { seedDevDeck } = await import("./dev-deck.js");
  const { address } = await seedDevDeck(speciesById.values());
  // Re-read what the wallet now holds, so the panes have something to draw.
  await loadHoldings(address);
}

tab = readTab();
buildTabs();
builder = createBuilder({
  host: buildPane,
  speciesById,
  order,
  season,
  dev: devMode,
  seedDev: seedDevDeckHere,
});

// Re-renders on connect, disconnect and the restored-session bootstrap.
subscribe((state) => {
  current = state;
  if (state.connected) loadHoldings(state.address);
  else render();
});

// A settled trade changes what this page should show, so follow trade state
// too — otherwise the deck is stale the moment a swap lands, and a decklist
// that has just lost a card would still look playable.
onTrades(() => {
  if (current?.connected) loadHoldings(current.address);
});

// Back and forward move between tabs and between pages, so the page follows
// the URL rather than its own memory of where it was.
addEventListener("popstate", () => {
  tab = readTab();
  render();
});
