/**
 * DAGLINGS — Trading.
 *
 * Three views behind ?view= : board (default), create, room.
 * All trade rules live in js/trade.js; this file renders what that module
 * says and never decides anything itself.
 *
 * Copy rule: these are offers and swaps. Neither side pays, nothing is bought
 * or sold, and the word is trade.
 */

import { createCard, setArtManifest, watchFoils } from "./card.js";
import { loadRoster } from "./data.js";
import { mountChrome, isDevServer } from "./chrome.js";
import { connect, subscribe as onWallet, truncateAddress } from "./wallet.js";
import * as T from "./trade.js";
import { PER_PAGE, buildPager, pageFromUrl, setPageInUrl, slicePage } from "./paginate.js";
import { gate } from "./agegate.js";
import * as care from "./responsible.js";
import * as notes from "./notes.js";

const kicker = document.getElementById("trade-kicker");
const title = document.getElementById("trade-title");
const sub = document.getElementById("trade-sub");
const body = document.getElementById("trade-body");

mountChrome("trade");

let speciesById = new Map();
let order = [];
let season = 1;
let wallet = { connected: false, address: null };
let devMode = false;
/** Dev-only: act as the demo counterparty so the loop can be walked solo. */
let actingAs = null;

const el = (tag, className, text) => {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
};

/** Who the UI is currently acting as — the player, or the demo trader. */
const me = () => actingAs ?? wallet.address;

const view = () => new URLSearchParams(location.search).get("view") || "board";
const tradeId = () => new URLSearchParams(location.search).get("id");

/** The picker's page lives in ?page=, and means nothing in the other views. */
const PICKER_PAGE = "page";

function go(params) {
  const url = new URL(location.href);
  for (const [k, v] of Object.entries(params)) {
    if (v == null) url.searchParams.delete(k);
    else url.searchParams.set(k, v);
  }
  // Changing view leaves the picker, so its page number goes with it —
  // otherwise ?page=6 rides along into the board and comes back wrong.
  if (params.view !== undefined) url.searchParams.delete(PICKER_PAGE);
  history.pushState(null, "", url);
  render();
}
addEventListener("popstate", render);

function ago(ts) {
  const s = Math.max(1, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return `${Math.round(s / 3600)}h ago`;
}

/* The picker below is the only list on this page that grows with the wallet —
   a listing row holds one trade's cards, the room holds two offers, and
   neither can run away. So the foil watcher exists for the picker. */
const foils = watchFoils();

/** A card rendered at mini size. `pick` makes it a control instead. */
function mini(serial, { pick = null, selected = false } = {}) {
  const inst = T.cardInstance(serial);
  if (!inst) return el("div", "mini mini--gone", serial);

  const species = speciesById.get(inst.speciesId);
  if (!species) return el("div", "mini mini--gone", serial);

  const wrap = el("div", `mini${selected ? " is-selected" : ""}`);
  wrap.append(
    createCard(species, inst.roll, {
      finish: inst.finish,
      season,
      number: order.indexOf(inst.speciesId) + 1,
      sizes: "110px", // measured: 108px at every width
      showcase: !pick,
    })
  );
  /* THE OWNER'S NICKNAME, where the card is one of theirs.
     Research rec 15 asks for the note to show "on their binder and trade
     listings" — a card somebody has named is a card they have said something
     about, and that is exactly the thing a trade should show.

     `me()` is the address the UI is acting as, so the OTHER side's cards carry no
     nickname: notes are keyed per owner (js/notes.js), a name belongs to the
     person rather than to the card, and there is nothing of theirs to read. The
     serial stays either way — it is what the ledger uses. */
  const written = notes.get(me(), inst.serial);
  if (written.nickname) {
    const label = el("p", "mini__serial");
    label.append(
      el("span", "mini__nick", written.nickname),
      el("span", "mini__id", inst.serial)
    );
    if (written.note) label.title = written.note;
    wrap.append(label);
  } else {
    wrap.append(el("p", "mini__serial", inst.serial));
  }

  if (pick) {
    wrap.tabIndex = 0;
    wrap.setAttribute("role", "button");
    wrap.setAttribute("aria-pressed", String(selected));
    const fire = () => pick(inst.serial);
    wrap.addEventListener("click", fire);
    wrap.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        fire();
      }
    });
  }
  return wrap;
}

