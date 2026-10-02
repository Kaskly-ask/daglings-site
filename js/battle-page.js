/**
 * DAGLINGS — Battle.
 *
 * Renders engine state, turns clicks into engine actions, and paces the AI.
 * Human is always player 0, the AI player 1. Swapping the AI for a network
 * transport later means replacing scheduleAI() and nothing else: the remote
 * player's actions go through the same dispatch().
 *
 * THE CARDS ARE THE SITE'S CARDS. Every Dagling on this page is built by
 * createCard() from js/card.js — the same component the roster, the deck and
 * the pack opening use — so a battle card cannot drift from the rest of the
 * site, and the foils, the 3D stock and the showcase all come for free.
 * Battle state (selection, targeting, hit and lunge) rides on the card as
 * classes; it never re-implements the card.
 *
 * Two rules about the card that this page must not break:
 *
 *  - PAGE CSS MUST NOT STYLE CARD INTERNALS. css/battle.css touches .dc-card
 *    as a box — outline, opacity, transform — and never reaches inside it.
 *  - A CARD'S CLICK IS THE GAME'S. The site's cards open the showcase when
 *    clicked; here a click is a move, so the showcase is opted out of
 *    (`showcase: false`) and re-offered behind its own control. See "the
 *    viewer seam" below.
 */

import { createCard, createCardBack, setArtManifest } from "./card.js";
import { buildDeckStack } from "./deck-stack.js";
import { tilted } from "./tilt.js";
import { viewCard } from "./card-viewer.js";
import { loadRoster } from "./data.js";
import { mountChrome, isDevServer } from "./chrome.js";
import { registerRoster } from "./battle-pool.js";
import { getHoldings, subscribe as onWallet } from "./wallet.js";
import { activeDeckSpecs } from "./decks.js";
import { GUEST_ADDRESS, LOANER_DECK_NAME, LOANER_NOTE } from "./loaner.js";
import { logDay, mountJournal } from "./journal-panel.js";
import * as E from "./battle-engine.js";
import * as AI from "./battle-ai.js";
import { newLog, record } from "./match-log.js";
import { el } from "./dom.js";
import * as music from "./music.js";
import * as sound from "./sound.js";
/* STORY MODE IS LOADED ON DEMAND, not imported here.
   It pulls in the campaign data, the ladder, the cutscene player and the card
   component's showcase path — and someone who opened this tab for a quick duel
   should not wait for any of it before the board appears. Imported statically
   it cost enough boot time to push the first render past the point a check was
   looking for it, which is the measurable version of "the page felt slower".
   `ensureStory()` below loads the three modules once, the first time the ladder
   is actually asked for. */
let Story = null;
let C = null;
let triggersFor = null;
let T = null; // js/campaign-triggers.js, once Story Mode is loaded

const root = document.getElementById("dg-battle");
const $ = (id) => document.getElementById(id);
const HUMAN = 0;
const CPU = 1;
const AI_DELAY = 750;
const LONG_PRESS_MS = 450;

/* ---- the opponent's difficulty ----------------------------------------
   TWO VALUES, NOT ONE, and the difference is the whole behaviour. `tierPref`
   is what the player has chosen and what is remembered; `gameTier` is the
   opponent THIS game was dealt against, fixed when it was dealt.

   A game keeps the opponent it started with. Swapping brains halfway through a
   duel makes the result mean nothing and is impossible to explain in a log —
   so changing the setting mid-game updates the preference, says when it takes
   over, and leaves the game alone. New game is right there. */
const TIER_KEY = "daglings.ai.tier";

function loadTier() {
  try {
    const saved = localStorage.getItem(TIER_KEY);
    if (AI.isTier(saved)) return saved;
  } catch {
    /* Private window, or site data blocked. The default is not a failure. */
  }
  return AI.DEFAULT_TIER;
}

let tierPref = loadTier();
let gameTier = tierPref;

/* ---- Quick Duel or Story ------------------------------------------------
   STORY MODE IS A VIEW OF THIS TAB, NOT A TAB. The nav has one Battle entry;
   this switch chooses what is under it. Two pieces of state, and they are not
   the same thing:

     `mode`      what the switch is set to — quick or story. Remembered.
     `campaign`  the duelist of the game in progress, or null for a quick duel.

   A campaign duel is played on THIS board, with these piles and this play
   sheet. There is no second copy of the game for the story to use, which is the
   whole reason the ladder was built as a view rather than a page: two boards
   would be two sets of bugs. */
const MODE_KEY = "daglings.battle.mode";
const MODES = [
  { id: "quick", label: "Quick Duel", blurb: "Pick an opponent and play." },
  { id: "story", label: "Story", blurb: "Ten duelists. Beat one to reach the next." },
];
const isMode = (m) => MODES.some((x) => x.id === m);

function loadMode() {
  const q = new URLSearchParams(location.search);
  // A deep link wins over the remembered choice, and `?duelist=` implies story.
  if (q.get("duelist")) return "story";
  if (isMode(q.get("mode"))) return q.get("mode");
  try {
    const saved = localStorage.getItem(MODE_KEY);
    if (isMode(saved)) return saved;
  } catch {
    /* Private window, or site data blocked. The default is not a failure. */
  }
  return "quick";
}

let mode = loadMode();

/* ---- rig gear: a beta ----------------------------------------------------
   "Rig gear (beta)" in the Quick Duel settings deals both sides the same fixed
   STARTER RIG (js/battle-engine.js STARTER_RIG) — six gear, every type, commons
   and rares. Off by default and remembered. Gear is a beta and nothing more:
   it is not minted, not in packs, never in a wallet, and never in a Story duel
   (a campaign win mints a card, so its rules are not a beta). The design is
   docs/private/ops/DESIGN_TRAP_CARDS.md; the numbers are in its §7.

   Like the difficulty, the choice is the PREFERENCE and a game keeps what it
   was dealt with: turning gear on or off mid-duel says when it takes over —
   unless nothing has been played yet, in which case it simply deals again.
   (This replaced the dev-only `?traps=1` the experiment was reached by.) */
const GEAR_KEY = "daglings.battle.gear.v1";
function loadGear() {
  try {
    return localStorage.getItem(GEAR_KEY) === "on";
  } catch {
    return false;
  }
}
let gearPref = loadGear();
/* WHERE GEAR FEEDBACK GOES. Empty on purpose until the owner names an address:
   the link still opens a message with the gear filled in, and the reader
   chooses who it goes to. Never a personal address in public source. */
const FEEDBACK_TO = "";
/** True once renderTraps has drawn over the static placeholders. */
let trapsDrawn = false;
let storyMounted = false;
/** The campaign duelist this game is against, or null. */
let campaign = null;

function setTier(id) {
  if (!AI.isTier(id) || id === tierPref) return;
  tierPref = id;
  try {
    localStorage.setItem(TIER_KEY, id);
  } catch {
    /* Unremembered is survivable; unusable is not. */
  }
  render();
}

function setGear(on) {
  gearPref = !!on;
  try {
    localStorage.setItem(GEAR_KEY, gearPref ? "on" : "off");
  } catch {
    /* Unremembered is survivable. */
  }
  if (campaign) return render();
  // Nothing played yet: deal again, so the switch does what it says now.
  if (S && !S.over && matchLog && matchLog.actions.length === 0) {
    newGame();
    say(gearPref ? "Rig gear on — dealt again with the starter rig." : "Rig gear off — dealt again without it.");
    return render();
  }
  say(`Rig gear ${gearPref ? "joins" : "leaves"} from your next duel. New game is right there.`);
  render();
}

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let S = null;
let ui = null;
let matchLog = null;
let aiTimer = null;
let pool = null;
let season = 1;
let order = [];

/** Wallet state and holdings, so a new game can deal the player's own deck. */
let wallet = { connected: false, address: null };
let holdings = [];
/** Why this game is not using your deck, if it is not. Shown under the table. */
let deckNote = null;
let deckName = null;
/** True when this game is being played on the Field Guide loaner (js/loaner.js). */
let deckLoaner = false;

/**
 * Whose Field Journal this is.
 *
 * The connected wallet, or the loaner's guest key when there is none — the same
 * bucket Story Mode's loaner progress uses. A wallet-less player keeps a journal
 * because the free game is precisely what it is a record of, and requiring a
 * wallet to keep a diary of free play would undo rec 1 in a different place.
 */
const journalWho = () => (wallet.connected ? wallet.address : GUEST_ADDRESS);

/** Log a day, and repaint the panel if this page is showing one. */
function noteJournal(what) {
  try {
    logDay(journalWho(), what, document.getElementById("journal-mount"));
  } catch (e) {
    /* A diary must never be able to break a duel. */
    console.warn(`[battle] journal: ${e.message}`);
  }
}

