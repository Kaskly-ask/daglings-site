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
 *   npm test                  the gating flows, this included
 *   npm run check:clicks      ALL of them, including the one that is not yet
 *                             green on every run
 *   npm run check:clicks -- battle wallet     just the flows whose names match
 *
 * ONE FLOW IS EXCLUDED FROM `npm test` and says so itself, by exporting
 * `flaky = true`: scripts/clicks/battle-turn.mjs, whose face-attack assertion
 * needs a board state the AI has to concede. It is excluded rather than
 * softened — a check that fails one run in three teaches people to re-run it
 * and then to ignore everything beside it. `--gate` is the flag npm test
 * passes; without it every flow runs.
 *
 * It starts tools/serve.py if nothing is answering, and stops it again if it
 * was the one that started it — it will not kill a server you are using.
 */

import { pathToFileURL } from "node:url";
import path from "node:path";
import { EDGE, BASE, ensureServer, newPage, report } from "./clicks/harness.mjs";

const FLOWS = [
  "wallet.mjs",
  "shop-agegate.mjs",
  "shop-odds.mjs",
  "shop-limits.mjs",
  "pack-purchase.mjs",
  "pack-reveal.mjs",
  "daglabs-titles.mjs",
  "share-images.mjs",
  "journal.mjs",
  "deck-builder.mjs",
  "deck-decks.mjs",
  "deck-lists.mjs",
  "deck-notes.mjs",
  "trade-picker.mjs",
  "battle-difficulty.mjs",
  "story-staging.mjs",
  "story-ladder.mjs",
  "story-loaner.mjs",
  "story-reward.mjs",
  "story-loss.mjs",
  "story-dev.mjs",
  "battle-play-modes.mjs",
  "battle-sheets.mjs",
  "battle-turn.mjs",
];

const args = process.argv.slice(2);
const gateOnly = args.includes("--gate");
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

const server = await ensureServer();
if (server.started) console.log(`check-clicks: started tools/serve.py at ${BASE}`);

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? EDGE,
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars"],
});

console.log(`check-clicks: driving ${BASE}\n`);

const results = [];
const skipped = [];
for (const file of FLOWS) {
  const mod = await import(pathToFileURL(path.resolve("scripts/clicks", file)).href);
  if (!wanted(file, mod.name)) continue;
  /* A flow can declare itself not ready to gate a commit. It is still run by
     `npm run check:clicks`; it just does not fail `npm test`. The skip is
     PRINTED, so nobody discovers months later that a flow quietly stopped
     being part of the gate. */
  if (gateOnly && mod.flaky) { skipped.push(mod.name); continue; }

  /* A fresh page per flow. These share localStorage through the stub wallet
     and ledger, so a flow that inherited the last one's state would pass or
     fail for reasons that have nothing to do with it. */
  const page = await newPage(browser);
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
  await page.close();
  results.push(r);

  const bad = r.fails.length;
  console.log(`${bad ? "FAIL" : "ok  "}  ${r.name}`);
  for (const n of r.notes) console.log(`        · ${n}`);
  for (const f of r.fails) console.log(`        ✗ ${f}`);
  if (bad || r.notes.length) console.log("");
}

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
    (skipped.length ? `, ${skipped.length} not gating` : "")
);
process.exit(total ? 1 : 0);
