/**
 * The deck builder's Save button, the My decks panel, and the dev deck.
 *
 * SAVE IS AUTHORITATIVE (CLAUDE.md, "The deck builder's Save is
 * authoritative"): the builder edits a working copy in memory and js/decks.js
 * does not move until Save is pressed. So "Unsaved" means exactly that — the
 * edit exists only in this tab — and the assertions are: nothing to save on a
 * freshly opened deck, something to save after a tap, nothing to save again
 * once it has been pressed, and an unsaved edit mirrored to a draft that is
 * offered back on reopen and never written to the stored deck on its own.
 *
 * The panel is checked for the things a list of decks has to get right and can
 * silently get wrong: the right count and valid state per row, the active
 * marker on the active one, and — the one worth having — that opening a deck
 * from it actually changes what the builder is editing.
 */
import { open, resetState, until, report } from "./harness.mjs";

export const name = "deck builder: save state, my decks panel, dev deck";

const saveState = () => {
  const b = document.querySelector(".dksave");
  return {
    there: !!b,
    label: b?.textContent.replace(/\s+/g, " ").trim() ?? null,
    dirty: b?.classList.contains("is-dirty") ?? null,
    saved: b?.classList.contains("is-saved") ?? null,
    disabled: b?.disabled ?? null,
    dot: !!document.querySelector(".dksave__dot"),
  };
};

const panelState = () => ({
  open: !!document.querySelector(".dkdecks.is-open, .builder__panes.is-decks-open .dkdecks"),
  rows: [...document.querySelectorAll(".dkdecks__row")].map((r) => ({
    name: r.querySelector(".dkdecks__name")?.textContent.trim() ?? "",
    count: r.querySelector(".dkdecks__count")?.textContent.trim() ?? "",
    ok: r.querySelector(".dkdecks__count")?.classList.contains("is-ok") ?? null,
    active: !!r.querySelector(".dkdecks__active"),
    isOpen: r.classList.contains("is-open"),
    acts: [...r.querySelectorAll(".dkdecks__acts button")].map((b) => b.textContent.trim()),
  })),
});

