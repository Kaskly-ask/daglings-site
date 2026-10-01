/**
 * DAGLINGS — Story Mode: the ladder.
 *
 * Ten duelists in order. You beat one to reach the next, and the last is not
 * shown at all until the other nine are done — Wren has to be FOUND, which is
 * the one piece of the ladder that is a story beat rather than a rule.
 *
 * THIS IS A VIEW, NOT A PAGE. Story Mode lives under the Battle tab: battle.html
 * carries a mode switch — Quick Duel and Story — and mounts this into the same
 * document. So there is no navigation between the ladder and a duel, no
 * handoff through sessionStorage, and no second copy of the board: the ladder
 * asks battle-page.js to start a campaign duel through `onChallenge`, and gets
 * the outcome back through `finishDuel` when the game ends.
 *
 * `story.html` is kept as a redirect to `battle.html?mode=story`, the same way
 * `roster.html` redirects to Daglabs — a route to deep-link to, not a page to
 * maintain.
 *
 * WHAT THIS FILE OWNS: the ladder, the locked states, every scene around a duel,
 * and the reward pick. Progress and unlocks are js/campaign.js. The duel itself
 * is battle-page.js and this file never touches the engine.
 *
 * THE CLIENT DOES NOT DECIDE ANYTHING THAT MATTERS. It says "I won" and the
 * ledger stub believes it, because the ledger stub is a stub. The server's
 * version replays the match log before it mints; see js/campaign.js and
 * HANDOFF. Nothing in this file should ever become the check.
 */

import { loadRoster } from "./data.js";
import { createCard, createCardBack } from "./card.js";
import { connect, getHoldings, getAddress, getState } from "./wallet.js";
import { activeDeckSpecs } from "./decks.js";
import { mint } from "./mint.js";
import { rollFor } from "./roll.js";
import { subSeed } from "./battle-engine.js";
import * as music from "./music.js";
import { tilted } from "./tilt.js";
import * as C from "./campaign.js";
import {
  GUEST_ADDRESS,
  LOANER_DECK_NAME,
  LOANER_LIMIT_NOTE,
  LOANER_OFFER,
  LOANER_PREVIEW_NOTE,
  loanerReaches,
} from "./loaner.js";
import { playScene, beatsFromScene, beatsFromCaptions, sceneManifest } from "./cutscene.js";
import { speciesIndex, speciesNamed } from "./scene-cues.js";
import { el } from "./dom.js";

let roster = [];
let speciesById = new Map();
let speciesByName = new Map();
let holdings = [];
let wallet = { connected: false };
let deckState = { ok: false, reason: "Connect a wallet to play the campaign." };
let host = null;        // the element the ladder renders into
let challenge = null;   // battle-page's "start a campaign duel" callback
let ready = false;
let devMode = false;    // /__assets.json answered, so this is tools/serve.py
let seedDeck = null;    // DEV: seed a legal deck and come back

/* DEV ONLY — "Unlock all" and the per-duelist Scenes menu (see the dev tools at
   the end of this file). Both exist only when devMode is true, which
   battle-page sets from isDevServer(): /__assets.json, answered by
   tools/serve.py and nothing in production.

   UNLOCK ALL IS A VIEW, NOT PROGRESS. It changes what the ladder SHOWS and what
   it lets you start; it never writes to campaign.js. The toggle lives in
   sessionStorage under a dev key, so it goes with the tab. A duel started on a
   duelist that is only open because of it is a DEV DUEL: its scenes play, and
   finishDuel records no win, no loss, no reward and no "heard" bark for it. */
const DEV_UNLOCK_KEY = "daglings.dev.unlockAll";
let devUnlockAll = false;
let devDuel = null;     // id of the duel running only because of Unlock all
const reallyOpen = (id) => C.isOpen(id, who()) && canPlayReal(id);

/** Shared with the cutscene player so a named species can slide its card in. */
const sceneCommon = () => ({
  speciesByName,
  speciesById,
  roster,
  speciesOrder: roster.map((sp) => sp.id),
  duelists: C.duelists(),
  first: firstSpecies(),
});

/**
 * The species "the First" refers to: the opening's subject, the first creature
 * it names. Derived rather than written down, so the ladder-complete scene
 * puts back on stage whatever the opening put there, and a rewrite of the
 * opening moves both.
 */
function firstSpecies() {
  const sc = C.cutscene("opening");
  if (!sc) return null;
  const index = speciesIndex(roster);
  for (const l of sc.lines) {
    const sp = speciesNamed(`${l.stage ?? ""} ${l.caption ?? ""}`, index);
    if (sp) return sp;
  }
  return null;
}

