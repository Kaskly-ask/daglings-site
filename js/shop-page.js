/**
 * DAGLINGS — Shop Packs.
 *
 * Two zones: the shop, where sealed packs are bought, and your inventory,
 * where the ones you own sit until you open them.
 *
 * WHAT IS REAL. A bought pack is written to the ledger and survives a reload.
 * Opening consumes one and mints a pack of cards into the connected wallet's
 * holdings, so My Deck shows them afterwards — the sequence is never played
 * over a result that did not happen.
 *
 * WHAT IS SET DRESSING. The price. Nothing is charged, there is no balance,
 * and no payment is simulated. It is there because a shop with no price reads
 * as a dispenser, and the KAS figure says what this will cost when it is real.
 * The dev "free packs" button is gated on the dev server, like the act-as-other
 * -side toggle on Trading.
 */

import { mountChrome, VOID_DENSITY } from "./chrome.js";
import { loadRoster } from "./data.js";
import { createPack } from "./pack.js";
import { PackOpening } from "./open.js";
import { PACK_SIZE } from "./roll.js";
import * as wallet from "./wallet.js";
import * as sound from "./sound.js";
import { packsOf, addPacks, takePack, mint } from "./stub-ledger.js";

const PRICE_KAS = 12;

const el = (tag, className, text) => {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
};

const params = new URLSearchParams(location.search);
const force = ["holo", "red", "gold"].includes(params.get("force"))
  ? params.get("force")
  : null;

mountChrome("shop");

const { species } = await loadRoster();
const manifest = await fetch("assets/daglings/manifest.json")
  .then((r) => r.json())
  .catch(() => ({}));

/* The pack front. Generic on purpose — a future season fronts a different
   Dagling by changing this one lookup. */
const flagship = species.find((s) => s.id === "coaxolotl") ?? species[0];
const art = `assets/daglings/${flagship.art}${
  manifest[flagship.art] ? `?v=${manifest[flagship.art]}` : ""
}`;
const FRONT = { art, name: flagship.name };

/* Dev affordances ride on the same check as the stale-art banner: only the
   no-cache dev server answers /__assets.json, so this cannot reach production. */
const isDev = await fetch("/__assets.json")
  .then((r) => r.ok)
  .catch(() => false);

const shopMount = document.getElementById("shop-mount");
const invMount = document.getElementById("inventory-mount");
const openMount = document.getElementById("open-mount");

function owned() {
  const address = wallet.getAddress();
  return address ? packsOf(address) : 0;
}

function renderShop() {
  const zone = el("div", "shop__product");
  const packEl = createPack({ ...FRONT });
  const figure = el("div", "shop__packshot");
  figure.append(packEl);

  const body = el("div", "shop__buy");
  body.append(
    el("h2", "shop__name", "Season 1 Booster"),
    // No guarantee to claim. Finishes roll at their own rates, so plenty of
    // packs have no foil in them at all — saying otherwise would be a lie the
    // roll engine does not tell.
    el("p", "shop__blurb",
      `${PACK_SIZE} cards, sealed. Foils are rare, and some packs have none.`),
    el("p", "shop__price", `${PRICE_KAS} KAS`)
  );

  const buy = el("button", "shop__cta", "Buy a pack");
  buy.type = "button";
  buy.addEventListener("click", async () => {
    if (!wallet.isConnected()) {
      buy.disabled = true;
      buy.textContent = "Connecting…";
      try {
        await wallet.connect();
      } catch {
        buy.textContent = "Wallet refused";
        setTimeout(paint, 1600);
        return;
      }
    }
    addPacks(wallet.getAddress(), 1);
    paint();
  });
  body.append(buy);

  const note = el("p", "shop__note",
    "Price shown for reference — nothing is charged in this build.");
  body.append(note);

  if (isDev) {
    const free = el("button", "shop__dev", "Dev: +5 packs");
    free.type = "button";
    free.addEventListener("click", async () => {
      if (!wallet.isConnected()) await wallet.connect();
      addPacks(wallet.getAddress(), 5);
      paint();
    });
    body.append(free);
  }

  zone.append(figure, body);
  shopMount.replaceChildren(zone);
}

function renderInventory() {
  const n = owned();
  const head = el("div", "inv__head");
  head.append(el("h2", "inv__title", "Your packs"));
  head.append(el("p", "inv__count", n === 1 ? "1 sealed" : `${n} sealed`));

  const row = el("div", "inv__row");
  if (!n) {
    row.append(
      el("p", "inv__empty",
        wallet.isConnected()
          ? "No sealed packs. Buy one above."
          : "Connect a wallet to buy and hold packs.")
    );
  } else {
    for (let i = 0; i < Math.min(n, 12); i++) {
      const slot = el("button", "inv__slot");
      slot.type = "button";
      slot.setAttribute("aria-label", "Open this pack");
      slot.append(createPack({ ...FRONT, tilt: false }));
      slot.append(el("span", "inv__open", "Open"));
      // Hovering a pack is the earliest honest signal that one is about to be
      // opened, so the fetch starts there and the click already has it.
      slot.addEventListener("pointerenter", warmSfx, { once: true });
      slot.addEventListener("click", () => openOne());
      row.append(slot);
    }
    if (n > 12) row.append(el("p", "inv__more", `+${n - 12} more`));
  }

  invMount.replaceChildren(head, row);
}

/* Fetch the recorded sweep on the first sign of interest in a pack, not on
   page load — it is only ever needed by the opening sequence, and by the time
   that sequence reaches the sweep (a tear and a glow beat later) it has had
   seconds to arrive and decode. Repeat calls are free. */
function warmSfx() {
  // The reveal stingers are the big ones (gold-reveal is a couple of MB), and
  // they are wanted latest, so they ride along with the sweep's fetch here
  // rather than being chased when a rare card is already on screen. The list
  // comes from sound.js so adding a finish cannot leave its sample unfetched.
  sound.preload("crinkle", ...sound.REVEAL_SAMPLE_NAMES);
}

function openOne() {
  warmSfx();
  const address = wallet.getAddress();
  if (!address) return;

  const seq = new PackOpening({
    mount: openMount,
    species,
    front: FRONT,
    force,
    take: () => takePack(address),
    mint: (cards) => mint(address, cards),
    onDone: paint,
    onAgain: () => {
      if (owned() > 0) openOne();
      else paint();
    },
  });
  seq.start();
}

function paint() {
  renderShop();
  renderInventory();
}

wallet.subscribe(paint);

/* The same drifting field as the rest of the site. */
const host = document.getElementById("pagevoid");
if (host) {
  const d = VOID_DENSITY.deck;
  const rand = (lo, hi) => lo + Math.random() * (hi - lo);
  for (let i = 0; i < d.count; i++) {
    const b = document.createElement("i");
    const dur = rand(18, 34);
    const speed = rand(2.8, 5.6);
    b.style.setProperty("--x", `${rand(2, 96).toFixed(2)}%`);
    b.style.setProperty("--y", `${rand(4, 94).toFixed(2)}%`);
    b.style.setProperty("--s", `${rand(d.size[0], d.size[1]).toFixed(1)}px`);
    b.style.setProperty("--dx", `${rand(-26, 26).toFixed(1)}px`);
    b.style.setProperty("--rise", `${(dur * speed).toFixed(0)}px`);
    b.style.setProperty("--peak", rand(d.peak[0], d.peak[1]).toFixed(3));
    b.style.setProperty("--dur", `${dur.toFixed(1)}s`);
    b.style.setProperty("--delay", `${(-rand(0, dur)).toFixed(1)}s`);
    host.append(b);
  }
}
