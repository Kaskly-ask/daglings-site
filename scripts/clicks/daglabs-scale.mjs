/**
 * DAGLABS AT 150 SPECIES: every cell in place, cards built as they near view.
 *
 * The roster is 35 and about to pass 130. Past `LAZY_AFTER` (60) cells,
 * js/daglabs.js appends every cell at once but builds the card inside only as
 * it comes within a screen of the viewport (HANDOFF §38). This serves the
 * synthetic 150-species roster (scripts/lib/synthetic-roster.mjs) in place of
 * data/daglings.json, in the browser only, and asserts what a reader relies on:
 *
 *   1. ALL 150 CELLS ARE THERE FROM THE START, in collection order — nothing
 *      is paged or left out (CLAUDE.md: every species keeps its cell and its
 *      number). A waiting cell holds a built cell's height, so the page is
 *      its full length before anything below is built.
 *   2. THE FIRST SCREEN IS BUILT, and the last cell is not — or the lazy path
 *      is not running at all and this check proves nothing.
 *   3. SCROLLING BUILDS IT: at the bottom, cell 150 is a silhouette numbered
 *      150, and every cell passed on the way is built.
 *   4. A FILTER STILL WORKS OVER IT, and clearing it brings back all 150.
 *
 * And at today's 35 the lazy path must NOT run: every card built at once,
 * no cell holding a borrowed height — the page as it always was.
 */
import { readFileSync } from "node:fs";
import { open, resetState, until, report } from "./harness.mjs";
import { borrowedPath, syntheticManifest, syntheticRoster } from "../lib/synthetic-roster.mjs";

export const name = "daglabs: 150 species, every cell in place, cards built on approach";
export const reducedMotion = true;

const ROOT = new URL("../../", import.meta.url);
const real = JSON.parse(readFileSync(new URL("data/daglings.json", ROOT), "utf8"));
const manifest = JSON.parse(readFileSync(new URL("assets/daglings/manifest.json", ROOT), "utf8"));

const state = () => {
  const cells = [...document.querySelectorAll("#daglabs-grid .labcell")];
  return {
    cells: cells.length,
    built: cells.filter((c) => c.querySelector(".dc-card")).length,
    held: cells.filter((c) => c.style.minHeight).length,
    lastBuilt: !!cells.at(-1)?.querySelector(".dc-card"),
    lastLabel: cells.at(-1)?.querySelector(".dc-card")?.getAttribute("aria-label") ?? null,
    height: document.documentElement.scrollHeight,
  };
};

export async function run(page) {
  const r = report(name);
  await resetState(page);

  /* --- at 35: unchanged ----------------------------------------------------- */
  await open(page, "daglabs.html", {
    ready: () => document.querySelectorAll("#daglabs-grid .labcell").length > 0,
  });
  const now = await page.evaluate(state);
  r.eq(now.cells, real.length, `at ${real.length} species every species has a cell`);
  r.eq(now.built, real.length, "…and every card is built at once, as before");
  r.eq(now.held, 0, "…and no cell is holding a placeholder height");

  /* --- at 150 --------------------------------------------------------------- */
  const { species, borrow } = syntheticRoster(real, 150);
  const json = JSON.stringify(species);
  const man = JSON.stringify(syntheticManifest(manifest, borrow));
  page.__routes.push({
    match: (url) => {
      const p = new URL(url).pathname;
      return p === "/data/daglings.json" || p === "/assets/daglings/manifest.json" || !!borrowedPath(p, borrow);
    },
    handle: (req) => {
      const p = new URL(req.url()).pathname;
      if (p === "/data/daglings.json") return req.respond({ status: 200, contentType: "application/json", body: json });
      if (p === "/assets/daglings/manifest.json") return req.respond({ status: 200, contentType: "application/json", body: man });
      const disk = borrowedPath(p, borrow).replace(/^\//, "");
      return req.respond({
        status: 200,
        contentType: p.endsWith(".webp") ? "image/webp" : "image/png",
        body: readFileSync(new URL(disk, ROOT)),
      });
    },
  });

  await open(page, "daglabs.html", {
    ready: () => document.querySelectorAll("#daglabs-grid .labcell").length === 150,
  });
  const first = await page.evaluate(state);
  r.eq(first.cells, 150, "all 150 cells are in the grid from the start");
  r.expect(first.built >= 24 && first.built < 150, "the first screen is built and the rest waits", `built ${first.built} of 150`);
  r.eq(first.lastBuilt, false, "cell 150 is not built before it is near the screen");
  r.expect(first.held > 0, "waiting cells hold a built cell's height", `${first.held} holding`);
  r.note(`first paint: ${first.built} built, ${first.held} holding, page ${first.height}px`);

  /* Down in steps, the way a reader scrolls, so every cell passes the observer. */
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.8) {
      scrollTo(0, y);
      await new Promise((res) => setTimeout(res, 60));
    }
    scrollTo(0, document.documentElement.scrollHeight);
  });
  const bottom = await until(page, () => {
    const cells = [...document.querySelectorAll("#daglabs-grid .labcell")];
    return cells.at(-1)?.querySelector(".dc-card") ? true : null;
  }, { timeout: 8000 });
  const end = await page.evaluate(state);
  r.expect(!!bottom, "scrolling to the bottom builds cell 150");
  r.eq(end.lastLabel?.startsWith("Dagling 150 "), true, "…and it is numbered 150, in place");
  r.eq(end.built, 150, "every cell passed on the way down is built");
  r.eq(end.held, 0, "…and none is still holding a borrowed height");
  /* A borrowed height that was badly wrong would show as the page changing
     length as cells filled; within a row's height either way is fine. */
  r.expect(
    Math.abs(end.height - first.height) < 600,
    "the page was about its full length before anything below was built",
    `${first.height}px then ${end.height}px`
  );

  /* A filter re-renders the grid: its cells, fewer of them, all in order. */
  const filtered = await page.evaluate(() => {
    const pill = [...document.querySelectorAll("#type-filters .pill")].find((b) => b.textContent === "Surge");
    pill.click();
    const n = document.querySelectorAll("#daglabs-grid .labcell").length;
    pill.click();
    return { n, back: document.querySelectorAll("#daglabs-grid .labcell").length };
  });
  const surge = species.filter((s) => s.type === "Surge").length;
  r.eq(filtered.n, surge, `the Surge filter shows the ${surge} Surge species`);
  r.eq(filtered.back, 150, "clearing it brings back all 150 cells");
  return r;
}
