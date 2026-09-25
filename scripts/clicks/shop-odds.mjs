/**
 * THE ODDS ARE ON THE PURCHASE SCREEN, AND THEY AGREE WITH THE FULL TABLE.
 *
 * `scripts/odds.test.mjs` proves that js/odds.js describes the roll engine. This
 * proves the two things that test cannot see, because both are properties of the
 * rendered page:
 *
 *   1. THE PANEL IS ACTUALLY THERE, visible, above the Buy button, with no
 *      interaction needed to reveal it. Apple guideline 3.1.1 wants the odds
 *      "prior to purchase" and Google Play "in close and timely proximity to"
 *      it. Xiao, Henderson & Newall (PLOS ONE, 2023) found exactly ONE of 75
 *      top-grossing UK games with loot boxes showed its odds automatically on
 *      the purchase page — a disclosure behind a tap is the normal way to fail
 *      this while looking compliant, and the only way to catch it is to load the
 *      page and look.
 *
 *   2. THE SUMMARY AND THE FULL DISCLOSURE MATCH. The panel links to
 *      rules.html#odds, and a summary that quietly disagreed with the table it
 *      points at is exactly what the Korea Fair Trade Commission fined Nexon
 *      about US$8.9M for in January 2024. Both are built from the same
 *      `packOdds()` call, so they cannot disagree by construction — and this
 *      flow reads the numbers off both pages and compares them anyway, because
 *      "by construction" is a claim about code that a refactor can quietly end.
 *
 * It needs no clicks to assert (1), which is the point of (1). It clicks the
 * link to get to (2).
 */
import { acceptAgeGate, open, resetState, stubRate, report, until } from "./harness.mjs";

export const name = "shop: odds above Buy, and they match the rules table";

