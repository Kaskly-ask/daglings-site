/**
 * Every click-driven flow on the site, driven in a real browser.
 *
 * WHY THIS IS IN `npm test` AND THE OTHER BROWSER CHECKS ARE NOT.
 * check:pwa and check-mobile answer questions about a deploy — is it
 * installable, does it fit a phone — and it is reasonable to run those when you
 * are asking. These answer a different question: DOES THE SITE STILL WORK. A
 * click check you have to remember to run is a click check that finds the bug
 * after it ships, which is exactly what happened to the battle tab
 * (HANDOFF §25): the play sheet was dead for the whole life of the feature and
 * every suite stayed green, because every suite tested the engine, the markup
 * or the layout and none of them tested a click.
 *
 * It needs a browser, so puppeteer-core is now a real devDependency — 5.8MB,
 * and it downloads no browser of its own, it drives the Edge already on the
 * machine. That is the cost of `npm test` meaning something.
 *
 *   npm test                  every flow (it passes --gate)
 *   npm run check:clicks      every flow
 *   npm run check:clicks -- battle wallet     just the flows whose names match
 *   npm run check:clicks -- --jobs=1          one at a time (default 3)
 *
 * A FLOW CAN STILL EXCLUDE ITSELF FROM `npm test` by exporting `flaky = true`,
 * and the runner prints a `skip` line for it so nobody finds out months later.
 * None does today: battle-turn, the last one, gates since its game was seeded
 * (HANDOFF §27). Excluding is the last resort, never softening — a check that
 * fails one run in three teaches people to re-run it and then to ignore
 * everything beside it.
 *
 * It starts its OWN tools/serve.py on a port the OS picks and stops it at the
 * end, so it never tests a server some other checkout (or an orphan) is
 * running; set DAGLINGS_PORT to drive a particular one on purpose.
 */

import { pathToFileURL } from "node:url";
import path from "node:path";
import { EDGE, BASE, ensureServer, newPage, report } from "./clicks/harness.mjs";

/* How many flows run at once by default. Overridden by --jobs=N or DAGLINGS_JOBS. */
const DEFAULT_JOBS = 3;

/* LONGEST FIRST. Every flow runs in its own browser context, so the order
   carries no state from one to the next; it only decides how well a parallel
   run packs. The two flows that play full-motion sequences go first so the
   short ones fill in around them. */
const FLOWS = [
  "pack-reveal.mjs",
  "story-staging.mjs",
  "scene-provisional.mjs",
  "story-reward.mjs",
  "shop-agegate.mjs",
  "journal.mjs",
  "share-images.mjs",
  "battle-turn.mjs",
  "battle-traps.mjs",
  "story-ladder.mjs",
  "story-loss.mjs",
  "deck-decks.mjs",
  "story-loaner.mjs",
  "battle-difficulty.mjs",
  "wallet.mjs",
  "deck-builder.mjs",
  "shop-limits.mjs",
  "shop-odds.mjs",
  "deck-notes.mjs",
  "trade-picker.mjs",
  "deck-lists.mjs",
  "daglabs-titles.mjs",
  "daglabs-pager.mjs",
  "music.mjs",
  "lore-lazy.mjs",
  "deck-find.mjs",
  "story-dev.mjs",
  "battle-sheets.mjs",
  "battle-play-modes.mjs",
];

const args = process.argv.slice(2);
const gateOnly = args.includes("--gate");
/* --jobs N runs N flows at once, each in its own browser context. */
const jobsArg = args.find((a) => a.startsWith("--jobs="));
const JOBS = Math.max(1, Number(jobsArg?.split("=")[1] ?? process.env.DAGLINGS_JOBS ?? DEFAULT_JOBS) || 1);
const filters = args.filter((a) => !a.startsWith("-"));
const wanted = (file, name) =>
  !filters.length || filters.some((f) => file.includes(f) || name.toLowerCase().includes(f.toLowerCase()));