function freshUI() {
  return {
    sel: null,
    mode: null,
    attackers: [],
    pending: null,
    graveView: null,
    discardPick: null,
    msg: "Your turn. Tap your deck to draw.",
    msgErr: false,
    msgNew: true,
  };
}

/**
 * Which deck the human plays, and why.
 *
 * The active deck from the builder if there is one and it is legal; otherwise
 * a generated one, with a sentence saying what happened. Falling back is the
 * right behaviour — a battle tab that refuses to deal because you have not
 * built a deck yet is a worse first experience than one that hands you a
 * deck — but doing it SILENTLY would be a trap: somebody who built a deck and
 * then traded a card out of it would play a stranger's cards and wonder why.
 */
function playerDeck(seed) {
  const generated = () => pool?.deckFor(E.subSeed(seed, 0x51ed270b));
  if (!wallet.connected) {
    /* THE LOANER, AND IT IS NAMED NOW. This branch has always dealt a playable
       deck to a wallet-less player — which is the right behaviour and is why
       "don't gate the first match behind a wallet" was already half kept — but it
       called the result "a generated deck", which sounds like a placeholder and
       reads like a downgrade.

       It is the Field Guide: a loaner, labelled as one, with the two facts rec 1
       insists on (not minted, not yours) in the note. See js/loaner.js for why
       the label is the part that matters. */
    return { specs: generated(), note: LOANER_NOTE, loaner: true };
  }
  const active = activeDeckSpecs(wallet.address, holdings);
  if (active.ok) return { specs: active.specs, note: null, name: active.deck.name };
  return {
    specs: generated(),
    note: active.deck
      ? `Playing a generated deck — "${active.deck.name}" can't be played: ${active.reason}`
      : "Playing a generated deck — set one of your decks as active in My Deck to play it.",
  };
}

async function refreshThenDeal() {
  if (wallet.connected) {
    try {
      holdings = await getHoldings();
    } catch {
      /* Keep the last known holdings; playerDeck will say if they no longer fit. */
    }
  }
  newGame();
}

function newGame() {
  clearTimeout(aiTimer);
  aiTimer = null;
  // The opponent is fixed for the game from here on.
  gameTier = campaign ? campaign.tier : tierPref;
  /* THE SEED IS THE CLIENT'S ONLY BECAUSE THERE IS NO SERVER YET. For a
     campaign duel the server issues it — a player who picks their own seed
     picks their own opening hand, and picks it again until they like it. The
     match log records whichever seed was used, so swapping the source later
     changes this line and nothing downstream (HANDOFF; js/match-log.js).
     256 BITS, from the platform's CSPRNG (js/battle-engine.js newSeed): a
     32-bit seed could be searched offline from one's own opening hand. */
  const seed = E.newSeed();
  const mine = pool ? playerDeck(seed) : { specs: undefined, note: null };
  deckNote = mine.note;
  deckName = mine.name ?? null;
  deckLoaner = !!mine.loaner;
  const decks = pool
    ? [mine.specs, campaign ? campaign.deck.cards : pool.deckFor(E.subSeed(seed, 0x9e3779b9))]
    : undefined;
  barks = T ? T.newBarkMemory() : null;
  barkCtx = campaign && Story?.barkContext ? Story.barkContext(campaign.id) : { rotation: 0, heard: new Set() };
  bubble(null);
  const rig = gearPref && !campaign ? E.STARTER_RIG : null;
  S = E.newGame({
    seed,
    names: ["You", campaign ? campaign.name : "Rival"],
    // Outside the campaign the rival draws a generated deck from the same pool.
    decks,
    // Only when on, so a gear-less deal is the call it always was.
    ...(rig ? { rig } : {}),
  });
  /* Every duel writes itself down. Nothing on this page reads it back yet —
     the campaign will hand it to a server, which replays it rather than
     believing the client about who won (HANDOFF, and js/match-log.js). It is
     here now because a record that starts being kept later is a record with a
     hole in it. */
  matchLog = newLog({
    seed,
    decks,
    names: ["You", campaign ? campaign.name : "Rival"],
    aiPlayer: CPU,
    tier: gameTier,
    rig,
  });
  if (campaign) matchLog.duelist = campaign.id;
  /* This duel's music: chosen now, started by the first tap on the board
     after the deal (js/music.js) — never before a gesture. */
  music.battle({ board: $("dg-battle"), duelist: campaign?.id ?? null });
  ui = freshUI();
  if (deckNote) say(deckNote);
  render();
  /* The doc's `start`: the duel is open, nothing has been played. */
  if (campaign) sayBark(["start"]);
  armIdle();
}

/* ======================================================================
   Engine bridge
   ====================================================================== */

let busy = false; // true while a hit animation is playing

function act(a) {
  if (busy) return false;
  const r = E.dispatch(S, a);
  if (r.error) {
    say(r.error, true);
    render();
    return false;
  }
  resetSel();
  finish(r, a);
  return true;
}

/**
 * Apply a dispatch result: message, hitsplats, AI scheduling.
 *
 * The re-render is DELAYED behind the hit animation on purpose. Re-rendering
 * immediately would replace the card that just took the hit before anything
 * had been drawn on it, so the splat would land on an empty slot.
 */
function finish(r, a) {
  /* One place, because every accepted action on this page — human, AI, and the
     endTurn the AI falls back to — arrives here and nowhere else. */
  record(matchLog, a);
  const hits = r.hits || [];
  const apply = () => {
    const before = S;
    S = r.state;
    if (r.events.length) say(r.events[r.events.length - 1]);
    if (a.type === "endTurn") say(S.active === HUMAN ? "Your turn. Tap your deck to draw." : "Rival's turn.");
    if (a.type === "draw" && S.active === HUMAN) say(`Drew a card, +${E.CONFIG.blocksPerTurn} blocks.`);
    if (mustDiscard()) say(`Your hand is over ${E.CONFIG.maxHand}. Tap a card to discard it.`);
    busy = false;
    if (campaign) fireTriggers(before, a, r);
    armIdle();
    render();
    if (!S.over && (S.active === CPU || S.discardDue === CPU)) scheduleAI();
    if (S.over && !before.over) music.gameOver();
    if (campaign && S.over) endCampaign();
    /* THE JOURNAL LOGS A FINISHED DUEL, won or lost.
       A streak that only counted wins would be a streak the AI decides, and rec
       12's whole shape is a record of showing up. It fires once per game — `log`
       is idempotent per day for the streak and only counts the extra activity
       that earn-back needs. It works with no wallet, under the loaner's guest
       key, because the free game is what this is a record of. */
    if (S.over) noteJournal("duel");
  };
  if (!hits.length || reduced) return apply();
  busy = true;
  if (a.type === "attack") {
    for (const id of a.attackers) {
      const card = cardEl(id);
      if (card) {
        card.style.setProperty("--ly", a.player === HUMAN ? "-22px" : "22px");
        card.classList.add("is-lunge");
      }
    }
  }
  setTimeout(() => showSplats(hits), 160);
  setTimeout(apply, hits.some((h) => h.killed) ? 1250 : 900);
}

const cardEl = (id) => root.querySelector(`.dg-board .dc-card[data-id="${id}"]`);

function animateHit(h) {
  const card = cardEl(h.id);
  if (!card) return;
  card.classList.remove("is-lunge");
  card.classList.add("is-hit");
  if (!h.killed) return;
  // The kill flies the whole CELL to its owner's graveyard pile, not the card:
  // the card is inside the tilt scene, whose transform is the cursor's.
  const cell = card.closest(".dg-cell");
  const grave = root.querySelector(`#dg-hud-${S.cards[h.id].owner} [data-act="grave"]`)
    ?? root.querySelector(`#dg-piles-${S.cards[h.id].owner} [data-act="grave"]`);
  if (!cell || !grave) return;
  const a = cell.getBoundingClientRect();
  const g = grave.getBoundingClientRect();
  cell.style.setProperty("--dx", `${g.left + g.width / 2 - (a.left + a.width / 2)}px`);
  cell.style.setProperty("--dy", `${g.top + g.height / 2 - (a.top + a.height / 2)}px`);
  cell.classList.add("is-dead");
}

function showSplats(hits) {
  for (const h of hits) {
    const target = h.id != null ? cardEl(h.id) : root.querySelector(`#dg-hud-${h.player} .dg-life`);
    if (!target) continue;
    if (h.id != null) animateHit(h);
    const rc = target.getBoundingClientRect();
    const d = el("div", "dg-splat" + (h.id != null && !h.killed ? " is-soft" : ""), String(h.n));
    d.style.left = `${rc.left + rc.width / 2}px`;
    d.style.top = `${rc.top + rc.height / 2}px`;
    document.body.append(d);
    setTimeout(() => d.remove(), 1100);
  }
}

