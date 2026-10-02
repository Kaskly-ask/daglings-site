/**
 * Story Mode: the mode switch, the opening, the ladder, and starting a duel.
 *
 * WHAT A PLAYER WOULD NOTICE, in the order they would notice it: the Battle tab
 * offers two modes; Story shows the opening once; the ladder shows ten
 * opponents with only the first one open and the last one a silhouette; tapping
 * the first plays their intro; answering it deals a duel against THEM — their
 * name on the rival HUD, their difficulty in the panel, their deck on the table.
 *
 * THE ASSERTION MOST WORTH HAVING is the last one. Everything before it could
 * pass with the ladder wired to nothing: it is `dealt against the duelist the
 * player picked` that fails if the campaign deck, the tier or the portrait is
 * not actually reaching the board — which is the whole join between the story
 * and the game.
 *
 * Seeded by the ladder's own "Use a dev deck" link (dev server only): the
 * campaign refuses to start without a legal 50-card deck of owned cards, and
 * collecting one by hand is fifty clicks. That link is itself under test here.
 */
import { readFileSync } from "node:fs";
import { open, resetState, until, wait, report, cutBeat } from "./harness.mjs";

/* The first line is read from the data, not typed here: a rewrite of the
   dialogue doc must not fail this flow for saying something new. What it
   checks is that the scene plays the line the script gives it. */
const PELL = JSON.parse(readFileSync(new URL("../../data/campaign.json", import.meta.url), "utf8")).duelists[0];

export const name = "story: ladder, opening, and starting a duel";

/* Nothing here asserts motion; story-staging.mjs is the flow that runs the
   cutscenes at full motion. */
export const reducedMotion = true;

const ladderState = () => ({
  modes: [...document.querySelectorAll("#dg-modes .pill")].map((b) => b.textContent.trim()),
  on: [...document.querySelectorAll("#dg-modes .pill")]
    .filter((b) => b.getAttribute("aria-pressed") === "true")
    .map((b) => b.textContent.trim()),
  storyShown: document.getElementById("dg-story") && !document.getElementById("dg-story").hidden,
  duelShown: document.getElementById("dg-duel") && !document.getElementById("dg-duel").hidden,
  tiles: [...document.querySelectorAll(".dg-duelist")].map((t) => ({
    name: t.querySelector(".dg-duelist__name")?.textContent ?? "",
    state: t.querySelector(".dg-duelist__state")?.textContent ?? "",
    locked: t.classList.contains("is-locked"),
    concealed: t.classList.contains("is-concealed"),
    clickable: t.tagName === "BUTTON",
  })),
  notice: document.querySelector(".dg-story__notice")?.textContent.trim() ?? "",
});

/* `cutBeat` (harness.mjs) waits for the typewriter to finish before reading a
   beat. This one reads the box as it stands, for the loop that clicks through
   looking for the player's own line. */
const cutState = () => {
  const cut = document.querySelector(".dg-cut");
  if (!cut) return null;
  return {
    choice: cut.querySelector(".dg-cut__choice:not([hidden])")?.textContent.trim() ?? null,
  };
};