let puppeteer;
try {
  puppeteer = (await import("puppeteer-core")).default;
} catch {
  console.error(
    "check-clicks: puppeteer-core is missing.\n" +
      "  It is a devDependency now — run `npm install`.\n" +
      "  (It downloads no browser; it drives the Edge already on this machine.)"
  );
  process.exit(1);
}

const t0 = Date.now();
const server = await ensureServer();
console.log(`check-clicks: ${server.started ? "started tools/serve.py at" : "driving DAGLINGS_PORT"} ${BASE}`);

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? EDGE,
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars"],
});

console.log(`check-clicks: ${JOBS} at a time\n`);

const todo = [];
const skipped = [];
for (const file of FLOWS) {
  const mod = await import(pathToFileURL(path.resolve("scripts/clicks", file)).href);
  if (!wanted(file, mod.name)) continue;
  /* A flow can declare itself not ready to gate a commit. It is still run by
     `npm run check:clicks`; it just does not fail `npm test`. The skip is
     PRINTED, so nobody discovers months later that a flow quietly stopped
     being part of the gate. */
  if (gateOnly && mod.flaky) { skipped.push(mod.name); continue; }
  todo.push({ file, mod });
}

/* ONE BROWSER CONTEXT PER FLOW — an incognito-style profile of its own. The
   flows share localStorage through the stub wallet and ledger, and a flow that
   inherited the last one's state would pass or fail for reasons that have
   nothing to do with it. `resetState` clears storage, but it cannot clear a
   service worker, Cache Storage or the HTTP cache, and a worker that one flow's
   page registered used to control the NEXT flow's page (HANDOFF §27). A
   context is thrown away whole, so nothing crosses. It is also what makes
   running flows side by side possible at all. */
async function runOne({ file, mod }) {
  const ctx = await browser.createBrowserContext();
  const page = await newPage(ctx);
  /* A flow that asserts nothing about motion runs with it off: js/cutscene.js,
     js/battle-page.js and js/open.js all honour prefers-reduced-motion, and a
     typewriter or a hit animation that is not under test is only wall clock.
     The flows that DO test motion (pack-reveal's wind-up, story-staging's
     holds and typewriter) leave it on. */
  if (mod.reducedMotion) {
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  }
  const started = Date.now();
  let r;
  try {
    r = await mod.run(page);
  } catch (e) {
    r = report(mod.name);
    r.expect(false, "the flow threw", e.message);
  }
  /* An uncaught error on the page is a failure even if every assertion
     passed — it is the class of thing this whole suite exists to notice. */
  for (const err of page.__errors) r.expect(false, "the page logged an error", err);
  await ctx.close().catch(() => {});
  r.seconds = (Date.now() - started) / 1000;
  r.file = file;

  const bad = r.fails.length;
  console.log(`${bad ? "FAIL" : "ok  "}  ${r.name}  (${r.seconds.toFixed(1)}s)`);
  for (const n of r.notes) console.log(`        · ${n}`);
  for (const f of r.fails) console.log(`        ✗ ${f}`);
  if (bad || r.notes.length) console.log("");
  return r;
}

const results = [];
const queue = [...todo];
await Promise.all(
  Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
    while (queue.length) results.push(await runOne(queue.shift()));
  })
);

await browser.close();
server.stop();

for (const name of skipped) {
  console.log(`skip  ${name}`);
  console.log("        · not yet green on every run — `npm run check:clicks` runs it (HANDOFF §27)\n");
}

const failed = results.filter((r) => r.fails.length);
const total = results.reduce((n, r) => n + r.fails.length, 0);
console.log(
  `check-clicks: ${results.length - failed.length}/${results.length} flows ok` +
    (total ? `, ${total} failed assertion(s)` : "") +
    (skipped.length ? `, ${skipped.length} not gating` : "") +
    ` in ${((Date.now() - t0) / 1000).toFixed(1)}s`
);
process.exit(total ? 1 : 0);
