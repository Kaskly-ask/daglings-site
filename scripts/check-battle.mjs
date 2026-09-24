/**
 * Can a player actually play a card?
 *
 * THE ENGINE HAS ALWAYS BEEN TESTED AND THE PAGE NEVER WAS. scripts/
 * battle-rules.test.mjs covers what dispatch() does; nothing covered what the
 * BOARD does with it. That gap hid a total break for the whole life of the
 * battle tab: the play sheet opened, offered five enabled options, and did
 * nothing when you picked one, because a stopPropagation() in the sheet's
 * wrapper stopped the click before it reached the page's one delegated
 * handler. No error was thrown, so no console and no unit test could see it.
 *
 * So this drives the real page in a real browser, the way a player does:
 * load, tap your own deck, tap a hand card, pick a mode, and assert the card
 * actually left your hand and arrived on the board in that mode.
 *
 *   npm run check:battle          (needs tools/serve.py running)
 *
 * ONE FRESH GAME PER MODE, each played on TURN 1. Turn 1 gives two blocks, so
 * three plays do not fit in one turn and chaining them would be testing the
 * bank rather than the board. A new game per mode also means a failure names
 * one mode instead of one sequence.
 *
 * Needs puppeteer-core, which arrives with lighthouse and is deliberately not
 * a dependency — same as check-pwa and check-mobile:
 *   npm install --no-save lighthouse
 */

import puppeteer from "puppeteer-core";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const CHROME = process.env.CHROME_PATH ?? EDGE;
/* 127.0.0.1, not localhost: node resolves localhost to ::1 first and
   tools/serve.py listens on IPv4 only. */
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:8731";

/* Each mode, and what the board must look like once it is played.
   `is-def` is on the SLOT (the defence rotation); `dg-fd` is on the CARD. */
const MODES = [
  { opt: "attack", label: "attack mode", def: false, faceDown: false },
  { opt: "defense", label: "defense mode", def: true, faceDown: false },
  { opt: "attack-fd", label: "attack mode, face-down", def: false, faceDown: true },
  { opt: "defense-fd", label: "defense mode, face-down", def: true, faceDown: true },
];

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** The board, hand and sheet as a player would see them. */
function readTable() {
  const board = [...document.querySelectorAll("#dg-board-0 .dg-slot")];
  return {
    hand: document.querySelectorAll("#dg-hand .dc-card").length,
    deck: document.querySelector("#dg-piles-0 .dg-pile--deck .dg-pile-count")?.textContent,
    board: board.length,
    slots: board.map((s) => ({
      def: s.classList.contains("is-def"),
      faceDown: !!s.querySelector(".dg-fd"),
      name: s.querySelector(".dc-name__name")?.textContent ?? null,
    })),
    sheetOpen: !!document.querySelector("#dg-sheet .dg-sheet-back"),
    lane: document.getElementById("dg-lane")?.textContent.replace(/\s+/g, " ").trim() ?? "",
  };
}

