/**
 * THE FIELD JOURNAL LOGS A DUEL, AND DOES NOT NAG.
 *
 * `scripts/journal.test.mjs` proves the streak arithmetic — freezes, earn-back,
 * the local-day boundary. This proves what only exists on the page:
 *
 *   1. It is ABSENT until there is something in it. An empty streak with a row of
 *      blank squares is a chore board on the first screen somebody sees, and not
 *      being one is the whole design of this panel.
 *   2. Finishing a duel logs a day, with no wallet connected — the free game is
 *      what the journal is a record of.
 *   3. It shows on Home as well as Battle, from the same record.
 *   4. IT DOES NOT NAG. No countdown, no deadline, no "don't lose your streak".
 *      This is the assertion that would catch a well-meaning future edit, because
 *      urgency is the thing every streak UI drifts towards.
 *   5. There is NOTHING TO BUY on it.
 *
 * The duel is finished by calling the engine rather than by playing thirty turns:
 * what is under test is the journal, and story-reward.mjs makes the same trade for
 * the same reason.
 */
import { open, resetState, until, wait, report } from "./harness.mjs";

export const name = "field journal: a duel logs a day, and nothing nags";

const readPanel = (page) =>
  page.evaluate(() => {
    const host = document.getElementById("journal-mount");
    if (!host || host.hidden) return { shown: false };
    const p = host.querySelector(".journal");
    if (!p) return { shown: false };
    return {
      shown: true,
      streak: p.querySelector(".journal__streak")?.textContent.trim() ?? null,
      unit: p.querySelector(".journal__unit")?.textContent.trim() ?? null,
      freezes: p.querySelector(".journal__freezes")?.textContent.trim() ?? null,
      next: p.querySelector(".journal__next")?.textContent.trim() ?? null,
      note: p.querySelector(".journal__note")?.textContent.trim() ?? null,
      logged: p.querySelectorAll(".journal__day.is-logged").length,
      cells: p.querySelectorAll(".journal__day").length,
      controls: [...p.querySelectorAll("button, a, input")].map((n) =>
        (n.textContent || n.value || "").trim()
      ),
      all: p.textContent.replace(/\s+/g, " ").trim(),
    };
  });

export async function run(page) {
  const r = report(name);
  await resetState(page);

  /* --- (1) absent on a cold browser --------------------------------------- */
  await open(page, "index.html", { settle: 2400 });
  let home = await readPanel(page);
  r.eq(home.shown, false, "the home page shows no journal before anything is logged");

  await open(page, "battle.html", { settle: 3000 });
  let panel = await readPanel(page);
  r.eq(panel.shown, false, "…and neither does Battle");

  /* NO WALLET for any of this. The journal is a record of the free game. */
  r.eq(
    await page.evaluate(() => !!document.querySelector(".wallet__addr")),
    false,
    "and no wallet is connected — the journal is about free play"
  );

  /* --- (2) finishing a duel logs a day ------------------------------------ */
  /* The page logs on `S.over`. Driving the engine to a real game over takes
     thirty-odd turns of AI pacing, so the day is logged through the same entry
     point the page uses — what is being checked here is the panel, not the
     engine's idea of a win. */
  await page.evaluate(async () => {
    const { logDay } = await import("./js/journal-panel.js");
    const { GUEST_ADDRESS } = await import("./js/loaner.js");
    logDay(GUEST_ADDRESS, "duel", document.getElementById("journal-mount"));
  });
  await wait(500);

  panel = await readPanel(page);
  r.eq(panel.shown, true, "a logged duel brings the journal out");
  r.eq(panel.streak, "1", "one day");
  r.expect(
    /today not logged/i.test(panel.unit ?? "") === false,
    "and it knows today IS logged",
    `unit read: ${panel.unit}`
  );

  /* TWO FREEZES TO START. The Duolingo finding is specifically that giving NEW
     users two raised retention — not that two can be earned. */
  r.expect(
    /2 of 2 freezes/i.test(panel.freezes ?? ""),
    "a new journal starts holding both freezes",
    `read: ${panel.freezes}`
  );
  r.expect(
    /earn one back by playing/i.test(panel.freezes ?? ""),
    "and says freezes come from playing",
    `read: ${panel.freezes}`
  );

  r.eq(panel.cells, 28, "the calendar shows the last 28 days");
  r.eq(panel.logged, 1, "with one of them logged");
  r.note(`streak: ${panel.streak} ${panel.unit}`);
  r.note(`freezes: ${panel.freezes}`);

  /* --- (4) IT DOES NOT NAG ------------------------------------------------ */
  /* Every phrasing here is one a streak UI drifts towards, and every one of them
     is a thing rec 12's caution ("non-guilt-tripping") rules out. */
  const NAG = [
    [/don'?t lose/i, "loss framing"],
    [/at risk/i, "loss framing"],
    [/expires?/i, "a deadline"],
    [/\d+\s*(hours?|minutes?)\s*(left|remaining)/i, "a countdown"],
    [/before midnight/i, "a deadline"],
    [/keep it alive/i, "urgency"],
    [/hurry|last chance|running out/i, "urgency"],
    [/streak (freeze|repair) for/i, "something for sale"],
  ];
  for (const [re, why] of NAG) {
    r.expect(
      !re.test(panel.all ?? ""),
      `the panel carries no ${why}`,
      `matched ${re} in: ${(panel.all ?? "").slice(0, 200)}`
    );
  }

  /* The next milestone is a DISTANCE, which is a fact, not a clock. */
  r.expect(
    /more days? to/i.test(panel.next ?? ""),
    "the next milestone is stated as a number of days",
    `read: ${panel.next}`
  );

  /* --- (5) nothing to buy ------------------------------------------------- */
  r.eq(
    panel.controls.length,
    0,
    `the panel offers no controls at all — nothing to buy, nothing to claim. Found: ${panel.controls.join(", ")}`
  );
  r.expect(
    /nothing to buy/i.test(panel.note ?? ""),
    "and it says so",
    `read: ${panel.note}`
  );

  /* --- (3) the same record on Home ---------------------------------------- */
  await open(page, "index.html", { settle: 2600 });
  home = await readPanel(page);
  r.eq(home.shown, true, "the home page shows the journal once there is one");
  r.eq(home.streak, panel.streak, "and it is the same record, not a second one");

  /* --- a second day, through a freeze ------------------------------------- */
  /* Skip a day and come back: the run should survive on a freeze, which is the
     behaviour the whole feature is for. Logged at a stamp two days on. */
  await page.evaluate(async () => {
    const J = await import("./js/journal.js");
    const { GUEST_ADDRESS } = await import("./js/loaner.js");
    J.log(GUEST_ADDRESS, "duel", Date.now() + 2 * 86_400_000);
    J.refreshFreezes(GUEST_ADDRESS);
  });
  await open(page, "battle.html", { settle: 2600 });
  const after = await page.evaluate(async () => {
    const J = await import("./js/journal.js");
    const { GUEST_ADDRESS } = await import("./js/loaner.js");
    return J.state(GUEST_ADDRESS, Date.now() + 2 * 86_400_000);
  });
  r.eq(after.streak, 3, "a missed day is bridged by a freeze and the run continues");
  r.eq(after.freezes, 1, "and it cost exactly one");
  r.note(`after a missed day: ${after.streak} days, ${after.freezes} freeze left`);

  return r;
}
