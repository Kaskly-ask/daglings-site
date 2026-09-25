/**
 * The longest click chain on the site: buy a pack, take a quote, confirm, then
 * open it and reveal all ten cards.
 *
 * TWO THINGS MAKE THIS EASY TO TEST BADLY.
 *
 * The rate is fetched from CoinGecko, so the harness serves it locally — a
 * check that needs the internet goes red for reasons nobody here can fix, and
 * a fixed rate makes every quote figure deterministic.
 *
 * The reveal is CLICK-DRIVEN, one card per click on the stage (HANDOFF §16
 * already warns that a script which only waits measures an empty grid and
 * concludes the layout is broken). So this clicks once per card and asserts the
 * count goes up each time, which is the only way to catch a reveal that stalls
 * halfway.
 */
import { acceptAgeGate, open, resetState, stubRate, until, wait, report, clickUntil } from "./harness.mjs";

export const name = "pack purchase → quote → confirm → open → reveal";

export async function run(page) {
  const r = report(name);
  await resetState(page);
  /* shop.html is 18+ (js/agegate.js) and builds nothing until the gate is
     answered. This flow is about what is behind it;
     scripts/clicks/shop-agegate.mjs is the one that tests the gate itself. */
  await acceptAgeGate(page);
  await stubRate(page, 0.04);
  await open(page, "shop.html", { settle: 2600 });

  // --- connect, because everything here needs a wallet ---------------------
  await page.evaluate(() => document.querySelector(".wallet__btn")?.click());
  await until(page, () => !!document.querySelector(".wallet__addr"), { timeout: 6000 });

  // --- the price has to land before Buy is offered -------------------------
  const priced = await until(
    page,
    () => {
      const b = [...document.querySelectorAll(".shop__cta")].find((x) => /buy/i.test(x.textContent));
      return b && !b.disabled ? b.textContent.trim() : null;
    },
    { timeout: 12000 }
  );
  r.expect(!!priced, "the Buy button enables once a price is on screen");
  if (!priced) return r;

  const before = await page.evaluate(() => ({
    packs: document.querySelectorAll(".inv__slot").length,
    count: document.querySelector(".inv__count")?.textContent?.trim() ?? null,
  }));

  // --- Buy → a quote panel -------------------------------------------------
  await page.evaluate(() => {
    [...document.querySelectorAll(".shop__cta")].find((x) => /buy/i.test(x.textContent))?.click();
  });

  const quote = await until(
    page,
    () => {
      const panel = document.querySelector(".quote");
      if (!panel) return null;
      const confirm = [...panel.querySelectorAll("button")].find((b) => /confirm/i.test(b.textContent));
      return confirm
        ? {
            amount: panel.querySelector(".quote__amount")?.textContent.trim() ?? null,
            exact: panel.querySelector(".quote__exact")?.textContent.trim() ?? null,
            hasCancel: !!panel.querySelector(".quote__cancel"),
          }
        : null;
    },
    { timeout: 8000 }
  );
  r.expect(!!quote, "Buy opens a quote panel with a Confirm button");
  if (!quote) return r;

  r.expect(
    /\d/.test(quote.amount ?? ""),
    "the quote names a KAS amount",
    `amount read ${JSON.stringify(quote.amount)}`
  );
  r.expect(quote.hasCancel, "the quote offers Cancel as well as Confirm");

  /* Cancel first, and assert it actually dismisses — a quote you cannot back
     out of is a worse bug than one that will not open, because by then the
     reader has committed to nothing and cannot say so. */
  await page.evaluate(() => document.querySelector(".quote__cancel")?.click());
  const cancelled = await until(page, () => !document.querySelector(".quote"), { timeout: 4000 });
  r.expect(!!cancelled, "Cancel dismisses the quote");

  // --- buy again and go through with it ------------------------------------
  await page.evaluate(() => {
    [...document.querySelectorAll(".shop__cta")].find((x) => /buy/i.test(x.textContent))?.click();
  });
  await until(page, () => !!document.querySelector(".quote button"), { timeout: 8000 });

  await page.evaluate(() => {
    const panel = document.querySelector(".quote");
    [...panel.querySelectorAll("button")].find((b) => /confirm/i.test(b.textContent))?.click();
  });

  const bought = await until(
    page,
    (n) => document.querySelectorAll(".inv__slot").length > n,
    { timeout: 10000, arg: before.packs }
  );
  r.expect(
    !!bought,
    "confirming credits a pack to the inventory",
    `slots stayed at ${before.packs}`
  );
  if (!bought) return r;

  const gone = await until(page, () => !document.querySelector(".quote"), { timeout: 4000 });
  r.expect(!!gone, "the quote panel closes once paid");

  // --- open the pack -------------------------------------------------------
  await page.evaluate(() => document.querySelector(".inv__slot")?.click());

  const overlay = await until(page, () => !!document.querySelector(".opening__unopened"), {
    timeout: 8000,
  });
  r.expect(!!overlay, "tapping a pack opens the opening overlay, sealed");
  if (!overlay) return r;

  // Stage 1 is a sealed pack with its own button. Tapping it starts the tear.
  await page.evaluate(() => document.querySelector(".opening__unopened")?.click());

  const dealt = await until(page, () => !!document.querySelector(".opening__grid"), {
    timeout: 15000,
  });
  r.expect(!!dealt, "the pack tears and deals out to a grid");
  if (!dealt) return r;

  /* --- reveal every card, one click each ---------------------------------
     PACK_SIZE is 10 and is read from the page rather than typed here, so this
     cannot quietly stop covering the whole pack if the pack size changes. */
  const packSize = await page.evaluate(async () => (await import("/js/roll.js")).PACK_SIZE);
  r.expect(packSize > 0, "PACK_SIZE is readable from the roll engine");

  /* POLL FOR EACH CARD, never a fixed sleep. Each reveal runs an animation
     whose length depends on the finish — a holo pauses to shine, a gold longer
     still — and the whole suite shares one browser, so a flat wait that is
     comfortable alone is not comfortable under load. This flow failed about
     one full-suite run in three on a 700ms wait, and passed every time it was
     run by itself, which is the signature of exactly that. */
  const countRevealed = () =>
    page.evaluate(() => document.querySelectorAll(".opening__landed, .opening__slot .dc-card").length);

  let revealed = await countRevealed();
  for (let i = 0; i < packSize && revealed < packSize; i++) {
    /* RE-CLICK, do not click once and wait. `onAdvance` in js/open.js ignores
       a stage click while `busy` — mid-flight of the previous card — so a
       single click can be swallowed and never lands at all. That is right for
       the page and fatal for a script that then waits for a card it never
       asked for: this flow failed one full-suite run in three that way, and
       passed every time it ran alone, because alone the animations had already
       settled. */
    const grew = await clickUntil(
      page,
      ".opening__stage",
      (n) => {
        const c = document.querySelectorAll(".opening__landed, .opening__slot .dc-card").length;
        return c > n ? c : null;
      },
      { tries: 14, gap: 450, arg: revealed }
    );
    if (grew == null) break; // genuinely stuck, not merely slow
    revealed = grew;
  }

  r.eq(revealed, packSize, `all ${packSize} cards reveal, one click at a time`);

  const summary = await until(page, () => !!document.querySelector(".opening__summary"), {
    timeout: 8000,
  });
  r.expect(!!summary, "the summary bar appears once the pack is fully revealed");

  const tally = await page.evaluate(
    () => document.querySelector(".opening__tally")?.textContent.trim() ?? null
  );
  r.expect(!!tally, "the summary says what was in the pack", `tally was ${JSON.stringify(tally)}`);
  r.note(`revealed ${revealed}/${packSize}; tally: ${tally}`);

  // --- and the pack is spent ----------------------------------------------
  await page.evaluate(() => {
    [...document.querySelectorAll("button")].find((b) => /^done$/i.test(b.textContent.trim()))?.click();
  });
  await wait(900);
  const after = await page.evaluate(() => document.querySelectorAll(".inv__slot").length);
  r.expect(
    after === before.packs,
    "opening consumes the pack",
    `inventory went ${before.packs} → bought → ${after}`
  );

  return r;
}
