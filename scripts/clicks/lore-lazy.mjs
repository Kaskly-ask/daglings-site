/**
 * The lore page builds its catalogue's cards NEAR THE SCREEN and drops them far
 * from it (js/lore.js), and every row's text is there from the start.
 *
 *   1. all 122 catalogue rows are on the page at once, text and number, but no
 *      catalogue card is built while the reader is at the top (the catalogue
 *      starts screens below);
 *   2. jumping to #entry-060 builds THAT row's card — a still card (no tilt),
 *      printing its own number, with the 400px art and no srcset;
 *   3. rows far from it (#001, #122) hold no card, and only a handful are built;
 *   4. tapping the card opens it in the showcase and upgrades it to the full art;
 *      closing puts it back in its row.
 */
import { open, resetState, until, report } from "./harness.mjs";

export const name = "lore: catalogue cards built near the screen, dropped far from it";
export const reducedMotion = true;

const row = (id) => (n) => {
  const r = document.getElementById(`entry-${n}`);
  const card = r?.querySelector(".lore__slot .dc-card");
  const img = card?.querySelector("img.dc-card__art");
  return r ? {
    text: (r.querySelector(".lore__text")?.textContent ?? "").length,
    card: !!card,
    number: card?.querySelector(".dc-footer__left")?.textContent.match(/(\d{3})/)?.[1] ?? null,
    src: img?.getAttribute("src") ?? "",
    srcset: img?.getAttribute("srcset") ?? null,
  } : null;
};

export async function run(page) {
  const r = report(name);
  await resetState(page);
  await open(page, "lore.html");
  const boot = await until(page, () => {
    const rows = document.querySelectorAll(".lore__entries .lore__entry");
    return rows.length >= 122 ? {
      rows: rows.length,
      slots: document.querySelectorAll(".lore__entries .lore__slot").length,
      built: document.querySelectorAll(".lore__entries .dc-card").length,
      withText: [...rows].filter((x) => x.querySelector(".lore__text .lore__p")?.textContent.trim()).length,
    } : null;
  }, { timeout: 15000 });
  r.expect(!!boot, "the catalogue's 122 rows are on the page", JSON.stringify(boot));
  r.eq(boot?.withText, boot?.rows, "every row's text is there from the start");
  r.eq(boot?.slots, boot?.rows, "and every row has its card slot");
  r.eq(boot?.built, 0, "but no catalogue card is built while the reader is at the top");

  await page.evaluate(() => document.getElementById("entry-060").scrollIntoView({ block: "center" }));
  const near = await until(page, (n) =>
    document.querySelector(`#entry-${n} .lore__slot .dc-card`) ? true : null,
  { arg: "060", timeout: 10000 });
  const e60 = await page.evaluate(row(), "060");
  r.expect(!!near && e60?.card, "jumping to #entry-060 builds its card", JSON.stringify(e60));
  r.eq(e60?.number, "060", "and the card prints the entry's own number");
  r.expect(/\/thumbs\//.test(e60?.src ?? "") && e60?.srcset === null, "with the 400px art and nothing larger", `${e60?.src} | ${e60?.srcset}`);
  const far = await page.evaluate(() => ({
    first: !!document.querySelector("#entry-001 .lore__slot .dc-card"),
    last: !!document.querySelector("#entry-122 .lore__slot .dc-card"),
    built: document.querySelectorAll(".lore__entries .dc-card").length,
  }));
  r.expect(!far.first && !far.last, "rows far from it hold no card", JSON.stringify(far));
  r.expect(far.built > 0 && far.built <= 20, "and only the cards around the reader are built", `${far.built} built`);

  await page.click("#entry-060 .lore__slot .dc-card");
  const shown = await until(page, () => {
    const img = document.querySelector(".dc-showcase img.dc-card__art");
    return img && /\.png(\?|$)/.test(img.getAttribute("src") ?? "") ? img.getAttribute("src") : null;
  }, { timeout: 10000 });
  r.expect(!!shown, "tapping it opens the showcase with the full art", shown);
  await page.keyboard.press("Escape");
  const back = await until(page, () =>
    !document.querySelector(".dc-showcase") && document.querySelector("#entry-060 .lore__slot .dc-card") ? true : null,
  { timeout: 8000 });
  r.expect(!!back, "closing it puts the card back in its row");
  return r;
}