/* ------------------------------------------------------------- empty state */
function connectFirst(message) {
  const panel = el("div", "deck-empty framed cut");
  const inner = el("div", "framed__in cut");
  inner.append(
    el("div", "deck-empty__mark"),
    el("h3", null, message),
    el("p", null, "Trading moves cards between wallets, so this page needs to know which one is yours.")
  );
  const btn = el("button", "btn btn--primary cut", "Connect Wallet");
  btn.type = "button";
  btn.addEventListener("click", () => connect().catch(() => {}));
  inner.append(btn);
  panel.append(inner);
  return panel;
}

/* -------------------------------------------------------------- dev toggle */
function devBar() {
  if (!devMode) return null;
  const bar = el("div", "devbar");
  bar.append(el("strong", null, "DEV"), el("span", null, " act as "));

  for (const [label, address] of [
    ["you", null],
    ["the other side", T.TRADER_ADDRESS],
  ]) {
    const b = el("button", "devbar__btn", label);
    b.type = "button";
    if ((actingAs ?? null) === address) b.classList.add("is-current");
    b.addEventListener("click", () => {
      actingAs = address;
      render();
    });
    bar.append(b);
  }
  const note = el(
    "span",
    "devbar__note",
    " — stands in for a second person, so the loop can be walked through solo."
  );
  bar.append(note);
  return bar;
}

/* ============================================================ view: board */
function renderBoard() {
  kicker.textContent = "Trading";
  title.textContent = "Open offers.";
  const listings = T.browseListings();
  sub.textContent = listings.length
    ? `${listings.length} open ${listings.length === 1 ? "offer" : "offers"}. Nothing moves until both sides sign.`
    : "";

  body.replaceChildren();
  const dev = devBar();
  if (dev) body.append(dev);

  const bar = el("div", "tradebar");
  const make = el("button", "btn btn--primary cut", "Create an offer");
  make.type = "button";
  make.addEventListener("click", () => go({ view: "create", id: null }));
  bar.append(make);
  body.append(bar);

  // Your own active trades get their own list. Once a trade is signed by
  // either side it leaves the open board, and without this there would be no
  // way back into it — you would simply lose the trade you were in.
  const mine = T.myTrades(me());
  if (mine.length) {
    body.append(el("h3", "attach__title", "Your active trades"));
    const list = el("div", "listings");
    for (const t of mine) list.append(listingRow(t, true));
    body.append(list);
    body.append(el("h3", "attach__title", "Open offers from others"));
  }

  const others = listings.filter((t) => !T.sideOf(t, me()));

  if (!others.length) {
    const panel = el("div", "deck-empty framed cut");
    const inner = el("div", "framed__in cut");
    inner.append(
      el("div", "deck-empty__mark"),
      el("h3", null, mine.length ? "No other open offers right now" : "No open offers yet"),
      el(
        "p",
        null,
        "Put some Daglings on the table and say what you're hoping for in return. Nothing leaves your deck until both sides sign."
      )
    );
    panel.append(inner);
    body.append(panel);
    return;
  }

  const list = el("div", "listings");
  for (const t of others) list.append(listingRow(t, false));
  body.append(list);
}

/** One row on the board. `owned` marks it as your own trade. */
function listingRow(t, owned) {
  const row = el("article", "listing framed cut");
  const inner = el("div", "framed__in cut");

  const head = el("div", "listing__head");
  head.append(
    el("span", "listing__who", owned ? statusLabel(t) : truncateAddress(t.maker)),
    el("span", "listing__age", ago(t.updatedAt ?? t.createdAt))
  );

  const cards = el("div", "listing__cards");
  const shown = owned ? [...t.offer.maker, ...t.offer.taker] : t.offer.maker;
  if (!shown.length) cards.append(el("p", "sidepanel__none", "Nothing on the table yet."));
  for (const serial of shown) cards.append(mini(serial));

  const seeking = el("div", "listing__seeking");
  seeking.append(
    el("span", "listing__label", "Seeking"),
    el("p", null, t.seeking || "Open to offers.")
  );

  const act = el("button", "btn cut", owned ? "Open trade" : "Make a counter-offer");
  act.type = "button";
  act.addEventListener("click", () => {
    const r = T.openTrade(t.id, me());
    if (!r.ok) return flash(r.error);
    go({ view: "room", id: t.id });
  });

  inner.append(head, cards, seeking, act);
  row.append(inner);
  return row;
}

function statusLabel(t) {
  if (t.status === "open") return "Waiting for a counter-offer";
  if (t.status === "negotiating") return "In negotiation";
  if (t.status === "signed_one") return "One signature in";
  if (t.status === "signed_both") return "Both signed — ready to settle";
  return t.status;
}