export async function run(page) {
  const r = report(name);
  await resetState(page);

  /* --- NO DECK, WHICH IS WHERE EVERY NEW PLAYER STARTS --------------------
     The campaign will not deal without a legal 50-card deck of owned cards, so
     the first thing the ladder has to do well is say so and offer a way out.
     Checked before seeding anything, because after seeding this state is
     unreachable. */
  await open(page, "battle.html?mode=story");
  await until(page, () => document.querySelectorAll("#dg-modes .pill").length > 0, { timeout: 12000 });
  const noDeck = await until(
    page,
    () => {
      const box = document.querySelector(".dg-story__notice");
      if (!box || box.hidden) return null;
      return {
        text: box.textContent.replace(/\s+/g, " ").trim(),
        links: [...box.querySelectorAll("a,button")].map((a) => a.textContent.trim()),
        hrefs: [...box.querySelectorAll("a")].map((a) => a.getAttribute("href")),
      };
    },
    { timeout: 15000 }
  );
  r.expect(!!noDeck, "a wallet with no deck is told so on the ladder");
  if (noDeck) {
    r.expect(
      /need a deck|connect a wallet/i.test(noDeck.text),
      "in words",
      `read ${JSON.stringify(noDeck.text.slice(0, 90))}`
    );
    r.note(`no-deck notice: ${JSON.stringify(noDeck.text.slice(0, 90))}`);
    r.note(`offers: ${noDeck.links.join(" | ")}`);
    r.expect(
      noDeck.links.some((l) => /dev deck/i.test(l)),
      "and offered a dev deck on the dev server",
      `offers: ${noDeck.links.join(" | ")}`
    );
  }

  /* AND IT WORKS: one tap goes from nothing to a playable ladder. This is the
     assertion worth having — a link that seeds a wallet but leaves the ladder
     still saying "you need a deck" would look right and be useless. */
  await page.evaluate(() =>
    [...document.querySelectorAll(".dg-story__notice button")]
      .find((b) => /dev deck/i.test(b.textContent))
      ?.click()
  );
  const playable = await until(
    page,
    () => {
      const box = document.querySelector(".dg-story__notice");
      const tiles = document.querySelectorAll('.dg-duelist[data-duelist]').length;
      return (!box || box.hidden) && tiles > 0 ? tiles : null;
    },
    { timeout: 25000 }
  );
  r.expect(!!playable, "the dev deck link clears the way to play");

  /* AND WHAT IT LEFT IS WHAT THE CAMPAIGN NEEDS: a connected wallet whose
     ACTIVE deck is a legal fifty. This used to be followed by a second seeding
     through deck.html?demo=60&demodeck=50 "to be sure", which would have hidden
     a dev deck that looked playable and was not. */
  const active = await page.evaluate(async () => {
    const { activeDeckSpecs } = await import("./js/decks.js");
    const { getAddress, getHoldings } = await import("./js/wallet.js");
    const res = activeDeckSpecs(getAddress(), await getHoldings());
    return { connected: !!getAddress(), ok: res.ok, n: res.specs?.length ?? 0, reason: res.reason ?? null };
  });
  r.expect(active.connected, "the dev deck connects a wallet");
  r.expect(active.ok && active.n === 50, "and makes a legal 50-card deck the active one", active.reason ?? `${active.n} cards`);

  // --- the mode switch -----------------------------------------------------
  await open(page, "battle.html");
  let s = await until(page, () => {
    const pills = document.querySelectorAll("#dg-modes .pill");
    return pills.length ? true : null;
  }, { timeout: 12000 });
  r.expect(!!s, "the battle tab offers a mode switch");
  if (!s) return r;

  s = await page.evaluate(ladderState);
  r.eq(s.modes.join(","), "Quick Duel,Story", "both modes are offered, in order");
  r.eq(s.on[0], "Quick Duel", "Quick Duel is the default");
  r.expect(s.duelShown, "the board is showing in Quick Duel");
  r.expect(!s.storyShown, "and the ladder is not");

  // --- opening the story ---------------------------------------------------
  await page.evaluate(() => {
    [...document.querySelectorAll("#dg-modes .pill")].find((b) => b.textContent.trim() === "Story")?.click();
  });

  /* THE OPENING PLAYS ONCE, the first time Story is opened — not on page load,
     which would ambush someone who came for a quick duel. */
  const opening = await cutBeat(page);
  r.expect(!!opening, "the opening cutscene plays the first time Story is opened");
  if (opening) {
    r.expect(opening.caption, "it is a caption scene, with no speaker", `who read ${JSON.stringify(opening.who)}`);
    r.expect(opening.hasSkip, "Skip is available from the first frame");
    r.expect(
      /november|2021|block/i.test(opening.text),
      "it opens on the scripted first caption",
      `text read ${JSON.stringify(opening.text)}`
    );
    r.note(`opening line: ${JSON.stringify(opening.text.slice(0, 60))}`);
    await page.evaluate(() => document.querySelector(".dg-cut__skip")?.click());
  }
  r.expect(
    !!(await until(page, () => !document.querySelector(".dg-cut"), { timeout: 4000 })),
    "Skip closes the scene"
  );

  // --- the ladder ----------------------------------------------------------
  const built = await until(page, () => document.querySelectorAll(".dg-duelist").length > 0, {
    timeout: 12000,
  });
  s = await page.evaluate(ladderState);
  r.expect(!!built, "the ladder renders its duelists", `notice read ${JSON.stringify(s.notice)}`);
  if (!built) return r;
  r.expect(s.storyShown, "the ladder is showing");
  r.expect(!s.duelShown, "and the board is put away");
  r.eq(s.tiles.length, 10, "ten duelists on the ladder");
  r.eq(s.tiles[0].name, "Pell", "the first rung is Pell");
  r.expect(s.tiles[0].clickable, "the first rung can be challenged");
  r.expect(!s.tiles[0].locked, "and is not locked");

  r.expect(s.tiles[1].locked, "the second rung is locked until the first is beaten");
  r.expect(
    /beat pell/i.test(s.tiles[1].state),
    "and says who to beat first",
    `state read ${JSON.stringify(s.tiles[1].state)}`
  );

  /* WREN IS A SILHOUETTE, not a locked portrait. The dialogue doc's own rule:
     hidden until 1-9 are beaten, so the tile must not carry his name. */
  const last = s.tiles[9];
  r.expect(last.concealed, "the tenth rung is concealed, not merely locked");
  r.expect(
    !/wren|achterberg/i.test(last.name),
    "and does not give away who it is",
    `name read ${JSON.stringify(last.name)}`
  );
  r.expect(!s.notice, "nothing is in the way of playing", `notice read ${JSON.stringify(s.notice)}`);

  /* --- REPLAY INTRO -------------------------------------------------------
     Not dev-only and not hidden once the opening has been seen: it is a piece
     of the story and people will want to watch it again. It must play the
     scene WITHOUT touching progress — un-seeing the opening would make it
     ambush them on the next visit. */
  const replayed = await page.evaluate(() => {
    const b = [...document.querySelectorAll("#dg-story button")].find((x) =>
      /replay intro/i.test(x.textContent)
    );
    if (!b) return false;
    b.click();
    return true;
  });
  r.expect(replayed, "the ladder offers Replay intro");
  const again = await cutBeat(page);
  r.expect(!!again, "and it plays the opening again");
  r.expect(
    /november|2021|block/i.test(again?.text ?? ""),
    "from the top",
    `text read ${JSON.stringify(again?.text)}`
  );
  await page.evaluate(() => document.querySelector(".dg-cut__skip")?.click());
  await until(page, () => !document.querySelector(".dg-cut"), { timeout: 4000 });
  const seenAfter = await page.evaluate(async () => {
    const C = await import("./js/campaign.js");
    return C.hasSeen("opening");
  });
  r.expect(seenAfter, "and replaying leaves the seen flag alone");

  /* --- THE SEEN FLAG IS PER WALLET ----------------------------------------
     Two wallets on one browser are two players on one browser. A global flag
     would mean the second one never gets the opening — and progress is keyed
     by address for the same reason, so this is the cheap check that the key is
     actually being used. */
  const perWallet = await page.evaluate(async () => {
    const C = await import("./js/campaign.js");
    const { getAddress } = await import("./js/wallet.js");
    const mine = getAddress();
    const other = "kaspa:qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqother";
    return {
      mine: C.hasSeen("opening", mine),
      other: C.hasSeen("opening", other),
    };
  });
  r.expect(perWallet.mine, "this wallet has seen the opening");
  r.expect(!perWallet.other, "a different wallet on the same browser has not");
  /* "Progress does not leak between wallets" used to be asserted here, as
     `beatenMine === beatenOther || !beatenOther` — true whenever nobody has
     beaten anyone, which on this ladder is always. It moved to story-reward.mjs,
     right after a real win, where there is finally something to leak. */

  // --- the intro scene -----------------------------------------------------
  await page.evaluate(() => document.querySelector('[data-duelist="pell"]')?.click());
  const intro = await cutBeat(page);
  r.expect(!!intro, "challenging a duelist plays their intro");
  if (intro) {
    r.expect(intro.hasPortrait, "the duelist's portrait is on screen");
    r.eq(intro.who, "Pell", "the speaker is named");
    r.expect(
      intro.text.slice(0, 24) === PELL.scenes.intro[0].text.slice(0, 24),
      "and says their scripted first line",
      `text read ${JSON.stringify(intro.text)}`
    );
  }

  /* Advance to the player's own line. It is rendered as a CHOICE BUTTON, not
     as a fourth voice — the doc calls it the player's silent prompt. */
  let choice = null;
  for (let i = 0; i < 14 && !choice; i++) {
    await page.evaluate(() => document.querySelector(".dg-cut")?.click());
    await wait(320);
    choice = (await page.evaluate(cutState))?.choice ?? null;
  }
  r.expect(!!choice, "the player's own line is offered as a choice button");
  r.note(`choice: ${JSON.stringify(choice)}`);

  // --- and it deals a duel against THEM ------------------------------------
  await page.evaluate(() => document.querySelector(".dg-cut__choice")?.click());
  await wait(500);
  // The scene may have one more beat after the choice; click through to the end.
  for (let i = 0; i < 10; i++) {
    const still = await page.evaluate(() => !!document.querySelector(".dg-cut"));
    if (!still) break;
    await page.evaluate(() => document.querySelector(".dg-cut")?.click());
    await wait(320);
  }

  const duel = await until(
    page,
    () => {
      const hud = document.getElementById("dg-hud-1");
      if (!hud || document.getElementById("dg-duel")?.hidden) return null;
      return {
        rival: hud.querySelector(".dg-who")?.textContent ?? "",
        face: hud.querySelector(".dg-who__face")?.getAttribute("src") ?? null,
        opponent: document.getElementById("dg-difficulty")?.textContent ?? "",
        tiers: document.querySelectorAll(".dg-tiers .pill").length,
        leave: document.querySelector('[data-act="story-leave"]')?.textContent ?? null,
        hand: document.querySelectorAll("#dg-hand .dc-card").length,
      };
    },
    { timeout: 15000 }
  );

  r.expect(!!duel, "answering the intro deals the duel");
  if (duel) {
    r.expect(/Pell/.test(duel.rival), "the rival is the duelist", `HUD read ${JSON.stringify(duel.rival)}`);
    r.expect(
      /LabTech_Pell/.test(duel.face ?? ""),
      "their portrait is on the rival HUD",
      `src read ${JSON.stringify(duel.face)}`
    );
    r.expect(
      /Pell/.test(duel.opponent) && /Easy/i.test(duel.opponent),
      "the panel names them and the difficulty they play at",
      `panel read ${JSON.stringify(duel.opponent.replace(/\s+/g, " ").slice(0, 90))}`
    );
    /* The difficulty PICKER is gone. In a campaign duel the tier is the
       duelist's, so offering the control would be offering one that does
       nothing — the failure this whole suite exists to catch. */
    r.eq(duel.tiers, 0, "the difficulty picker is not offered in a campaign duel");
    r.expect(!!duel.leave, "there is a way back out of the duel");
    r.expect(duel.hand > 0, "and a hand was dealt", `hand had ${duel.hand} cards`);
  }

  // --- the mode is remembered ---------------------------------------------
  await open(page, "battle.html");
  r.expect(
    !!(await until(page, () => document.querySelectorAll(".dg-duelist").length > 0, { timeout: 12000 })),
    "the ladder is rebuilt after a reload"
  );
  const back = await page.evaluate(ladderState);
  r.eq(back.on[0], "Story", "the chosen mode is remembered across a reload");
  r.expect(back.storyShown, "it comes back to the ladder");
  /* The opening has been seen, so nothing should START playing — a negative,
     so it needs a window to show itself in. */
  const replayedAnyway = await until(page, () => !!document.querySelector(".dg-cut") || null, { timeout: 1200 });
  r.expect(!replayedAnyway, "and the opening does not play a second time");

  return r;
}
