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
 * THE DUEL IS PLAYED OUT ON THE PAGE, to a real game over. The first version
 * called `logDay()` directly, which meant deleting the page's `noteJournal`
 * call — the only wire from a finished duel to the journal — left "a duel logs
 * a day" green. Now the player draws and ends turns until the AI wins, and the
 * journal has to arrive the way it does for a person: from js/battle-page.js
 * seeing `S.over`.
 *
 * That is thirty-odd turns, so two things make it cheap and repeatable:
 *   - the deal is SEEDED (Math.random, the page's only source), so it is the
 *     same game every run — see `seedAndHurry` in harness.mjs;
 *   - the AI's pacing delay is taken out, and motion is off, so a turn costs
 *     what the engine costs. Nothing here is about pacing or animation; what is
 *     under test is the journal.
 */
import { open, resetState, until, clickUntil, report, seedAndHurry } from "./harness.mjs";

/* Reduced motion for the whole flow: nothing below asserts an animation, and
   under it js/battle-page.js applies a hit immediately instead of behind a
   900–1250ms animation. check-clicks.mjs reads this. */
export const reducedMotion = true;

/** Draw and end every turn, discarding when made to, until the game is over. */
async function playToTheEnd(page, maxTurns = 80) {
  for (let i = 0; i < maxTurns; i++) {
    const state = await until(
      page,
      () => {
        if (document.querySelector('#dg-sheet [data-act="new"]')) return "over";
        if (document.querySelector("#dg-piles-0 .dg-pile--deck.is-draw")) return "draw";
        if (
          document.querySelectorAll("#dg-hand .dc-card").length > 7 &&
          /discard/i.test(document.getElementById("dg-lane")?.textContent ?? "")
        )
          return "discard";
        if (document.querySelector('[data-act="end"]')) return "main";
        return null;
      },
      { timeout: 30000, step: 50 }
    );
    if (!state || state === "over") return { state, turns: i };
    if (state === "draw") {
      await clickUntil(page, "#dg-piles-0 .dg-pile--deck", () => !document.querySelector("#dg-piles-0 .dg-pile--deck.is-draw"), { tries: 10, gap: 60 });
    } else if (state === "discard") {
      await page.evaluate(() => document.querySelector("#dg-hand .dc-card")?.click());
      await until(page, () => !!document.querySelector('[data-act="discard-confirm"]'), { timeout: 4000, step: 30 });
      await page.evaluate(() => document.querySelector('[data-act="discard-confirm"]')?.click());
      await until(page, () => document.querySelectorAll("#dg-hand .dc-card").length <= 7, { timeout: 4000, step: 30 });
    } else {
      await clickUntil(page, '[data-act="end"]', () => !document.querySelector('[data-act="end"]'), { tries: 10, gap: 60 });
    }
  }
  return { state: "turns ran out", turns: maxTurns };
}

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
  await seedAndHurry(page, 1);

  /* --- (1) absent on a cold browser --------------------------------------- */
  await open(page, "index.html");
  let home = await readPanel(page);
  r.expect(
    await page.evaluate(() => !!document.getElementById("journal-mount")),
    "the home page carries the journal's mount (so its absence below means something)"
  );
  r.eq(home.shown, false, "the home page shows no journal before anything is logged");

  await open(page, "battle.html", { ready: () => document.querySelectorAll("#dg-hand .dc-card").length > 0 });
  let panel = await readPanel(page);
  r.eq(panel.shown, false, "…and neither does Battle");

  /* NO WALLET for any of this. The journal is a record of the free game. */
  r.eq(
    await page.evaluate(() => !!document.querySelector(".wallet__addr")),
    false,
    "and no wallet is connected — the journal is about free play"
  );

  /* --- (2) finishing a duel logs a day ------------------------------------ */
  const game = await playToTheEnd(page);
  r.expect(game.state === "over", "the duel is played to a finish on the page", `ended on ${game.state} after ${game.turns} steps`);
  r.note(`duel finished after ${game.turns} steps`);

  await until(page, () => !document.getElementById("journal-mount")?.hidden || null, { timeout: 4000 });
  panel = await readPanel(page);
  if (!r.expect(panel.shown, "a finished duel brings the journal out")) return r;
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
  await open(page, "index.html");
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
  /* (M8) No page load here: both reads below are of the module, so they run on
     the page already open. The same arithmetic is journal.test.mjs's; this
     keeps it tied to the record the page itself wrote. */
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