/* ======================================================================
   Mounting
   ====================================================================== */

/**
 * @param {object} o
 * @param {HTMLElement} o.mount       where the ladder goes
 * @param {(id: string) => void} o.onChallenge  start a campaign duel
 */
export async function mountStory({ mount, onChallenge, dev = false, onSeedDeck = null }) {
  host = mount;
  challenge = onChallenge;
  devMode = dev;
  seedDeck = onSeedDeck;
  host.textContent = "";
  host.append(el("div", "dg-story__notice", "Loading the ladder…"));

  try {
    const [rosterData] = await Promise.all([loadRoster(), C.loadCampaign()]);
    roster = rosterData.species;
    speciesById = new Map(roster.map((sp) => [sp.id, sp]));
    /* Longest names first, so "Carapace" cannot be matched inside a line that
       says "Carapex" — the Coolant line is three names that share a stem. */
    speciesByName = new Map(
      [...roster]
        .sort((a, b) => b.name.length - a.name.length)
        .map((sp) => [sp.name.toLowerCase(), sp])
    );
  } catch {
    host.textContent = "";
    host.append(el("div", "dg-story__notice dg-story__notice--warn", "The campaign could not be loaded."));
    return;
  }

  /* The ladder's header. `Replay intro` is NOT dev-only and is not hidden once
     the opening has been seen: it is a piece of the story, people will want to
     watch it again, and a cutscene you can only ever see once is a cutscene
     most people see while they are still working out what the tab is. It plays
     the scene and touches no progress — `markSeen` is not called, because it
     has already been seen and un-seeing it would make it ambush them later. */
  const head = el("div", "dg-story__head");
  head.append(el("h3", "dg-story__title", "The ladder"));
  const replay = el("button", "pill dg-story__replay", "Replay intro");
  replay.type = "button";
  replay.title = "Watch the opening again";
  replay.addEventListener("click", async () => {
    await playSceneFor("opening");
  });
  head.append(replay);
  if (devMode) head.append(...devHeadControls());

  host.textContent = "";
  host.append(
    head,
    el("div", "dg-story__notice"),
    el("div", "dg-ladder"),
    el("p", "dg-story__done", "Season One. Every duelist on the ladder is beaten.")
  );
  host.querySelector(".dg-story__done").hidden = true;
  ready = true;

  /* The ladder's backdrop: the Daglabs interior, if that still has been made
     (docs/private/ops/AUDIT_CUTSCENES.md, slot `daglabs-interior`). Absent, the ladder
     keeps the plain page it has always had. */
  sceneManifest().then((m) => {
    const s = m.stills?.["daglabs-interior"];
    if (s && host) {
      host.classList.add("has-backdrop");
      host.style.setProperty("--dg-ladder-bg", `url("${s.w1600}")`);
    }
  });

  /* THE WALLET IS READ HERE, not handed in. Mounting is asynchronous — the
     roster and the campaign both have to load — and the wallet can settle at
     any point during it, so a state passed in by the caller is a state that
     may already be stale by the time this line runs. It showed as a ladder
     that said "connect a wallet to play" to somebody who was connected.
     battle-page.js keeps it up to date from here on through setWallet. */
  await setWallet(getState());
}

/** Called by battle-page whenever the wallet changes, and once at boot. */
export async function setWallet(state) {
  wallet = state;
  holdings = state.connected ? await getHoldings() : [];
  deckState = state.connected
    ? activeDeckSpecs(state.address, holdings)
    : { ok: false, reason: "Connect a wallet to play the campaign." };
  render();
}

/**
 * WHOSE PROGRESS THIS IS.
 *
 * A wallet-less player has a bucket of their own — `GUEST_ADDRESS` — because
 * js/campaign.js keys progress by address and does nothing at all without one, so
 * without this a loaner win could not open the second duelist. Every campaign call
 * in this file passes it, which is why they all take an address explicitly rather
 * than defaulting to `getAddress()`.
 *
 * IT IS NOT MIGRATED when a wallet connects. Handing a wallet the loaner's wins
 * would hand a real, minted reward to a win nobody can replay — the exact thing
 * js/campaign.js's server contract exists to prevent. So connecting starts the
 * ladder fresh, the player keeps the lore they have read, and the first two are
 * worth beating again for the card. LOANER_PREVIEW_NOTE says so before the duel.
 */
const who = () => (wallet.connected ? getAddress() : GUEST_ADDRESS);

/** Playing the loaner rather than a deck of owned cards. */
const onLoaner = () => !wallet.connected;

/** This duelist's 0-based position on the ladder. */
const ladderIndex = (id) => C.duelists().findIndex((d) => d.id === id);

