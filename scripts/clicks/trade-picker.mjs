/**
 * The trade picker: choose cards, watch the tally, post the offer.
 *
 * The picker's selection lives OUTSIDE the render (`picked`, keyed by serial)
 * so that cards chosen on page 1 survive a look at page 4. That is the bit
 * worth testing: re-rendering the grid must not lose what is selected, and
 * `aria-pressed` must keep telling the truth about it, because the whole grid
 * is a set of toggle buttons and nothing else says which are on.
 */
import { acceptAgeGate, open, resetState, until, report } from "./harness.mjs";

export const name = "trade picker select / tally / post";

const pickerState = () => ({
  cards: document.querySelectorAll(".picker .mini, .picker > *").length,
  pressed: [...document.querySelectorAll(".picker [aria-pressed]")].filter(
    (n) => n.getAttribute("aria-pressed") === "true"
  ).length,
  tally: document.querySelector(".picker__tally")?.textContent.trim() ?? null,
  canPost: !![...document.querySelectorAll("button")].find(
    (b) => /post offer/i.test(b.textContent) && !b.disabled
  ),
});

export async function run(page) {
  const r = report(name);
  await resetState(page);
  /* trade.html is 18+ (js/agegate.js) and builds nothing until the gate is
     answered. This flow is about the picker behind it;
     scripts/clicks/shop-agegate.mjs tests the gate itself. */
  await acceptAgeGate(page);
  await open(page, "trade.html?view=create");

  // --- connect, or the picker shows the empty state ------------------------
  await page.evaluate(() => {
    const inNav = document.querySelector(".wallet__btn");
    if (inNav) return inNav.click();
    [...document.querySelectorAll("button")].find((b) => /connect wallet/i.test(b.textContent))?.click();
  });
  r.expect(!!(await until(page, () => !!document.querySelector(".wallet__addr"), { timeout: 8000 })), "the wallet connects");

  const have = await until(page, () => document.querySelectorAll(".picker [aria-pressed]").length > 0, {
    timeout: 8000,
  });
  r.expect(!!have, "the picker lists the wallet's cards as selectable");
  if (!have) {
    r.note(await page.evaluate(() => document.body.textContent.replace(/\s+/g, " ").slice(0, 240)));
    return r;
  }

  const start = await page.evaluate(pickerState);
  r.eq(start.pressed, 0, "nothing is selected to begin with");
  r.expect(!start.tally, "no tally until something is picked", `tally said ${start.tally}`);

  // --- select two ----------------------------------------------------------
  const serials = await page.evaluate(() => {
    const nodes = [...document.querySelectorAll(".picker [aria-pressed]")].slice(0, 2);
    nodes.forEach((n) => n.click());
    return nodes.map((n) => n.querySelector(".mini__serial")?.textContent ?? "?");
  });
  await until(page, () => /2 selected/i.test(document.querySelector(".picker__tally")?.textContent ?? "") || null, { timeout: 4000 });

  let s = await page.evaluate(pickerState);
  r.eq(s.pressed, 2, "two taps select two cards");
  r.expect(
    /2 selected/i.test(s.tally ?? ""),
    "the tally counts what is selected",
    `tally read ${JSON.stringify(s.tally)}`
  );
  r.expect(s.canPost, "Post offer is available once cards are picked");
  r.note(`picked ${serials.join(", ")}`);

  // --- deselect one --------------------------------------------------------
  /* The grid re-renders on every pick, so this also proves the selection is
     not being rebuilt from the DOM it just replaced. */
  await page.evaluate(() => {
    [...document.querySelectorAll(".picker [aria-pressed='true']")][0]?.click();
  });
  await until(page, () => /1 selected/i.test(document.querySelector(".picker__tally")?.textContent ?? "") || null, { timeout: 4000 });
  s = await page.evaluate(pickerState);
  r.eq(s.pressed, 1, "tapping a selected card deselects it");
  r.expect(
    /1 selected/i.test(s.tally ?? ""),
    "the tally follows a deselection",
    `tally read ${JSON.stringify(s.tally)}`
  );

  // --- post the offer ------------------------------------------------------
  const posted = await page.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find((x) => /post offer/i.test(x.textContent));
    if (!b || b.disabled) return false;
    b.click();
    return true;
  });
  r.expect(posted, "Post offer is clickable with a selection");

  /* POSTING OPENS THE TRADE ROOM — `go({ view: "room", id })`. This is the
     assertion that caught the shadowed `go` (HANDOFF §26): the trade was being
     created in the store while the reader stayed on the create form with
     `?page=[object Object]` in the URL and no feedback at all, which is
     indistinguishable from a dead button. Checking the URL and the heading,
     not just "something happened", is what made it visible. */
  const landed = await until(
    page,
    () => {
      const params = new URLSearchParams(location.search);
      const view = params.get("view");
      if (view === "create") return null; // still waiting, or broken
      return {
        view,
        id: params.get("id"),
        page: params.get("page"),
        heading: document.querySelector("h2, h3")?.textContent.trim() ?? null,
      };
    },
    { timeout: 6000 }
  );

  if (!landed) {
    const stuck = await page.evaluate(() => ({
      url: location.search,
      status: document.querySelector(".statusbar")?.textContent.trim() ?? null,
    }));
    r.expect(false, "posting leaves the create view", `still on ${stuck.url}, status: ${stuck.status}`);
    return r;
  }

  r.eq(landed.view, "room", "posting opens the trade room");
  r.expect(!!landed.id, "the room is opened for the trade that was just made", `id was ${landed.id}`);
  r.expect(
    landed.page == null,
    "the picker's page number does not ride along into the room",
    `?page=${landed.page}`
  );
  r.note(`after posting: view=${landed.view}, id=${landed.id}, heading "${landed.heading}"`);

  // And the trade is real: it shows up as one of yours on the board.
  await open(page, "trade.html?view=board");
  const onBoard = (await until(page, () => document.querySelectorAll(".listing").length || null, { timeout: 6000 })) ?? 0;
  r.expect(onBoard > 0, "the posted offer is listed on the board", `found ${onBoard} listings`);

  return r;
}
