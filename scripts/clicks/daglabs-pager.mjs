/**
 * Daglabs is PAGED: 50 cells a page, in collection order, the page in the URL,
 * the deck builder's pager above and below the grid, and the search and the
 * type filter applying across every page.
 *
 *   1. page 1 is cells #001–#050, and a pager sits above AND below the grid
 *      (checked at phone width, where the brief asked for both);
 *   2. `?page=3` in a link lands on page 3 — its first cell is #101;
 *   3. Next moves to page 2 and writes it into the URL; Back returns to page 1;
 *   4. a type filter pages across the whole roster (every cell it shows is that
 *      type, and the count is the whole match, not one page of it);
 *   5. the search finds a species you can see by name, and a SILHOUETTE only by
 *      its number — its name must not find it (the discovery rule).
 *
 * No wallet is connected, so every final species is a silhouette and every
 * provisional one is face-up: both kinds are on the page to check.
 */
import { open, resetState, until, report } from "./harness.mjs";

export const name = "daglabs: paged grid, pager top and bottom, search and filters across pages";
export const reducedMotion = true;

const read = () => {
  const cells = [...document.querySelectorAll("#daglabs-grid .labcell")];
  const numberOf = (c) => c?.querySelector(".dc-footer__left")?.textContent.match(/· (\d{3}) ·/)?.[1] ?? null;
  return {
    url: location.search,
    cells: cells.length,
    first: numberOf(cells[0]),
    last: numberOf(cells[cells.length - 1]),
    dark: cells.filter((c) => c.classList.contains("labcell--dark")).length,
    types: [...new Set(cells.map((c) => c.querySelector(".dc-type")?.textContent).filter(Boolean))],
    top: !!document.querySelector("#daglabs-pager-top .pager"),
    bottom: !!document.querySelector("#daglabs-pager-bottom .pager"),
    count: document.querySelector("#daglabs-pager-top .pager__count")?.textContent ?? "",
    current: document.querySelector("#daglabs-pager-top .pager__num.is-current")?.textContent ?? null,
    empty: !document.getElementById("daglabs-empty").hidden,
  };
};