/* =========================================================== view: create */
let picked = new Set();

function renderCreate() {
  kicker.textContent = "Trading";
  title.textContent = "Create an offer.";
  sub.textContent = "Choose what you're putting on the table. It stays in your deck, marked in trade, until a swap settles.";

  body.replaceChildren();
  const dev = devBar();
  if (dev) body.append(dev);

  const available = T.availableToOffer(me());
  if (!available.length) {
    body.append(
      el("p", "empty", "Every Dagling you hold is already committed to an active trade.")
    );
    return;
  }

  /* Paged at 50, like My Deck: this list is the whole wallet minus whatever
     is already committed, so it grows without limit.

     Selections are held in `picked`, which is keyed by serial and lives
     outside the page — so cards chosen on page 1 stay chosen while you look
     through page 4, and post the offer you actually built. The count below
     says so, because otherwise paging away from your selection looks like
     losing it. */
  const state = slicePage(available, pageFromUrl(PICKER_PAGE), PER_PAGE);
  if (state.clamped) setPageInUrl(state.page, { param: PICKER_PAGE, replace: true });

  /* NAMED goPage, NOT go. A `const go` here SHADOWS the module-level
     `go(params)` that changes view — and both Post offer and Cancel below call
     that one. With the names collided they were handing a `{view, id}` object
     to the PAGER, which wrote `?page=[object Object]` and re-rendered the same
     screen. The offer was created in the store and the reader was left sitting
     on the create form with no feedback, which reads exactly like a dead
     button. Keep these two names apart. */
  const goPage = (n) => {
    setPageInUrl(n, { param: PICKER_PAGE });
    renderCreate();
  };

  foils.disconnect();
  const grid = el("div", "picker");
  for (const card of state.items) {
    const node = mini(card.serial, {
      selected: picked.has(card.serial),
      pick: (serial) => {
        picked.has(serial) ? picked.delete(serial) : picked.add(serial);
        renderCreate();
      },
    });
    grid.append(node);
    const cardEl = node.querySelector(".dc-card");
    if (cardEl) foils.observe(cardEl);
  }

  const pagerTop = buildPager(state, goPage, { label: "Picker pages, top", noun: "Daglings" });
  const pagerBottom = buildPager(state, goPage, { label: "Picker pages, bottom", noun: "Daglings" });
  if (picked.size) {
    const tally = el(
      "p",
      "picker__tally",
      `${picked.size} selected${state.pages > 1 ? " across all pages" : ""}.`
    );
    body.append(tally);
  }
  if (pagerTop) body.append(pagerTop);

  const form = el("div", "createform framed cut");
  const inner = el("div", "framed__in cut");
  const label = el("label", "createform__label", "What are you hoping for?");
  label.htmlFor = "seeking";
  const input = el("input", "createform__input");
  input.id = "seeking";
  input.type = "text";
  input.maxLength = 80;
  input.placeholder = "A Root insect, or anything from the deep widths";
  const count = el("span", "createform__count", "0 / 80");
  input.addEventListener("input", () => {
    count.textContent = `${input.value.length} / 80`;
  });

  const post = el("button", "btn btn--primary cut", "Post offer");
  post.type = "button";
  post.addEventListener("click", () => {
    const r = T.createListing([...picked], input.value, me());
    if (!r.ok) return flash(r.error);
    picked = new Set();
    go({ view: "room", id: r.trade.id });
  });

  const back = el("button", "btn cut", "Cancel");
  back.type = "button";
  back.addEventListener("click", () => {
    picked = new Set();
    go({ view: "board", id: null });
  });

  const actions = el("div", "createform__actions");
  actions.append(post, back);
  inner.append(label, input, count, actions);
  form.append(inner);

  body.append(grid);
  if (pagerBottom) body.append(pagerBottom);
  body.append(form);
}

