/**
 * One card played in each mode, on turn 1.
 *
 * This is the check that was written for HANDOFF §25 — the play sheet opened,
 * offered five enabled options, and did nothing when you picked one. It lived
 * in scripts/check-battle.mjs and moved here when the rest of the site's click
 * flows got the same treatment, so there is one runner and one browser.
 *
 * ONE FRESH GAME PER MODE, each played on TURN 1: turn 1 banks two blocks, so
 * three plays do not fit in one turn and chaining them would be testing the
 * bank rather than the board. A new game per mode also means a failure names
 * one mode instead of one sequence. The first game is the page's own deal; each
 * one after it comes from the board's New game control — the same fresh deal a
 * player gets, without a page load per mode.
 *
 * SEEDED (seedAndHurry in harness.mjs), so which deals have an affordable card
 * is the same every run and a failure replays.
 */
import { open, resetState, until, report, seedAndHurry } from "./harness.mjs";

export const name = "battle: play a card in every mode";

/* `is-def` is on the SLOT (the defence rotation); `dg-fd` is on the CARD. */
const MODES = [
  { opt: "attack", label: "attack mode", def: false, faceDown: false },
  { opt: "defense", label: "defense mode", def: true, faceDown: false },
  { opt: "attack-fd", label: "attack mode, face-down", def: false, faceDown: true },
  { opt: "defense-fd", label: "defense mode, face-down", def: true, faceDown: true },
];

const MAX_DEALS = 8;

/* Nothing here asserts an animation. */
export const reducedMotion = true;

