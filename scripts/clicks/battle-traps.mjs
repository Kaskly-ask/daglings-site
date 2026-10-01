/**
 * Trap cards — the dev-only experiment behind `?traps=1` (CONFIG.traps in the
 * engine, which ships OFF; docs/private/ops/DESIGN_TRAPS.md).
 *
 * What a player would expect, in order:
 *
 *  1. WITHOUT the query the table is the table it always was: four "Trap"
 *     placeholders a side, "(coming later)", and no trap control anywhere.
 *  2. WITH it, after the draw, tapping a trap in your trap hand SETS it: a
 *     block leaves the bank, the slot shows a set trap with its name (it is
 *     yours), the log says "You set a trap." without naming it, and a second
 *     trap that turn is refused on the control itself.
 *  3. A RIVAL'S SET TRAP SAYS NOTHING. Played on until the rival has set one:
 *     its cell carries no id, no data attribute, no title, and no trap's name
 *     or key anywhere in its markup — the card-back rule, for traps.
 *  4. A SPRUNG TRAP IS IN THE BATTLE LOG, by name.
 *
 * Seeded (seedAndHurry), so the duel is the same every run. The human only
 * sets traps and never plays a Dagling, which is what gets the rival
 * attacking and playing into them.
 */
import { open, resetState, until, report, waitForMyTurn, clickUntil, seedAndHurry } from "./harness.mjs";
import { TRAPS } from "../../js/battle-engine.js";

export const name = "battle: set a trap (dev ?traps=1), and a rival's says nothing";
export const reducedMotion = true;

const SEED = 5;
const MAX_TURNS = 14;
const TRAP_WORDS = Object.entries(TRAPS).flatMap(([key, t]) => [key, t.name]);

/** Everything the page shows about traps, read the way a player would. */
function readTraps(words) {
  const row = (p) => document.getElementById(`dg-traps-${p}`);
  const cells = (p) => [...row(p).children];
  const bank = Number(document.querySelector("#dg-hud-0 .dg-bank b")?.textContent ?? NaN);
  const rival = cells(1).map((c) => ({
    set: c.classList.contains("is-set"),
    text: c.textContent.trim(),
    attrs: [...c.attributes].map((a) => a.name).sort(),
    classes: [...c.classList].sort().join(" "),
    leaks: words.filter((w) => c.outerHTML.toLowerCase().includes(w.toLowerCase())),
  }));
  return {
    bank,
    rowLabel: [row(0).getAttribute("aria-label"), row(1).getAttribute("aria-label")],
    mine: cells(0).map((c) => ({ set: c.classList.contains("is-set"), name: c.querySelector(".dg-trap__name")?.textContent ?? null })),
    rival,
    rivalRowLeaks: words.filter((w) => row(1).outerHTML.toLowerCase().includes(w.toLowerCase())),
    buttons: [...document.querySelectorAll("#dg-traphand-0 .dg-traphand__btn")].map((b) => ({
      id: b.dataset.id, disabled: b.disabled, label: b.firstChild?.textContent ?? "", title: b.title,
    })),
    log: [...document.querySelectorAll("#dg-log li")].map((li) => li.textContent),
  };
}

async function clearDiscard(page) {
  for (let i = 0; i < 4; i++) {
    const more = await page.evaluate(() => {
      if (!document.querySelector('[data-act="discard-confirm"], [data-act="discard-cancel"]') &&
          !document.querySelector("#dg-hand .dc-card.is-target")) return false;
      document.querySelector("#dg-hand .dc-card.is-target")?.click();
      return true;
    });
    if (!more) return;
    await until(page, () => !!document.querySelector('[data-act="discard-confirm"]'), { timeout: 3000 });
    await page.evaluate(() => document.querySelector('[data-act="discard-confirm"]')?.click());
    await until(page, () => !document.querySelector('[data-act="discard-confirm"]'), { timeout: 3000 });
  }
}