function say(text, err = false) {
  ui.msg = text;
  ui.msgErr = err;
  ui.msgNew = true;
}

function resetSel() {
  ui.sel = null;
  ui.mode = null;
  ui.attackers = [];
  ui.pending = null;
  ui.graveView = null;
}

function scheduleAI() {
  clearTimeout(aiTimer);
  aiTimer = setTimeout(() => {
    if (S.over || busy || (S.active !== CPU && S.discardDue !== CPU)) return;
    let a = AI.next(S, CPU, { tier: gameTier });
    let r = E.dispatch(S, a);
    // A wedged AI must not wedge the game: pass the turn and carry on.
    if (r.error) {
      a = { type: "endTurn", player: CPU };
      r = E.dispatch(S, a);
    }
    finish(r, a);
  }, AI_DELAY);
}

const myTurn = () => S.active === HUMAN && !S.over && S.discardDue == null && S.phase === "main";
const myDraw = () => S.active === HUMAN && !S.over && S.discardDue == null && S.phase === "draw";
const mustDiscard = () => S.discardDue === HUMAN && !S.over;
const card = (id) => S.cards[id];
const hiddenFromMe = (c) =>
  c.owner !== HUMAN && (c.zone === "hand" || c.zone === "deck" || (c.zone === "board" && c.faceDown));

/* ======================================================================
   Card rendering — the site's component, wearing battle state
   ====================================================================== */

/**
 * One battle card as a site card.
 *
 * The engine's card and the roster's species are two different objects: the
 * species is what a creature IS, the engine card is one individual of it
 * mid-game. createCard wants both, and it renders the roll it is handed —
 * so the EFFECTIVE stats go in, not the printed ones, and a Dagling under a
 * +2 DEF shift shows the number it will actually defend with.
 *
 * The finish decides the printed type inside the component (red and gold
 * print the opposite type), which is the same rule the engine applied when it
 * built the card, so `c.type` and what the card prints agree by construction.
 */
function buildCardNode(c, { states = [], facedown = false, anonymous = false, viewable = true, slot } = {}) {
  let node;
  if (anonymous) {
    /* The rival's face-down cards. Not "a card with its name hidden" — a card
       with no name in the document at all.

       THE BACK'S VARIANT IS THE BOARD SLOT, never the card. Slot position is
       already public — everyone can see which slot a card is in — so it leaks
       nothing, and it keeps the board's backs from reshuffling on every
       re-render. Anything derived from the card itself would make the back a
       fingerprint; see `pickBack` in js/card-back.js. `slot` is undefined in the
       hand, which is a random draw, which is also safe. */
    node = createCardBack({ backVariant: slot });
  } else {
    const species = pool?.speciesById.get(c.species);
    node = species
      ? createCard(
          species,
          { level: c.level, atk: E.effAtk(c), def: E.effDef(c) },
          {
            finish: c.finish,
            season,
            number: order.indexOf(c.species) + 1,
            sizes: "(max-width: 700px) 45px, 96px", // measured: 41px on a phone, 95px on a desktop
            // The card's own click belongs to the game here.
            showcase: false,
            // Your own face-down card is this card turned over, so its back
            // takes the slot's variant too — same rule, same reason.
            backVariant: slot,
          }
        )
      : createCardBack({ label: `${c.name}, level ${c.level}`, backVariant: slot });
    if (facedown) node.classList.add("dc-card--flipped");
  }

  node.dataset.act = "card";
  node.dataset.id = c.id;
  node.classList.add(...states);
  if (facedown || anonymous) node.classList.add("dg-fd");
  node.tabIndex = 0;

  const scene = tilted(node);

  // The viewer seam: the card's tap is the game's move, so the enlarged view
  // gets its own control. Never on a card the viewer is not entitled to see.
  if (viewable && !anonymous) {
    const view = el("button", "dg-view", "View");
    view.type = "button";
    view.dataset.act = "view";
    view.dataset.id = c.id;
    view.title = `Look at ${c.name}`;
    view.setAttribute("aria-label", `Look at ${c.name} up close`);
    scene.append(view);
    addLongPress(node, c.id);
  }

  return scene;
}

/** Face-down state, from the point of view of the human player. */
function faceOpts(c) {
  const mine = c.owner === HUMAN;
  if (c.zone === "board" && c.faceDown) {
    return mine ? { facedown: true } : { anonymous: true, viewable: false };
  }
  return {};
}

/**
 * Long-press opens the viewer on touch, where there is no hover to reveal the
 * View button. The press is cancelled by any movement or by lifting early, and
 * it SUPPRESSES the click that follows — otherwise a long press would open the
 * viewer and play the card.
 */
function addLongPress(node, id) {
  let timer = null;
  let fired = false;
  const cancel = () => {
    clearTimeout(timer);
    timer = null;
  };
  node.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch") return;
    fired = false;
    timer = setTimeout(() => {
      fired = true;
      openViewer(id);
    }, LONG_PRESS_MS);
  });
  node.addEventListener("pointermove", cancel);
  node.addEventListener("pointercancel", cancel);
  node.addEventListener("pointerup", cancel);
  node.addEventListener(
    "click",
    (e) => {
      if (!fired) return;
      fired = false;
      e.stopImmediatePropagation();
      e.preventDefault();
    },
    true
  );
}

/** The enlarged view. js/card-viewer.js explains why it builds a second card. */
function openViewer(id) {
  const c = card(id);
  if (!c || hiddenFromMe(c)) return;
  const species = pool?.speciesById.get(c.species);
  if (!species) return;
  viewCard(
    species,
    { level: c.level, atk: E.effAtk(c), def: E.effDef(c) },
    { finish: c.finish, season, number: order.indexOf(c.species) + 1 }
  );
}

/* ======================================================================
   Click handling
   ====================================================================== */

root.addEventListener("click", (e) => {
  const el2 = e.target.closest("[data-act]");
  if (!el2) return;
  const d = el2.dataset;
  switch (d.act) {
    // Re-read the wallet first: the reason someone clicks New game is often
    // that they just went and built a deck.
    case "new": return void refreshThenDeal();
    case "end": if (myTurn()) act({ type: "endTurn", player: HUMAN }); return;
    case "draw":
      if (myDraw()) act({ type: "draw", player: HUMAN });
      else if (S.active === HUMAN && !S.over) { say("Already drew this turn."); render(); }
      return;
    case "tier": return setTier(d.tier);
    case "gear": return setGear(!gearPref);
    case "mode-switch": return void setMode(d.mode);
    case "story-leave": return leaveCampaign();
    case "cancel": resetSel(); say(myTurn() ? "Cancelled." : ui.msg); render(); return;
    case "view": e.stopPropagation(); return openViewer(d.id);
    case "card": return onBoardOrHandCard(d.id);
    case "hud": return onHud(Number(d.p));
    case "attack": return beginAttack(d.id);
    case "mode": return act({ type: "changeMode", player: HUMAN, cardId: d.id });
    case "flip": return act({ type: "flip", player: HUMAN, cardId: d.id });
    case "play": return onPlayOption(d.opt);
    case "set-trap": if (myTurn()) act({ type: "setTrap", player: HUMAN, cardId: d.id }); return;
    case "close-sheet":
      /* THE BACKDROP CARRIES THIS TOO, so "did the reader click the backdrop,
         or something inside the panel that simply has no action of its own?"
         has to be answered here. `closest()` walks up from the target, so a
         click on the sheet's card art — which opens the showcase and must not
         also close the sheet — finds the backdrop and would otherwise dismiss
         the panel under it. Only the backdrop itself closes. */
      if (el2.classList.contains("dg-sheet-back") && e.target !== el2) return;
      resetSel(); render(); return;
    case "grave": ui.graveView = Number(d.p); render(); return;
    case "discard-confirm":
      if (mustDiscard() && ui.discardPick) {
        const id = ui.discardPick;
        ui.discardPick = null;
        act({ type: "discard", player: HUMAN, cardId: id });
      }
      return;
    case "discard-cancel":
      ui.discardPick = null;
      say(`Your hand is over ${E.CONFIG.maxHand}. Tap a card to discard it.`);
      render();
      return;
  }
});

document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches?.('[data-act="card"], [role="button"][data-act]')) {
    e.preventDefault();
    e.target.click();
  }
  // `v` on a focused card is the keyboard's View button. A back with no face
  // behind it has nothing to show, which is the point of it.
  if ((e.key === "v" || e.key === "V") && e.target.matches?.(".dc-card[data-id]:not(.dc-card--back)")) {
    e.preventDefault();
    openViewer(e.target.dataset.id);
  }
  if (e.key === "Escape" && (ui?.mode || ui?.pending || ui?.sel || ui?.graveView != null)) {
    resetSel();
    render();
  }
});