/**
 * Can this duelist be fought right now?
 *
 * TAKES AN ID NOW, because the answer differs per duelist: the first two are open
 * on the Field Guide loaner and the rest are not. "Don't gate the first match
 * behind a wallet" is the last line of the research's not-to-do list, and this
 * function was the gate.
 *
 * @param {string} [id]  omit for "could any duel start", which is what the
 *   battle page asks when it is putting the view back.
 */
export const canPlay = (id) => {
  if (wallet.connected) return deckState.ok;
  if (devUnlockAll && id != null) return true; // DEV: past the loaner's reach
  return canPlayReal(id);
};
function canPlayReal(id) {
  if (wallet.connected) return deckState.ok;
  // On a loaner: only as far as the Field Guide reaches.
  return id == null ? true : loanerReaches(ladderIndex(id));
}

/**
 * Is this duelist unlocked on the ladder for whoever is playing?
 *
 * EXPORTED BECAUSE `C.isOpen(id)` IS NOT ENOUGH OUTSIDE THIS FILE. It defaults to
 * `getAddress()`, which is null for a wallet-less player, and `readProgress(null)`
 * is empty — so a guest who has beaten the first duelist would be told the second
 * is locked by anything that asked campaign.js directly. The guest bucket lives
 * here, so the question has to be asked here. js/battle-page.js's deep-link path
 * is the caller.
 */
export const isOpen = (id) => C.isOpen(id, who());

/**
 * What the barks need to know about this player, for battle-page.js: how many
 * duels in (a bark pool rotates per duel) and which first-ever lines have been
 * heard. Asked here for the same reason as isOpen — the guest bucket is here.
 */
export const barkContext = (id) => ({ rotation: C.duelCount(id, who()), heard: C.heardFirst(id, who()) });
export const noteFirstHeard = (id, trigger) => {
  if (devDuel === id) return; // a dev duel records nothing, heard lines included
  C.markHeard(id, trigger, who());
};

/**
 * The opening cutscene, the first time Story is opened.
 *
 * Not on page load — on the first time this VIEW is shown, which is what the
 * brief asks for and is also the only version that is not an ambush: someone
 * who opened the Battle tab for a quick duel has not asked for a story.
 */
export async function playOpeningOnce() {
  /* NO LONGER GATED ON A WALLET. The opening is lore, it costs nothing on-chain,
     and a wallet-less player can now fight the first two duelists — so holding
     the scene back until they connect would mean meeting Kestrel Duane before
     being told what any of this is. It is remembered against whichever bucket
     `who()` names, so a guest sees it once and a wallet sees it once. */
  if (!ready || C.hasSeen("opening", who())) return;
  if (!C.cutscene("opening")) return;
  await playSceneFor("opening");
  C.markSeen("opening", who());
  render();
}

/**
 * Play one scene by what it is: `opening` / `complete` (the caption scenes) or
 * `intro` / `rematch` / `win` / `loss` for a duelist.
 *
 * THE ONE PLACE A SCENE'S OPTIONS ARE BUILT. The ladder, the end of a duel and
 * Replay intro all come through here, so a scene cannot be staged one way when
 * it is reached by a win and another when it is reached by a replay.
 * Exported for the scene audit's driver (docs/private/ops/AUDIT_CUTSCENES.md), which plays
 * every scene in turn without fighting ten duels to reach them.
 *
 * @returns {Promise<{skipped: boolean}>}
 */
export function playSceneFor(kind, id, { lines: given = null } = {}) {
  if (kind === "opening" || kind === "complete") {
    const sc = C.cutscene(kind);
    /* `given` lines stage exactly as the scene's own would — which is how a
       test scene, or a dev preview, puts any species on this stage by id. */
    const capLines = given ?? sc?.lines;
    if (!capLines?.length) return Promise.resolve({ skipped: false });
    return playScene({
      beats: beatsFromCaptions(capLines),
      lines: capLines,
      kind,
      background: "dag",
      label: kind === "opening" ? "Opening" : "Season One",
      ...sceneCommon(),
    });
  }
  const d = C.duelist(id);
  /* `lines` lets a caller choose WHICH lines (a rematch pool, say) while this
     still decides how they are staged. */
  const lines = given ?? d?.scenes?.[kind];
  if (!lines?.length) return Promise.resolve({ skipped: false });
  /* A duelist with a track of their own (Wren's) has it start under the
     intro at half volume; the deal brings it to full (js/music.js). Called
     before the scene, inside the click that opened it. */
  if ((kind === "intro" || kind === "rematch") && d?.id) music.duelistIntro(d.id);
  const label = {
    intro: `${d.name} — before the duel`,
    rematch: `${d.name} — before the duel`,
    win: `${d.name} — you won`,
    loss: `${d.name} — you lost`,
  }[kind] ?? d.name;
  return playScene({
    beats: beatsFromScene(lines, d.speakers),
    lines,
    kind,
    duelist: d,
    portrait: { src: d.portrait.w720, name: d.name, frame: d.frame },
    label,
    ...sceneCommon(),
  });
}