async function playOne(page, mode) {
  const problems = [];
  const note = (s) => problems.push(s);

  await page.goto(`${BASE}/battle.html`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  await wait(2600);

  // --- tap your own deck ---------------------------------------------------
  // #dg-piles-0 is YOURS. A bare `.dg-pile--deck` matches the RIVAL's first,
  // because the rival's half of the table comes first in the markup.
  const drew = await page.evaluate(() => {
    const deck = document.querySelector("#dg-piles-0 .dg-pile--deck");
    if (!deck) return "no deck pile on screen";
    if (deck.dataset.act !== "draw") return `your deck is data-act="${deck.dataset.act}", not "draw"`;
    const before = document.querySelectorAll("#dg-hand .dc-card").length;
    deck.click();
    return { before };
  });
  if (typeof drew === "string") { note(drew); return { mode, problems }; }
  await wait(1200);

  const afterDraw = await page.evaluate(readTable);
  if (afterDraw.hand !== drew.before + 1) {
    note(`tapping the deck did not draw: hand ${drew.before} -> ${afterDraw.hand}`);
  }

  /* --- tap a hand card ----------------------------------------------------
     A card you can AFFORD, which is what a player taps. Turn 1 banks two
     blocks and a play costs the card's level (playCost in the engine — mode
     and facing do not change it), so only a level-1 or level-2 card is
     playable on turn 1. `.is-playable` is the page's own affordability mark,
     so this asks the page rather than recomputing the rule. */
  const opened = await page.evaluate(() => {
    const hand = [...document.querySelectorAll("#dg-hand .dc-card")];
    if (!hand.length) return "no card in hand";
    const card = hand.find((c) => c.classList.contains("is-playable"));
    if (!card) return { unaffordable: true };
    if (card.dataset.act !== "card") return `hand card is data-act="${card.dataset.act}", not "card"`;
    if (!card.dataset.id) return "hand card has no data-id";
    card.click();
    return { id: card.dataset.id };
  });
  if (typeof opened === "string") { note(opened); return { mode, problems }; }
  // Nothing affordable in this deal. Not a page fault — take a fresh one.
  if (opened.unaffordable) return { mode, problems, redeal: true };
  await wait(900);

  const sheet = await page.evaluate(() => {
    const back = document.querySelector("#dg-sheet .dg-sheet-back");
    if (!back) return "the play sheet did not open";
    return {
      options: [...back.querySelectorAll(".dg-opt")].map((b) => ({
        opt: b.dataset.opt,
        disabled: b.disabled,
        // checkPlay's refusal, which the sheet prints under the option name
        reason: b.querySelector("small")?.textContent?.trim() ?? null,
      })),
    };
  });
  if (typeof sheet === "string") { note(sheet); return { mode, problems }; }

  const opt = sheet.options.find((o) => o.opt === mode.opt);
  if (!opt) { note(`no "${mode.opt}" option in the sheet`); return { mode, problems }; }
  if (opt.disabled) {
    note(`"${mode.opt}" is disabled — checkPlay says: ${opt.reason}`);
    return { mode, problems };
  }

  // --- pick the mode -------------------------------------------------------
  const before = await page.evaluate(readTable);
  const picked = await page.evaluate((o) => {
    const b = [...document.querySelectorAll("#dg-sheet .dg-opt")].find((x) => x.dataset.opt === o);
    if (!b) return "option vanished";
    b.click();
    return true;
  }, mode.opt);
  if (picked !== true) { note(picked); return { mode, problems }; }
  await wait(1400);

  const after = await page.evaluate(readTable);

  if (after.board !== before.board + 1) {
    note(
      `THE CARD WAS NOT PLAYED. Board ${before.board} -> ${after.board}, ` +
        `hand ${before.hand} -> ${after.hand}, sheet still open: ${after.sheetOpen}. ` +
        `Lane says: "${after.lane.slice(0, 90)}"`
    );
    return { mode, problems };
  }
  if (after.hand !== before.hand - 1) {
    note(`played, but the hand did not shrink: ${before.hand} -> ${after.hand}`);
  }
  if (after.sheetOpen) note("played, but the sheet stayed open");

  const slot = after.slots[after.slots.length - 1];
  if (slot.def !== mode.def) {
    note(`wrong orientation: expected is-def=${mode.def}, got ${slot.def}`);
  }
  if (slot.faceDown !== mode.faceDown) {
    note(`wrong facing: expected face-down=${mode.faceDown}, got ${slot.faceDown}`);
  }

  return { mode, problems, played: slot.name, lane: after.lane.slice(0, 80) };
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1200, deviceScaleFactor: 1 });

const crashes = [];
page.on("pageerror", (e) => crashes.push(`pageerror: ${e.message}`));
page.on("console", (m) => { if (m.type() === "error") crashes.push(`console error: ${m.text()}`); });

let failures = 0;
console.log(`check-battle: playing one card in each mode on turn 1, at ${BASE}\n`);

/* Each game is dealt from a fresh random seed, so a hand with nothing
   affordable on turn 1 is a deal, not a defect. Re-deal a few times before
   giving up — and if we never get one, SAY SO rather than passing silently,
   because a check that can quietly test nothing is worse than no check. */
const MAX_DEALS = 8;

for (const mode of MODES) {
  let r;
  let deals = 0;
  do {
    r = await playOne(page, mode);
    deals++;
  } while (r.redeal && deals < MAX_DEALS);

  if (r.redeal) {
    failures++;
    console.log(`FAIL  ${mode.label}`);
    console.log(`        no affordable card in hand after ${MAX_DEALS} deals — nothing was tested`);
  } else if (r.problems.length) {
    failures += r.problems.length;
    console.log(`FAIL  ${mode.label}`);
    for (const p of r.problems) console.log(`        ${p}`);
  } else {
    const extra = deals > 1 ? `  (${deals} deals to find an affordable card)` : "";
    console.log(`ok    ${mode.label.padEnd(26)} played ${r.played ?? "a card"}${extra}`);
  }
}

if (crashes.length) {
  failures += crashes.length;
  console.log("\nconsole:");
  for (const c of crashes.slice(0, 10)) console.log(`  ${c}`);
}

await browser.close();
console.log(`\ncheck-battle: ${MODES.length - failures > 0 ? "" : ""}${failures} failure(s)`);
process.exit(failures ? 1 : 0);