/** A card in hand or on the board. The board and hand each own their half. */
function onBoardOrHandCard(id) {
  const c = card(id);
  return c.zone === "hand" ? onHand(id) : onBoardCard(id);
}

function onHand(id) {
  if (mustDiscard()) {
    ui.discardPick = ui.discardPick === id ? null : id;
    say(
      ui.discardPick
        ? `Discard ${card(id).name}? Confirm below, or pick another card.`
        : `Your hand is over ${E.CONFIG.maxHand}. Tap a card to discard it.`
    );
    render();
    return;
  }
  if (!myTurn()) {
    say("It isn't your turn yet.");
    render();
    return;
  }
  resetSel();
  const evo = E.evoCandidates(S, HUMAN, card(id));
  ui.pending = { cardId: id, useAbility: false, sacrifice: evo.length ? evo[0] : null };
  render();
}

function onPlayOption(opt) {
  const c = card(ui.pending.cardId);
  const a = buildPlay(c, opt);
  if (a.useAbility && E.needsTarget(c.ability)) {
    ui.pending.action = a;
    ui.mode = "target-ability";
    say(`Choose a target for ${E.abilityShort(c.ability)}.`);
    render();
    return;
  }
  act(a);
}

function buildPlay(c, opt) {
  const faceDown = opt === "attack-fd" || opt === "defense-fd";
  const useAbility = ui.pending.useAbility && !faceDown;
  return {
    type: "play",
    player: HUMAN,
    cardId: c.id,
    mode: opt.startsWith("defense") ? "defense" : "attack",
    faceDown,
    rush: opt === "rush",
    useAbility,
    target: null,
    sacrifice: ui.pending.sacrifice || null,
  };
}

function onBoardCard(id) {
  const c = card(id);
  if (ui.mode === "target-ability") {
    if (abilityTargetsValid().includes(id)) act({ ...ui.pending.action, target: id });
    else render();
    return;
  }
  if (ui.mode === "target-attack") {
    if (c.owner === CPU) {
      act({ type: "attack", player: HUMAN, attackers: ui.attackers, target: id });
      return;
    }
    if (ui.attackers.includes(id)) {
      ui.attackers = ui.attackers.filter((x) => x !== id);
      if (!ui.attackers.length) {
        resetSel();
        say("Cancelled.");
      }
    } else if (ui.attackers.length < 2 && !E.attackReason(S, c)) {
      ui.attackers.push(id);
      say(`Double-team: ${ui.attackers.map((x) => card(x).name).join(" + ")}. Choose a target.`);
    }
    render();
    return;
  }
  ui.sel = c.owner === HUMAN && myTurn() ? id : null;
  if (ui.sel) say(describe(c));
  render();
}

/** What the old inspector panel used to say, in one line. */
function describe(c) {
  const bits = [`${c.name} · Lv ${c.level} ${c.type} · ${E.effAtk(c)}/${E.effDef(c)}`];
  if (c.zone === "board") {
    bits.push(`${c.faceDown ? "face-down " : ""}${c.mode} mode`);
    if (E.isFrozen(S, c)) bits.push("frozen");
  }
  const why = E.attackReason(S, c);
  bits.push(why ?? "ready to attack");
  return bits.join(" — ");
}

function beginAttack(id) {
  ui.mode = "target-attack";
  ui.attackers = [id];
  ui.sel = null;
  say(
    S.players[CPU].board.length
      ? "Choose a target. Tap another of your ready attackers first to double-team."
      : "Rival board is empty — tap the rival to attack directly."
  );
  render();
}

function onHud(p) {
  if (p === CPU && ui.mode === "target-attack") {
    act({ type: "attack", player: HUMAN, attackers: ui.attackers, target: "player" });
  }
}

/* --- targeting helpers -------------------------------------------------- */
function attackTargetsValid() {
  const opp = S.players[CPU];
  if (!opp.board.length) {
    return E.checkAttack(S, { player: HUMAN, attackers: ui.attackers, target: "player" }) ? [] : ["player"];
  }
  return opp.board.filter((id) => !E.checkAttack(S, { player: HUMAN, attackers: ui.attackers, target: id }));
}

function abilityTargetsValid() {
  return E.playTargets(S, HUMAN, card(ui.pending.cardId).ability);
}

/* ======================================================================
   Rendering
   ====================================================================== */

function render() {
  renderModes();
  if (!S) return;
  renderHuds();
  renderPiles();
  renderBoards();
  renderTraps();
  renderHand();
  renderLane();
  renderLog();
  renderDifficulty();
  renderGear();
  renderSheet();
  /* The loaner is NAMED in the seed line too, not only in the note below it.
     `deckName` is otherwise only set for a deck the player built, so a loaner
     duel used to print no deck name at all — and a blank where a name goes reads
     as "no deck" rather than as "a deck that is not yours". */
  const playing = deckName ?? (deckLoaner ? LOANER_DECK_NAME : null);
  $("dg-seed").textContent =
    `Seed ${String(S.seed).slice(0, 12)}… · turn ${S.turn}` + (playing ? ` · playing "${playing}"` : "");
  const noteEl = $("dg-decknote");
  noteEl.textContent = deckNote ?? "";
  noteEl.hidden = !deckNote;
  /* A loaner's note is a statement of fact, not a warning that something is
     wrong — the other thing this line says ("your deck can't be played: …") is a
     problem to fix, and the two should not look the same. */
  noteEl.classList.toggle("is-loaner", !!deckLoaner);
}

/* ======================================================================
   Campaign duels: the duelist on the HUD, and the lines they say
   ====================================================================== */

/* THIS DUEL'S BARK MEMORY — the dialogue doc's firing rules live in
   js/campaign-triggers.js (pickBark); this page only feeds them moments and
   shows what comes back. `barkCtx` is what the ladder remembers about the
   player: how many duels in (pools rotate) and which first-ever lines have
   been heard. None of it enters the match log or touches a decision. */
let barks = null;
let barkCtx = { rotation: 0, heard: new Set() };
let bubbleTimer = null;
let idleTimer = null;

/** Start a campaign duel against `id`. Called by the ladder. */
function startCampaign(id) {
  const d = C.duelist(id);
  if (!d) return;
  campaign = d;
  refreshThenDeal();
  $("dg-battle")?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
}

/** Leave a campaign duel without finishing it. */
function leaveCampaign() {
  clearTimeout(aiTimer);
  aiTimer = null;
  clearTimeout(idleTimer);
  campaign = null;
  newGame();
  render();
}

/**
 * The duel ended. Hand the result to the ladder and go back to it.
 *
 * A DRAW IS NOT A WIN. The turn limit is reachable and a ladder that counted it
 * as a pass would let a player stall their way up. It plays the loss scene,
 * which is the honest reading of "you did not beat them".
 */
async function endCampaign() {
  const d = campaign;
  if (!d) return;
  const won = !S.draw && S.winner === HUMAN;
  const seed = S.seed;
  campaign = null;
  clearTimeout(idleTimer);
  bubble(null);
  render();
  await Story.finishDuel({ duelist: d.id, won, seed });
  /* Back at the ladder, with a fresh quick duel behind it. Leaving the
     finished campaign board in place would mean that switching to Quick Duel
     showed somebody else's game over. */
  newGame();
  render();
}

/** A line from the duelist, beside their portrait. Never more than one. */
function bubble(text) {
  const host = $("dg-hud-1");
  clearTimeout(bubbleTimer);
  const old = host?.parentElement?.querySelector(".dg-bubble");
  if (old) old.remove();
  if (!text || !host) return;
  const b = el("div", "dg-bubble", text);
  b.setAttribute("role", "status");
  host.parentElement.append(b);
  requestAnimationFrame(() => b.classList.add("is-in"));
  // Long enough to read a long line; the next trigger replaces it anyway.
  bubbleTimer = setTimeout(() => b.classList.remove("is-in"), 6000);
}

/** The moments this action produced, handed to the firing rules. */
function fireTriggers(before, a, r) {
  if (!campaign) return;
  sayBark(triggersFor(before, a, r.state, campaign, { me: HUMAN, them: CPU }));
}

/**
 * Say the ONE line these moments earn, if any (pickBark decides; see the
 * dialogue doc's firing rules). A duet names both speakers; so does a line
 * from a speaker who is not the duelist themselves — the twins are two people.
 */
function sayBark(fired) {
  if (!campaign || !T || !barks || !fired.length) return;
  const pick = T.pickBark(fired, campaign.scenes.during, barks, { turn: S.turn, ...barkCtx });
  if (!pick) return;
  if (T.noteBark(barks, pick, S.turn)) {
    barkCtx.heard.add(pick.trigger);
    Story?.noteFirstHeard?.(campaign.id, pick.trigger);
  }
  const { lines } = pick.entry;
  const named = lines.length > 1 || lines[0].who !== campaign.id;
  bubble(
    named
      ? lines.map((l) => `${campaign.speakers[l.who] ?? l.who}: ${l.text}`).join(" ")
      : lines[0].text
  );
}