/* ======================================================================
   The ladder
   ====================================================================== */

/**
 * DEV ONLY: seed a legal deck and come straight back to the ladder.
 *
 * Gated on /__assets.json like every other dev affordance — only
 * tools/serve.py answers it, so this cannot reach production. It exists
 * because the campaign refuses to deal without a legal 50-card deck of owned
 * cards, which makes "I just want to look at the ladder" a five-minute errand
 * on a fresh browser.
 *
 * Offered on BOTH blocked states, the no-wallet one included: that is the cold
 * browser, which is exactly when it is wanted, and seeding connects a wallet as
 * part of its job.
 *
 * @returns {HTMLElement|null}
 */
function devDeckLink() {
  if (!devMode || !seedDeck) return null;
  const b = el("button", "pill dg-story__dev", "Use a dev deck");
  b.type = "button";
  b.title = "DEV: 60 cards and a legal 50-card active deck, then back to the ladder";
  b.addEventListener("click", async () => {
    b.disabled = true;
    b.textContent = "Seeding…";
    try {
      await seedDeck();
    } finally {
      // Re-ask the wallet, which is what decides whether the ladder plays.
      await setWallet(getState());
    }
  });
  return b;
}

function render() {
  if (!ready || !host) return;
  const list = host.querySelector(".dg-ladder");
  if (!list) return;
  list.textContent = "";

  const box = host.querySelector(".dg-story__notice");
  if (box) {
    /* ONE notice, and it says the thing that is actually in the way. A page
       that shows "connect a wallet" and "you need a deck" at the same time has
       told the reader to do two things when only the first is possible. */
    if (!wallet.connected) {
      /* NOT A BLOCKER ANY MORE. This said "Connect a wallet to play" and meant
         it — the ladder was unplayable, which is the last item on the research's
         not-to-do list ("don't gate the first match behind a wallet").

         It is now an OFFER: the first two are open on the Field Guide, and the
         note says what a loaner duel is worth before one is started rather than
         after. So it is not a warning class — nothing is wrong. */
      box.hidden = false;
      box.className = "dg-story__notice dg-story__notice--loaner";
      box.textContent = "";
      box.append(
        el("strong", null, `${LOANER_OFFER} `),
        el("span", null, LOANER_PREVIEW_NOTE)
      );
      /* A real connect, not a link to a page that has one. The offer and the way
         to take it up belong in the same place. */
      const c = el("button", "pill", "Connect a wallet");
      c.type = "button";
      c.addEventListener("click", () => connect().catch(() => {}));
      box.append(document.createTextNode(" "), c);
      // The dev escape hatch belongs here too — a cold browser with no wallet
      // is the state it exists for, and seeding connects one.
      const d = devDeckLink();
      if (d) box.append(document.createTextNode(" "), d);
    } else if (!deckState.ok) {
      box.hidden = false;
      box.className = "dg-story__notice dg-story__notice--warn";
      box.textContent = "";
      box.append(el("strong", null, "You need a deck. "), el("span", null, deckState.reason + " "));
      const build = el("a", "pill", "Build one");
      build.href = "deck.html?tab=build";
      const shop = el("a", "pill", "Get cards");
      shop.href = "shop.html";
      box.append(build, document.createTextNode(" "), shop);
      const d = devDeckLink();
      if (d) box.append(document.createTextNode(" "), d);
    } else {
      box.hidden = true;
    }
  }

  const beaten = new Set(C.beatenIds(who()));
  for (const d of C.duelists()) {
    const t = tile(d, beaten.has(d.id));
    list.append(devMode ? devSlot(d, t) : t);
  }

  const done = host.querySelector(".dg-story__done");
  if (done) done.hidden = !C.isComplete(who());
}

