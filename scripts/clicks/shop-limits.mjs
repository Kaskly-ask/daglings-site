/**
 * THE SPEND CAP BINDS, THE COOL-DOWN ARRIVES, AND SELF-EXCLUSION CLOSES THE SHOP.
 *
 * `scripts/responsible.test.mjs` proves the arithmetic in js/responsible.js. This
 * proves the parts that only exist on the page, and each one is a control that
 * would be worse than absent if it looked like it worked and did not:
 *
 *   1. THE PANEL IS THERE and shows a cap, a statement and the exclusion options.
 *   2. A CAP ACTUALLY REFUSES A PURCHASE. Set a cap below the pack price and the
 *      Buy button stops leading anywhere, with a reason that names the limit.
 *   3. RAISING IT DOES NOT TAKE EFFECT AT ONCE. This is the whole value of a cap
 *      and the easiest thing to quietly get wrong — a limit you can lift the
 *      moment it binds has never bound.
 *   4. THE COOL-DOWN ARRIVES between packs, in fiat, with no countdown, and with
 *      "Stop for now" as the primary button.
 *   5. SELF-EXCLUSION CLOSES THE SHOP AND TRADING, asks twice first, and does not
 *      touch the free game.
 *
 * (5) is checked against Trading as well as the Shop because the shop's own panel
 * promises it in as many words — "Trading is closed too" — and a promise the site
 * breaks on the next tab is worse than one it never made.
 */
import { acceptAgeGate, open, resetState, stubRate, until, wait, report } from "./harness.mjs";

export const name = "shop: spend cap, cool-down and self-exclusion";

/** Connect the stub wallet and take some packs, without going through checkout. */
async function connectAndStock(page) {
  await page.evaluate(() => document.querySelector(".wallet__btn")?.click());
  await until(page, () => !!document.querySelector(".wallet__addr"), { timeout: 8000 });
  const ok = await page.evaluate(() => {
    const b = [...document.querySelectorAll(".shop__dev")].find((x) => /booster/i.test(x.textContent));
    if (!b) return false;
    b.click();
    return true;
  });
  await until(page, () => document.querySelectorAll(".inv__slot").length > 0, { timeout: 6000 });
  return ok;
}

/**
 * Press Buy and read what happened.
 *
 * THE REFUSAL MUST BE FRESH. `.shop__blocked` survives a repaint once a limit
 * has bound, so reading it after a click proves nothing about the click — a
 * Buy that did nothing at all would still "show the refusal" from last time.
 * So the old one is taken out first, and this waits for either a quote or a
 * refusal to be drawn again BY this press.
 */
async function tryBuy(page) {
  const pressed = await page.evaluate(() => {
    document.querySelector(".shop__blocked")?.remove();
    const b = [...document.querySelectorAll(".shop__cta")].find((x) => /buy/i.test(x.textContent));
    if (!b) return false;
    b.click();
    return true;
  });
  await until(page, () => !!document.querySelector(".quote, .shop__blocked"), { timeout: 4000 });
  return page.evaluate((pressed) => ({
    pressed,
    blocked: document.querySelector(".shop__blocked")?.textContent.trim() ?? null,
    quote: !!document.querySelector(".quote"),
  }), pressed);
}

/** Submit the cap form with a value, as a player would, and wait for the panel to answer. */
async function setCap(page, value) {
  await page.evaluate((v) => {
    document.querySelector(".care__said")?.remove();
    const input = document.querySelector(".care__input");
    input.value = v;
    input.closest("form").requestSubmit();
  }, value);
  await until(page, () => !!document.querySelector(".care__said, .care__pending"), { timeout: 4000 });
}