/**
 * The doc's `idle`: the player's turn, IDLE_SECONDS with nothing accepted.
 * A PAGE TIMER, and the only clock in the barks — it never enters the match
 * log and nothing reads it, so the duel replays the same with or without it.
 * Re-armed on every accepted action; the firing rules cap it at once a duel.
 */
function armIdle() {
  clearTimeout(idleTimer);
  idleTimer = null;
  if (!campaign || !T || !S || S.over || S.active !== HUMAN) return;
  idleTimer = setTimeout(() => {
    if (campaign && S && !S.over && S.active === HUMAN) sayBark(["idle"]);
  }, T.IDLE_SECONDS * 1000);
}

/* ======================================================================
   The mode switch
   ====================================================================== */

/**
 * Quick Duel | Story, and which half of the page is showing.
 *
 * THE BOARD IS SHOWN IN STORY MODE TOO, while a campaign duel is running —
 * `campaign` is what decides, not `mode`. The ladder is where story mode SITS;
 * a duel is something it does.
 */
function renderModes() {
  const host = $("dg-modes");
  if (host) {
    const row = el("div", "dg-modes__row");
    row.setAttribute("role", "group");
    row.setAttribute("aria-label", "Battle mode");
    for (const m of MODES) {
      const b = el("button", "pill cut", m.label);
      b.type = "button";
      b.dataset.act = "mode-switch";
      b.dataset.mode = m.id;
      b.setAttribute("aria-pressed", String(m.id === mode));
      b.title = m.blurb;
      row.append(b);
    }
    host.replaceChildren(row);

    /* While a campaign duel is on, the way back to the ladder is a button and
       not the mode switch — leaving mid-duel is a decision, and the switch
       would make it a slip. */
    if (campaign) {
      const back = el("button", "btn btn--small cut dg-modes__back", `Leave — ${campaign.name}`);
      back.type = "button";
      back.dataset.act = "story-leave";
      host.append(back);
    }
  }

  const duel = $("dg-duel");
  const story = $("dg-story");
  const sheet = $("dg-sheet");
  const showBoard = mode === "quick" || !!campaign;
  if (duel) duel.hidden = !showBoard;
  if (sheet) sheet.hidden = !showBoard;
  if (story) story.hidden = showBoard;
}

async function setMode(id) {
  if (!isMode(id) || id === mode || campaign) return;
  mode = id;
  try {
    localStorage.setItem(MODE_KEY, id);
  } catch {
    /* Not remembered. The switch still works this session. */
  }
  render();
  if (id === "story") await openStory();
}

/** Load Story Mode's modules. Once, and only if the ladder is opened. */
async function ensureStory() {
  if (Story) return true;
  try {
    const [campaign, story, triggers] = await Promise.all([
      import("./campaign.js"),
      import("./story.js"),
      import("./campaign-triggers.js"),
    ]);
    C = campaign;
    Story = story;
    triggersFor = triggers.triggersFor;
    T = triggers;
    return true;
  } catch {
    /* Offline with nothing cached, or a bad deploy. Say so where the ladder
       would have been rather than leaving an empty panel and a dead switch. */
    const host = $("dg-story");
    if (host) host.textContent = "Story Mode could not be loaded. Try again in a moment.";
    return false;
  }
}

/** Mount the ladder the first time it is asked for, then let it play its opening. */
async function openStory() {
  if (!(await ensureStory())) return;
  if (!storyMounted) {
    storyMounted = true;
    /* mountStory reads the wallet itself — see the note there on why it is not
       handed one. The dev hook is gated on /__assets.json, which only
       tools/serve.py answers, so the "Use a dev deck" link cannot reach
       production; the campaign refuses to start without a legal 50-card deck
       and that makes a fresh browser a five-minute errand otherwise. */
    const dev = await isDevServer().catch(() => false);
    await Story.mountStory({
      mount: $("dg-story"),
      onChallenge: startCampaign,
      dev,
      onSeedDeck: dev
        ? async () => {
            const { seedDevDeck } = await import("./dev-deck.js");
            const data = await loadRoster();
            await seedDevDeck(data.species);
            // The battle page's own copy of the wallet has to catch up too.
            holdings = await getHoldings();
          }
        : null,
    });
  }
  await Story.playOpeningOnce();
}

/**
 * The difficulty picker.
 *
 * Built from AI.TIERS rather than from markup, so a new tier is one entry in
 * js/battle-ai.js and nothing here. Pills with `aria-pressed`, the same
 * control the sort bars use, because it is the same thing: one of a short set,
 * currently on.
 */
function renderDifficulty() {
  const host = $("dg-difficulty");
  if (!host) return;

  /* In a campaign duel the opponent is not a setting. Their name, their title
     and the difficulty they happen to be, stated — not offered. */
  if (campaign) {
    const t = AI.TIERS.find((x) => x.id === campaign.tier);
    const who = el("p", "dg-tiers__who");
    who.append(el("b", null, campaign.name), el("small", null, campaign.title));
    host.replaceChildren(
      who,
      el("p", "dg-tiers__blurb", `Plays at ${t ? t.label : campaign.tier}. ${t ? t.blurb : ""}`)
    );
    return;
  }

  const row = el("div", "dg-tiers");
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", "Opponent difficulty");
  for (const t of AI.TIERS) {
    const b = el("button", "pill cut", t.label);
    b.type = "button";
    b.dataset.act = "tier";
    b.dataset.tier = t.id;
    b.setAttribute("aria-pressed", String(t.id === tierPref));
    // The blurb is the tooltip as well as the line below, so a pointer gets it
    // without the panel having to print four of them.
    b.title = t.blurb;
    row.append(b);
  }

  const chosen = AI.TIERS.find((t) => t.id === tierPref);
  const blurb = el("p", "dg-tiers__blurb", chosen ? chosen.blurb : "");

  host.replaceChildren(row, blurb);

  /* Only when it differs from the game in progress, and only while there IS a
     game in progress — on a finished game the next one is a click away and the
     note would be noise. */
  if (gameTier !== tierPref && !S.over) {
    const now = AI.TIERS.find((t) => t.id === gameTier);
    host.append(
      el(
        "p",
        "dg-tiers__pending",
        `This game is against ${now ? now.label : gameTier}. ${chosen ? chosen.label : tierPref} takes over on the next one.`
      )
    );
  }
}

function renderHuds() {
  for (const p of [0, 1]) {
    const h = $(`dg-hud-${p}`);
    const pl = S.players[p];
    const who = el("div", "dg-who");
    /* The duelist's face on their side of the table. Small — this is a name
       badge, not a portrait shot; the portrait's own scene is the cutscene. */
    if (campaign && p === CPU) {
      const pic = el("img", "dg-who__face");
      pic.src = campaign.portrait.w360;
      pic.alt = "";
      pic.width = 34;
      pic.height = 34;
      pic.decoding = "async";
      who.classList.add(`dg-who--${campaign.frame}`);
      who.append(pic);
    }
    who.append(document.createTextNode(pl.name), el("small", null, S.active === p && !S.over ? "Taking a turn" : "Waiting"));
    const life = el("div", "dg-life");
    life.append(el("b", null, String(pl.life)), el("small", null, "life"));
    const bank = el("div", "dg-bank");
    bank.setAttribute("aria-label", `${pl.bank} blocks banked`);
    for (let i = 0; i < Math.min(pl.bank, 10); i++) bank.append(el("i", "dg-hex"));
    bank.append(el("b", null, String(pl.bank)));
    const meta = el("div", "dg-meta");
    meta.append(el("span", null, `Hand ${pl.hand.length}/${E.CONFIG.maxHand}`));
    h.replaceChildren(who, life, bank, meta);

    h.classList.toggle("is-active", S.active === p && !S.over);
    const targ = p === CPU && ui.mode === "target-attack" && attackTargetsValid().includes("player");
    h.classList.toggle("is-target", targ);
    if (targ) {
      h.dataset.act = "hud";
      h.setAttribute("role", "button");
      h.tabIndex = 0;
    } else {
      delete h.dataset.act;
      h.removeAttribute("role");
      h.removeAttribute("tabindex");
    }
  }
}

