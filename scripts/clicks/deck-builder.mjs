/**
 * The deck builder: add, remove, save, persist, and the active marker.
 *
 * SAVE IS AUTHORITATIVE (CLAUDE.md): a tap edits a working copy in memory and
 * js/decks.js does not move until Save is pressed. So this asserts both halves
 * — an edit is on screen but NOT in the store, and Save puts it there — and
 * then that THE DECK IS STILL THERE AFTER A RELOAD, which is what a player
 * means by saved. A builder that looked right and forgot everything on refresh
 * would pass any check that only counted rows. (Pressing Set active on a deck
 * that is not already active is deck-decks.mjs's job; the first deck here is
 * active from birth.)
 *
 * Seeded with ?demo=, the dev hook that mints legal holdings into the stub
 * ledger and connects — building a deck by hand is 50 clicks and this is a
 * check, not an endurance test.
 */
import { open, resetState, until, report } from "./harness.mjs";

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

/* Wait for the deck pane to hold `n` cards — the knowable end of a tap, where a
   fixed sleep was only a guess at it. Returns the pane state either way, so the
   assertions below still say what was actually there. */
const deckHolds = (page, n) =>
  until(page, (n) => document.querySelectorAll(".pane--deck .dkcard").length === n || null, { timeout: 4000, arg: n });