/* ============================================================= view: room */
function renderRoom() {
  const t = T.getTrade(tradeId());
  if (!t) {
    body.replaceChildren(el("p", "empty", "That trade no longer exists."));
    return;
  }

  const myside = T.sideOf(t, me());
  const theirside = myside === "maker" ? "taker" : "maker";

  kicker.textContent = "Trade";
  title.textContent = "Two offers, two signatures.";
  sub.textContent = "Nothing moves until both sides have signed the same set of cards.";

  body.replaceChildren();
  const dev = devBar();
  if (dev) body.append(dev);

  body.append(statusBanner(t, myside));

  // When you are not a party, `myside` is null — render the maker's offer as
  // "theirs" and the empty seat as itself, rather than passing null through.
  const panels = el("div", "room");
  panels.append(
    sidePanel(t, theirside, "Theirs", false),
    myside
      ? sidePanel(t, myside, "Yours", true)
      : sidePanel(t, "taker", "Open seat", false)
  );
  body.append(panels);

  if (t.status === "settled") {
    const done = el("div", "room__done");
    const link = el("a", "btn btn--primary cut", "View in My Deck");
    link.href = "deck.html";
    done.append(link);
    const back = el("button", "btn cut", "Back to the board");
    back.type = "button";
    back.addEventListener("click", () => go({ view: "board", id: null }));
    done.append(back);
    body.append(done);
    return;
  }

  if (!myside) {
    // Not a party yet. If the seat is open, offer it — this is the path a
    // second person takes when they land on a trade link directly, and the
    // path the dev toggle takes when it switches sides inside the room.
    if (!t.taker && t.maker !== me()) {
      const join = el("button", "btn btn--primary cut", "Take this trade");
      join.type = "button";
      join.addEventListener("click", () => {
        const r = T.openTrade(t.id, me());
        if (!r.ok) return flash(r.error);
        render();
      });
      const wrap = el("div", "room__actions");
      wrap.append(join);
      body.append(wrap);
      return;
    }
    body.append(el("p", "empty", "You're not a party to this trade."));
    return;
  }

  const actions = el("div", "room__actions");
  const signed = t.signed[myside];

  const signBtn = el(
    "button",
    `btn ${signed ? "cut" : "btn--primary cut"}`,
    signed ? "Signed — waiting for them" : "Accept & Sign"
  );
  signBtn.type = "button";
  signBtn.disabled = signed || !t.taker;
  signBtn.addEventListener("click", () => {
    const r = T.sign(t.id, myside);
    if (!r.ok) return flash(r.error);
    render();
  });

  const declineBtn = el("button", "btn cut", "Decline");
  declineBtn.type = "button";
  declineBtn.addEventListener("click", () => {
    const r = T.decline(t.id);
    if (!r.ok) return flash(r.error);
    go({ view: "board", id: null });
  });

  actions.append(signBtn, declineBtn);

  if (t.status === "signed_both") {
    const settleBtn = el("button", "btn btn--primary cut", "Settle the swap");
    settleBtn.type = "button";
    settleBtn.addEventListener("click", () => runSettlement(t));
    actions.replaceChildren(settleBtn, declineBtn);
  }

  body.append(actions);
  body.append(attachPanel(t, myside));
}

function statusBanner(t, myside) {
  const bar = el("div", "statusbar");
  let tone = "wait";
  let text;

  if (t.status === "settled") {
    tone = "good";
    text = "Settled. The cards have swapped decks.";
  } else if (t.status === "declined") {
    tone = "bad";
    text = "This trade was declined.";
  } else if (t.voidedReason) {
    tone = "warn";
    text = "They changed their offer — signatures reset. Review and re-sign.";
  } else if (!t.taker) {
    text = "Waiting for someone to make a counter-offer.";
  } else if (t.status === "signed_both") {
    tone = "good";
    text = "Both sides have signed. Settle to make the swap.";
  } else if (t.status === "signed_one") {
    const mine = myside && t.signed[myside];
    tone = mine ? "wait" : "act";
    text = mine
      ? "You've signed. Waiting for them."
      : "They've signed. Your turn to review and sign.";
  } else {
    text = "Both sides can add or remove cards. Signatures reset whenever anything changes.";
  }

  bar.classList.add(`statusbar--${tone}`);
  bar.append(el("span", "statusbar__dot"), el("span", null, text));
  return bar;
}

function sidePanel(t, side, heading, editable) {
  // Null-safe by construction: a side that has nobody in it still renders.
  const offered = t.offer[side] ?? [];
  const panel = el("section", `sidepanel framed cut sidepanel--${side}`);
  const inner = el("div", "framed__in cut");

  const head = el("div", "sidepanel__head");
  head.append(el("h3", null, heading));
  const party = t[side];
  head.append(
    el("span", "sidepanel__who", party ? truncateAddress(party) : "nobody yet")
  );
  inner.append(head);

  const sig = el(
    "div",
    `sigstate ${t.signed[side] ? "is-signed" : ""}`,
    t.signed[side] ? "Signed" : "Not signed"
  );
  inner.append(sig);

  const cards = el("div", "sidepanel__cards");
  if (!offered.length) {
    cards.append(el("p", "sidepanel__none", "Nothing on the table yet."));
  } else {
    for (const serial of offered) {
      const holder = el("div", "sidepanel__slot");
      holder.append(mini(serial));
      if (editable && t.status !== "settled") {
        const rm = el("button", "chipbtn", "Remove");
        rm.type = "button";
        rm.addEventListener("click", () => {
          const r = T.removeCards(t.id, side, [serial]);
          if (!r.ok) return flash(r.error);
          render();
        });
        holder.append(rm);
      }
      cards.append(holder);
    }
  }
  inner.append(cards);
  panel.append(inner);
  return panel;
}

