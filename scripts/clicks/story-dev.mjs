/**
 * Story Mode's DEV tools: Unlock all, and the Scenes menu on every duelist.
 *
 * WHAT A DEVELOPER WOULD EXPECT: Unlock all opens all ten tiles, Wren
 * included, and turning it off puts the ladder back exactly as it was. Every
 * item in a tile's Scenes menu plays THAT scene — checked against the first
 * line data/campaign.json gives it — and the barks preview lists every trigger
 * the duelist has. The opening and ladder-complete cutscenes play from the
 * header.
 *
 * THE ASSERTION MOST WORTH HAVING is the last one: after all of that, the
 * campaign's stored progress is byte-for-byte what it was. A dev tool that played
 * the ladder-complete scene by marking it seen, or opened Wren by writing a
 * win, would pass every other check here and quietly corrupt the progress it
 * is meant to leave alone.
 *
 * The tools exist only on tools/serve.py (isDevServer), which is the only
 * server this harness drives.
 */
import { readFileSync } from "node:fs";
import { open, resetState, until, wait, report, cutBeat } from "./harness.mjs";

export const name = "story (dev): unlock all, and every scene on demand";

/* Every scene is checked by its first line, not by how it moves. */
export const reducedMotion = true;

// What actually plays: the same data the page loads.
const CAMPAIGN = JSON.parse(readFileSync(new URL("../../data/campaign.json", import.meta.url), "utf8"));
const PELL = CAMPAIGN.duelists[0];
const WREN = CAMPAIGN.duelists[9];
const opens = (beat, line) => !!beat && beat.text.slice(0, 24) === line.text.slice(0, 24);

const ladder = () =>
  [...document.querySelectorAll(".dg-duelist")].map((t) => ({
    name: t.querySelector(".dg-duelist__name")?.textContent ?? "",
    locked: t.classList.contains("is-locked"),
    concealed: t.classList.contains("is-concealed"),
    clickable: t.tagName === "BUTTON",
  }));

/* The key comes from js/campaign.js, so a key bump cannot hollow this out. */
const progress = async () => {
  const { CAMPAIGN_STORAGE_KEY } = await import("/js/campaign.js");
  return localStorage.getItem(CAMPAIGN_STORAGE_KEY);
};

/* Skip whatever scene is playing and wait for it to go. */
async function skipScene(page) {
  await page.evaluate(() => document.querySelector(".dg-cut__skip")?.click());
  await until(page, () => !document.querySelector(".dg-cut"), { timeout: 6000 });
}

/* Open a tile's Scenes menu, press one item, and read the first beat. */
async function playFromMenu(page, duelistName, label) {
  await page.evaluate(
    (who, what) => {
      const slot = [...document.querySelectorAll(".dg-duelist-slot")].find(
        (s) => s.querySelector(".dg-duelist__name")?.textContent === who
      );
      const menu = slot?.querySelector(".dg-scenes");
      if (!menu) return;
      menu.open = true;
      [...menu.querySelectorAll(".dg-scenes__item")].find((b) => b.textContent === what)?.click();
    },
    duelistName,
    label
  );
  return cutBeat(page, { timeout: 8000 });
}

const clickDev = (page, label) =>
  page.evaluate(
    (l) => [...document.querySelectorAll(".dg-story__dev")].find((b) => b.textContent === l)?.click(),
    label
  );

