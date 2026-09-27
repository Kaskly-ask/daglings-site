/**
 * THE 18+ GATE STOPS THE PAID SURFACES AND NOTHING ELSE.
 *
 * Two halves, and the second is the one worth having a check for.
 *
 *   1. THE GATE HOLDS. shop.html and trade.html show it, build nothing behind it,
 *      offer both answers, remember either, and honour a "no" instead of asking
 *      again. Brazil's ECA Digital, the FTC's HoYoverse order and the ESRB's AO
 *      rating for Gods Unchained are the reasons the gate exists at all.
 *
 *   2. THE GAME IS UNTOUCHED. Battle, Story, Daglabs, Lore, Rules, My Deck and
 *      the home page must all work with no age answer stored at all.
 *      docs/private/ops/RESEARCH_TCG_RETENTION.md rec 4 is "18+ age gate on paid packs and
 *      trading, **with the free game open to everyone**", and the second half is
 *      the part that a later change would erode by accident — somebody gating one
 *      more page "for consistency" is a very reasonable-sounding mistake. So every
 *      ungated page is named here and loaded with the answer absent.
 *
 * NOTHING BEHIND THE GATE IS BUILT, and that is asserted rather than assumed: a
 * purchase screen that is constructed and then covered has already been
 * constructed, it flashes on a slow connection, and it has made its network
 * requests on behalf of somebody who should not be seeing it.
 */
import { open, resetState, until, report } from "./harness.mjs";

export const name = "18+ gate: shop and trading only, never the game";

/** Every page that must open with no age answer stored. */
const FREE_PAGES = [
  ["index.html", ".hero__onboard"],
  ["battle.html", "#dg-battle"],
  ["battle.html?mode=story", "#dg-battle"],
  ["daglabs.html", "#daglabs-grid"],
  ["deck.html", "#main"],
  ["rules.html", "#odds-table"],
  ["lore.html", "#main"],
];

const readGate = (page) =>
  page.evaluate(() => {
    const g = document.querySelector(".agegate");
    return {
      gate: g
        ? {
            title: g.querySelector(".agegate__title")?.textContent.trim() ?? null,
            note: g.querySelector(".agegate__note")?.textContent.trim() ?? null,
            said: g.querySelector(".agegate__said")?.textContent.trim() ?? null,
            buttons: [...g.querySelectorAll("button")].map((b) => b.textContent.trim()),
            links: [...g.querySelectorAll("a")].map((a) => a.getAttribute("href")),
          }
        : null,
      /* Is the root marked, and is the page's own content hidden? */
      rootFlag: document.documentElement.dataset.agegated ?? null,
      hiddenSections: [...document.querySelectorAll("[data-gated-hide]")].filter(
        (s) => getComputedStyle(s).display === "none"
      ).length,
      gatedSections: document.querySelectorAll("[data-gated-hide]").length,
      /* Things that only exist if the page built itself anyway. */
      builtShop: !!document.querySelector(".shop__product, .odds, .burnpanel"),
      /* Anything at all in the trade page's body: the board, the picker, the
         connect-first panel, the closed notice. Every ungated state of
         trade.html puts SOMETHING there, so this is also the positive proof
         that the page built when the gate is not in the way. */
      builtTrade: !!document.querySelector("#trade-body > *, .picker"),
      /* The nav and footer are chrome and SHOULD still be there — a gated page is
         still a page, and stranding somebody on it with no way out would be
         worse than the gate. */
      hasNav: !!document.querySelector(".nav__link"),
    };
  });

