/**
 * Story Mode: the win scene, the reward pick, and what a win actually changes.
 *
 * WHY THIS DOES NOT PLAY A DUEL, and why that is honest rather than a dodge.
 * A campaign duel is a real game against a real AI: thirty to fifty turns, each
 * of the opponent's moves paced by AI_DELAY and a hit animation. Played out,
 * this check would take minutes and its result would still turn on whether the
 * AI happened to lose — which is not what is being tested here. So it calls the
 * SAME function battle-page.js calls when a game ends, `finishDuel`, with a win.
 *
 * What that leaves untested is one line — `if (campaign && S.over) endCampaign()`
 * in js/battle-page.js. story-ladder.mjs covers the other end of the same wire
 * by asserting a campaign duel is actually running with the duelist's deck and
 * tier on the board; the engine's own decision about who won is covered by
 * scripts/battle-rules.test.mjs. The part with no other cover is everything
 * below: the reveal, the card, the ledger and the lore page.
 *
 * AND THE LAST TWO ASSERTIONS ARE THE ONES THAT MATTER. A reward that shows a
 * card and does not put it in the wallet, or an unlock that never reaches the
 * lore page, would pass every check that stopped at the animation.
 */
import { open, resetState, until, report, cutBeat, readScene } from "./harness.mjs";

export const name = "story: win scene, reward pick, holdings and unlocks";

/* Nothing here asserts motion; story-staging.mjs is the flow that runs the
   cutscenes at full motion. */
export const reducedMotion = true;

