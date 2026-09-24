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
import { open, resetState, until, wait, report } from "./harness.mjs";

export const name = "battle: opponent difficulty picker";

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
  await open(page, "battle.html", { settle: 2600 });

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
  await wait(600);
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
  await wait(1600);
  s = await page.evaluate(pickerState);
  r.eq(s.on[0], "Ultra", "the pick survives a new game");
  r.expect(!s.pending, "and a new game is against it, so nothing is pending", `pending: ${s.pending}`);

  // --- and it is remembered ------------------------------------------------
  await open(page, "battle.html", { settle: 2600 });
  await until(page, () => document.querySelectorAll(".dg-tiers .pill").length > 0, { timeout: 12000 });
  s = await page.evaluate(pickerState);
  r.eq(s.on[0], "Ultra", "the choice is remembered across a reload");
  r.expect(!s.pending, "and the reloaded game is against it");

  // --- the opponent still actually plays -----------------------------------
  /* A difficulty that wedges the AI would pass every assertion above. Draw,
     end the turn, and check the rival takes its turn and hands it back. */
  await page.evaluate(() => document.querySelector("#dg-piles-0 .dg-pile--deck")?.click());
  await wait(1200);
  const ended = await page.evaluate(() => {
    const b = document.querySelector('[data-act="end"]');
    if (!b) return false;
    b.click();
    return true;
  });
  r.expect(ended, "the turn can be ended");
  const backToMe = await until(
    page,
    () => !!document.querySelector("#dg-piles-0 .dg-pile--deck.is-draw") || !!document.querySelector('[data-act="end"]'),
    { timeout: 30000 }
  );
  r.expect(!!backToMe, "the Ultra opponent takes its turn and gives it back");

  const logged = await page.evaluate(
    () => document.querySelectorAll("#dg-log li").length
  );
  r.expect(logged > 0, "the game logged what happened", `log had ${logged} entries`);
  r.note(`log entries after one exchange: ${logged}`);

  return r;
}