export async function run(page) {
  const r = report(name);
  await resetState(page);
  await open(page, "battle.html?mode=story");
  await until(page, () => document.querySelectorAll(".dg-duelist").length === 10, { timeout: 15000 });
  // The opening plays the first time Story is shown; it is not what this tests.
  await until(page, () => !!document.querySelector(".dg-cut") || null, { timeout: 3000 });
  if (await page.evaluate(() => !!document.querySelector(".dg-cut"))) await skipScene(page);

  const before = await page.evaluate(progress);
  const start = await page.evaluate(ladder);
  r.expect(start.some((t) => t.locked), "a fresh ladder has locked duelists");
  r.expect(start[9]?.concealed, "and the last one is a silhouette");

  // --- Unlock all -----------------------------------------------------------
  const hasToggle = await page.evaluate(() =>
    [...document.querySelectorAll(".dg-story__dev")].some((b) => b.textContent === "Unlock all")
  );
  r.expect(hasToggle, "the dev server offers Unlock all");
  await clickDev(page, "Unlock all");
  const open10 = await until(
    page,
    () => {
      const t = [...document.querySelectorAll(".dg-duelist")];
      return t.length === 10 && t.every((x) => !x.classList.contains("is-locked")) ? true : null;
    },
    { timeout: 5000 }
  );
  const unlocked = await page.evaluate(ladder);
  r.expect(!!open10, "Unlock all opens every duelist", unlocked.filter((t) => t.locked).map((t) => t.name).join(", "));
  r.expect(unlocked.every((t) => t.clickable), "and every tile can be pressed");
  r.eq(unlocked[9]?.name, WREN.name, "Wren is named, not a silhouette");

  // --- the Scenes menu --------------------------------------------------------
  const menu = await page.evaluate(() => {
    const slot = document.querySelector(".dg-duelist-slot");
    return [...(slot?.querySelectorAll(".dg-scenes__item") ?? [])].map((b) => b.textContent);
  });
  r.expect(
    ["Intro", "Win", "Loss", "Barks"].every((m) => menu.includes(m)),
    "a tile's Scenes menu offers intro, win, loss and barks",
    menu.join(" | ")
  );
  r.eq(menu.filter((m) => m.startsWith("Rematch")).length, PELL.scenes.rematch.length, "and one item per rematch line");

  const win = await playFromMenu(page, PELL.name, "Win");
  r.expect(opens(win, PELL.scenes.win[0]), "Win plays Pell's win scene, from its first line", win?.text);
  if (win) await skipScene(page);

  const loss = await playFromMenu(page, PELL.name, "Loss");
  r.expect(opens(loss, PELL.scenes.loss[0]), "Loss plays the loss scene", loss?.text);
  if (loss) await skipScene(page);

  const last = PELL.scenes.rematch.at(-1);
  const rematch = await playFromMenu(page, PELL.name, `Rematch · ${last.state}`);
  r.expect(opens(rematch, last), "a rematch item plays exactly that rematch line", rematch?.text);
  if (rematch) await skipScene(page);

  const wrenIntro = await playFromMenu(page, WREN.name, "Intro");
  r.expect(opens(wrenIntro, WREN.scenes.intro[0]), "Wren's intro plays on demand", wrenIntro?.text);
  if (wrenIntro) await skipScene(page);

  // --- barks preview ----------------------------------------------------------
  await page.evaluate(() => {
    const m = document.querySelector(".dg-duelist-slot .dg-scenes");
    m.open = true;
    [...m.querySelectorAll(".dg-scenes__item")].find((b) => b.textContent === "Barks")?.click();
  });
  const barks = await until(
    page,
    () => {
      const v = document.querySelector(".dg-barks");
      if (!v) return null;
      return {
        triggers: [...v.querySelectorAll(".dg-barks__trigger")].map((t) => t.textContent),
        lines: v.querySelectorAll(".dg-barks__line").length,
        scrolls: getComputedStyle(v.querySelector(".dg-barks__scroll")).overflowY,
      };
    },
    { timeout: 4000 }
  );
  const wantTriggers = [...new Set(PELL.scenes.during.map((b) => b.trigger + (b.flag ? ` · ${b.flag}` : "")))];
  const wantLines = PELL.scenes.during.reduce((n, b) => n + b.lines.length, 0);
  r.expect(!!barks, "Barks opens a preview");
  if (barks) {
    r.eq(barks.triggers.join(" | "), wantTriggers.join(" | "), "grouped under every trigger Pell has, by name");
    r.eq(barks.lines, wantLines, "with every one of their lines");
    r.eq(barks.scrolls, "auto", "in a scrolling panel");
  }
  // A click inside the panel must not close it; the Close button must.
  await page.evaluate(() => document.querySelector(".dg-barks__line")?.click());
  r.expect(await page.evaluate(() => !!document.querySelector(".dg-barks")), "a click inside the preview leaves it open");
  await page.evaluate(() => document.querySelector(".dg-barks__head .pill")?.click());
  r.expect(await until(page, () => !document.querySelector(".dg-barks"), { timeout: 3000 }), "Close shuts it");

  // --- the two caption cutscenes -------------------------------------------
  const lastCaption = CAMPAIGN.cutscenes.find((c) => c.id === "complete").lines[0].caption;
  await clickDev(page, "Ladder complete");
  const complete = await cutBeat(page, { timeout: 8000 });
  r.expect(!!complete && complete.text.slice(0, 20) === lastCaption.slice(0, 20),
    "the ladder-complete cutscene plays from the header", complete?.text);
  if (complete) await skipScene(page);
  const firstCaption = CAMPAIGN.cutscenes.find((c) => c.id === "opening").lines[0].caption;
  await page.evaluate(() => document.querySelector(".dg-story__replay")?.click());
  const opening = await cutBeat(page, { timeout: 8000 });
  r.expect(!!opening && opening.text.slice(0, 20) === firstCaption.slice(0, 20),
    "and the opening from Replay intro", opening?.text);
  if (opening) await skipScene(page);

  // --- a duel it opens records nothing, even a win ---------------------------
  /* Wren's tile is open only because of Unlock all. Starting it plays her intro
     and deals the duel; the win is then reported through the page's own story
     module (the same instance battle-page calls), which is what happens when a
     real duel ends. A dev duel must play the win scene and write nothing. */
  await page.evaluate((id) => document.querySelector(`.dg-duelist[data-duelist="${id}"]`)?.click(), WREN.id);
  const intro = await cutBeat(page, { timeout: 8000 });
  r.expect(opens(intro, WREN.scenes.intro[0]), "pressing Wren's unlocked tile plays her intro", intro?.text);
  if (intro) await skipScene(page);
  const dealt = await until(page, () => {
    const duel = document.getElementById("dg-duel");
    return duel && !duel.hidden ? true : null;
  }, { timeout: 10000 });
  r.expect(!!dealt, "and deals the duel");
  await page.evaluate((id) => {
    window.__devFinished = false;
    import("/js/story.js").then((S) =>
      S.finishDuel({ duelist: id, won: true, seed: 1 }).then(() => { window.__devFinished = true; })
    );
  }, WREN.id);
  const wonScene = await cutBeat(page, { timeout: 8000 });
  r.expect(opens(wonScene, WREN.scenes.win[0]), "winning it plays the win scene", wonScene?.text);
  if (wonScene) await skipScene(page);
  /* Not awaited directly: a broken dev duel would sit on a reward screen
     forever. Whichever comes first — the duel's end, or something it should
     not have offered. */
  const devEnd = await until(
    page,
    () =>
      document.querySelector(".dg-reward")
        ? "reward"
        : document.querySelector(".dg-cut")
          ? "scene"
          : window.__devFinished
            ? "done"
            : null,
    { timeout: 8000 }
  );
  r.eq(devEnd, "done", "with no reward offered and no ladder-complete scene");
  r.eq(await page.evaluate(progress), before, "and no win written");

  // --- toggling off puts the ladder back ------------------------------------
  await open(page, "battle.html?mode=story");
  r.expect(
    !!(await until(page, () => document.querySelectorAll(".dg-duelist").length === 10, { timeout: 15000 })),
    "the ladder is rebuilt after a reload"
  );
  await clickDev(page, "Unlock all");
  await until(page, () => [...document.querySelectorAll(".dg-duelist")].some((t) => t.classList.contains("is-locked")) || null, {
    timeout: 4000,
  });
  const after = await page.evaluate(ladder);
  r.eq(JSON.stringify(after), JSON.stringify(start), "turning Unlock all off restores the real ladder");

  // --- and nothing was written ----------------------------------------------
  r.eq(await page.evaluate(progress), before, "campaign progress is byte-for-byte unchanged");

  /* AND THE READER CAN SEE A WRITE AT ALL. "Unchanged" is only worth anything
     if `progress()` is reading the record the campaign writes: a reader
     pointed at the wrong key reads null before and null after, and passes
     forever. So make one real write through js/campaign.js — AFTER the
     comparison above — and require the reader to see it. (`before` itself is
     not required to be non-null: a first visit could legitimately have
     written nothing yet.) */
  await page.evaluate(async () => {
    const C = await import("/js/campaign.js");
    const { GUEST_ADDRESS } = await import("/js/loaner.js");
    const { getAddress } = await import("/js/wallet.js");
    C.markSeen("__click-check-probe__", getAddress() ?? GUEST_ADDRESS);
  });
  r.expect((await page.evaluate(progress)) !== before, "the progress reader sees a real campaign write (so 'unchanged' above means something)");

  return r;
}