export async function run(page) {
  const r = report(name);
  await resetState(page);

  await open(page, "deck.html?demo=60&demodeck=50");
  r.expect(
    !!(await until(page, () => !!document.querySelector(".wallet__addr"), { timeout: 10000 })),
    "?demo= connects a wallet"
  );

  await open(page, "battle.html?mode=story");
  const ok = await until(page, () => document.querySelectorAll(".dg-duelist").length > 0, {
    timeout: 25000,
  });
  r.expect(
    !!ok,
    "the ladder loaded",
    ok
      ? ""
      : await page.evaluate(() => {
          const s = document.getElementById("dg-story");
          return JSON.stringify({
            storyEl: !!s,
            hidden: s?.hidden,
            inner: s?.textContent.trim().slice(0, 120) ?? null,
            modes: [...document.querySelectorAll("#dg-modes .pill")].map((b) => b.textContent.trim()),
          });
        })
  );
  if (!ok) return r;

  // The opening may be playing; it is not what this flow is about.
  await page.evaluate(() => document.querySelector(".dg-cut__skip")?.click());
  await until(page, () => !document.querySelector(".dg-cut"), { timeout: 6000 });

  const before = await page.evaluate(async () => {
    const { getHoldings } = await import("./js/wallet.js");
    return (await getHoldings()).length;
  });
  r.note(`holdings before: ${before}`);

  // --- the win scene -------------------------------------------------------
  await page.evaluate(async () => {
    const Story = await import("./js/story.js");
    // Not awaited: the scene is modal and resolves only once it is read.
    window.__storyDone = Story.finishDuel({ duelist: "pell", won: true, seed: 4242 });
  });

  const win = await cutBeat(page);
  r.expect(!!win, "winning plays the duelist's win scene");
  if (win) {
    r.eq(win.who, "Pell", "and it is them speaking");
    r.expect(win.hasPortrait, "with their portrait on screen");
  }

  /* The ladder is updated BEFORE the scene is read to the end — closing the
     tab halfway through a reveal must not cost the win. */
  const rungs = await page.evaluate(() => ({
    first: document.querySelector('[data-duelist="pell"]')?.querySelector(".dg-duelist__state")?.textContent ?? "",
    second: [...document.querySelectorAll(".dg-duelist")][1]?.classList.contains("is-locked"),
  }));
  r.expect(/rematch/i.test(rungs.first), "the beaten duelist offers a rematch", `read ${JSON.stringify(rungs.first)}`);
  r.expect(rungs.second === false, "and the next rung is unlocked");

  r.expect(await readScene(page), "the win scene can be read to its end");

  // --- "Take one." ---------------------------------------------------------
  const fan = await until(
    page,
    () => {
      const box = document.querySelector(".dg-reward");
      if (!box) return null;
      return {
        say: box.querySelector(".dg-reward__say")?.textContent.trim() ?? "",
        slots: box.querySelectorAll(".dg-reward__slot").length,
        backs: box.querySelectorAll(".dg-reward__slot .dc-card--back").length,
      };
    },
    { timeout: 12000 }
  );
  r.expect(!!fan, "a first win ends in the reward pick");
  if (!fan) return r;

  r.expect(/take one/i.test(fan.say), "it says \"Take one.\"", `read ${JSON.stringify(fan.say)}`);
  r.eq(fan.slots, 5, "five cards are offered");
  r.eq(fan.backs, 5, "and all five are face down");

  await page.evaluate(() => document.querySelector('.dg-reward__slot[data-pick="2"]')?.click());
  await until(page, () => !!document.querySelector(".dg-reward__done:not([hidden])"), { timeout: 8000 });

  const flipped = await page.evaluate(() => {
    const box = document.querySelector(".dg-reward");
    return {
      say: box?.querySelector(".dg-reward__say")?.textContent.trim() ?? "",
      faces: box?.querySelectorAll(".dg-reward__slot.is-flipped .dc-card:not(.dc-card--back)").length ?? 0,
      done: !!box?.querySelector(".dg-reward__done:not([hidden])"),
    };
  });
  r.eq(flipped.faces, 1, "the card the player tapped flips face up");
  r.expect(/is yours/i.test(flipped.say), "and is theirs", `read ${JSON.stringify(flipped.say)}`);
  r.expect(flipped.done, "with a way to close it");
  r.note(`reward: ${flipped.say}`);

  await page.evaluate(() => document.querySelector(".dg-reward__done")?.click());
  r.expect(!!(await until(page, () => !document.querySelector(".dg-reward"), { timeout: 6000 })), "Done closes the reward");

  // --- it is really in the wallet ------------------------------------------
  const after = await page.evaluate(async () => {
    const { getHoldings } = await import("./js/wallet.js");
    const all = await getHoldings();
    const mine = all.filter((c) => c.source === "campaign:pell");
    return { count: all.length, tagged: mine.length, serial: mine[0]?.serial ?? null };
  });
  r.eq(after.count, before + 1, "the wallet holds one more card than it did");
  r.eq(after.tagged, 1, "and it is tagged as coming from the campaign");
  r.note(`minted serial: ${after.serial}`);

  /* --- the win is THIS wallet's --------------------------------------------
     Moved here from story-ladder.mjs, where it could not fail: before any win,
     "beaten" is false for every wallet and the old check was a tautology. Two
     wallets on one browser are two players, and progress is keyed by address. */
  const perWallet = await page.evaluate(async () => {
    const C = await import("./js/campaign.js");
    const { getAddress } = await import("./js/wallet.js");
    const other = "kaspa:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqother";
    return { mine: C.hasBeaten("pell", getAddress()), other: C.hasBeaten("pell", other) };
  });
  r.eq(perWallet.mine, true, "the win is recorded against this wallet");
  r.eq(perWallet.other, false, "and progress does not leak to another wallet on the same browser");

  // --- a rematch pays nothing ----------------------------------------------
  /* ASSERTED TO THE END OF THE DUEL, not after a fixed pause. The first version
     looked for no `.dg-reward` 900ms after reading the scene, with the scene
     itself unasserted — so a rematch whose scene never played passed, and so
     did one whose reward fan simply arrived at 901ms. `finishDuel` resolves
     when the player is back on the ladder, so the question is which comes
     first: that, or a reward. */
  await page.evaluate(async () => {
    const Story = await import("./js/story.js");
    window.__rematchDone = false;
    Story.finishDuel({ duelist: "pell", won: true, seed: 99 }).then(() => { window.__rematchDone = true; });
  });
  const rematch = await cutBeat(page);
  r.expect(!!rematch && rematch.who === "Pell", "a rematch win still plays the duelist's win scene", `read ${JSON.stringify(rematch)}`);
  r.expect(await readScene(page), "and it can be read to its end");
  const ended = await until(
    page,
    () => (window.__rematchDone ? "ladder" : document.querySelector(".dg-reward") ? "reward" : null),
    { timeout: 12000 }
  );
  r.eq(ended, "ladder", "a rematch goes back to the ladder without offering a reward");
  const second = await page.evaluate(async () => {
    const { getHoldings } = await import("./js/wallet.js");
    return { count: (await getHoldings()).length };
  });
  r.eq(second.count, after.count, "and mints nothing");

  // --- and the lore page knows ---------------------------------------------
  /* Pell unlocks catalogue entries 012, 013 and 023. Before the win every
     entry said who opens it; after it, those three no longer do. */
  await open(page, "lore.html");
  r.expect(
    !!(await until(page, () => document.querySelectorAll(".lore__entry").length > 0, { timeout: 15000 })),
    "the lore page renders its entries"
  );
  const lore = await page.evaluate(() => {
    const lockedOn = (id) => !!document.getElementById(`entry-${id}`)?.querySelector(".lore__locked");
    const anyLocked = document.querySelectorAll(".lore__locked").length;
    return {
      pell: ["012", "013", "023"].map(lockedOn),
      // Marrow Vey's, which has not been earned.
      marrow: ["033", "014", "011"].map(lockedOn),
      anyLocked,
      sample: document.querySelector(".lore__locked")?.textContent.trim() ?? "",
    };
  });
  r.expect(lore.pell.every((x) => x === false), "Pell's three entries are unlocked", JSON.stringify(lore.pell));
  r.expect(lore.marrow.every((x) => x === true), "and Marrow Vey's are not", JSON.stringify(lore.marrow));
  r.expect(lore.anyLocked > 0, "locked entries say so");
  r.expect(
    /unlocked by/i.test(lore.sample) && /marrow|pell|rask|tam|halloran|varga|colt|okoro|duane|wren/i.test(lore.sample),
    "and name the duelist who opens them",
    `read ${JSON.stringify(lore.sample)}`
  );
  r.note(`locked label: ${JSON.stringify(lore.sample.replace(/\s+/g, " "))}`);

  return r;
}