function readTable() {
  const board = [...document.querySelectorAll("#dg-board-0 .dg-slot")];
  return {
    hand: document.querySelectorAll("#dg-hand .dc-card").length,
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

/* A fresh deal: turn 1, draw phase, an empty board on our side. */
const freshDeal = () =>
  !!document.querySelector("#dg-piles-0 .dg-pile--deck.is-draw") &&
  document.querySelectorAll("#dg-hand .dc-card").length > 0 &&
  document.querySelectorAll("#dg-board-0 .dg-slot").length === 0 &&
  !document.querySelector("#dg-sheet .dg-sheet-back");

async function deal(page, first) {
  if (first) {
    await open(page, "battle.html");
  } else {
    await page.evaluate(() => {
      document.querySelector('[data-act="new"]')?.click();
    });
  }
  /* WAIT FOR THE TABLE, do not guess at it with a sleep. js/battle-page.js
     loads the roster and builds the board asynchronously, and a fixed settle
     reported "no deck pile on screen" about one run in eight — a flaky check
     is one people learn to re-run rather than read. */
  return until(page, freshDeal, { timeout: 15000 });
}

async function oneMode(page, mode, r, first) {
  const ready = await deal(page, first);
  if (!ready) { r.expect(false, `${mode.label}: the battle table never finished dealing`); return "done"; }

  const drew = await page.evaluate(() => {
    const deck = document.querySelector("#dg-piles-0 .dg-pile--deck");
    if (!deck) return "no deck pile on screen";
    if (deck.dataset.act !== "draw") return `your deck is data-act="${deck.dataset.act}", not "draw"`;
    const before = document.querySelectorAll("#dg-hand .dc-card").length;
    deck.click();
    return { before };
  });
  if (typeof drew === "string") { r.expect(false, `${mode.label}: ${drew}`); return "done"; }
  await until(page, (n) => document.querySelectorAll("#dg-hand .dc-card").length > n || null, { timeout: 4000, arg: drew.before });

  const afterDraw = await page.evaluate(readTable);
  if (afterDraw.hand !== drew.before + 1) {
    r.expect(false, `${mode.label}: tapping the deck did not draw`, `hand ${drew.before} → ${afterDraw.hand}`);
    return "done";
  }

  /* A card you can AFFORD. Turn 1 banks two blocks and a play costs the card's
     LEVEL (playCost — mode and facing do not change it), so only a level-1 or
     level-2 card is playable. `.is-playable` is the page's own mark. */
  const opened = await page.evaluate(() => {
    const hand = [...document.querySelectorAll("#dg-hand .dc-card")];
    if (!hand.length) return "no card in hand";
    const card = hand.find((c) => c.classList.contains("is-playable"));
    if (!card) return { unaffordable: true };
    if (card.dataset.act !== "card") return `hand card is data-act="${card.dataset.act}"`;
    if (!card.dataset.id) return "hand card has no data-id";
    card.click();
    return { id: card.dataset.id };
  });
  if (typeof opened === "string") { r.expect(false, `${mode.label}: ${opened}`); return "done"; }
  if (opened.unaffordable) return "redeal";
  await until(page, () => !!document.querySelector("#dg-sheet .dg-sheet-back .dg-opt"), { timeout: 4000 });

  const sheet = await page.evaluate(() => {
    const back = document.querySelector("#dg-sheet .dg-sheet-back");
    if (!back) return "the play sheet did not open";
    return {
      options: [...back.querySelectorAll(".dg-opt")].map((b) => ({
        opt: b.dataset.opt,
        disabled: b.disabled,
        reason: b.querySelector("small")?.textContent?.trim() ?? null,
      })),
    };
  });
  if (typeof sheet === "string") { r.expect(false, `${mode.label}: ${sheet}`); return "done"; }

  const opt = sheet.options.find((o) => o.opt === mode.opt);
  if (!opt) { r.expect(false, `${mode.label}: no "${mode.opt}" option in the sheet`); return "done"; }
  if (opt.disabled) {
    r.expect(false, `${mode.label} is disabled`, `checkPlay says: ${opt.reason}`);
    return "done";
  }

  const before = await page.evaluate(readTable);
  await page.evaluate((o) => {
    [...document.querySelectorAll("#dg-sheet .dg-opt")].find((x) => x.dataset.opt === o)?.click();
  }, mode.opt);
  await until(
    page,
    (n) => (document.querySelectorAll("#dg-board-0 .dg-slot").length > n && !document.querySelector("#dg-sheet .dg-sheet-back")) || null,
    { timeout: 4000, arg: before.board }
  );
  const after = await page.evaluate(readTable);

  if (after.board !== before.board + 1) {
    r.expect(
      false,
      `${mode.label}: THE CARD WAS NOT PLAYED`,
      `board ${before.board} → ${after.board}, hand ${before.hand} → ${after.hand}, ` +
        `sheet still open: ${after.sheetOpen}, lane: "${after.lane.slice(0, 70)}"`
    );
    return "done";
  }

  r.eq(after.hand, before.hand - 1, `${mode.label}: the card leaves your hand`);
  r.expect(!after.sheetOpen, `${mode.label}: the sheet closes after playing`);

  const slot = after.slots[after.slots.length - 1];
  r.eq(slot.def, mode.def, `${mode.label}: the slot's orientation`);
  r.eq(slot.faceDown, mode.faceDown, `${mode.label}: the card's facing`);
  r.note(`${mode.label}: played ${slot.name ?? "a card"}`);
  return "done";
}

export async function run(page) {
  const r = report(name);
  await resetState(page);
  await seedAndHurry(page, 11);

  let first = true;
  for (const mode of MODES) {
    let outcome = "redeal";
    let deals = 0;
    while (outcome === "redeal" && deals < MAX_DEALS) {
      outcome = await oneMode(page, mode, r, first);
      first = false;
      deals++;
    }
    /* A deal with nothing affordable is a deal, not a defect — but never
       getting one means this mode was not tested, and saying so is the whole
       point of the check. */
    if (outcome === "redeal") {
      r.expect(false, `${mode.label}: no affordable card after ${MAX_DEALS} deals`, "nothing was tested");
    }
  }
  return r;
}