function renderPiles() {
  for (const p of [0, 1]) {
    const pl = S.players[p];
    const drawNow = p === HUMAN && myDraw();

    const deck = el("button", `dg-pile dg-pile--deck cut${drawNow ? " is-draw" : ""}${pl.deck.length ? "" : " is-empty"}`);
    deck.type = "button";
    deck.dataset.act = p === HUMAN ? "draw" : "noop";
    deck.setAttribute(
      "aria-label",
      `${p === HUMAN ? "Your" : "Rival's"} deck, ${pl.deck.length} cards${drawNow ? " — tap to draw" : ""}`
    );
    /* The pile is the RENDERED deck stack, not three offset card backs — the
       render carries the stock's edge and thickness, which is what says
       "fifty cards" rather than "three". js/deck-stack.js is the one builder,
       shared with the shop, so a deck looks like the same deck everywhere.
       The wrapper stays: `.is-empty` thins it and the count badge and the
       "Tap to draw" pulse are its siblings on the button. */
    const stack = el("div", "dg-stack");
    stack.setAttribute("aria-hidden", "true"); // the button already says what it is
    stack.append(buildDeckStack());
    deck.append(stack, el("span", "dg-pile-count", String(pl.deck.length)), el("span", "dg-pile-label", drawNow ? "Tap to draw" : "Deck"));

    // No `cut` on the graveyard: clip-path throws borders away, and its dashed
    // outline is what says "a pile belongs here" while it is empty.
    const grave = el("button", "dg-pile dg-pile--grave");
    grave.type = "button";
    grave.dataset.act = "grave";
    grave.dataset.p = String(p);
    grave.setAttribute("aria-label", `${p === HUMAN ? "Your" : "Rival's"} graveyard, ${pl.grave.length} cards`);
    if (pl.grave.length) {
      const top = card(pl.grave[pl.grave.length - 1]);
      const species = pool?.speciesById.get(top.species);
      if (species) {
        const face = createCard(species, { level: top.level, atk: top.atk, def: top.def }, {
          finish: top.finish, season, number: order.indexOf(top.species) + 1, sizes: "120px", showcase: false,
        });
        grave.append(face);
      }
    }
    grave.append(el("span", "dg-pile-count", String(pl.grave.length)), el("span", "dg-pile-label", "Graveyard"));

    $(`dg-piles-${p}`).replaceChildren(deck, grave);
  }
}

function renderBoards() {
  const atkTargets = ui.mode === "target-attack" ? attackTargetsValid() : [];
  const abTargets = ui.mode === "target-ability" ? abilityTargetsValid() : [];

  for (const p of [0, 1]) {
    // `slot` is the board position, which is what a face-down card's back is
    // keyed on — see buildCardNode. Both boards index the same set.
    const cells = S.players[p].board.map((id, slotIndex) => {
      const c = card(id);
      const st = [];
      if (atkTargets.includes(id) || abTargets.includes(id)) st.push("is-target");
      if (ui.sel === id || ui.attackers.includes(id)) st.push("is-sel");
      else if (ui.mode === "target-attack" && p === HUMAN && ui.attackers.length < 2 && !E.attackReason(S, c)) {
        st.push("is-partner");
      }
      if (p === HUMAN && myTurn() && c.mode === "attack" && E.attackReason(S, c)) st.push("is-spent");

      const cell = el("div", "dg-cell");
      const slot = el("div", `dg-slot${c.mode === "defense" ? " is-def" : ""}`);
      slot.append(buildCardNode(c, { states: st, slot: slotIndex, ...faceOpts(c) }));
      if (c.owner === HUMAN && c.faceDown) slot.append(el("span", "dg-tag", c.name));
      if (E.isFrozen(S, c)) slot.append(el("span", "dg-flag", "Frozen"));
      cell.append(slot);
      return cell;
    });
    while (cells.length < E.CONFIG.maxBoard) cells.push(el("div", "dg-cell"));
    $(`dg-board-${p}`).replaceChildren(...cells);
  }
}

/**
 * The trap rows. Nothing happens here in a game without traps — the static
 * placeholders in battle.html stay exactly as they were.
 *
 * A RIVAL'S SET TRAP CARRIES NOTHING. Same rule as a card back (CLAUDE.md, "A
 * card back may never say which card it is"): the cell is the word "Set" and a
 * neutral hatch, with no id, no data attribute, no title and no class that
 * differs by trap. What it says is what the board says to everyone — that a
 * trap is there. Your own set traps show their name, because they are yours.
 */
function renderTraps() {
  const on = E.trapsOn(S);
  if (!on && !trapsDrawn) return;
  trapsDrawn = on;
  for (const p of [0, 1]) {
    const row = $(`dg-traps-${p}`);
    const side = $(`dg-traphand-${p}`);
    if (!row || !side) continue;
    const who = p === HUMAN ? "Your" : "Rival's";
    if (!on) {
      row.setAttribute("aria-label", `${who} trap slots (coming later)`);
      row.replaceChildren(...[0, 1, 2, 3].map(() => el("div", "dg-trap", "Trap")));
      side.replaceChildren();
      side.classList.remove("dg-traphand");
      continue;
    }
    const pl = S.players[p];
    row.setAttribute("aria-label", `${who} trap slots`);
    row.replaceChildren(
      ...pl.trapSlots.map((id) => {
        if (!id) return el("div", "dg-trap", "Empty");
        const cell = el("div", "dg-trap is-set", "Set");
        if (p === HUMAN) {
          const t = E.TRAPS[S.trapCards[id].trap];
          cell.append(el("small", "dg-trap__name", t.name));
          cell.title = `${t.name} (${t.type}) — ${t.text}`;
        } else {
          cell.setAttribute("aria-label", "A face-down trap");
        }
        return cell;
      })
    );
    side.classList.add("dg-traphand");
    if (p !== HUMAN) {
      side.replaceChildren(el("span", "dg-traphand__count", `Trap hand ${pl.trapHand.length} · pile ${pl.trapDeck.length}`));
      continue;
    }
    /* YOUR GEAR IS A TEXT-ONLY PLACEHOLDER CARD, marked BETA: no art exists
       yet, and a card that pretended to have some would be the mocked card the
       rules page refuses. The whole card is the control — tap it to set it. */
    const buttons = pl.trapHand.map((id) => {
      const t = E.TRAPS[S.trapCards[id].trap];
      const err = myTurn() ? E.checkSetTrap(S, { type: "setTrap", player: HUMAN, cardId: id }) : "Not your turn.";
      const b = el("button", `dg-traphand__btn dg-gear dg-gear--${t.type.toLowerCase()}`);
      b.type = "button";
      b.dataset.act = "set-trap";
      b.dataset.id = id;
      b.disabled = !!err;
      b.title = `${t.name} — ${t.text}${err ? `\n${err}` : ""}`;
      const head = el("span", "dg-gear__head");
      head.append(el("b", "dg-gear__name", t.name), el("span", "dg-gear__beta", "Beta"));
      b.append(
        head,
        el("span", "dg-gear__meta", `Rig · ${t.type} · ${t.rarity}`),
        el("span", "dg-gear__trigger", E.TRIGGER_LABEL[t.trigger]),
        el("span", "dg-gear__text", t.text),
        el("span", "dg-gear__cost", err && myTurn() ? err : `Set · ${E.CONFIG.trapCost} block`)
      );
      return b;
    });
    side.replaceChildren(el("span", "dg-traphand__count", `Rig gear · pile ${pl.trapDeck.length}`), ...buttons);
  }
}

/**
 * The "Rig gear (beta)" box: the switch, what it deals, and where to say what
 * you thought of it.
 *
 * The feedback link is a prefilled message naming the gear in THIS duel — the
 * rig, what you set, and everything that sprang, on both sides (a sprung gear
 * is public; a rival's set gear is never named, here or anywhere).
 */
function renderGear() {
  const host = $("dg-gear");
  if (!host) return;
  if (campaign) {
    host.replaceChildren(el("p", "dg-gear-box__blurb", "Story duels are played without rig gear."));
    return;
  }
  const on = gearPref;
  const toggle = el("button", "pill cut dg-gear-box__toggle");
  toggle.type = "button";
  toggle.dataset.act = "gear";
  toggle.setAttribute("aria-pressed", String(on));
  toggle.append(`Rig gear ${on ? "on" : "off"}`, el("span", "dg-gear__beta", "Beta"));
  const blurb = el(
    "p",
    "dg-gear-box__blurb",
    "Both sides play the same starter rig of six. Gear is a beta: it is not minted, not in packs, and not in Story duels."
  );
  const list = el("p", "dg-gear-box__rig", `Starter rig: ${E.STARTER_RIG.map((k) => E.TRAPS[k].name).join(", ")}.`);
  const mail = el("a", "dg-gear-box__feedback", "Send feedback on rig gear");
  mail.href = gearFeedbackHref();
  host.replaceChildren(toggle, blurb, list, mail);
}

