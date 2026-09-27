/**
 * The opponent difficulty picker.
 *
 * Four things a player would notice, and one they would not until it bit them:
 * the tiers are listed, the choice sticks visually, it SURVIVES A RELOAD, and
 * a game in progress keeps the opponent it was dealt against rather than
 * swapping brains halfway through — which is the bit worth a check, because it
 * is the bit that is easy to implement as "read the setting at decision time"
 * and never notice.
 */
import { open, resetState, until, report, clickUntil, seedAndHurry } from "./harness.mjs";

export const name = "battle: opponent difficulty picker";

/* Nothing here asserts an animation. */
export const reducedMotion = true;

const pickerState = () => {
  const pills = [...document.querySelectorAll(".dg-tiers .pill")];
  return {
    tiers: pills.map((b) => b.textContent.trim()),
    on: pills.filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.textContent.trim()),
    blurb: document.querySelector(".dg-tiers__blurb")?.textContent.trim() ?? null,
    pending: document.querySelector(".dg-tiers__pending")?.textContent.trim() ?? null,
  };
};

export async function run(page) {
  const r = report(name);
  await resetState(page);
  /* Seeded, so the Ultra turn below is the same turn every run. */
  await seedAndHurry(page, 5);
  await open(page, "battle.html");

  const ready = await until(page, () => document.querySelectorAll(".dg-tiers .pill").length > 0, {
    timeout: 12000,
  });
  r.expect(!!ready, "the panel offers a difficulty picker");
  if (!ready) return r;

  // --- the tiers, and the default -----------------------------------------
  let s = await page.evaluate(pickerState);
  r.eq(s.tiers.join(","), "Easy,Medium,Hard,Ultra", "all four tiers are offered, in order");
  r.eq(s.on.length, 1, "exactly one tier is selected");
  r.eq(s.on[0], "Medium", "Medium is the default");
  r.expect(!!s.blurb, "the picked tier is explained", `blurb was ${JSON.stringify(s.blurb)}`);
  r.expect(!s.pending, "nothing is pending on a fresh game", `pending said ${s.pending}`);

  // --- picking a tier ------------------------------------------------------
  await page.evaluate(() => {
    [...document.querySelectorAll(".dg-tiers .pill")].find((b) => b.textContent.trim() === "Ultra")?.click();
  });
  await until(page, () => document.querySelector('.dg-tiers .pill[aria-pressed="true"]')?.textContent.trim() === "Ultra", { timeout: 4000 });
  s = await page.evaluate(pickerState);
  r.eq(s.on[0], "Ultra", "picking a tier selects it");
  r.expect(
    /plan|turn/i.test(s.blurb ?? ""),
    "the blurb follows the pick",
    `blurb read ${JSON.stringify(s.blurb)}`
  );

  /* THE GAME IN PROGRESS KEEPS ITS OPPONENT. This is the assertion that would
     fail if the tier were read at decision time instead of locked at deal. */
  r.expect(
    /this game is against medium/i.test(s.pending ?? ""),
    "a game in progress says it is still against the tier it was dealt against",
    `pending read ${JSON.stringify(s.pending)}`
  );
  r.expect(
    /ultra takes over/i.test(s.pending ?? ""),
    "and says when the new pick takes over"
  );

  // --- a new game picks it up ---------------------------------------------
  await page.evaluate(() => document.querySelector('[data-act="new"]')?.click());
  await until(page, () => !document.querySelector(".dg-tiers__pending") && document.querySelectorAll("#dg-hand .dc-card").length > 0, { timeout: 8000 });
  s = await page.evaluate(pickerState);
  r.eq(s.on[0], "Ultra", "the pick survives a new game");
  r.expect(!s.pending, "and a new game is against it, so nothing is pending", `pending: ${s.pending}`);

  // --- and it is remembered ------------------------------------------------
  await open(page, "battle.html");
  r.expect(
    !!(await until(page, () => document.querySelectorAll(".dg-tiers .pill").length > 0, { timeout: 12000 })),
    "the picker is rebuilt after a reload"
  );
  s = await page.evaluate(pickerState);
  r.eq(s.on[0], "Ultra", "the choice is remembered across a reload");
  r.expect(!s.pending, "and the reloaded game is against it");

  // --- the opponent still actually plays -----------------------------------
  /* A difficulty that wedges the AI would pass every assertion above. Draw,
     end the turn, and check the rival takes its turn and hands it back.

     EACH STEP IS ASSERTED ON ITS OWN, because the old version of this passed
     with End turn doing nothing at all: it waited for "the draw pile is live OR
     End turn is on screen", and End turn was still on screen because the click
     had not taken — the §25 class of bug, a swallowed click, passing as
     success. Its "the game logged something" was satisfied by the draw's own
     line. So: the draw moves the turn to main, End turn goes AWAY, the rival
     writes to the log, and the turn comes back in the draw phase. */
  await until(page, () => !!document.querySelector("#dg-piles-0 .dg-pile--deck.is-draw"), { timeout: 12000 });
  const drew = await clickUntil(
    page,
    "#dg-piles-0 .dg-pile--deck",
    () => !document.querySelector("#dg-piles-0 .dg-pile--deck.is-draw") && !!document.querySelector('[data-act="end"]'),
    { tries: 10, gap: 300 }
  );
  r.expect(!!drew, "tapping the deck draws and moves the turn to its main phase");

  const rivalLines = () => page.evaluate(() => document.querySelectorAll('#dg-log li[data-p="1"]').length);
  const rivalBefore = await rivalLines();
  const ended = await clickUntil(page, '[data-act="end"]', () => !document.querySelector('[data-act="end"]'), {
    tries: 10,
    gap: 300,
  });
  r.expect(!!ended, "End turn hands the turn over — the control goes away");

  const backToMe = await until(page, () => !!document.querySelector("#dg-piles-0 .dg-pile--deck.is-draw"), {
    timeout: 30000,
  });
  r.expect(!!backToMe, "the Ultra opponent takes its turn and gives it back, in the draw phase");

  const rivalAfter = await rivalLines();
  r.expect(
    rivalAfter > rivalBefore,
    "the rival's turn is in the log",
    `rival log lines ${rivalBefore} → ${rivalAfter}`
  );
  r.note(`rival log lines after one exchange: ${rivalAfter}`);

  return r;
}
