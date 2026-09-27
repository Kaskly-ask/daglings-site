/**
 * COMMUNITY DECKS: THE OVERLAY IS TRUE, AND STARTING ONE BUILDS A REAL DECK.
 *
 * `scripts/decklists.test.mjs` proves the lists are legal fifty-card decks and
 * that `ownedAgainst` counts copies rather than species. This drives the pane:
 *
 *   1. The tab exists and the lists render with a "you own X/50" overlay.
 *   2. THE OVERLAY MATCHES THE WALLET. It is a claim about somebody's cards, and
 *      the flattering direction is the bad one to be wrong in — so it is checked
 *      against the holdings the page actually has.
 *   3. Starting a list makes a REAL deck, in the builder, containing the cards
 *      this wallet holds. A partial deck is a starting point, not a failure:
 *      js/decks.js stores a short deck deliberately.
 *   4. NOTHING ON THE PANE POINTS AT THE SHOP. "You own 34/50" is one step from
 *      "buy the other 16" and that step is what rec 9 exists to remove.
 */
import { open, resetState, until, report } from "./harness.mjs";

export const name = "community decks: the X/50 overlay, and starting one";

export async function run(page) {
  const r = report(name);
  await resetState(page);

  /* A demo wallet, so the overlay has something real to be about. ?demo=60 mints
     60 legal cards into the stub ledger and connects (dev-gated). */
  await open(page, "deck.html?demo=60");
  r.expect(!!(await until(page, () => !!document.querySelector(".wallet__addr"), { timeout: 10000 })), "?demo= connects a wallet");

  /* --- (1) the tab --------------------------------------------------------- */
  const tabs = await page.evaluate(() =>
    [...document.querySelectorAll("#deck-tabs .tab")].map((b) => b.textContent.trim())
  );
  r.expect(
    tabs.includes("Community decks"),
    "My Deck offers a Community decks tab",
    `tabs: ${tabs.join(" | ")}`
  );

  await page.evaluate(() => {
    [...document.querySelectorAll("#deck-tabs .tab")]
      .find((b) => /community/i.test(b.textContent))
      ?.click();
  });

  const pane = await until(
    page,
    () => {
      const decks = [...document.querySelectorAll(".lists__deck")];
      if (!decks.length) return null;
      return {
        count: decks.length,
        cards: decks.map((d) => ({
          name: d.querySelector(".lists__name")?.textContent.trim() ?? null,
          by: d.querySelector(".lists__by")?.textContent.trim() ?? null,
          count: d.querySelector(".lists__count")?.textContent.replace(/\s+/g, " ").trim() ?? null,
          chips: d.querySelectorAll(".lists__chip").length,
          short: d.querySelectorAll(".lists__chip.is-short").length,
          meter: d.querySelector(".lists__meter-fill")?.style.width ?? null,
          start: !!d.querySelector(".btn"),
        })),
        /* Everything on the pane, for the shop-link check. */
        links: [...document.querySelectorAll("#deck-lists a")].map((a) => a.getAttribute("href")),
        text: document.getElementById("deck-lists")?.textContent.replace(/\s+/g, " ").trim() ?? "",
      };
    },
    { timeout: 12000 }
  );

  r.expect(!!pane, "the lists render");
  if (!pane) return r;
  r.expect(pane.count >= 3, "there are lists to pick from", `${pane.count}`);

  for (const d of pane.cards) {
    r.expect(
      /\d+\/\d+/.test(d.count ?? ""),
      `${d.name} shows a "you own X/50" count`,
      `read: ${d.count}`
    );
    r.expect(d.start, `${d.name} offers a way to start it`);
    r.expect(d.chips > 0, `${d.name} shows the cards in it`);
  }
  r.note(pane.cards.map((d) => `${d.name}: ${d.count}`).join(" | "));

  /* --- (2) the overlay matches the wallet ---------------------------------
     A RENDER CHECK, NOT A LOGIC CHECK. The expected numbers come from the same
     `ownedAgainst` the page calls, so a counting bug in it would agree with
     itself here. What this proves is that the page prints what the function
     says, for this wallet; that the function counts COPIES correctly is
     scripts/decklists.test.mjs's job, against hand-built holdings. */
  const truth = await page.evaluate(async () => {
    const { loadDecklists, ownedAgainst } = await import("./js/decklists.js");
    const { getHoldings } = await import("./js/wallet.js");
    const { decks } = await loadDecklists();
    const holdings = await getHoldings();
    return decks.map((d) => {
      const o = ownedAgainst(d, holdings);
      return { name: d.name, owned: o.owned, size: o.size };
    });
  });

  for (const t of truth) {
    const shown = pane.cards.find((c) => c.name === t.name);
    r.expect(
      shown?.count?.startsWith(`${t.owned}/${t.size}`),
      `${t.name}'s overlay matches the wallet`,
      `page says ${JSON.stringify(shown?.count)}, the wallet says ${t.owned}/${t.size}`
    );
  }
  r.note(`wallet: ${truth.map((t) => `${t.name} ${t.owned}/${t.size}`).join(" | ")}`);

  /* --- (4) nothing points at the shop ------------------------------------- */
  r.eq(
    pane.links.filter((h) => /shop/i.test(h ?? "")).length,
    0,
    `the pane links to the shop: ${pane.links.join(", ")}`
  );
  r.expect(
    !/\$\d|\bKAS\b|\bbuy\b/i.test(pane.text),
    "and mentions no price and no buying",
    `found money-shaped copy in the pane`
  );

  /* --- (3) starting one builds a real deck -------------------------------- */
  const before = await page.evaluate(async () => {
    const { loadDecks } = await import("./js/decks.js");
    const { getAddress } = await import("./js/wallet.js");
    return loadDecks(getAddress()).decks.length;
  });

  const first = pane.cards[0];
  await page.evaluate(() => {
    document.querySelector(".lists__deck .btn")?.click();
  });

  /* Starting switches to the builder, which is the obvious next place. */
  const switched = await until(
    page,
    () => {
      const current = document.querySelector("#deck-tabs .tab.is-current");
      return current && /build/i.test(current.textContent) ? true : null;
    },
    { timeout: 10000 }
  );
  r.expect(!!switched, "starting a list takes you to the builder");

  const made = await page.evaluate(async () => {
    const { loadDecks } = await import("./js/decks.js");
    const { getHoldings, getAddress } = await import("./js/wallet.js");
    const { loadDecklists, ownedAgainst } = await import("./js/decklists.js");
    const state = loadDecks(getAddress());
    const deck = state.decks[state.decks.length - 1];
    const { decks } = await loadDecklists();
    const list = decks[0];
    const o = ownedAgainst(list, await getHoldings());
    return { name: deck?.name, cards: deck?.cards?.length ?? 0, expected: o.owned, listName: list.name };
  });

  r.eq(made.name, first.name, "the new deck is named after the list");
  /* WHAT THE WALLET CAN FILL, not fifty. js/decks.js stores a short deck on
     purpose — "building is a process" — so a partial deck is a real starting
     point rather than a refusal. */
  r.eq(
    made.cards,
    made.expected,
    "and holds exactly the cards the wallet could fill from the list"
  );
  r.expect(made.cards > 0, "which is more than nothing", `${made.cards}`);
  r.note(`started "${made.name}" with ${made.cards} cards`);

  r.eq(
    await page.evaluate(async () => {
      const { loadDecks } = await import("./js/decks.js");
      const { getAddress } = await import("./js/wallet.js");
      return loadDecks(getAddress()).decks.length;
    }),
    before + 1,
    "exactly one deck was created"
  );

  return r;
}