/** A mailto: with the subject and the gear in this duel already written. */
function gearFeedbackHref() {
  const lines = ["Rig gear (beta) feedback", ""];
  const name = (id) => E.TRAPS[S.trapCards[id].trap]?.name ?? "?";
  if (S && E.trapsOn(S)) {
    const me = S.players[HUMAN], them = S.players[CPU];
    const mine = [...me.trapSpent, ...me.trapSlots.filter(Boolean)].map(name);
    lines.push(
      `Rig: ${(me.rig ?? []).map((k) => E.TRAPS[k].name).join(", ")}`,
      `I set: ${mine.length ? mine.join(", ") : "none"}`,
      `Sprang for me: ${me.trapSpent.map(name).join(", ") || "none"}`,
      `Sprang for the rival: ${them.trapSpent.map(name).join(", ") || "none"}`,
      `Duel: turn ${S.turn}, ${S.over ? (S.draw ? "a draw" : S.winner === HUMAN ? "I won" : "I lost") : "in progress"}, ${AI.TIERS.find((t) => t.id === gameTier)?.label ?? gameTier}`
    );
  } else {
    lines.push("Rig gear was off in this duel.");
  }
  lines.push("", "What I thought:", "");
  const q = `subject=${encodeURIComponent("Daglings rig gear beta — feedback")}&body=${encodeURIComponent(lines.join("\n"))}`;
  return `mailto:${FEEDBACK_TO}?${q}`;
}

function renderHand() {
  const nodes = S.players[HUMAN].hand.map((id) => {
    const c = card(id);
    const can = myTurn() && c.level <= S.players[HUMAN].bank;
    const st = [];
    if (mustDiscard()) st.push(ui.discardPick === id ? "is-sel is-target" : ui.discardPick ? "is-dim" : "is-target");
    else if (can) st.push("is-playable");
    else if (myTurn()) st.push("is-dim");
    if (ui.pending && ui.pending.cardId === id) st.push("is-sel");
    return buildCardNode(c, { states: st.join(" ").split(" ").filter(Boolean) });
  });
  $("dg-hand").replaceChildren(...nodes);
}

function renderLane() {
  const lane = $("dg-lane");
  const turn = S.over
    ? "Game over"
    : mustDiscard()
      ? `Discard · ${S.turn}`
      : S.active === HUMAN
        ? `Your turn · ${S.turn}`
        : `Rival's turn · ${S.turn}`;

  const arrow = el("span", "dg-arrow");
  arrow.setAttribute("aria-hidden", "true");
  arrow.style.transform = `rotate(${S.active === HUMAN ? 180 : 0}deg)`;
  arrow.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2 L21 13 H15 V22 H9 V13 H3 Z"/></svg>';

  const msg = el("div", `dg-msg${ui.msgErr ? " is-err" : ""}${ui.msgNew ? " is-new" : ""}`, ui.msg);
  msg.setAttribute("role", "status");
  msg.setAttribute("aria-live", "polite");

  const actions = el("div", "dg-actions");
  const btn = (label, act2, extra = {}) => {
    const b = el("button", `btn btn--small cut${extra.primary ? " btn--primary" : ""}`, label);
    b.type = "button";
    b.dataset.act = act2;
    if (extra.id) b.dataset.id = extra.id;
    if (extra.disabled) {
      b.disabled = true;
      b.title = extra.title ?? "";
    }
    return b;
  };

  if (mustDiscard() && ui.discardPick) {
    actions.append(
      btn(`Discard ${card(ui.discardPick).name}`, "discard-confirm", { primary: true }),
      btn("Keep it", "discard-cancel")
    );
  }
  if (myTurn()) {
    if (ui.mode) {
      actions.append(btn("Cancel", "cancel"));
    } else if (ui.sel) {
      const c = card(ui.sel);
      const why = E.attackReason(S, c);
      const modeErr = E.checkChangeMode(S, { player: HUMAN, cardId: c.id });
      actions.append(btn("Attack", "attack", { id: c.id, primary: true, disabled: !!why, title: why ?? "" }));
      if (c.faceDown) actions.append(btn("Turn face-up", "flip", { id: c.id }));
      actions.append(
        btn(`Switch to ${c.mode === "attack" ? "defense" : "attack"}`, "mode", {
          id: c.id,
          disabled: !!modeErr,
          title: modeErr ?? "",
        }),
        btn("Close", "cancel")
      );
    }
    actions.append(btn("End turn", "end", { primary: true }));
  }

  lane.replaceChildren(arrow, el("span", "dg-turn", turn), msg, actions);
  ui.msgNew = false;
}

function renderLog() {
  const items = S.log.slice(-80).reverse().map((l) => {
    const li = el("li", l.text.startsWith("Turn ") ? "is-turn" : null, l.text);
    li.dataset.p = String(l.p);
    return li;
  });
  $("dg-log").replaceChildren(...items);
}

/* ======================================================================
   Sheets — the site's chamfered panels over the showcase's backdrop
   ====================================================================== */

/** A modal in the site's material: chamfered hairline frame on a blurred void. */
function sheet(labelText, { wide = false } = {}) {
  const back = el("div", "dg-sheet-back");
  back.dataset.act = "close-sheet";
  const framed = el("div", `dg-sheet framed cut${wide ? " dg-sheet--wide" : ""}`);
  const inner = el("div", "framed__in cut dg-sheet__in");
  inner.setAttribute("role", "dialog");
  inner.setAttribute("aria-modal", "true");
  inner.setAttribute("aria-label", labelText);
  /* NO stopPropagation HERE. There used to be one — "clicks inside the panel
     are the panel's; only the backdrop closes" — and it made every control in
     every sheet dead from the day the battle tab landed.

     The page has ONE delegated click handler, on #dg-battle, and #dg-sheet is
     inside it. Stopping the event at this element meant a click on a play
     option, on Cancel, on New game, on the graveyard's close — anything inside
     the panel — never reached that handler. The symptom was a play sheet that
     opened, offered five enabled options, and did nothing when you picked one.
     No console error, because nothing threw: the event simply stopped here.

     What it was protecting is real and is handled in the `close-sheet` case
     instead: the backdrop carries data-act="close-sheet", so a click on dead
     space inside the panel would otherwise walk up to it and close the sheet.
     That case now closes only when the backdrop ITSELF was clicked. */
  framed.append(inner);
  back.append(framed);
  return { back, inner };
}

function renderSheet() {
  const host = $("dg-sheet");

  if (S.over) return host.replaceChildren(overSheet());
  if (ui.graveView != null) return host.replaceChildren(graveSheet(ui.graveView));
  if (!ui.pending || ui.mode) return host.replaceChildren();
  return host.replaceChildren(playSheet());
}

function overSheet() {
  const won = S.winner === HUMAN;
  const { back, inner } = sheet("Game over");
  inner.classList.add("dg-over");
  inner.append(
    el("h3", "dg-sheet__title", S.draw ? "Draw" : won ? "You win" : `${S.players[1].name} wins`),
    el(
      "p",
      null,
      S.draw
        ? "Turn limit reached."
        : `Finished on turn ${S.turn}. Life ${S.players[0].life}–${S.players[1].life}.`
    )
  );
  /* A campaign duel has somewhere to go: the scene that follows it, which
     endCampaign() is already playing. Offering "New game" here would deal a
     quick duel over the top of a story beat. */
  if (!campaign) {
    const again = el("button", "btn btn--primary cut", "New game");
    again.type = "button";
    again.dataset.act = "new";
    inner.append(again);
  }
  return back;
}

function graveSheet(p) {
  const pl = S.players[p];
  const { back, inner } = sheet(`${pl.name} graveyard`, { wide: true });
  inner.append(
    el("h3", "dg-sheet__title", p === HUMAN ? "Your graveyard" : `${pl.name}'s graveyard`),
    el(
      "p",
      null,
      pl.grave.length
        ? `${pl.grave.length} card${pl.grave.length === 1 ? "" : "s"}, newest first. Defeated and discarded Daglings both end up here.`
        : "Empty. Defeated and discarded Daglings will show up here."
    )
  );
  const list = el("div", "dg-grave-list");
  for (const id of pl.grave.slice().reverse()) {
    const c = card(id);
    const species = pool?.speciesById.get(c.species);
    if (!species) continue;
    // A card in the graveyard is out of the game, so it is an ordinary site
    // card again — its click is the showcase's, as everywhere else.
    const node = createCard(species, { level: c.level, atk: c.atk, def: c.def }, {
      finish: c.finish, season, number: order.indexOf(c.species) + 1, sizes: "140px",
    });
    list.append(tilted(node));
  }
  const close = el("button", "btn cut", "Close");
  close.type = "button";
  close.dataset.act = "close-sheet";
  inner.append(list, close);
  return back;
}

