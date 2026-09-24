/**
 * The deck builder: add, remove, persist, set active.
 *
 * "Save" is not a button here and that is deliberate — js/decks.js writes on
 * every mutation. So the thing to assert is not that a Save control works, it
 * is that THE DECK IS STILL THERE AFTER A RELOAD, which is what a player means
 * by saved. A builder that looked right and forgot everything on refresh would
 * pass any check that only counted rows.
 *
 * Seeded with ?demo=, the dev hook that mints legal holdings into the stub
 * ledger and connects — building a deck by hand is 50 clicks and this is a
 * check, not an endurance test.
 */
import { open, resetState, until, wait, report } from "./harness.mjs";

export const name = "deck builder add / remove / persist / set active";

/* THE COLLECTION KEEPS A CARD IT HAS LENT TO A DECK and badges it `.is-in`,
   rather than removing it. That is deliberate — the collection is what you
   own, not what is spare, and a card can sit in several decklists at once
   (CLAUDE.md, "A deck is a list of card IDs"). So the thing to assert is the
   BADGE COUNT, never a shrinking collection. */
const paneState = () => ({
  collection: document.querySelectorAll(".pane--collection .dkcard").length,
  markedInDeck: document.querySelectorAll(".pane--collection .dkcard.is-in").length,
  inDeck: document.querySelectorAll(".pane--deck .dkcard").length,
  deckCount: document.querySelector(".pane--deck .pane__count")?.textContent.trim() ?? null,
});

export async function run(page) {
  const r = report(name);
  await resetState(page);

  // 40 holdings is enough to add and remove from without paging into it.
  await open(page, "deck.html?tab=build&demo=40", { settle: 3200 });

  await until(page, () => !!document.querySelector(".wallet__addr"), { timeout: 8000 });

  /* The builder opens with no decks and a "Start a deck" button, or with one
     already made. Either way, get to a deck. */
  const started = await page.evaluate(() => {
    const start = [...document.querySelectorAll("button")].find((b) =>
      /start a deck|^new$/i.test(b.textContent.trim())
    );
    if (start) { start.click(); return "clicked"; }
    return "already had one";
  });
  r.note(`deck: ${started}`);
  await wait(1200);

  const haveBuilder = await until(
    page,
    () => document.querySelectorAll(".dkcard").length > 0,
    { timeout: 8000 }
  );
  r.expect(!!haveBuilder, "the builder shows the collection as cards to add");
  if (!haveBuilder) {
    r.note(await page.evaluate(() => document.body.textContent.replace(/\s+/g, " ").slice(0, 300)));
    return r;
  }

  const before = await page.evaluate(paneState);
  r.note(`before: collection ${before.collection}, in deck ${before.inDeck}`);
  r.eq(before.inDeck, 0, "a new deck starts empty");

  // --- ADD three cards -----------------------------------------------------
  /* The CARD is the control — `.dc-card[role=button]` inside each `.dkcard`,
     with aria-pressed saying whether it is in the deck. Three DIFFERENT cards,
     because tapping the same one twice is a toggle and would net out at one. */
  const picked = await page.evaluate(() => {
    const cards = [...document.querySelectorAll(".pane--collection .dkcard .dc-card[role='button']")].slice(0, 3);
    cards.forEach((c) => c.click());
    return cards.length;
  });
  r.eq(picked, 3, "the collection offers cards as controls to tap");
  await wait(1200);

  const afterAdd = await page.evaluate(paneState);
  r.eq(afterAdd.inDeck, 3, "three taps put three cards in the deck");
  r.eq(afterAdd.markedInDeck, 3, "the collection badges the three as 'In deck'");
  r.eq(afterAdd.collection, before.collection, "the collection still shows everything you own");
  r.expect(
    /3\s*\/\s*50/.test(afterAdd.deckCount ?? ""),
    "the deck's count reads 3/50",
    `count read ${JSON.stringify(afterAdd.deckCount)}`
  );

  // --- REMOVE one ----------------------------------------------------------
  // Tapping a card in the DECK pane takes it back out — the same control,
  // toggled. There is no separate Remove button for a card you hold.
  const removed = await page.evaluate(() => {
    const c = document.querySelector(".pane--deck .dkcard .dc-card[role='button']");
    if (!c) return false;
    c.click();
    return true;
  });
  r.expect(removed, "a card in the deck is a control too");
  await wait(900);

  const afterRemove = await page.evaluate(paneState);
  r.eq(afterRemove.inDeck, 2, "tapping a card in the deck takes it back out");
  r.eq(afterRemove.markedInDeck, 2, "and the collection's badge count follows");

  // --- SET ACTIVE ----------------------------------------------------------
  /* The first deck you make is active already, so this asserts the STATE, and
     only clicks when there is something to click. */
  const activeState = await page.evaluate(() => {
    const b = [...document.querySelectorAll(".builder__bar button")].find((x) =>
      /active deck|set as active/i.test(x.textContent.trim())
    );
    if (!b) return "no active control at all";
    if (/^active deck$/i.test(b.textContent.trim())) return "already active";
    b.click();
    return "clicked set as active";
  });
  r.expect(activeState !== "no active control at all", "the bar carries an active-deck control", activeState);
  r.note(`active: ${activeState}`);
  await wait(800);

  const isActive = await page.evaluate(
    () => !![...document.querySelectorAll(".builder__bar button")].find((b) => /^active deck$/i.test(b.textContent.trim()))
  );
  r.expect(isActive, "the deck reads as the active deck");

  // --- PERSIST: the real test of "save" ------------------------------------
  /* No ?demo= this time. The holdings and the decklist both have to come back
     out of storage on their own — which is what a player means by saved, and
     what a check that only counted rows would never notice going wrong. */
  await open(page, "deck.html?tab=build", { settle: 3200 });
  await until(page, () => document.querySelectorAll(".pane--deck .dkcard").length > 0, {
    timeout: 8000,
  });
  const afterReload = await page.evaluate(paneState);

  r.eq(afterReload.inDeck, 2, "the deck still holds its cards after a reload");
  r.eq(afterReload.markedInDeck, 2, "and they are still badged in the collection");

  const stillActive = await page.evaluate(
    () => !![...document.querySelectorAll(".builder__bar button")].find((b) => /^active deck$/i.test(b.textContent.trim()))
  );
  r.expect(stillActive, "the active deck is still active after a reload");

  return r;
}