export async function run(page) {
  const r = report(name);
  await resetState(page);
  await page.setViewport({ width: 390, height: 900, deviceScaleFactor: 1 });

  // --- 1. page 1, and a pager both sides of the grid -----------------------
  await open(page, "daglabs.html");
  await until(page, () => (document.querySelectorAll("#daglabs-grid .labcell").length ? true : null), { timeout: 15000 });
  const total = await page.evaluate(async () => (await (await fetch("data/daglings.json")).json()).length);
  const one = await page.evaluate(read);
  r.note(`${total} species; page 1: ${one.cells} cells, #${one.first}–#${one.last}; ${one.count}`);
  r.eq(one.cells, Math.min(50, total), "page 1 holds 50 cells");
  r.eq(one.first, "001", "in collection order, from #001");
  r.expect(one.top && one.bottom, "a pager above and below the grid at phone width", JSON.stringify({ top: one.top, bottom: one.bottom }));
  r.expect(one.dark > 0 && one.dark < one.cells, "silhouettes and lit cards both count as cells", `${one.dark} dark of ${one.cells}`);

  // --- 2. a link to page 3 ---------------------------------------------------
  await open(page, "daglabs.html?page=3");
  await until(page, () => (document.querySelector("#daglabs-grid .labcell") ? true : null), { timeout: 15000 });
  const three = await page.evaluate(read);
  r.eq(three.first, "101", "?page=3 lands on page 3, starting at #101");
  r.eq(three.current, "3", "and the pager says page 3");

  // --- 3. Next, and Back ------------------------------------------------------
  await open(page, "daglabs.html");
  await until(page, () => (document.querySelector("#daglabs-pager-top .pager__step:last-of-type") ? true : null), { timeout: 15000 });
  await page.evaluate(() => [...document.querySelectorAll("#daglabs-pager-top .pager__step")].find((b) => /next/i.test(b.textContent))?.click());
  await until(page, () => (document.querySelector("#daglabs-grid .labcell .dc-footer__left")?.textContent.includes("· 051 ·") ? true : null), { timeout: 8000 });
  const two = await page.evaluate(read);
  r.eq(two.first, "051", "Next shows page 2, from #051");
  r.expect(/[?&]page=2\b/.test(two.url), "and puts page 2 in the URL", two.url);
  await page.goBack();
  await until(page, () => (document.querySelector("#daglabs-grid .labcell .dc-footer__left")?.textContent.includes("· 001 ·") ? true : null), { timeout: 8000 });
  r.eq((await page.evaluate(read)).first, "001", "Back returns to page 1");

  // --- 4. a type filter pages across the whole roster -------------------------
  const heat = await page.evaluate(async () => {
    const d = await (await fetch("data/daglings.json")).json();
    return d.filter((s) => s.type === "Heat").length;
  });
  await page.evaluate(() => [...document.querySelectorAll("#type-filters .pill")].find((b) => b.dataset.value === "Heat")?.click());
  await until(page, () => (document.querySelector('#type-filters .pill[data-value="Heat"][aria-pressed="true"]') && document.querySelector("#daglabs-grid .labcell") ? true : null));
  const hot = await page.evaluate(read);
  /* The Heat species are spread over pages 1-3 of the full roster; filtered,
     all of them are shown together — one page if they fit, with no pager, or
     paged with the whole match counted if they do not. */
  if (heat <= 50) {
    r.expect(hot.cells === heat && !hot.top, "the Heat filter gathers every Heat species from all pages onto one", `${hot.cells} cells (want ${heat}), pager ${hot.top}`);
  } else {
    r.expect(hot.count.endsWith(`of ${heat} species`), "the Heat filter counts every Heat species, not one page", `${hot.count} (want ${heat})`);
  }
  r.expect(!/[?&]page=/.test(hot.url), "a filter goes back to page 1", hot.url);
  // Only lit cards print a type; every one of them must be Heat.
  r.expect(hot.types.every((t) => t === "Heat"), "and shows only Heat", JSON.stringify(hot.types));
  await page.evaluate(() => [...document.querySelectorAll("#type-filters .pill")].find((b) => b.dataset.value === "Heat")?.click());

  // --- 5. search: a lit card by name, a silhouette by number only -------------
  const pick = await page.evaluate(async () => {
    const d = await (await fetch("data/daglings.json")).json();
    const lit = d.find((s) => s.provisional && d.indexOf(s) >= 100);
    const darkIdx = d.findIndex((s) => !s.provisional);
    return { lit: lit?.name, litNo: String(d.indexOf(lit) + 1).padStart(3, "0"), dark: d[darkIdx]?.name, darkNo: String(darkIdx + 1).padStart(3, "0") };
  });
  const search = async (q) => {
    await page.evaluate((q) => {
      const f = document.getElementById("daglabs-find");
      f.value = q;
      f.dispatchEvent(new Event("input", { bubbles: true }));
    }, q);
    await until(page, (q) => (new URLSearchParams(location.search).get("q") ?? "") === q ? true : null, { arg: q, timeout: 4000 });
    return page.evaluate(read);
  };
  const byName = await search(pick.lit);
  r.eq(byName.cells, 1, `searching “${pick.lit}” finds it, though it is on page 3`);
  r.eq(byName.first, pick.litNo, "the right one");
  const darkByName = await search(pick.dark);
  r.expect(darkByName.cells === 0 && darkByName.empty, `a silhouette's name (“${pick.dark}”) does not find it`, JSON.stringify(darkByName));
  const darkByNo = await search(pick.darkNo);
  r.expect(darkByNo.cells >= 1 && darkByNo.first === pick.darkNo && darkByNo.dark >= 1, `its number (${pick.darkNo}) does`, JSON.stringify(darkByNo));
  return r;
}