function attachPanel(t, side) {
  const wrap = el("div", "attach");
  wrap.append(el("h3", "attach__title", "Add from your deck"));

  const available = T.availableToOffer(me(), t.id).filter(
    (c) => !t.offer[side].includes(c.serial)
  );

  if (!available.length) {
    wrap.append(el("p", "empty", "Nothing left to add."));
    return wrap;
  }

  const grid = el("div", "picker");
  for (const card of available) {
    grid.append(
      mini(card.serial, {
        pick: (serial) => {
          const r = T.attachCards(t.id, side, [serial]);
          if (!r.ok) return flash(r.error);
          render();
        },
      })
    );
  }
  wrap.append(grid);
  return wrap;
}

/* ------------------------------------------------------- settlement moment */
async function runSettlement(t) {
  const panels = body.querySelector(".room");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const r = T.settle(t.id);
  if (!r.ok) return flash(r.error);

  if (panels && !reduced) {
    // The cards visibly cross before the panels re-render with them swapped.
    panels.classList.add("room--swapping");
    await new Promise((res) => setTimeout(res, 760));
  }
  render();
}

function flash(message) {
  const bar = el("div", "statusbar statusbar--bad");
  bar.append(el("span", "statusbar__dot"), el("span", null, message));
  body.prepend(bar);
  setTimeout(() => bar.remove(), 4000);
}

/* -------------------------------------------------------------- bootstrap */
function render() {
  if (!wallet.connected) {
    kicker.textContent = "Trading";
    title.textContent = "Open offers.";
    sub.textContent = "";
    body.replaceChildren(connectFirst("Connect your wallet to trade"));
    return;
  }

  /* SELF-EXCLUSION CLOSES TRADING TOO, and it has to: the shop's panel promises
     it in as many words ("Trading is closed too"), and a self-exclusion that left
     a market open would be a promise the site broke on the next tab. Trades move
     real cards, so it is the same activity from a harm-reduction point of view
     even though neither side ever pays. */
  const excluded = care.exclusion(wallet.address);
  if (excluded) {
    kicker.textContent = "Trading";
    title.textContent = "Closed to you.";
    sub.textContent =
      excluded === "forever"
        ? "You have closed the shop and trading to yourself."
        : `You have closed the shop and trading to yourself until ${care.dateText(excluded)}.`;
    const note = el("p", "trade__closed");
    note.textContent =
      "Duels, the campaign, Daglabs and the lore are unaffected and always free. " +
      "Your limits are on the shop page.";
    body.replaceChildren(note);
    return;
  }
  const v = view();
  if (v === "create") return renderCreate();
  if (v === "room" && tradeId()) return renderRoom();
  return renderBoard();
}

/* ==========================================================================
   THE 18+ GATE COMES FIRST, AND THE BOOT IS INSIDE THE GUARD.
   ==========================================================================
   Trades move real on-chain cards between wallets. Neither side ever pays — that
   is structural here (CLAUDE.md) and it is a much better position than Sorare's,
   whose UK Gambling Commission prosecution is what this gate is about — but a
   market in tradable NFTs is an adult surface either way.

   Nothing below runs when the gate says no: no roster load, no wallet
   subscription, no trade subscription. See js/agegate.js. */
const gateHost = document.getElementById("age-gate");
const adult = gateHost
  ? gate({ surface: "trade", mount: gateHost, onPass: () => location.reload() })
  : true;

if (adult) {
  try {
    const data = await loadRoster();
    season = data.season;
    order = data.species.map((s) => s.id);
    speciesById = new Map(data.species.map((s) => [s.id, s]));
    T.setSpeciesTypeResolver((id) => speciesById.get(id)?.type ?? null);
  } catch {
    setArtManifest({});
  }

  devMode = await isDevServer();

  T.subscribe(render);
  onWallet((state) => {
    wallet = state;
    render();
  });
}
