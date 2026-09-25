/**
 * The battle page's two other sheet interactions: the graveyard, and the
 * forced discard.
 *
 * Both live in #dg-sheet and the lane, which is exactly where the break in
 * HANDOFF §25 was — the whole panel's controls were dead and nothing noticed
 * for the life of the feature. So these assert the sheet OPENS, that its close
 * control CLOSES it, and that a discard actually moves a card out of the hand
 * and into the graveyard.
 *
 * The discard is reached the long way, by playing turns until the hand goes
 * over CONFIG.maxHand. There is no shortcut and there should not be one: the
 * point is that the state a player can get into is a state that works.
 */
import { open, resetState, until, wait, report, waitForMyTurn } from "./harness.mjs";

export const name = "battle: graveyard open/close, forced discard";

const sheetOpen = () => !!document.querySelector("#dg-sheet .dg-sheet-back");
const heading = () =>
  document.querySelector("#dg-sheet .dg-sheet-back h3")?.textContent.trim() ?? null;

export async function run(page) {
  const r = report(name);
  await resetState(page);
  /* Generous, and it has to be. This runs after flows that leave sixty
     holdings and a couple of decks in the stub ledger, and the battle page
     waits for a wallet answer before it deals — so the board's first render is
     slower here than it is when this flow runs alone, which is how it has
     twice failed in sequence and passed on its own. */
  await open(page, "battle.html", { settle: 2800 });
  await until(page, () => !!document.querySelector('#dg-piles-0 [data-act="grave"]'), {
    timeout: 20000,
  });

  // --- the graveyard opens, even empty -------------------------------------
  const opened = await page.evaluate(() => {
    const g = document.querySelector('#dg-piles-0 [data-act="grave"]');
    if (!g) return false;
    g.click();
    return true;
  });
  r.expect(opened, "your graveyard pile is there to tap");
  await wait(700);

  r.expect(await page.evaluate(sheetOpen), "tapping the graveyard opens a sheet");
  const h = await page.evaluate(heading);
  r.expect(
    /graveyard/i.test(h ?? ""),
    "the graveyard sheet says whose graveyard it is",
    `heading read ${JSON.stringify(h)}`
  );
  const emptyCopy = await page.evaluate(
    () => document.querySelector("#dg-sheet .dg-sheet-back")?.textContent ?? ""
  );
  r.expect(
    /empty/i.test(emptyCopy),
    "an empty graveyard says so rather than showing a blank panel"
  );

  // --- and it closes -------------------------------------------------------
  const closed = await page.evaluate(() => {
    const b = [...document.querySelectorAll("#dg-sheet button")].find((x) =>
      /close/i.test(x.textContent)
    );
    if (!b) return false;
    b.click();
    return true;
  });
  r.expect(closed, "the graveyard sheet offers a Close button");
  await wait(600);
  r.expect(!(await page.evaluate(sheetOpen)), "Close dismisses the graveyard sheet");

  // The rival's graveyard is readable too — it is public information.
  await page.evaluate(() => document.querySelector('#dg-piles-1 [data-act="grave"]')?.click());
  await wait(600);
  const rivalH = await page.evaluate(heading);
  r.expect(
    /graveyard/i.test(rivalH ?? ""),
    "the rival's graveyard opens as well",
    `heading read ${JSON.stringify(rivalH)}`
  );
  await page.evaluate(() => document.querySelector("#dg-sheet .dg-sheet-back")?.click());
  await wait(500);

  // --- the forced discard --------------------------------------------------
  /* maxHand is 7 and a draw that takes the hand over it forces a discard. The
     hand starts at 5 and gains one per turn, so this needs a few turns of
     drawing and NOT playing. Read the limit from the engine rather than
     typing 7, so the loop cannot stop matching the rule. */
  const maxHand = await page.evaluate(
    async () => (await import("/js/battle-engine.js")).CONFIG.maxHand
  );
  r.expect(maxHand > 0, "maxHand is readable from the engine");

  let discardDue = false;
  let rounds = 0;
  for (let i = 0; i < 12 && !discardDue; i++) {
    /* A turn arrives in the DRAW phase, so waiting on the End turn button
       here would deadlock — it does not exist until the draw is taken. */
    const mine = await waitForMyTurn(page);
    if (!mine || mine === "over") break;
    rounds++;

    if (mine === "discard") { discardDue = true; break; }
    if (mine === "draw") {
      await page.evaluate(() => document.querySelector("#dg-piles-0 .dg-pile--deck")?.click());
      await wait(1000);
    }

    discardDue = await page.evaluate(
      (m) => document.querySelectorAll("#dg-hand .dc-card").length > m,
      maxHand
    );
    if (discardDue) break;

    // End the turn WITHOUT playing anything, so the hand keeps growing.
    const ended = await page.evaluate(() => {
      const b = document.querySelector('[data-act="end"]');
      if (!b) return false;
      b.click();
      return true;
    });
    if (!ended) break;
    await wait(1400);
  }
  r.note(`took ${rounds} of your turns to go over the hand limit`);

  r.expect(
    discardDue,
    `drawing past ${maxHand} cards forces a discard`,
    "the hand never went over the limit"
  );
  if (!discardDue) return r;

  const beforeDiscard = await page.evaluate(() => ({
    hand: document.querySelectorAll("#dg-hand .dc-card").length,
    grave: document.querySelector('#dg-piles-0 .dg-pile--grave .dg-pile-count')?.textContent ?? "0",
    prompt: document.getElementById("dg-lane")?.textContent.replace(/\s+/g, " ").trim() ?? "",
  }));
  r.expect(
    /discard/i.test(beforeDiscard.prompt),
    "the lane asks for a discard",
    `lane read ${JSON.stringify(beforeDiscard.prompt.slice(0, 90))}`
  );

  // Tapping a hand card picks it; the confirm button only then appears.
  await page.evaluate(() => document.querySelector("#dg-hand .dc-card")?.click());
  await wait(600);

  const confirmable = await page.evaluate(() => {
    const b = document.querySelector('[data-act="discard-confirm"]');
    return b ? b.textContent.trim() : null;
  });
  r.expect(
    !!confirmable,
    "picking a card offers a Discard button naming it",
    "no discard-confirm control appeared"
  );
  r.expect(
    !!(await page.evaluate(() => !!document.querySelector('[data-act="discard-cancel"]'))),
    "and a Keep it button beside it"
  );
  if (!confirmable) return r;

  await page.evaluate(() => document.querySelector('[data-act="discard-confirm"]')?.click());
  await wait(1200);

  const afterDiscard = await page.evaluate(() => ({
    hand: document.querySelectorAll("#dg-hand .dc-card").length,
    grave: document.querySelector('#dg-piles-0 .dg-pile--grave .dg-pile-count')?.textContent ?? "0",
  }));
  r.eq(afterDiscard.hand, beforeDiscard.hand - 1, "confirming the discard takes the card out of hand");
  r.expect(
    Number(afterDiscard.grave) === Number(beforeDiscard.grave) + 1,
    "the discarded card lands in your graveyard",
    `graveyard ${beforeDiscard.grave} → ${afterDiscard.grave}`
  );

  return r;
}