function tile(d, isBeaten) {
  const concealed = C.isConcealed(d.id, who()) && !devUnlockAll;
  /* TWO GATES NOW, AND THEY ARE DIFFERENT KINDS OF LOCKED.
     `C.isOpen` is the ladder's own rule — beat the one before. `canPlay` is
     whether this player can fight it at all, which on a loaner stops after the
     first two. A tile can be open on the ladder and out of the loaner's reach,
     and it says which: "beat the one before" is a thing to go and do, where "open
     once you are playing a deck you own" is a different sentence entirely. */
  const onLadder = C.isOpen(d.id, who()) || devUnlockAll;
  const reachable = canPlay(d.id);
  const open = onLadder && reachable;

  const card = el(open ? "button" : "div", `dg-duelist dg-duelist--${d.frame}`);
  card.classList.toggle("is-locked", !open);
  /* Out of the loaner's reach, rather than locked by the ladder. Styled apart so
     a player can see at a glance that these are waiting on a wallet and not on a
     win.

     NOT `onLadder && !reachable`. Whether the ladder has got here yet is beside
     the point: for a loaner player, the loaner limit is the BINDING constraint on
     every duelist past the second, whether or not the one before has been beaten.
     Gating this on `onLadder` made duelist 3 say "Beat Marrow Vey first" — which
     is true, and misleading, because beating Marrow Vey will not open Odile Rask
     for them either. It sends the player after a win that changes nothing. */
  card.classList.toggle("is-past-loaner", !reachable);
  card.classList.toggle("is-beaten", isBeaten);
  card.classList.toggle("is-concealed", concealed);
  if (open) {
    card.type = "button";
    card.dataset.duelist = d.id;
  }

  const rung = el("span", "dg-duelist__rung", String(d.order));
  const frame = el("div", "dg-duelist__frame");

  if (concealed) {
    /* A silhouette and a question mark — the doc's own instruction. No name,
       no title, no portrait: the last duelist is a rumour until she is not. */
    frame.append(el("span", "dg-duelist__q", "?"));
    card.append(rung, frame, el("p", "dg-duelist__name", "—"), el("p", "dg-duelist__title", "Not yet found"));
    card.setAttribute("aria-label", "An unknown duelist. Beat the other nine to find them.");
    return card;
  }

  const pic = el("picture");
  const src = el("source");
  src.srcset = d.portrait.w360;
  src.type = "image/webp";
  const img = el("img", "dg-duelist__face");
  img.src = d.portrait.png;
  img.alt = "";
  img.loading = d.order <= 4 ? "eager" : "lazy";
  img.decoding = "async";
  img.width = 360;
  img.height = 480;
  pic.append(src, img);
  frame.append(pic);

  card.append(rung, frame);
  card.append(el("p", "dg-duelist__name", d.name), el("p", "dg-duelist__title", d.title));

  const state = el("p", "dg-duelist__state");
  if (!reachable) {
    /* THE LOANER LIMIT OUTRANKS THE LADDER'S OWN LOCK, and the order of these
       branches is the whole of that decision. Both can be true at once —
       duelist 3 is behind duelist 2 AND past the Field Guide — and only one
       sentence fits on the tile. This one, because it is the constraint that will
       still be there after the other is cleared. */
    state.textContent = LOANER_LIMIT_NOTE;
    state.className += " is-locked";
  } else if (!open) {
    const before = C.duelists()[d.order - 2];
    state.textContent = before ? `Beat ${before.name} first` : "Locked";
    state.className += " is-locked";
  } else if (isBeaten) {
    state.textContent = "Beaten — rematch";
  } else {
    /* A loaner challenge says so on the tile. The offer in the notice above is
       easy to scroll past, and this is the button somebody actually presses. */
    state.textContent = onLoaner()
      ? `Challenge · ${d.tier} · ${LOANER_DECK_NAME}`
      : `Challenge · ${d.tier}`;
  }
  card.append(state);

  const label = open
    ? `${isBeaten ? "Rematch" : "Challenge"} ${d.name}, ${d.title}. Difficulty ${d.tier}.` +
      (onLoaner() ? ` Played with the ${LOANER_DECK_NAME} loaner deck; mints nothing.` : "")
    : !reachable
      ? `${d.name}, ${d.title}. ${LOANER_LIMIT_NOTE}`
      : `${d.name}, ${d.title}. Locked.`;
  card.setAttribute("aria-label", label);
  return card;
}

/* One delegated handler, bound to the host rather than the document — the
   ladder shares a page with the battle board now, and a document-level handler
   would be a second thing listening to clicks on it. */
function onClick(e) {
  if (devMode && onDevClick(e)) return;
  const tileEl = e.target.closest?.("[data-duelist]");
  if (tileEl) return void start(tileEl.dataset.duelist);
}
document.addEventListener("click", (e) => {
  if (host && host.contains(e.target)) onClick(e);
});

/* ======================================================================
   A duel, start to finish
   ====================================================================== */