export async function run(page) {
  const r = report(name);
  await resetState(page);
  /* shop.html is 18+ (js/agegate.js). This flow is about the odds panel behind
     the gate; scripts/clicks/shop-agegate.mjs tests the gate itself. */
  await acceptAgeGate(page);
  await stubRate(page, 0.04);
  await open(page, "shop.html", { settle: 2600 });

  /* --- (1) the panel, with no interaction at all ------------------------- */

  const panel = await until(
    page,
    () => {
      const p = document.querySelector(".odds");
      if (!p) return null;
      const box = p.getBoundingClientRect();
      const buy = [...document.querySelectorAll(".shop__cta")].find((b) => /buy/i.test(b.textContent));
      return {
        lead: p.querySelector(".odds__lead")?.textContent.trim() ?? "",
        packNote: p.querySelector(".odds__pack")?.textContent.trim() ?? "",
        more: p.querySelector(".odds__more")?.getAttribute("href") ?? null,
        height: Math.round(box.height),
        /* One entry per row, read off the RENDERED cells rather than off the
           module — the whole point is to check what a buyer is shown. */
        cells: [...p.querySelectorAll(".odds__row")].map((row) => ({
          finish: [...row.querySelector(".odds__swatch").classList]
            .find((c) => c.startsWith("odds__swatch--"))
            ?.replace("odds__swatch--", "") ?? null,
          label: row.querySelector(".odds__name")?.textContent.trim() ?? null,
          percent: row.querySelector(".odds__pct")?.textContent.trim() ?? null,
        })),
        /* Document order: does the Buy button come AFTER the panel? */
        aboveBuy: buy
          ? !!(p.compareDocumentPosition(buy) & Node.DOCUMENT_POSITION_FOLLOWING)
          : null,
        /* Nothing collapsed, nothing behind a <details>. */
        inDetails: !!p.closest("details"),
        hidden: p.hidden || getComputedStyle(p).display === "none",
      };
    },
    { timeout: 12000 }
  );

  r.expect(!!panel, "the shop renders an odds panel");
  if (!panel) return r;

  r.expect(panel.height > 80, "the panel is actually laid out", `height ${panel.height}px`);
  r.expect(!panel.hidden, "the panel is not hidden");
  r.expect(!panel.inDetails, "the panel is not collapsed inside a <details>");
  r.eq(panel.aboveBuy, true, "the panel comes before the Buy button in document order");
  r.eq(panel.more, "rules.html#odds", "the panel links to the full table");

  /* FIVE ROWS, one per finish, including the ones almost nobody will see. A
     table that stopped at red would be a table that hid its chase rates. */
  r.eq(panel.cells.length, 5, "every finish has a row");
  const finishes = panel.cells.map((c) => c.finish);
  r.expect(
    ["plain", "holo", "red", "gold", "purple"].every((f) => finishes.includes(f)),
    "all five finishes are listed",
    `got ${finishes.join(", ")}`
  );
  for (const cell of panel.cells) {
    r.expect(
      /%/.test(cell.percent ?? ""),
      `${cell.label} states a percentage`,
      `read ${JSON.stringify(cell.percent)}`
    );
    /* NEVER "0.00%" for something that can happen. A rate that rounds away is
       the rate a buyer most needs stated, and showPercent() gives it as many
       places as it takes. */
    r.expect(
      !/^0(\.0+)?%$/.test(cell.percent ?? ""),
      `${cell.label} does not round its rate away to zero`,
      `read ${cell.percent}`
    );
  }

  /* The foilless pack, said in words on the purchase screen. This is the
     sentence that stands in for the guarantee the engine does not give, and it
     is the one a shop is most tempted to leave out. */
  r.expect(
    /no foil/i.test(panel.lead) || /contain none/i.test(panel.packNote),
    "the panel says how often a pack has no foil in it",
    `lead: ${JSON.stringify(panel.lead)}`
  );
  /* AND IT DOES NOT LEAD WITH THE CHASE CARD. Cordes, Dertwinkel-Kalt & Werner
     (JEBO, 2024) measured showing only top results as raising willingness to pay
     ~45%, the same distortion as hiding the odds outright. */
  r.expect(
    !/gold|purple/i.test(panel.lead),
    "the summary line does not lead with gold or purple",
    `lead: ${JSON.stringify(panel.lead)}`
  );

  r.note(`panel lead: ${panel.lead}`);
  r.note(panel.cells.map((c) => `${c.label} ${c.percent}`).join(" · "));

  /* --- (2) the same numbers on rules.html -------------------------------- */

  await open(page, "rules.html#odds", { settle: 2600 });

  const table = await until(
    page,
    () => {
      const t = document.querySelector(".odds-table");
      if (!t) return null;
      return {
        cells: [...t.querySelectorAll("tbody tr")].map((row) => ({
          finish: [...(row.querySelector(".odds__swatch")?.classList ?? [])]
            .find((c) => c.startsWith("odds__swatch--"))
            ?.replace("odds__swatch--", "") ?? null,
          percent: row.querySelector(".odds-table__num")?.textContent.trim() ?? null,
          gate: row.querySelector(".odds-table__gate")?.textContent.trim() ?? "",
        })),
        packLines: [...document.querySelectorAll(".odds-pack li")].map((li) =>
          li.textContent.replace(/\s+/g, " ").trim()
        ),
        purpleReach: document.getElementById("purple-reach")?.textContent.trim() ?? "",
        /* The section is reachable from the page's own contents rail. A
           disclosure nobody can navigate to is half a disclosure. */
        inToc: [...document.querySelectorAll(".toc__list a")].some(
          (a) => a.getAttribute("href") === "#odds"
        ),
      };
    },
    { timeout: 12000 }
  );

  r.expect(!!table, "rules.html renders the full odds table");
  if (!table) return r;

  r.eq(table.inToc, true, "the odds section is in the rules contents");
  r.eq(table.cells.length, 5, "the full table has a row per finish");

  /* THE COMPARISON. Percent strings, finish by finish, off two separately
     rendered pages. */
  const byFinish = Object.fromEntries(table.cells.map((c) => [c.finish, c.percent]));
  for (const cell of panel.cells) {
    r.eq(
      byFinish[cell.finish],
      cell.percent,
      `${cell.label}: the shop panel and the rules table print the same rate`
    );
  }

  /* Gold and purple have no rates of their own, so a bare percentage beside them
     is a number with no mechanism. The table has to show the working. */
  for (const finish of ["gold", "purple"]) {
    const gate = table.cells.find((c) => c.finish === finish)?.gate ?? "";
    r.expect(
      gate.length > 30,
      `the table explains how ${finish} is decided, not just its rate`,
      `gate text: ${JSON.stringify(gate)}`
    );
  }

  r.expect(
    table.packLines.length >= 4,
    "the per-pack figures are listed",
    `${table.packLines.length} line(s)`
  );
  r.expect(
    table.purpleReach.length > 30,
    "the page says how many species can reach purple at all",
    `read ${JSON.stringify(table.purpleReach)}`
  );
  r.note(`purple reach: ${table.purpleReach}`);
  for (const line of table.packLines) r.note(line);

  return r;
}