export async function run(page) {
  const r = report(name);
  await resetState(page);
  await acceptAgeGate(page);
  await stubRate(page, 0.04);
  await open(page, "shop.html");

  const stocked = await connectAndStock(page);
  r.expect(stocked, "the dev server can stock some packs", "is /__assets.json answering?");
  if (!stocked) return r;

  /* --- (1) the panel ------------------------------------------------------ */
  const panel = await until(
    page,
    () => {
      const p = document.getElementById("responsible");
      if (!p) return null;
      return {
        heads: [...p.querySelectorAll(".care__h")].map((h) => h.textContent.trim()),
        hasCapInput: !!p.querySelector(".care__input"),
        excludeButtons: [...p.querySelectorAll(".care__row .btn")].map((b) => b.textContent.trim()),
        caveat: p.querySelector(".care__caveat")?.textContent.trim() ?? null,
        now: [...p.querySelectorAll(".care__now")].map((n) => n.textContent.trim()),
      };
    },
    { timeout: 10000 }
  );
  r.expect(!!panel, "the shop carries a limits panel");
  if (!panel) return r;

  r.expect(
    panel.heads.some((h) => /cap/i.test(h)),
    `there is a spend cap: ${panel.heads.join(" | ")}`
  );
  r.expect(panel.heads.some((h) => /spent/i.test(h)), "there is a purchase statement");
  r.expect(panel.heads.some((h) => /close the shop/i.test(h)), "there is self-exclusion");
  r.expect(panel.hasCapInput, "the cap is settable");
  /* THE CAVEAT IS ON THE PAGE. These are browser-side limits, and a spend cap that
     a private window walks past is worth stating rather than presenting as
     protection. */
  r.expect(
    /this browser/i.test(panel.caveat ?? ""),
    "the panel says the limits are stored in this browser",
    `caveat: ${panel.caveat}`
  );
  r.note(`panel: ${panel.heads.join(" · ")}`);

  /* --- (2) a cap refuses a purchase --------------------------------------- */
  /* $1, which is under the $4 pack. Set through the form, as a player would. */
  await setCap(page, "1");

  const capped = await page.evaluate(() => ({
    now: document.querySelector(".care__now")?.textContent.trim() ?? null,
    said: document.querySelector(".care__said")?.textContent.trim() ?? null,
  }));
  r.expect(
    /\$1\.00 a month/.test(capped.now ?? ""),
    "the cap is set and shown",
    `read: ${capped.now}`
  );
  /* LOWERING IS IMMEDIATE — a first cap is a lowering from none. */
  r.expect(
    /straight away/i.test(capped.said ?? ""),
    "and it applied straight away, because lowering a cap is immediate",
    `read: ${capped.said}`
  );

  let buy = await tryBuy(page);
  r.eq(buy.quote, false, "with a $1 cap, Buy does NOT take a price for a $4 pack");
  r.expect(
    /cap/i.test(buy.blocked ?? ""),
    "and it says which limit stopped it",
    `read: ${buy.blocked}`
  );
  r.expect(
    /\$1\.00/.test(buy.blocked ?? ""),
    "naming the cap itself, so the refusal can be understood",
    `read: ${buy.blocked}`
  );
  r.note(`blocked: ${buy.blocked}`);

  /* --- (3) raising it waits ----------------------------------------------- */
  await setCap(page, "500");

  const raised = await page.evaluate(() => ({
    now: document.querySelector(".care__now")?.textContent.trim() ?? null,
    said: document.querySelector(".care__said")?.textContent.trim() ?? null,
    pending: document.querySelector(".care__pending")?.textContent.trim() ?? null,
  }));
  r.expect(
    /\$1\.00 a month/.test(raised.now ?? ""),
    "THE OLD CAP STILL BINDS — raising one does not apply at once",
    `read: ${raised.now}`
  );
  r.expect(!!raised.pending, "the raise is shown as pending");
  r.expect(
    /\$500\.00/.test(raised.pending ?? ""),
    "naming the new figure and the date it lands on",
    `read: ${raised.pending}`
  );
  /* NO COUNTDOWN. A date, not a ticking number — "don't use countdown timers". */
  r.expect(
    !/\d+:\d\d/.test(raised.pending ?? ""),
    "and it is a date rather than a countdown",
    `read: ${raised.pending}`
  );

  buy = await tryBuy(page);
  r.expect(buy.pressed, "Buy is still there to press while the raise is pending");
  r.eq(buy.quote, false, "and the purchase is still refused while the raise is pending");
  /* NOT JUST "no quote": a Buy that ignored the press would also show no quote.
     The refusal has to be drawn again, and still name the cap that binds. */
  r.expect(
    /cap/i.test(buy.blocked ?? "") && /\$1\.00/.test(buy.blocked ?? ""),
    "…with the refusal said again, naming the $1.00 cap that still binds",
    `read: ${buy.blocked}`
  );

  /* Cancelling a raise is immediate — backing out is never delayed. */
  r.expect(
    await page.evaluate(() => {
      const b = document.querySelector(".care__undo");
      b?.click();
      return !!b;
    }),
    "a pending raise offers a way to cancel it"
  );
  r.expect(
    !!(await until(page, () => !document.querySelector(".care__pending"), { timeout: 4000 })),
    "cancelling the raise is immediate"
  );

  /* Clear the cap for the rest of the flow. Removing is a raise, so it waits —
     which is itself the assertion. */
  await page.evaluate(() => {
    [...document.querySelectorAll(".care__row .btn")]
      .find((b) => /remove cap/i.test(b.textContent))
      ?.click();
  });
  r.expect(
    !!(await until(page, () => !!document.querySelector(".care__pending"), { timeout: 4000 })),
    "REMOVING a cap waits too — it is a raise"
  );

  /* --- (4) the cool-down -------------------------------------------------- */
  /* Three openings inside the window, seeded directly rather than by opening
     three packs: the reveal is covered by pack-reveal.mjs and playing it out
     three times here would add a minute to the suite to test something else. */
  await page.evaluate(async () => {
    const care = await import("./js/responsible.js");
    const { getAddress } = await import("./js/wallet.js");
    const a = getAddress();
    care.recordOpen(a);
    care.recordOpen(a);
    care.recordOpen(a);
  });

  await page.evaluate(() => document.querySelector(".inv__slot")?.click());
  const cool = await until(
    page,
    () => {
      const c = document.querySelector(".cooldown");
      if (!c) return null;
      const buttons = [...c.querySelectorAll("button")].map((b) => ({
        text: b.textContent.trim(),
        primary: b.classList.contains("btn--primary"),
      }));
      return {
        title: c.querySelector(".cooldown__title")?.textContent.trim() ?? null,
        rows: [...c.querySelectorAll(".cooldown__rows dt")].map((d) => d.textContent.trim()),
        values: [...c.querySelectorAll(".cooldown__rows dd")].map((d) => d.textContent.trim()),
        note: c.querySelector(".cooldown__note")?.textContent.trim() ?? null,
        buttons,
        /* Did the pack open anyway, behind it? */
        opening: !!document.querySelector(".opening"),
      };
    },
    { timeout: 10000 }
  );

  r.expect(!!cool, "a fourth pack in ten minutes brings up the cool-down");
  if (cool) {
    r.eq(cool.opening, false, "and the pack has NOT opened behind it");
    r.expect(
      /3 packs in the last 10 minutes/i.test(cool.title ?? ""),
      "it says what just happened",
      `read: ${cool.title}`
    );
    /* IN FIAT, WITH NO KAS. A cost in a unit the buyer does not think in is the
       dark pattern the FTC's Genshin order named. */
    r.expect(
      cool.values.every((v) => /^\$/.test(v) || /\$/.test(v)),
      "every figure on it is in dollars",
      `values: ${cool.values.join(" | ")}`
    );
    r.expect(
      !cool.values.some((v) => /KAS/i.test(v)),
      "and none of them is in KAS",
      `values: ${cool.values.join(" | ")}`
    );
    /* NO PRESSURE, EITHER DIRECTION. */
    r.expect(
      /nothing here expires/i.test(cool.note ?? ""),
      "it says nothing is expiring, rather than implying something is",
      `read: ${cool.note}`
    );
    /* STOP IS THE PRIMARY BUTTON. The one place on the site where restraint gets
       the weight. */
    const primary = cool.buttons.find((b) => b.primary);
    r.expect(
      /stop/i.test(primary?.text ?? ""),
      "and 'Stop for now' is the primary button, not 'Open the pack'",
      `primary was: ${primary?.text}`
    );
    r.expect(
      cool.buttons.some((b) => /open the pack/i.test(b.text)),
      "carrying on is still one tap — it is a brake, not a lock"
    );
    r.note(`cool-down: ${cool.title} | ${cool.values.join(" · ")}`);

    /* Stop, and nothing opens. ASSERTED AS A CLOSE: "no pack opened" alone is
       also what a Stop button that did nothing looks like — or one that was
       not there to press. */
    const stopped = await page.evaluate(() => {
      const b = [...document.querySelectorAll(".cooldown button")].find((x) => /stop/i.test(x.textContent));
      b?.click();
      return !!b;
    });
    r.expect(stopped, "'Stop for now' is there to press");
    r.expect(
      !!(await until(page, () => !document.querySelector(".cooldown"), { timeout: 4000 })),
      "'Stop for now' closes the cool-down"
    );
    r.eq(
      await page.evaluate(() => !!document.querySelector(".opening")),
      false,
      "…without opening the pack"
    );
  }

  /* --- (5) self-exclusion ------------------------------------------------- */
  await page.evaluate(() => {
    [...document.querySelectorAll("#responsible .btn")]
      .find((b) => /^30 days$/i.test(b.textContent.trim()))
      ?.click();
  });
  const confirmBox = await until(
    page,
    () => {
      const c = document.querySelector(".cooldown");
      return c
        ? {
            title: c.querySelector(".cooldown__title")?.textContent.trim() ?? null,
            notes: [...c.querySelectorAll(".cooldown__note")].map((n) => n.textContent.trim()),
          }
        : null;
    },
    { timeout: 8000 }
  );
  /* IT ASKS TWICE, and it is the only thing on the site that does — because it is
     the only thing that cannot be undone. */
  r.expect(!!confirmBox, "excluding asks for confirmation first");
  r.expect(
    /close the shop to yourself 30 days/i.test(confirmBox?.title ?? ""),
    "the confirmation says exactly what it will do",
    `read: ${confirmBox?.title}`
  );
  r.expect(
    confirmBox?.notes.some((n) => /not before|does not lift/i.test(n)),
    "and that it cannot be ended early",
    `notes: ${confirmBox?.notes.join(" | ")}`
  );
  r.expect(
    confirmBox?.notes.some((n) => /duels|free/i.test(n)),
    "and that the free game is unaffected"
  );

  await page.evaluate(() => {
    [...document.querySelectorAll(".cooldown button")]
      .find((b) => /yes, close it/i.test(b.textContent))
      ?.click();
  });

  const closed = await until(
    page,
    () => {
      const shut = document.querySelector(".shop__closed");
      return shut
        ? {
            text: shut.textContent.trim(),
            products: document.querySelectorAll(".shop__product").length,
            panel: !!document.getElementById("responsible"),
          }
        : null;
    },
    { timeout: 10000 }
  );
  r.expect(!!closed, "the shop closes");
  /* NOT JUST A DISABLED BUTTON. Somebody who has asked not to be sold to should
     not be shown a shop. */
  r.eq(closed?.products, 0, "and there are no products on it at all");
  r.eq(closed?.panel, true, "the limits panel stays, so they can see the exclusion");
  r.note(`closed: ${closed?.text}`);

  /* AND TRADING, because the panel promises it. */
  await open(page, "trade.html");
  await page.evaluate(() => document.querySelector(".wallet__btn")?.click());
  const tradeShut = await until(
    page,
    () => document.querySelector(".trade__closed")?.textContent.trim() ?? null,
    { timeout: 10000 }
  );
  r.expect(
    !!tradeShut,
    "trading is closed too, which is what the shop's panel promised",
    "trade.html rendered normally"
  );

  /* AND THE FREE GAME IS UNTOUCHED. */
  await open(page, "battle.html");
  r.eq(
    await page.evaluate(() => !!document.querySelector("#dg-battle .dg-table")),
    true,
    "the battle board still deals — self-exclusion never touches the free game"
  );

  return r;
}
