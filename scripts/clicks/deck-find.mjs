/**
 * The deck builder's Find box: it filters the collection, and it is a filter.
 *
 * Added for a roster past 130 species (HANDOFF §38). What a player expects:
 *
 *   1. Typing a species' name leaves only that species in the collection, and
 *      the count says how many of how many.
 *   2. It is a FILTER, so CLAUDE.md's paging rules hold: filter → sort →
 *      paginate, and a filter change goes back to page 1 (replaceState).
 *   3. TYPING KEEPS THE CURSOR. The box must still have focus after a letter,
 *      with the letters in it — a pane rebuilt per keystroke would drop focus,
 *      and on a phone the keyboard with it.
 *   4. A miss says so; clearing brings back everything.
 *   5. Tapping a found card still adds it to the deck.
 */
import { open, resetState, until, report } from "./harness.mjs";

export const name = "deck builder: find box filters the collection, keeps focus, resets the page";
export const reducedMotion = true;

const read = () => {
  const pane = document.querySelector(".pane--collection");
  return {
    box: !!pane?.querySelector("input[type=search]"),
    focused: document.activeElement === pane?.querySelector("input[type=search]"),
    value: pane?.querySelector("input[type=search]")?.value ?? null,
    names: [...(pane?.querySelectorAll(".dkcard .dc-name__name") ?? [])].map((n) => n.textContent.trim()),
    count: pane?.querySelector(".pane__count")?.textContent.trim() ?? null,
    empty: pane?.querySelector(".empty")?.textContent.trim() ?? null,
    cpage: new URL(location.href).searchParams.get("cpage"),
    pager: !!pane?.querySelector(".pager"),
  };
};

export async function run(page) {
  const r = report(name);
  await resetState(page);

  /* 120 holdings: three pages of collection, so there is a page 2 to leave. */
  await open(page, "deck.html?tab=build&demo=120");
  await until(page, () => !!document.querySelector(".wallet__addr"), { timeout: 8000 });
  /* The builder draws after the stub connects; press "Start a deck" once it is
     there (polled, not slept on). */
  await until(page, () => {
    const start = [...document.querySelectorAll("button")].find((b) => /start a deck/i.test(b.textContent.trim()));
    if (start) start.click();
    return start || document.querySelector(".pane--collection .dkcard") ? true : null;
  }, { timeout: 8000 });
  const ready = await until(page, () => document.querySelectorAll(".pane--collection .dkcard").length > 0, { timeout: 8000 });
  r.expect(!!ready, "the builder shows the collection");
  if (!ready) return r;

  const before = await page.evaluate(read);
  r.expect(before.box, "the collection pane has a find box");
  r.eq(before.count, "120 cards", "the count is the whole collection before anything is typed");
  r.expect(before.pager, "120 cards page, so there is a page 2 to be on");

  /* Go to page 2, so the reset to page 1 is something that can fail. */
  await page.evaluate(() => {
    const next = [...document.querySelectorAll(".pane--collection .pager button, .pane--collection .pager a")].find((b) => b.textContent.trim() === "2");
    next?.click();
  });
  const on2 = await until(page, () => new URL(location.href).searchParams.get("cpage") === "2" || null, { timeout: 4000 });
  r.expect(!!on2, "the pager moved to page 2");

  /* The first name in the collection, typed one key at a time as a person does. */
  const target = before.names[0];
  await page.focus(".pane--collection input[type=search]");
  await page.keyboard.type(target.toLowerCase(), { delay: 20 });
  const found = await until(page, (t) => {
    const s = document.querySelectorAll(".pane--collection .dkcard .dc-name__name");
    return s.length && [...s].every((n) => n.textContent.trim() === t) ? true : null;
  }, { timeout: 4000, arg: target });
  const after = await page.evaluate(read);
  r.expect(!!found, `typing "${target}" leaves only ${target} cards`, `names: ${after.names.slice(0, 6).join(", ")}`);
  r.expect(/^\d+ of 120 cards$/.test(after.count ?? ""), "the count says how many of how many", `read ${after.count}`);
  r.eq(after.value, target.toLowerCase(), "every letter typed is in the box");
  r.eq(after.focused, true, "the box still has focus after typing — the pane was not rebuilt under it");
  r.eq(after.cpage ?? "1", "1", "a filter change goes back to page 1");

  /* 5: a found card still adds to the deck. */
  await page.evaluate(() => document.querySelector(".pane--collection .dkcard .dc-card[role=button]")?.click());
  const added = await until(page, () => document.querySelectorAll(".pane--deck .dkcard").length === 1 || null, { timeout: 4000 });
  r.expect(!!added, "tapping a found card adds it to the deck");
  const stillFiltered = await page.evaluate(read);
  r.eq(stillFiltered.value, target.toLowerCase(), "…and the find box keeps its text through that re-render");

  /* 4: a miss, then clear. */
  await page.evaluate(() => {
    const box = document.querySelector(".pane--collection input[type=search]");
    box.value = "zzzz-no-such-dagling";
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const miss = await page.evaluate(read);
  r.expect(/Nothing in your collection matches/.test(miss.empty ?? ""), "a miss says so", `read ${miss.empty}`);
  r.eq(miss.names.length, 0, "…and shows no cards");
  await page.evaluate(() => {
    const box = document.querySelector(".pane--collection input[type=search]");
    box.value = "";
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const cleared = await page.evaluate(read);
  r.eq(cleared.count, "120 cards", "clearing the box brings back the whole collection");
  return r;
}