function playSheet() {
  const c = card(ui.pending.cardId);
  const ab = c.ability;
  const bank = S.players[HUMAN].bank;
  const { back, inner } = sheet(`Play ${c.name}`);
  inner.classList.add("dg-play");

  // The card being played, full size, as its own column. Its click is the
  // showcase's: at this point the sheet owns the decision, not the card.
  const species = pool?.speciesById.get(c.species);
  const col = el("div", "dg-play__card");
  if (species) {
    const node = createCard(species, { level: c.level, atk: E.effAtk(c), def: E.effDef(c) }, {
      finish: c.finish, season, number: order.indexOf(c.species) + 1, eager: true,
      sizes: "(max-width: 620px) 160px, 200px", // css/battle.css .dg-play__card
    });
    col.append(tilted(node, 10));
  }

  const body = el("div", "dg-play__body");
  body.append(
    el("h3", "dg-sheet__title", c.name),
    el("p", "dg-sheet__text", `Level ${c.level} · ${c.type} · ${E.effAtk(c)}/${E.effDef(c)} · You have ${bank} block${bank === 1 ? "" : "s"}.`),
    el("p", "dg-sheet__text dg-note", E.abilityText(ab))
  );

  /* Evolution (RULES ADDED §6): sacrifice the form directly before this one
     and the base cost halves. Only the direct previous stage counts. */
  const evo = E.evoCandidates(S, HUMAN, c);
  const from = E.evolvesFrom(c);
  if (evo.length) {
    const label = el("label", "dg-check");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = !!ui.pending.sacrifice;
    const pick = document.createElement("select");
    pick.className = "dg-select cut";
    for (const id of evo) {
      const v = card(id);
      const o = document.createElement("option");
      o.value = id;
      o.textContent = `${v.name} Lv ${v.level} (${E.effAtk(v)}/${E.effDef(v)})`;
      o.selected = ui.pending.sacrifice === id;
      pick.append(o);
    }
    box.addEventListener("change", () => {
      ui.pending.sacrifice = box.checked ? pick.value : null;
      renderSheet();
    });
    pick.addEventListener("change", () => {
      ui.pending.sacrifice = pick.value;
      renderSheet();
    });
    label.append(box, document.createTextNode(" Evolve — sacrifice "), pick,
      document.createTextNode(` for half price (${E.CONFIG.evolveCost(c.level)})`));
    body.append(label);
  } else if (from) {
    body.append(
      el("p", "dg-sheet__text dg-note", `Evolves from ${E.SPECIES[from].name} — with one on the board, this costs ${E.CONFIG.evolveCost(c.level)}.`)
    );
  }

  if (ab && ab.trigger === "play") {
    const label = el("label", "dg-check");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = ui.pending.useAbility;
    box.addEventListener("change", () => {
      ui.pending.useAbility = box.checked;
      renderSheet();
    });
    label.append(box, document.createTextNode(` Use ${E.abilityShort(ab)} when played (+${ab.cost})`));
    body.append(label);
  }

  const opts = el("div", "dg-opts");
  for (const [opt, name, hint] of [
    ["attack", "Attack mode", "Face-up. Can attack from next turn."],
    ["attack-fd", "Attack mode, face-down", "Hidden until it attacks or is attacked."],
    ["defense", "Defense mode", "Face-up wall, turned sideways."],
    ["defense-fd", "Defense mode, face-down", "Hidden wall. On-reveal abilities fire when attacked."],
    ["rush", "Attack mode with Rush", "Pay the level twice to attack this turn."],
  ]) {
    const a = buildPlay(c, opt);
    const err = E.checkPlay(S, a, { skipTarget: true });
    const b = el("button", "dg-opt cut");
    b.type = "button";
    b.dataset.act = "play";
    b.dataset.opt = opt;
    b.disabled = !!err;
    const text = el("span", null, name);
    text.append(el("small", null, err ?? hint));
    const cost = el("em");
    cost.append(el("i", "dg-hex"), document.createTextNode(String(E.playCost(c, a))));
    b.append(text, cost);
    opts.append(b);
  }

  const cancel = el("button", "btn cut", "Cancel");
  cancel.type = "button";
  cancel.dataset.act = "close-sheet";
  body.append(opts, cancel);

  inner.append(col, body);
  return back;
}

/* ======================================================================
   Bootstrap
   ====================================================================== */

mountChrome("battle");
mountSound();

/* ======================================================================
   Sound: effects on/off, music on/off, music volume, now playing.
   Wired to the controls directly (not through the delegated data-act
   handler, which is for the game) and without stopPropagation, which inside
   #dg-battle would kill the game's handler (CLAUDE.md).
   ====================================================================== */
function mountSound() {
  const host = $("dg-sound");
  if (!host) return;
  const sfx = el("button", "pill cut", "");
  sfx.type = "button";
  sfx.dataset.sound = "sfx";
  const mus = el("button", "pill cut", "");
  mus.type = "button";
  mus.dataset.sound = "music";
  const vol = el("input", "dg-sound__vol");
  Object.assign(vol, { type: "range", min: "0", max: "100", step: "1" });
  vol.setAttribute("aria-label", "Music volume");
  const now = el("p", "dg-sound__now");
  const syncSfx = () => {
    const on = sound.isEnabled();
    sfx.textContent = on ? "Effects on" : "Effects off";
    sfx.setAttribute("aria-pressed", String(on));
  };
  sfx.addEventListener("click", () => { sound.setEnabled(!sound.isEnabled()); syncSfx(); });
  mus.addEventListener("click", () => music.setOn(!music.state().on));
  vol.addEventListener("input", () => music.setVolume(Number(vol.value) / 100));
  music.subscribe((st) => {
    mus.textContent = st.on ? "Music on" : "Music off";
    mus.setAttribute("aria-pressed", String(st.on));
    vol.value = String(Math.round(st.volume * 100));
    vol.disabled = !st.on;
    now.textContent = st.on ? (st.title ? `Now playing: ${st.title}` : "Now playing: — (starts on your first tap)") : "Music is off.";
  });
  syncSfx();
  const row = el("div", "dg-sound__row");
  row.append(sfx, mus);
  const volRow = el("label", "dg-sound__volrow");
  volRow.append(el("span", null, "Volume"), vol);
  host.append(row, volRow, now);
}

try {
  const data = await loadRoster();
  season = data.season;
  order = data.species.map((s) => s.id);
  pool = registerRoster(data.species);
} catch (err) {
  // Without the roster there are no species to play, so say so plainly
  // rather than starting a game of blank cards.
  setArtManifest({});
  root.replaceChildren(el("p", "empty", `Could not read the roster — ${err.message}`));
  throw err;
}

/* The player's own deck comes from the wallet, so the first game waits for a
   wallet answer rather than dealing a generated deck and replacing it a beat
   later. wallet.subscribe fires immediately with the current state — already
   "connected" on a restored session — so for anyone who has connected before
   this is one turn of the event loop, not a round trip.

   Re-dealing on every wallet change would throw away a game in progress, so a
   deck built or activated mid-game is picked up by the NEXT new game. The
   only deal this drives is the first one. */
let dealt = false;
onWallet(async (state) => {
  wallet = state;
  holdings = state.connected ? await getHoldings() : [];
  // The ladder needs the wallet too: progress is per address, and a campaign
  // duel needs a valid deck of owned cards before it will start. Only once it
  // has been loaded — this must not be what pulls Story Mode in.
  if (storyMounted && Story) await Story.setWallet(state);
  /* The journal follows the wallet: connecting moves the record from the guest
     bucket's view to the address's own. It is not MERGED — the two are separate
     diaries, the same way the loaner's campaign progress is — so a connected
     player sees their own days rather than inheriting the browser's. */
  mountJournal(document.getElementById("journal-mount"), journalWho());
  if (dealt) return;
  dealt = true;
  newGame();
  if (mode === "story") await openStory();
  await openDeepLink();
});

/**
 * `battle.html?duelist=<id>` — start that duel directly.
 *
 * The route story.html redirects to, and the one the ladder's own links would
 * use. It plays no intro scene: a deep link is somebody arriving at a fight,
 * and the scene belongs to walking up to it. It still refuses a duelist who is
 * not unlocked, because a URL is not a key.
 */
async function openDeepLink() {
  const id = new URLSearchParams(location.search).get("duelist");
  if (!id) return;
  await openStory();
  if (!C || !C.duelist(id)) return;
  /* Story.isOpen, not C.isOpen: progress for a wallet-less player lives in the
     loaner's own bucket, which js/story.js owns and campaign.js knows nothing
     about. Asking campaign.js directly told a guest who had beaten the first
     duelist that the second was locked. */
  if (!Story.isOpen(id)) {
    say(`${C.duelist(id).name} is not open yet.`, true);
    render();
    return;
  }
  /* PER DUELIST, because the answer is. On the Field Guide loaner the first two
     are open and the rest are not, so a deep link to duelist 5 with no wallet has
     to be refused where a deep link to duelist 1 must not be. The ladder's notice
     is already saying why in either case. */
  if (!Story.canPlay(id)) return;
  startCampaign(id);
}