async function start(id) {
  const d = C.duelist(id);
  if (!d || !(C.isOpen(id, who()) || devUnlockAll)) return;
  if (!canPlay(id)) {
    host?.querySelector(".dg-story__notice")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }

  /* After the first finished duel the intro gives way to ONE rematch line,
     picked by the player's record against them (C.rematchLines): after a
     loss, after three, or after beating them. */
  const again = C.rematchLines(d, who());
  await playSceneFor(again.length ? "rematch" : "intro", id, { lines: again.length ? again : d.scenes.intro });

  devDuel = reallyOpen(id) ? null : id;
  challenge?.(id);
}

/**
 * The duel ended. Play what comes after it.
 *
 * Called by battle-page.js, which is the only thing that knows a campaign game
 * is over. Resolves when the player is back at the ladder, so the caller can
 * put the view back.
 *
 * @param {{ duelist: string, won: boolean, seed: number }} result
 */
export async function finishDuel(result) {
  const d = C.duelist(result.duelist);
  if (!d) return void render();

  /* A DEV DUEL — open only because of Unlock all — records nothing: no win, no
     loss, no reward, no ladder-complete. It still plays its scene, which is
     what it is for. */
  if (devDuel === d.id) {
    devDuel = null;
    await playSceneFor(result.won ? "win" : "loss", d.id);
    render();
    return;
  }

  if (!result.won) {
    C.recordLoss(d.id, who());
    const { skipped } = (await playSceneFor("loss", d.id)) ?? {};
    render();
    /* The loss scene ends on "Again." or "One more." — pressing it asks for
       the rematch, so it starts, rematch line first. Skip is the way back to
       the ladder. Queued rather than awaited: battle-page puts its own board
       back when this returns, and the rematch has to come after that. */
    if (skipped === false) setTimeout(() => start(d.id), 0);
    return;
  }

  /* THE WIN IS RECORDED BEFORE THE SCENE PLAYS. Someone who closes the tab
     halfway through a five-line reveal has still beaten them; the dialogue is
     the prize, not the receipt. `first` comes from the same call, so a reload
     during the scene cannot turn a rematch back into a first win — or a first
     win into a second reward. */
  const loaner = onLoaner();
  const { first } = C.recordWin(d.id, who(), { seed: result.seed ?? null, loaner });
  render();

  await playSceneFor("win", d.id);

  /* ==================================================================
     A LOANER WIN MINTS NOTHING, AND SAYS SO INSTEAD OF SAYING NOTHING.
     ==================================================================
     The reward fan hands out a real minted card, which is what makes a campaign
     win worth lying about — js/campaign.js is written as a request to a server
     that replays the match log before it mints, precisely because the client's
     win state cannot be trusted.

     A loaner duel has no wallet to mint into and no deck anybody owns, so there
     is nothing to hand over and nothing to verify. Skipping the fan silently
     would be the wrong way to do that: somebody who has just won would be left
     wondering whether they missed something. So the scene plays, the lore is
     kept, and a plain note says what happened and what would have. */
  if (loaner) {
    if (first) await loanerNoReward(d);
  } else if (first && !C.hasReward(d.id, who())) {
    await reward(d, result.seed ?? 0);
  }

  render();
  if (C.isComplete(who()) && !C.hasSeen("complete", who())) {
    const sc = C.cutscene("complete");
    if (sc) {
      await playSceneFor("complete");
      C.markSeen("complete", who());
    }
  }
}

/**
 * What a loaner win gets you, said plainly.
 *
 * Deliberately NOT the reward fan with the cards greyed out. Showing five
 * face-down cards and then refusing to turn one over is a near-miss — five
 * possible prizes, withheld — which is on the never-build list and would be a
 * strange thing to add to this file two commits after taking the pre-reveal
 * rarity tell out of the pack opening.
 *
 * So it is a sentence and a button. The win is real, the lore is kept, and the
 * card is what a wallet is for.
 */
function loanerNoReward(d) {
  return new Promise((resolve) => {
    const root = el("div", "dg-reward dg-reward--loaner");
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", `${d.name} — beaten with the ${LOANER_DECK_NAME}`);

    root.append(
      el("p", "dg-reward__say", `${d.name} is beaten.`),
      el("p", "dg-reward__note",
        `You played the ${LOANER_DECK_NAME}, so there is no card to take — a loaner ` +
          `duel mints nothing. The story is yours either way.`),
      el("p", "dg-reward__note",
        `Connect a wallet and beat ${d.name} with a deck you own, and they hand ` +
          `over a card that is really minted to you.`)
    );

    const row = el("div", "dg-reward__row");
    const c = el("button", "pill", "Connect a wallet");
    c.type = "button";
    c.addEventListener("click", () => connect().catch(() => {}));
    const on = el("button", "pill dg-reward__done", "Back to the ladder");
    on.type = "button";
    row.append(c, on);
    root.append(row);

    document.body.append(root);
    document.body.classList.add("dg-cut-open");
    requestAnimationFrame(() => root.classList.add("is-in"));

    const close = () => {
      root.remove();
      document.body.classList.remove("dg-cut-open");
      resolve();
    };
    on.addEventListener("click", close);
  });
}