export async function run(page) {
  const r = report(name);
  await resetState(page);
  await open(page, "deck.html?tab=build");

  // --- the dev deck button -------------------------------------------------
  /* Dev-gated on /__assets.json, which only tools/serve.py answers — so it IS
     here under the check's own server, and must not be in production. */
  const devBtn = await until(
    page,
    () => {
      const b = [...document.querySelectorAll(".builder__dev button")].find((x) =>
        /dev deck/i.test(x.textContent)
      );
      return b ? b.textContent.trim() : null;
    },
    { timeout: 12000 }
  );
  r.expect(!!devBtn, "the dev deck button is offered on the dev server");
  if (!devBtn) return r;

  await page.evaluate(() =>
    [...document.querySelectorAll(".builder__dev button")]
      .find((x) => /dev deck/i.test(x.textContent))
      ?.click()
  );
  const dealt = await until(
    page,
    () => document.querySelectorAll(".pane--deck .dkcard").length >= 50,
    { timeout: 20000 }
  );
  r.expect(!!dealt, "one tap gives a 50-card deck");
  const after = await page.evaluate(() => ({
    count: document.querySelector(".pane--deck .pane__count")?.textContent.trim() ?? null,
    connected: !!document.querySelector(".wallet__addr"),
    collection: document.querySelectorAll(".pane--collection .dkcard").length,
  }));
  r.eq(after.count, "50/50", "and it is a legal one");
  r.expect(after.connected, "with the wallet connected");
  r.expect(after.collection > 0, "and a collection to build from", `had ${after.collection}`);

  // --- save state ----------------------------------------------------------
  let s = await page.evaluate(saveState);
  r.expect(s.there, "there is a Save button");
  r.expect(s.disabled, "nothing to save on a deck just opened", `label ${JSON.stringify(s.label)}`);
  r.expect(!s.dot, "and no unsaved dot");

  await page.evaluate(() =>
    document.querySelector(".pane--deck .dkcard .dc-card[role='button']")?.click()
  );
  await until(page, () => !!document.querySelector(".dksave.is-dirty"), { timeout: 4000 });
  s = await page.evaluate(saveState);
  r.expect(s.dirty, "changing the deck marks it unsaved");
  r.expect(s.dot, "and shows the dot");
  r.expect(!s.disabled, "and the button becomes pressable");

  await page.evaluate(() => document.querySelector(".dksave")?.click());
  await until(page, () => !!document.querySelector(".dksave.is-saved"), { timeout: 3000, step: 40 });
  s = await page.evaluate(saveState);
  r.expect(/saved/i.test(s.label ?? ""), "pressing it confirms", `label ${JSON.stringify(s.label)}`);
  r.expect(s.saved, "with the saved state on the button");

  await until(
    page,
    () => {
      const b = document.querySelector(".dksave");
      return b && !b.classList.contains("is-saved") && !b.classList.contains("is-dirty") ? true : null;
    },
    { timeout: 6000 }
  );
  s = await page.evaluate(saveState);
  r.expect(!s.dirty && !s.dot, "and the confirmation clears back to nothing to save", `label ${JSON.stringify(s.label)}`);

  // --- the my decks panel --------------------------------------------------
  let p = await page.evaluate(panelState);
  r.expect(!p.open, "the decks panel starts closed");

  await page.evaluate(() =>
    [...document.querySelectorAll("button")].find((b) => /^my decks$/i.test(b.textContent.trim()))?.click()
  );
  await until(page, () => document.querySelectorAll(".dkdecks__row").length > 0, { timeout: 4000 });
  p = await page.evaluate(panelState);
  r.expect(p.open, "My decks opens it");
  r.expect(p.rows.length >= 1, "and it lists the wallet's decks", `rows: ${p.rows.length}`);

  const row = p.rows[0];
  r.eq(row.count, "49/50", "each row carries its own count");
  r.expect(row.ok === false, "and says when a deck is not legal");
  r.expect(row.active, "the active deck is marked");
  r.expect(row.isOpen, "and the one being edited is marked too");
  r.eq(row.acts.join(","), "Active,Duplicate,Delete", "with set-active, duplicate and delete");

  // --- duplicating opens the copy -----------------------------------------
  await page.evaluate(() =>
    [...document.querySelectorAll(".dkdecks__row")][0]
      ?.querySelectorAll(".dkdecks__acts button")[1]
      ?.click()
  );
  await until(page, () => document.querySelectorAll(".dkdecks__row").length === 2, { timeout: 4000 });
  p = await page.evaluate(panelState);
  r.eq(p.rows.length, 2, "duplicating adds a deck");
  const copy = p.rows.find((x) => /copy/i.test(x.name));
  r.expect(!!copy, "named as a copy", `names: ${p.rows.map((x) => x.name).join(" | ")}`);
  r.expect(copy?.isOpen, "and the copy is what the builder opens");
  r.expect(!copy?.active, "without stealing active from the original");

  /* --- SET ACTIVE, actually pressed ---------------------------------------
     Every other check of the active marker only ever saw the first deck, which
     is active from birth — so the control that MOVES it had never been pressed
     by any flow. Press it on the copy, see the marker move, and move it back. */
  const setActive = (nm) =>
    page.evaluate((nm) => {
      const b = [...document.querySelectorAll(".dkdecks__row")]
        .find((r2) => r2.querySelector(".dkdecks__name")?.textContent.trim() === nm)
        ?.querySelectorAll(".dkdecks__acts button")[0];
      if (!b || b.disabled) return false;
      b.click();
      return true;
    }, nm);
  const activeIs = (nm) =>
    until(
      page,
      (nm) =>
        [...document.querySelectorAll(".dkdecks__row")]
          .find((r2) => r2.querySelector(".dkdecks__active"))
          ?.querySelector(".dkdecks__name")?.textContent.trim() === nm || null,
      { timeout: 4000, arg: nm }
    );
  const origName = p.rows.find((x) => !/copy/i.test(x.name))?.name;
  r.expect(await setActive(copy?.name), "a deck that is not active offers Set active");
  r.expect(!!(await activeIs(copy?.name)), "pressing it moves the active marker to that deck");
  r.eq(
    (await page.evaluate(panelState)).rows.filter((x) => x.active).length,
    1,
    "and exactly one deck is active"
  );
  r.expect(await setActive(origName), "the original offers Set active in turn");
  r.expect(!!(await activeIs(origName)), "and pressing it moves the marker back");
  p = await page.evaluate(panelState);

  // --- opening a deck from the panel --------------------------------------
  const original = p.rows.find((x) => !/copy/i.test(x.name));
  await page.evaluate((nm) => {
    [...document.querySelectorAll(".dkdecks__row")]
      .find((r2) => r2.querySelector(".dkdecks__name")?.textContent.trim() === nm)
      ?.querySelector(".dkdecks__name")
      ?.click();
  }, original.name);
  await until(
    page,
    (nm) =>
      [...document.querySelectorAll(".dkdecks__row.is-open .dkdecks__name")].some((n) => n.textContent.trim() === nm) || null,
    { timeout: 4000, arg: original.name }
  );
  p = await page.evaluate(panelState);
  r.expect(
    p.rows.find((x) => x.name === original.name)?.isOpen,
    "tapping a deck's name opens it in the builder"
  );

  /* --- THE DRAFT: crash protection that is never the deck -----------------
     An edit lives in memory, so a crash between the first tap and Save would
     take it. The working copy is mirrored to localStorage on every change and
     OFFERED BACK on reopen — offered, not applied, because silently restoring
     would show a deck that differs from the one the reader saved with nothing
     to say why, and they may have abandoned it on purpose.

     Both halves are asserted, and the second is the one that matters: the
     draft must never reach the stored deck on its own. */
  await page.evaluate(() => {
    window.confirm = () => true;
  });

  // An edit, left unsaved, then a reload.
  await page.evaluate(() =>
    document.querySelector(".pane--collection .dkcard:not(.is-in) .dc-card[role='button']")?.click()
  );
  await until(page, () => !!document.querySelector(".dksave.is-dirty"), { timeout: 4000 });
  const draftState = await page.evaluate(async () => {
    const { PLAYER_ADDRESS } = await import("./js/stub-ledger.js");
    const d = await import("./js/decks.js");
    const s = d.loadDecks(PLAYER_ADDRESS);
    const deck = s.decks.find((x) => x.id === s.activeId) ?? s.decks[0];
    return {
      onScreen: document.querySelectorAll(".pane--deck .dkcard").length,
      storedCards: deck.cards.length,
      draftCards: d.readDraft(PLAYER_ADDRESS, deck.id)?.cards.length ?? null,
      id: deck.id,
    };
  });
  r.expect(draftState.draftCards != null, "an unsaved edit is mirrored to a draft");
  r.eq(draftState.draftCards, draftState.onScreen, "the draft matches what is on screen");
  r.expect(
    draftState.storedCards !== draftState.draftCards,
    "and the stored deck is NOT the draft",
    `stored ${draftState.storedCards}, draft ${draftState.draftCards}`
  );

  /* Reload and say yes. `window.confirm` is replaced before the module runs,
     so the builder's own prompt is what is being answered. */
  await page.evaluateOnNewDocument(() => {
    window.confirm = () => true;
  });
  await open(page, "deck.html?tab=build");
  r.expect(
    !!(await until(page, () => document.querySelectorAll(".pane--deck .dkcard").length > 0, { timeout: 12000 })),
    "the builder re-renders its deck after a reload"
  );
  const restored = await page.evaluate(() => document.querySelectorAll(".pane--deck .dkcard").length);
  r.eq(restored, draftState.draftCards, "saying yes restores the unsaved edit");

  const stillStored = await page.evaluate(async () => {
    const { PLAYER_ADDRESS } = await import("./js/stub-ledger.js");
    const d = await import("./js/decks.js");
    const s = d.loadDecks(PLAYER_ADDRESS);
    return (s.decks.find((x) => x.id === s.activeId) ?? s.decks[0]).cards.length;
  });
  r.eq(stillStored, draftState.storedCards, "and restoring still does not write to the stored deck");

  // Saying no throws the draft away and leaves the stored deck showing.
  await page.evaluateOnNewDocument(() => {
    window.confirm = () => false;
  });
  await page.evaluate(() =>
    document.querySelector(".pane--collection .dkcard:not(.is-in) .dc-card[role='button']")?.click()
  );
  await until(page, () => !!document.querySelector(".dksave.is-dirty"), { timeout: 4000 });
  await open(page, "deck.html?tab=build");
  r.expect(
    !!(await until(page, () => document.querySelectorAll(".pane--deck .dkcard").length > 0, { timeout: 12000 })),
    "the builder re-renders its deck after a second reload"
  );
  const declined = await page.evaluate(async () => {
    const { PLAYER_ADDRESS } = await import("./js/stub-ledger.js");
    const d = await import("./js/decks.js");
    const s = d.loadDecks(PLAYER_ADDRESS);
    const deck = s.decks.find((x) => x.id === s.activeId) ?? s.decks[0];
    return {
      onScreen: document.querySelectorAll(".pane--deck .dkcard").length,
      stored: deck.cards.length,
      draft: d.readDraft(PLAYER_ADDRESS, deck.id),
    };
  });
  r.eq(declined.onScreen, declined.stored, "saying no leaves the stored deck showing");
  r.expect(declined.draft == null, "and throws the draft away");

  // Back to yes for the rest of the flow.
  await page.evaluateOnNewDocument(() => {
    window.confirm = () => true;
  });

  // --- delete --------------------------------------------------------------
  await page.evaluate(() => {
    window.confirm = () => true;
  });
  await page.evaluate(() =>
    [...document.querySelectorAll(".dkdecks__row")]
      .find((r2) => /copy/i.test(r2.querySelector(".dkdecks__name")?.textContent ?? ""))
      ?.querySelectorAll(".dkdecks__acts button")[2]
      ?.click()
  );
  await until(page, () => document.querySelectorAll(".dkdecks__row").length === 1, { timeout: 4000 });
  p = await page.evaluate(panelState);
  r.eq(p.rows.length, 1, "deleting removes it from the list");

  return r;
}