export async function run(page) {
  const r = report(name);
  await resetState(page);

  /* --- (1) the shop is gated --------------------------------------------- */
  await open(page, "shop.html");
  let s = await readGate(page);

  r.expect(!!s.gate, "the shop shows the 18+ gate with no answer stored");
  if (!s.gate) return r;

  r.eq(s.rootFlag, "shop", "the root is marked so the page's own sections hide");
  r.expect(s.gatedSections > 0, "the shop marks its sections as gated");
  r.eq(
    s.hiddenSections,
    s.gatedSections,
    "every gated section is actually hidden"
  );
  /* THE ONE THAT MATTERS: not built, not merely covered. */
  r.eq(s.builtShop, false, "and the shop built NOTHING behind it — no products, no odds panel, no burn panel");
  r.eq(s.hasNav, true, "the nav is still there, so the page is not a dead end");

  /* IT IS A MODAL. The first version rendered inline and sat pinned to the left
     edge with its chamfer cut off, and every assertion above still passed. */
  const m = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth, vh = innerHeight;
    const veil = document.querySelector(".agegate-veil");
    const r = document.querySelector(".agegate").getBoundingClientRect();
    const nav = document.querySelector(".nav__link");
    const nr = nav.getBoundingClientRect();
    const hit = document.elementFromPoint(nr.left + 2, nr.top + 2);
    return {
      fixed: !!veil && getComputedStyle(veil).position === "fixed",
      dx: Math.abs(r.left - (vw - r.right)),
      dy: Math.abs(r.top - (vh - r.bottom)),
      width: r.width,
      navInert: !!nav.closest("[inert]"),
      navCovered: !!hit?.closest(".agegate-veil"),
      scroll: getComputedStyle(document.documentElement).overflow,
      focused: !!document.activeElement?.closest(".agegate"),
      role: document.querySelector(".agegate").getAttribute("role"),
      tap: Math.min(...[...document.querySelectorAll(".agegate button")].map((b) => b.getBoundingClientRect().height)),
    };
  });
  r.eq(m.fixed, true, "the gate sits in a fixed veil over the page");
  r.expect(m.dx <= 1.5 && m.dy <= 1.5, "centred on both axes", `dx=${m.dx} dy=${m.dy}`);
  r.expect(m.width <= 560, "no wider than 560px", `${m.width}px`);
  r.eq(m.role, "dialog", "and it is announced as a dialog");
  r.eq(m.navInert, true, "the page behind is inert");
  r.eq(m.navCovered, true, "and a click on the nav lands on the veil, not the link");
  r.eq(m.scroll, "hidden", "the page behind does not scroll");
  r.eq(m.focused, true, "focus starts inside the gate");
  r.expect(m.tap >= 44, "both answers are at least 44px tall", `${m.tap}px`);

  r.expect(
    /18\+|adult/i.test(s.gate.title ?? ""),
    "the gate says what it is",
    `title: ${JSON.stringify(s.gate.title)}`
  );
  /* SELF-DECLARATION IS STATED. Brazil's ECA Digital does not accept it, and a
     gate that let itself look like verification would be the more dangerous
     version of this feature. */
  r.expect(
    /self-declared/i.test(s.gate.note ?? ""),
    "the gate says it is self-declared and not age verification",
    `note: ${JSON.stringify(s.gate.note)}`
  );

  /* BOTH ANSWERS. A gate whose only button is "yes" is a speed bump. */
  r.expect(
    s.gate.buttons.some((b) => /18 or over/i.test(b)),
    `there is a yes: ${s.gate.buttons.join(" | ")}`
  );
  r.expect(
    s.gate.buttons.some((b) => /under 18/i.test(b)),
    `there is a no: ${s.gate.buttons.join(" | ")}`
  );
  /* AND SOMEWHERE TO GO. The free game, from the gate itself. */
  r.expect(
    s.gate.links.includes("battle.html") && s.gate.links.includes("daglabs.html"),
    "the gate points at the free game",
    `links: ${s.gate.links.join(", ")}`
  );

  /* --- saying no is honoured, not re-asked -------------------------------- */
  await page.evaluate(() => {
    [...document.querySelectorAll(".agegate button")]
      .find((b) => /under 18/i.test(b.textContent))
      ?.click();
  });
  await until(page, () => !!document.querySelector(".agegate__said"), { timeout: 4000 });
  s = await readGate(page);
  r.expect(!!s.gate?.said, "saying no is acknowledged in place");
  r.eq(
    await page.evaluate(() => document.querySelectorAll(".agegate-veil").length),
    1,
    "…in the same modal, not a second one stacked on the first"
  );
  r.expect(
    !s.gate.buttons.some((b) => /18 or over/i.test(b)),
    "…and the question is NOT put again — that is what makes the answer mean something",
    `buttons: ${s.gate.buttons.join(" | ")}`
  );
  r.eq(s.builtShop, false, "and the shop is still not built");

  /* It survives a reload, because it is remembered. */
  await open(page, "shop.html");
  s = await readGate(page);
  r.expect(!!s.gate?.said, "the no is remembered across a reload");

  /* --- trading is gated too, and says its own thing ----------------------- */
  await resetState(page);
  await open(page, "trade.html");
  const t = await readGate(page);
  r.expect(!!t.gate, "trading shows the gate too");
  r.eq(t.rootFlag, "trade", "and marks itself as the trade surface");
  r.eq(t.builtTrade, false, "trading built nothing behind it");
  r.expect(
    /trading/i.test(t.gate?.title ?? ""),
    "the gate names trading rather than reusing the shop's wording",
    `title: ${JSON.stringify(t.gate?.title)}`
  );
  r.note(`shop gate: ${s.gate?.said ?? s.gate?.title}`);
  r.note(`trade gate: ${t.gate?.title}`);

  /* --- saying yes opens it ------------------------------------------------ */
  await resetState(page);
  await open(page, "shop.html");
  await page.evaluate(() => {
    [...document.querySelectorAll(".agegate button")]
      .find((b) => /18 or over/i.test(b.textContent))
      ?.click();
  });
  /* onPass RELOADS, so this poll spans a navigation. `until` treats an evaluate
     that throws mid-navigation as a tick that did not answer rather than as a
     failure, which is what makes waiting across one expressible at all. */
  const opened = await until(
    page,
    () => !document.querySelector(".agegate") && !!document.querySelector(".shop__product"),
    { timeout: 20000 }
  );
  r.expect(!!opened, "saying yes opens the shop");
  r.eq(
    await page.evaluate(() => document.documentElement.dataset.agegated ?? null),
    null,
    "and the root flag is cleared, so the sections come back"
  );

  /* And it is remembered, which is the point of storing it. NOT just "no gate
     on trade.html": a trade page that never built shows no gate either, so the
     page's own body has to be there too. */
  await open(page, "trade.html");
  const tradeOpen = await until(page, () => !document.querySelector(".agegate") && !!document.querySelector("#trade-body > *"), { timeout: 8000 });
  const tr = await readGate(page);
  r.eq(tr.gate, null, "one answer covers both paid surfaces");
  r.expect(!!tradeOpen && tr.builtTrade, "and trading builds behind it", "trade.html's body is empty");

  /* ======================================================================
     (2) THE FREE GAME, WITH NO ANSWER STORED AT ALL.
     ====================================================================== */
  await resetState(page);

  for (const [path, marker] of FREE_PAGES) {
    await open(page, path);
    const free = await page.evaluate((sel) => ({
      gated: !!document.querySelector(".agegate"),
      rootFlag: document.documentElement.dataset.agegated ?? null,
      built: !!document.querySelector(sel),
    }), marker);

    r.eq(free.gated, false, `${path} is NOT gated`);
    r.eq(free.rootFlag, null, `${path} does not set the gate's root flag`);
    r.expect(
      free.built,
      `${path} builds normally with no age answer stored`,
      `looked for ${marker}`
    );
  }

  r.note(`${FREE_PAGES.length} free pages checked with no age answer stored`);

  return r;
}