/* ======================================================================
   "Take one."
   ====================================================================== */

/**
 * Five face-down cards, fanned. Tap one, it flips, it is yours.
 *
 * ALL FIVE ARE ALREADY DECIDED — see rewardOptions in js/campaign.js. The fan
 * is a real choice between five real cards, not an animation in front of a
 * predetermined one, which is the difference between a reward and a trick.
 */
function reward(d, seed) {
  return new Promise((resolve) => {
    /* A 256-bit deal seed is a string, and the reward pick takes a 32-bit draw
       from it. A number seed (a duel recorded before) picks exactly as it did. */
    const pick = typeof seed === "string" ? subSeed(seed, 0x52455744) : (seed ?? 0) >>> 0;
    const options = C.rewardOptions(d, pick, rollFor, speciesById);
    if (!options.length) return resolve();

    const root = el("div", "dg-reward");
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", `${d.name} — take one card`);
    root.append(el("p", "dg-reward__say", "Take one."));

    const fan = el("div", "dg-reward__fan");
    options.forEach((_, i) => {
      const slot = el("button", "dg-reward__slot");
      slot.type = "button";
      slot.dataset.pick = String(i);
      slot.style.setProperty("--i", String(i - (options.length - 1) / 2));
      slot.setAttribute("aria-label", `Face-down card ${i + 1} of ${options.length}`);
      slot.append(createCardBack({ label: "Face-down card" }));
      fan.append(slot);
    });
    root.append(fan);

    const done = el("button", "pill dg-reward__done", "Take it");
    done.type = "button";
    done.hidden = true;
    root.append(done);

    document.body.append(root);
    document.body.classList.add("dg-cut-open");
    requestAnimationFrame(() => root.classList.add("is-in"));

    let picked = false;
    root.addEventListener("click", (e) => {
      if (e.target.closest(".dg-reward__done")) {
        root.remove();
        document.body.classList.remove("dg-cut-open");
        return resolve();
      }
      const slot = e.target.closest(".dg-reward__slot");
      if (!slot || picked) return;
      picked = true;
      root.classList.add("is-picked");

      const i = Number(slot.dataset.pick);
      const chosen = options[i];
      /* getAddress(), NOT who(). A reward is minted to a real wallet or not at
         all — the loaner path never reaches here (finishDuel branches before
         this), and if it somehow did, the guest bucket must not be handed to
         mint() as if it were an address. */
      const res = C.claimReward(d, chosen, mint, getAddress());

      const sp = speciesById.get(chosen.speciesId);
      slot.textContent = "";
      if (sp) {
        slot.append(
          tilted(
            createCard(sp, chosen.roll, {
              finish: chosen.finish,
              number: roster.findIndex((x) => x.id === sp.id) + 1,
              sizes: "180px",
            })
          )
        );
      }
      slot.classList.add("is-flipped");
      for (const other of fan.querySelectorAll(".dg-reward__slot")) {
        if (other !== slot) other.classList.add("is-away");
      }

      root.querySelector(".dg-reward__say").textContent = res.ok
        ? `${sp?.name ?? "It"} is yours.`
        : `It could not be minted: ${res.error}`;
      done.hidden = false;
      done.focus();
    });
  });
}

/* ======================================================================
   DEV ONLY — Unlock all, and a Scenes menu on every duelist
   ======================================================================
   Built only when devMode is true (isDevServer(): /__assets.json, which only
   tools/serve.py answers), so none of it reaches production.

   EVERY SCENE HERE GOES THROUGH playSceneFor, the same staging the real ladder
   uses, and NOTHING HERE WRITES: no markSeen, no recordWin/Loss, no markHeard,
   no reward. Replay intro already works this way; this is the same path with
   every scene on it. */

try {
  devUnlockAll = sessionStorage.getItem(DEV_UNLOCK_KEY) === "1";
} catch {
  devUnlockAll = false;
}

function devHeadControls() {
  const unlock = el("button", "pill dg-story__dev", "Unlock all");
  unlock.type = "button";
  unlock.dataset.devAct = "unlock";
  unlock.setAttribute("aria-pressed", String(devUnlockAll));
  unlock.title = "DEV: open every duelist, Wren included. Real progress is untouched; duels it opens record nothing.";
  const complete = el("button", "pill dg-story__dev", "Ladder complete");
  complete.type = "button";
  complete.dataset.devAct = "scene";
  complete.dataset.devKind = "complete";
  complete.title = "DEV: play the ladder-complete cutscene. Records nothing.";
  return [unlock, complete];
}

