/**
 * Story Mode: losing — the loss scene, its button, and the rematch line.
 *
 * WHAT A PLAYER WOULD NOTICE: losing to Pell plays Pell's loss scene, in
 * Pell's voice, and it ends on a button that says "Again." Pressing it puts
 * them straight back in front of Pell — who now greets them with the rematch
 * line for someone who has lost to him once, not the first-meeting intro — and
 * then deals the duel. After three losses the line is the warmer one.
 *
 * Like story-reward.mjs this calls `finishDuel`, the same function
 * js/battle-page.js calls when a campaign game ends, rather than losing a real
 * duel to the AI: what is under test is everything AFTER the result.
 *
 * THE ASSERTIONS ARE ON TEXT A PLAYER READS: the button's words, the rematch
 * line's words, and whose name is on the rival HUD once the duel is dealt.
 * The expected lines are read from data/campaign.json rather than typed here,
 * so a rewrite of the doc does not break this and a lost line still does.
 */
import { open, resetState, until, wait, report, cutBeat, readScene } from "./harness.mjs";

export const name = "story: loss scene, Again, and the rematch line";

export async function run(page) {
  const r = report(name);
  await resetState(page);

  await open(page, "deck.html?demo=60&demodeck=50", { settle: 3600 });
  await until(page, () => !!document.querySelector(".wallet__addr"), { timeout: 10000 });

  await open(page, "battle.html?mode=story", { settle: 3200 });
  const ok = await until(page, () => document.querySelectorAll(".dg-duelist[data-duelist]").length > 0, {
    timeout: 25000,
  });
  r.expect(!!ok, "the ladder loaded");
  if (!ok) return r;
  await page.evaluate(() => document.querySelector(".dg-cut__skip")?.click());
  await wait(600);

  const pell = await page.evaluate(async () => {
    const C = await import("./js/campaign.js");
    await C.loadCampaign();
    const d = C.duelist("pell");
    return {
      name: d.name,
      loss: d.scenes.loss.map((l) => l.text),
      button: d.scenes.loss[d.scenes.loss.length - 1],
      rematch: Object.fromEntries(d.scenes.rematch.map((l) => [l.state, l.text])),
    };
  });

  // --- the loss scene ------------------------------------------------------
  await page.evaluate(async () => {
    const Story = await import("./js/story.js");
    window.__storyDone = Story.finishDuel({ duelist: "pell", won: false, seed: 7 });
  });
  const first = await cutBeat(page);
  r.expect(!!first, "losing plays the duelist's loss scene");
  if (!first) return r;
  r.eq(first.who, pell.name, "in their voice");
  r.eq(first.text, pell.loss[0], "starting on the scene's first line");

  // Read to the button, without pressing it.
  let beat = first;
  for (let i = 0; i < 8 && !beat?.choice; i++) {
    await page.evaluate(() => document.querySelector(".dg-cut")?.click());
    await wait(220);
    beat = await cutBeat(page, { timeout: 6000 });
  }
  r.eq(pell.button.who, "you", "the loss scene ends on the player's button");
  r.eq(beat?.choice ?? null, pell.button.text, "and the button says what the doc says");
  r.expect(/^(Again\.|One more\.)$/.test(beat?.choice ?? ""), "which is Again. or One more.", `read ${JSON.stringify(beat?.choice)}`);

  // --- pressing it: the rematch line, then the duel -------------------------
  await page.evaluate(() => document.querySelector(".dg-cut__choice:not([hidden])")?.click());
  const again = await until(
    page,
    () => {
      const cut = document.querySelector(".dg-cut");
      const text = cut?.querySelector(".dg-cut__text")?.textContent.trim() ?? "";
      const more = cut?.querySelector(".dg-cut__more");
      return cut && more && !more.hidden && text ? text : null;
    },
    { timeout: 12000 }
  );
  r.eq(again, pell.rematch["lost-1"], "pressing it brings the duelist back with the after-one-loss rematch line");
  r.expect(again !== pell.loss[0], "a new scene, not the loss scene again");
  r.note(`rematch line: ${JSON.stringify(again)}`);

  await readScene(page);
  const dealt = await until(
    page,
    () => {
      const duel = document.getElementById("dg-duel");
      const hud = document.getElementById("dg-hud-1")?.textContent ?? "";
      return duel && !duel.hidden && hud ? hud.replace(/\s+/g, " ").trim() : null;
    },
    { timeout: 15000 }
  );
  r.expect(!!dealt && dealt.includes(pell.name), "and then deals the duel against them", `rival HUD read ${JSON.stringify(dealt)}`);

  // --- leave, lose twice more, and the line warms --------------------------
  await page.evaluate(() => document.querySelector('[data-act="story-leave"]')?.click());
  await wait(800);
  for (let i = 0; i < 2; i++) {
    await page.evaluate(async () => {
      const Story = await import("./js/story.js");
      window.__storyDone = Story.finishDuel({ duelist: "pell", won: false, seed: 8 });
    });
    await cutBeat(page);
    // Skip is the way back to the ladder: no rematch is started.
    await page.evaluate(() => document.querySelector(".dg-cut__skip")?.click());
    await wait(700);
  }
  const noRematch = await page.evaluate(() => !document.querySelector(".dg-cut"));
  r.expect(noRematch, "skipping the loss scene goes back to the ladder, not into a rematch");

  await page.evaluate(() => document.querySelector('[data-duelist="pell"]')?.click());
  const warm = await cutBeat(page);
  r.eq(warm?.text ?? null, pell.rematch["lost-3"], "after three losses the rematch line is the warmer one");
  await page.evaluate(() => document.querySelector(".dg-cut__skip")?.click());
  await wait(900);
  await page.evaluate(() => document.querySelector('[data-act="story-leave"]')?.click());
  await wait(500);

  return r;
}
