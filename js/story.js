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
import { getHoldings, getAddress, getState } from "./wallet.js";
import { activeDeckSpecs } from "./decks.js";
import { mint } from "./stub-ledger.js";
import { rollFor } from "./roll.js";
import { tilted } from "./tilt.js";
import * as C from "./campaign.js";
import { playScene, beatsFromScene, beatsFromCaptions } from "./cutscene.js";

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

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

/** Shared with the cutscene player so a named species can slide its card in. */
const sceneCommon = () => ({
  speciesByName,
  speciesOrder: roster.map((sp) => sp.id),
});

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
    const sc = C.cutscene("opening");
    if (!sc) return;
    await playScene({
      beats: beatsFromCaptions(sc.lines),
      background: "dag",
      label: "Opening",
      ...sceneCommon(),
    });
  });
  head.append(replay);

  host.textContent = "";
  host.append(
    head,
    el("div", "dg-story__notice"),
    el("div", "dg-ladder"),
    el("p", "dg-story__done", "Season One. Every duelist on the ladder is beaten.")
  );
  host.querySelector(".dg-story__done").hidden = true;
  ready = true;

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

/** Can a campaign duel start at all? battle-page asks before it deals. */
export const canPlay = () => wallet.connected && deckState.ok;

/**
 * The opening cutscene, the first time Story is opened.
 *
 * Not on page load — on the first time this VIEW is shown, which is what the
 * brief asks for and is also the only version that is not an ambush: someone
 * who opened the Battle tab for a quick duel has not asked for a story.
 */
export async function playOpeningOnce() {
  if (!ready || !wallet.connected || C.hasSeen("opening")) return;
  const sc = C.cutscene("opening");
  if (!sc) return;
  await playScene({ beats: beatsFromCaptions(sc.lines), background: "dag", label: "Opening", ...sceneCommon() });
  C.markSeen("opening");
  render();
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
      box.hidden = false;
      box.className = "dg-story__notice";
      box.textContent = "";
      box.append(
        el("strong", null, "Connect a wallet to play."),
        el("span", null, " The campaign duels with the deck you own. ")
      );
      // The dev escape hatch belongs here too — a cold browser with no wallet
      // is the state it exists for, and seeding connects one.
      const d = devDeckLink();
      if (d) box.append(d);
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

  const beaten = new Set(C.beatenIds());
  for (const d of C.duelists()) {
    list.append(tile(d, beaten.has(d.id)));
  }

  const done = host.querySelector(".dg-story__done");
  if (done) done.hidden = !C.isComplete();
}

function tile(d, isBeaten) {
  const concealed = C.isConcealed(d.id);
  const open = C.isOpen(d.id);

  const card = el(open ? "button" : "div", `dg-duelist dg-duelist--${d.frame}`);
  card.classList.toggle("is-locked", !open);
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
  if (!open) {
    const before = C.duelists()[d.order - 2];
    state.textContent = before ? `Beat ${before.name} first` : "Locked";
    state.className += " is-locked";
  } else if (isBeaten) {
    state.textContent = "Beaten — rematch";
  } else {
    state.textContent = `Challenge · ${d.tier}`;
  }
  card.append(state);

  const label = open
    ? `${isBeaten ? "Rematch" : "Challenge"} ${d.name}, ${d.title}. Difficulty ${d.tier}.`
    : `${d.name}, ${d.title}. Locked.`;
  card.setAttribute("aria-label", label);
  return card;
}

/* One delegated handler, bound to the host rather than the document — the
   ladder shares a page with the battle board now, and a document-level handler
   would be a second thing listening to clicks on it. */
function onClick(e) {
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
  if (!d || !C.isOpen(id)) return;
  if (!canPlay()) {
    host?.querySelector(".dg-story__notice")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }

  const rematch = C.hasBeaten(id);
  const scene = rematch && d.scenes.rematch.length ? d.scenes.rematch : d.scenes.intro;
  await playScene({
    beats: beatsFromScene(scene, d.speakers),
    portrait: { src: d.portrait.w720, name: d.name, frame: d.frame },
    label: `${d.name} — before the duel`,
    ...sceneCommon(),
  });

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

  if (!result.won) {
    await playScene({
      beats: beatsFromScene(d.scenes.loss, d.speakers),
      portrait: { src: d.portrait.w720, name: d.name, frame: d.frame },
      label: `${d.name} — you lost`,
      ...sceneCommon(),
    });
    render();
    return;
  }

  /* THE WIN IS RECORDED BEFORE THE SCENE PLAYS. Someone who closes the tab
     halfway through a five-line reveal has still beaten them; the dialogue is
     the prize, not the receipt. `first` comes from the same call, so a reload
     during the scene cannot turn a rematch back into a first win — or a first
     win into a second reward. */
  const { first } = C.recordWin(d.id, getAddress(), { seed: result.seed ?? null });
  render();

  await playScene({
    beats: beatsFromScene(d.scenes.win, d.speakers),
    portrait: { src: d.portrait.w720, name: d.name, frame: d.frame },
    label: `${d.name} — you won`,
    ...sceneCommon(),
  });

  if (first && !C.hasReward(d.id)) await reward(d, result.seed ?? 0);

  render();
  if (C.isComplete() && !C.hasSeen("complete")) {
    const sc = C.cutscene("complete");
    if (sc) {
      await playScene({ beats: beatsFromCaptions(sc.lines), background: "dag", label: "Season One", ...sceneCommon() });
      C.markSeen("complete");
    }
  }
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
    const options = C.rewardOptions(d, seed >>> 0, rollFor, speciesById);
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