export async function run(page) {
  const r = report(name);
  await resetState(page);
  await seedAndHurry(page, SEED);

  // ---- 1. off by default --------------------------------------------------
  await open(page, "battle.html", { ready: () => !!document.querySelector("#dg-piles-0 .dg-pile--deck") });
  const off = await page.evaluate(() => ({
    mine: document.getElementById("dg-traps-0").textContent.replace(/\s+/g, ""),
    label: document.getElementById("dg-traps-0").getAttribute("aria-label"),
    controls: document.querySelectorAll('[data-act="set-trap"], .dg-trap.is-set').length,
  }));
  r.eq(off.mine, "TrapTrapTrapTrap", "without ?traps=1 the trap row is the old placeholder");
  r.expect(/coming later/.test(off.label ?? ""), "without ?traps=1 the row still says coming later", off.label);
  r.eq(off.controls, 0, "without ?traps=1 there is no trap control");

  // ---- 2. set a trap ------------------------------------------------------
  await open(page, "battle.html?traps=1", {
    ready: () => document.querySelectorAll("#dg-traphand-0 .dg-traphand__btn").length > 0,
  });
  const turn = await waitForMyTurn(page);
  r.eq(turn, "draw", "the duel opens on your draw");
  await clickUntil(page, '[data-act="draw"]', () => !!document.querySelector('[data-act="end"]'));
  const before = await page.evaluate(readTraps, TRAP_WORDS);
  r.eq(before.rowLabel[0], "Your trap slots", "with ?traps=1 the row is live");
  r.eq(before.mine.filter((c) => c.set).length, 0, "no trap is set before you set one");
  const pick = before.buttons.find((b) => !b.disabled);
  if (!r.expect(!!pick, "a trap in hand can be set after the draw", JSON.stringify(before.buttons))) return r;

  await page.evaluate((id) => document.querySelector(`#dg-traphand-0 [data-act="set-trap"][data-id="${id}"]`)?.click(), pick.id);
  await until(page, () => document.querySelectorAll("#dg-traps-0 .dg-trap.is-set").length === 1 || null, { timeout: 4000 });
  const after = await page.evaluate(readTraps, TRAP_WORDS);
  const setCells = after.mine.filter((c) => c.set);
  r.eq(setCells.length, 1, "tapping the trap sets it in a slot");
  r.eq(after.bank, before.bank - 1, "setting a trap costs one block");
  r.eq(`Set ${setCells[0]?.name}`, pick.label, "your set trap shows its own name");
  r.eq(after.buttons.length, before.buttons.length - 1, "the trap leaves your trap hand");
  r.expect(after.log[0] === "You set a trap.", "the log says a trap was set", after.log[0]);
  r.expect(!TRAP_WORDS.some((w) => after.log[0]?.includes(w)), "the log does not name a set trap", after.log[0]);
  r.expect(after.buttons.every((b) => b.disabled && /Already set a trap/.test(b.title)), "one trap a turn: the rest are refused", JSON.stringify(after.buttons));

  // ---- 3 & 4. play on until the rival has set one and one has sprung --------
  let rivalSet = null;
  let sprung = null;
  for (let t = 0; t < MAX_TURNS && !(rivalSet && sprung); t++) {
    await clickUntil(page, '[data-act="end"]', () => !document.querySelector('[data-act="end"]'), { tries: 8, gap: 400 });
    let mine = await waitForMyTurn(page);
    if (mine === "over" || !mine) break;
    await clearDiscard(page);
    mine = await waitForMyTurn(page);
    if (mine === "draw") await clickUntil(page, '[data-act="draw"]', () => !!document.querySelector('[data-act="end"]') || !!document.querySelector('[data-act="discard-confirm"], #dg-hand .dc-card.is-target'));
    await clearDiscard(page);
    const now = await page.evaluate(readTraps, TRAP_WORDS);
    if (!rivalSet && now.rival.some((c) => c.set)) rivalSet = now;
    sprung ??= now.log.find((l) => /trap springs — /.test(l)) ?? null;
    const free = now.buttons.find((b) => !b.disabled);
    if (free) await page.evaluate((id) => document.querySelector(`#dg-traphand-0 [data-act="set-trap"][data-id="${id}"]`)?.click(), free.id);
  }

  if (r.expect(!!rivalSet, `the rival set a trap within ${MAX_TURNS} turns`)) {
    const cells = rivalSet.rival.filter((c) => c.set);
    r.expect(cells.every((c) => c.text === "Set"), "a rival's set trap reads only \"Set\"", JSON.stringify(cells));
    r.expect(cells.every((c) => c.attrs.join(",") === "aria-label,class"), "a rival's set trap carries no id, data or title", JSON.stringify(cells.map((c) => c.attrs)));
    r.expect(new Set(cells.map((c) => c.classes)).size === 1 && cells[0].classes === "dg-trap is-set", "every rival trap has the same classes", JSON.stringify(cells.map((c) => c.classes)));
    r.eq(rivalSet.rivalRowLeaks.join(","), "", "no trap's name or key anywhere in the rival's trap row");
    r.note(`rival set ${cells.length} trap(s)`);
  }
  if (r.expect(!!sprung, `a trap sprang within ${MAX_TURNS} turns and the log named it`)) {
    r.expect(TRAP_WORDS.some((w) => sprung.includes(w)), "the sprung trap is named in the log", sprung);
    r.note(sprung);
  }
  return r;
}