export async function run(page) {
  const r = report(name);
  await resetState(page);

  // 40 holdings is enough to add and remove from without paging into it.
  await open(page, "deck.html?tab=build&demo=40");
  r.expect(
    !!(await until(page, () => !!document.querySelector(".wallet__addr"), { timeout: 8000 })),
    "?demo= connects a wallet"
  );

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
  await deckHolds(page, 3);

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
  await deckHolds(page, 2);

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
  await until(page, () => [...document.querySelectorAll(".builder__bar button")].some((b) => /^active deck$/i.test(b.textContent.trim())) || null, { timeout: 3000 });

  const isActive = await page.evaluate(
    () => !![...document.querySelectorAll(".builder__bar button")].find((b) => /^active deck$/i.test(b.textContent.trim()))
  );
  r.expect(isActive, "the deck reads as the active deck");

  /* --- THE FAST PATH, AND THE FALLBACK IT HANDS BACK TO --------------------
     A tap now PATCHES one card into the deck pane instead of rebuilding both
     panes (js/deck-build.js). That is a second code path, so it needs checking
     against the first: re-sorting, grouping by type and adding while grouped
     all take the slow path, and the two must agree about what is on screen. */
  const deckPaneState = () => ({
    inDeck: document.querySelectorAll(".pane--deck .dkcard").length,
    count: document.querySelector(".pane--deck .pane__count")?.textContent.trim() ?? null,
    sticky: document.querySelector(".builder__sticky b")?.textContent.trim() ?? null,
    markedInDeck: document.querySelectorAll(".pane--collection .dkcard.is-in").length,
    groups: document.querySelectorAll(".dkgroup").length,
    summary: !!document.querySelector(".dksummary"),
  });

  // Two more by the fast path, from the collection.
  await page.evaluate(() => {
    [...document.querySelectorAll(".pane--collection .dkcard:not(.is-in) .dc-card[role='button']")]
      .slice(0, 2)
      .forEach((c) => c.click());
  });
  await deckHolds(page, 4);
  let d = await page.evaluate(deckPaneState);
  r.eq(d.inDeck, 4, "two more taps put two more cards in the deck");
  r.expect(/4\s*\/\s*50/.test(d.count ?? ""), "the deck count follows a patched add", `count read ${JSON.stringify(d.count)}`);
  r.expect(/4\s*\/\s*50/.test(d.sticky ?? ""), "and so does the sticky count", `sticky read ${JSON.stringify(d.sticky)}`);
  r.eq(d.markedInDeck, 4, "and the collection badges all four");
  r.expect(d.summary, "the deck summary is still there after a patch");

  // Re-sorting takes the slow path. It must show the same four.
  const sorted = await page.evaluate(() => {
    const btn = [...document.querySelectorAll(".pane--deck .sortbar__group button")].find(
      (b) => b.getAttribute("aria-pressed") === "false"
    );
    if (!btn) return null;
    btn.click();
    return btn.textContent.trim();
  });
  r.expect(!!sorted, "the deck pane offers another sort order to pick");
  await until(
    page,
    (want) =>
      [...document.querySelectorAll(".pane--deck .sortbar__group button")].find((b) => b.getAttribute("aria-pressed") === "true")
        ?.textContent.trim() === want || null,
    { timeout: 3000, arg: sorted }
  );
  const nowSorted = await page.evaluate(
    () =>
      [...document.querySelectorAll(".pane--deck .sortbar__group button")]
        .find((b) => b.getAttribute("aria-pressed") === "true")
        ?.textContent.trim() ?? null
  );
  r.eq(nowSorted, sorted, "and picking it selects it");
  d = await page.evaluate(deckPaneState);
  r.eq(d.inDeck, 4, "re-sorting the deck keeps all four cards", `sorted by ${sorted}`);
  r.eq(d.markedInDeck, 4, "and the collection badges are unchanged");

  // Grouping takes the slow path, and adding WHILE grouped falls back to it.
  const groupedOn = await page.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find((x) =>
      /group by type/i.test(x.textContent.trim())
    );
    if (!b) return false;
    b.click();
    return true;
  });
  r.expect(groupedOn, "the deck pane offers group by type");
  await until(page, () => document.querySelectorAll(".dkgroup").length > 0 || null, { timeout: 3000 });
  d = await page.evaluate(deckPaneState);
  r.eq(d.inDeck, 4, "grouping keeps all four cards");
  r.expect(d.groups > 0, "and shows them under type headings", `groups: ${d.groups}`);

  await page.evaluate(() => {
    document
      .querySelector(".pane--collection .dkcard:not(.is-in) .dc-card[role='button']")
      ?.click();
  });
  await deckHolds(page, 5);
  d = await page.evaluate(deckPaneState);
  r.eq(d.inDeck, 5, "adding while grouped still adds (the fallback path)");
  r.expect(d.groups > 0, "and the grouping survives it");
  r.eq(d.markedInDeck, 5, "with the collection badge following");

  // Back out of grouping, and remove one from the DECK pane by the fast path.
  await page.evaluate(() => {
    [...document.querySelectorAll("button")]
      .find((x) => /group by type/i.test(x.textContent.trim()))
      ?.click();
  });
  await until(page, () => document.querySelectorAll(".dkgroup").length === 0 || null, { timeout: 3000 });
  await page.evaluate(() => document.querySelector(".pane--deck .dkcard .dc-card[role='button']")?.click());
  await deckHolds(page, 4);
  d = await page.evaluate(deckPaneState);
  r.eq(d.inDeck, 4, "tapping a card in the deck pane removes it");
  r.expect(/4\s*\/\s*50/.test(d.count ?? ""), "and the count follows a patched remove", `count read ${JSON.stringify(d.count)}`);
  r.eq(d.markedInDeck, 4, "and the collection badge comes off");

  /* --- THE COUNT, EVERY TIME, INCLUDING OVER FIFTY ------------------------
     Reported as reading 51/50 after a removal and only correcting itself when
     something else re-rendered. It could not be reproduced on this code — both
     patched paths and the grouped fallback update it — so this is the cover
     that says so from now on, at the size where it was seen. It checks the
     VALID/INVALID state too: `is-bad` at 51 and `is-ok` at 50 is the half a
     count-only assertion would miss. */
  const countState = () => {
    const c = document.querySelector(".pane--deck .pane__count");
    return {
      text: c?.textContent.trim() ?? null,
      ok: c?.classList.contains("is-ok") ?? null,
      bad: c?.classList.contains("is-bad") ?? null,
      sticky: document.querySelector(".builder__sticky b")?.textContent.trim() ?? null,
      cards: document.querySelectorAll(".pane--deck .dkcard").length,
    };
  };

  /* Fill to 51 through the real API — the flow opened with 40 holdings, which
     is not enough to go over the limit, so the wallet is topped up first. The
     two removals after it are real taps; only the setup is by API. */
  await page.evaluate(async () => {
    const { PLAYER_ADDRESS, holdingsOf, seedDemoHoldings } = await import("./js/stub-ledger.js");
    const { loadRoster } = await import("./js/data.js");
    const { species } = await loadRoster();
    seedDemoHoldings(60, species);
    const d = await import("./js/decks.js");
    const state = d.loadDecks(PLAYER_ADDRESS);
    const deck = state.decks.find((x) => x.id === state.activeId) ?? state.decks[0];
    /* Counted locally: `addCard` returns new state and does not mutate the
       array read above, so testing `deck.cards.length` in the loop never sees
       it grow and adds every holding. */
    const have = new Set(deck.cards);
    for (const h of holdingsOf(PLAYER_ADDRESS)) {
      if (have.size >= 51) break;
      if (have.has(h.serial)) continue;
      d.addCard(PLAYER_ADDRESS, deck.id, h.serial, "x");
      have.add(h.serial);
    }
  });
  await open(page, "deck.html?tab=build");
  r.expect(
    !!(await until(page, () => document.querySelectorAll(".pane--deck .dkcard").length > 0, { timeout: 12000 })),
    "the builder re-renders the topped-up deck after a reload"
  );

  let cs = await page.evaluate(countState);
  r.eq(cs.text, "51/50", "a deck over the limit says so");
  r.expect(cs.bad, "and is marked invalid");

  await page.evaluate(() => document.querySelector(".pane--deck .dkcard .dc-card[role='button']")?.click());
  await deckHolds(page, 50);
  cs = await page.evaluate(countState);
  r.eq(cs.text, "50/50", "removing from 51 updates the count immediately");
  r.expect(cs.ok, "and flips it to valid");
  r.eq(cs.sticky, "50/50", "the sticky count agrees");
  r.eq(cs.cards, 50, "and the pane really holds 50");

  await page.evaluate(() =>
    document.querySelector(".pane--collection .dkcard.is-in .dc-card[role='button']")?.click()
  );
  await deckHolds(page, 49);
  cs = await page.evaluate(countState);
  r.eq(cs.text, "49/50", "removing from the collection pane updates it too");
  r.expect(cs.bad, "and flips it back to invalid");

  // Back to two, and SAVED, so the persistence check below has something to find.
  await page.evaluate(async () => {
    const { PLAYER_ADDRESS } = await import("./js/stub-ledger.js");
    const d = await import("./js/decks.js");
    const state = d.loadDecks(PLAYER_ADDRESS);
    const deck = state.decks.find((x) => x.id === state.activeId) ?? state.decks[0];
    d.commitDeck(PLAYER_ADDRESS, deck.id, { name: deck.name, cards: deck.cards.slice(0, 2) });
  });
  await open(page, "deck.html?tab=build");
  r.expect(
    !!(await until(page, () => document.querySelectorAll(".pane--deck .dkcard").length > 0, { timeout: 12000 })),
    "the builder re-renders the saved two after a reload"
  );

  d = await page.evaluate(deckPaneState);
  r.eq(d.inDeck, 2, "and back down to two");

  /* --- SAVE IS AUTHORITATIVE ----------------------------------------------
     The builder edits a working copy and the stored deck does not move until
     Save is pressed. So the thing to assert is BOTH halves: an edit is not in
     the store, and pressing Save puts it there. A check that only looked at
     the screen would pass on a builder that never wrote anything. */
  const stored = () =>
    page.evaluate(async () => {
      const { PLAYER_ADDRESS } = await import("./js/stub-ledger.js");
      const d = await import("./js/decks.js");
      const s = d.loadDecks(PLAYER_ADDRESS);
      const deck = s.decks.find((x) => x.id === s.activeId) ?? s.decks[0];
      return { cards: deck?.cards.length ?? -1, name: deck?.name ?? null };
    });

  r.eq((await stored()).cards, 2, "the stored deck holds two");

  await page.evaluate(() =>
    document.querySelector(".pane--collection .dkcard:not(.is-in) .dc-card[role='button']")?.click()
  );
  await deckHolds(page, 3);
  d = await page.evaluate(deckPaneState);
  r.eq(d.inDeck, 3, "adding shows three on screen");
  r.eq((await stored()).cards, 2, "but the STORED deck is untouched until Save");

  await page.evaluate(() => document.querySelector(".dksave")?.click());
  await until(page, () => !document.querySelector(".dksave.is-dirty") || null, { timeout: 3000 });
  r.eq((await stored()).cards, 3, "pressing Save writes it");

  // Put it back to two, saved, so the reload check below reads as it always has.
  await page.evaluate(() =>
    document.querySelector(".pane--deck .dkcard .dc-card[role='button']")?.click()
  );
  await deckHolds(page, 2);
  await page.evaluate(() => document.querySelector(".dksave")?.click());
  await until(page, () => !document.querySelector(".dksave.is-dirty") || null, { timeout: 3000 });
  r.eq((await stored()).cards, 2, "and removing, saved, writes that too");

  // --- PERSIST: the real test of "save" ------------------------------------
  /* No ?demo= this time. The holdings and the decklist both have to come back
     out of storage on their own — which is what a player means by saved, and
     what a check that only counted rows would never notice going wrong. */
  await open(page, "deck.html?tab=build");
  r.expect(
    !!(await until(page, () => document.querySelectorAll(".pane--deck .dkcard").length > 0, { timeout: 12000 })),
    "the builder re-renders the deck after the final reload"
  );
  const afterReload = await page.evaluate(paneState);

  r.eq(afterReload.inDeck, 2, "the deck still holds its cards after a reload");
  r.eq(afterReload.markedInDeck, 2, "and they are still badged in the collection");

  const stillActive = await page.evaluate(
    () => !![...document.querySelectorAll(".builder__bar button")].find((b) => /^active deck$/i.test(b.textContent.trim()))
  );
  r.expect(stillActive, "the active deck is still active after a reload");

  return r;
}