/** The tile, with its dev Scenes menu beside it (never inside a <button>). */
function devSlot(d, t) {
  const slot = el("div", "dg-duelist-slot");
  const menu = el("details", "dg-scenes");
  menu.append(el("summary", "dg-scenes__toggle", "Scenes"));
  const list = el("div", "dg-scenes__list");
  const item = (label, kind, extra = {}) => {
    const b = el("button", "dg-scenes__item", label);
    b.type = "button";
    b.dataset.devAct = kind === "barks" ? "barks" : "scene";
    b.dataset.devKind = kind;
    b.dataset.devId = d.id;
    for (const [k, v] of Object.entries(extra)) b.dataset[k] = String(v);
    return b;
  };
  list.append(item("Intro", "intro"));
  (d.scenes?.rematch ?? []).forEach((line, i) =>
    list.append(item(`Rematch · ${line.state ?? i + 1}`, "rematch", { devLine: i }))
  );
  list.append(item("Win", "win"), item("Loss", "loss"), item("Barks", "barks"));
  menu.append(list);
  slot.append(t, menu);
  return slot;
}

/** @returns {boolean} whether the click was on a dev control */
function onDevClick(e) {
  const b = e.target.closest?.("[data-dev-act]");
  if (!b || !host?.contains(b)) return false;
  const { devAct, devKind, devId, devLine } = b.dataset;
  if (devAct === "unlock") {
    devUnlockAll = !devUnlockAll;
    try {
      if (devUnlockAll) sessionStorage.setItem(DEV_UNLOCK_KEY, "1");
      else sessionStorage.removeItem(DEV_UNLOCK_KEY);
    } catch {
      /* the toggle still works for this page */
    }
    b.setAttribute("aria-pressed", String(devUnlockAll));
    render();
  } else if (devAct === "scene") {
    b.closest("details")?.removeAttribute("open");
    if (devKind === "complete" || devKind === "opening") playSceneFor(devKind);
    else if (devKind === "rematch") {
      const line = C.duelist(devId)?.scenes?.rematch?.[Number(devLine)];
      if (line) playSceneFor("rematch", devId, { lines: [line] });
    } else playSceneFor(devKind, devId);
  } else if (devAct === "barks") {
    b.closest("details")?.removeAttribute("open");
    showBarks(devId);
  } else if (devAct === "close-barks" && (b === e.target || b.tagName === "BUTTON")) {
    // The veil closes only when IT is what was clicked (or the Close button) —
    // decided here, never with stopPropagation (#dg-battle's rule).
    document.querySelector(".dg-barks")?.remove();
  }
  return true;
}

/**
 * Every in-duel line a duelist has, grouped by the trigger that fires it, in a
 * scrolling panel. A preview, not a playback: barks fire one at a time across
 * a duel, so the useful view is all of them at once with their trigger names.
 */
function showBarks(id) {
  const d = C.duelist(id);
  if (!d) return;
  document.querySelector(".dg-barks")?.remove();
  const name = (w) => (w === "you" ? "You" : d.speakers?.[w] ?? w);
  const groups = new Map();
  for (const bark of d.scenes?.during ?? []) {
    const key = bark.trigger + (bark.flag ? ` · ${bark.flag}` : "");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(bark.lines);
  }
  const veil = el("div", "dg-barks");
  veil.dataset.devAct = "close-barks";
  veil.setAttribute("role", "dialog");
  veil.setAttribute("aria-label", `${d.name}: in-duel lines`);
  const box = el("div", "dg-barks__box framed cut");
  const inner = el("div", "framed__in cut");
  const head = el("div", "dg-barks__head");
  head.append(el("h4", "dg-barks__title", `${d.name} — in-duel lines`));
  const close = el("button", "pill", "Close");
  close.type = "button";
  close.dataset.devAct = "close-barks";
  head.append(close);
  const scroll = el("div", "dg-barks__scroll");
  for (const [trigger, pools] of groups) {
    const sec = el("section", "dg-barks__group");
    sec.append(el("p", "dg-barks__trigger", trigger));
    for (const lines of pools) {
      const ul = el("ul", "dg-barks__pool");
      for (const l of lines) {
        const li = el("li", "dg-barks__line");
        li.append(el("b", null, `${name(l.who)}: `), document.createTextNode(l.text));
        ul.append(li);
      }
      sec.append(ul);
    }
    scroll.append(sec);
  }
  inner.append(head, scroll);
  box.append(inner);
  veil.append(box);
  host.append(veil);
}
