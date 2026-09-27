/**
 * THE FIRST MATCH IS NOT BEHIND A WALLET, AND NEITHER IS THE SECOND DUELIST.
 *
 * "Don't gate the first match behind a wallet" is the last line of
 * docs/private/ops/RESEARCH_TCG_RETENTION.md's not-to-do list, and Story Mode was the one
 * place on the site still doing it — `js/story.js` returned
 * `{ ok: false, reason: "Connect a wallet to play the campaign." }` and the ladder
 * refused to deal.
 *
 * So this flow runs with NO WALLET AT ALL, start to finish, and asserts:
 *
 *   1. The ladder loads and the notice is an OFFER, not a blocker.
 *   2. Duelist 1 is a live control. Duelist 2 is locked by the ladder (beat the
 *      one before), which is correct. Duelist 3 and beyond are locked for a
 *      DIFFERENT reason and say so — "open once you are playing a deck you own",
 *      not "beat X first", because a player who has been told to beat somebody
 *      will go and try.
 *   3. A loaner duel actually starts, and the board says it is the Field Guide.
 *   4. Winning one plays the win scene, opens the next duelist, and MINTS
 *      NOTHING — the reward fan never appears, and what appears instead says why.
 *   5. Duelist 3 is still out of reach after a loaner win has opened duelist 2.
 *      The Field Guide reaches two, and this is the assertion that keeps it to
 *      two. (One win is played, not two: winning duelist 2 on the loaner is the
 *      same code path, and duelist 3's tile is already asserted past reach.)
 *
 * (4) is the one that matters most. A loaner win that minted would be a minted
 * card handed to a game nobody can replay, which is exactly what js/campaign.js's
 * server contract exists to prevent.
 */
import { open, resetState, until, report, readScene } from "./harness.mjs";

export const name = "story: the Field Guide plays the first two with no wallet";

/* Nothing here asserts motion; story-staging.mjs is the flow that runs the
   cutscenes at full motion. */
export const reducedMotion = true;

/** Read the ladder: what each tile is and what it says about itself. */
const readLadder = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll(".dg-duelist")].map((t) => ({
      name: t.querySelector(".dg-duelist__name")?.textContent.trim() ?? null,
      tag: t.tagName,
      locked: t.classList.contains("is-locked"),
      pastLoaner: t.classList.contains("is-past-loaner"),
      state: t.querySelector(".dg-duelist__state")?.textContent.trim() ?? null,
      id: t.dataset.duelist ?? null,
    }))
  );

/**
 * Every card in the stub ledger, per bucket. The buckets are the three the site
 * names plus any other address found in a stored ledger, so a mint into an
 * address nobody thought of is still counted.
 */
const ledgerCensus = (page) =>
  page.evaluate(async () => {
    const L = await import("./js/stub-ledger.js");
    const { GUEST_ADDRESS } = await import("./js/loaner.js");
    const addrs = new Set([L.PLAYER_ADDRESS, L.TRADER_ADDRESS, GUEST_ADDRESS]);
    for (let i = 0; i < localStorage.length; i++) {
      try {
        const v = JSON.parse(localStorage.getItem(localStorage.key(i)));
        if (!v || typeof v !== "object" || Array.isArray(v)) continue;
        for (const [k, arr] of Object.entries(v)) {
          if (Array.isArray(arr) && arr.length && arr.every((c) => c && typeof c === "object" && "serial" in c)) addrs.add(k);
        }
      } catch { /* not JSON, not a ledger */ }
    }
    const per = {};
    let total = 0;
    for (const a of addrs) total += per[a] = L.holdingsOf(a).length;
    return { total, guest: per[GUEST_ADDRESS], per };
  });

export async function run(page) {
  const r = report(name);
  await resetState(page);

  /* NO WALLET. Nothing in this flow connects one, and if anything did the whole
     check would be meaningless — so it is asserted rather than assumed. */
  await open(page, "battle.html?mode=story");

  const loaded = await until(page, () => document.querySelectorAll(".dg-duelist").length > 0, {
    timeout: 25000,
  });
  r.expect(!!loaded, "the ladder loads with no wallet connected");
  if (!loaded) return r;

  r.eq(
    await page.evaluate(() => !!document.querySelector(".wallet__addr")),
    false,
    "and no wallet is connected — the rest of this flow is about that"
  );

  /* The opening cutscene now plays for a wallet-less player too: it is lore, it
     costs nothing on-chain, and holding it back would mean meeting the first
     duelist before being told what any of this is. Skip past it. */
  await until(page, () => !!document.querySelector(".dg-cut") || null, { timeout: 3000 });
  await page.evaluate(() => document.querySelector(".dg-cut__skip")?.click());
  await until(page, () => !document.querySelector(".dg-cut"), { timeout: 4000 });
  await readScene(page, { max: 8 });

  /* --- (1) the notice is an offer ----------------------------------------- */
  const notice = await page.evaluate(() => {
    const n = document.querySelector(".dg-story__notice");
    return n && !n.hidden
      ? {
          text: n.textContent.replace(/\s+/g, " ").trim(),
          loaner: n.classList.contains("dg-story__notice--loaner"),
          warn: n.classList.contains("dg-story__notice--warn"),
        }
      : null;
  });
  r.expect(!!notice, "the ladder shows a notice");
  r.eq(notice?.loaner, true, "it is styled as an offer");
  r.eq(notice?.warn, false, "…and not as a warning — nothing is wrong");
  r.expect(
    /Field Guide/.test(notice?.text ?? ""),
    "it names the Field Guide",
    `read: ${notice?.text}`
  );
  r.expect(
    /mints nothing/i.test(notice?.text ?? ""),
    "and says a loaner duel mints nothing, BEFORE one is played"
  );
  /* It used to say this, and it was the gate. */
  r.expect(
    !/Connect a wallet to play the campaign/i.test(notice?.text ?? ""),
    "and it is no longer 'connect a wallet to play'"
  );
  r.note(`notice: ${notice?.text}`);

  /* --- (2) three kinds of tile -------------------------------------------- */
  let tiles = await readLadder(page);
  r.expect(tiles.length >= 3, "the ladder has tiles", `${tiles.length}`);

  r.eq(tiles[0].tag, "BUTTON", `duelist 1 (${tiles[0].name}) is a live control`);
  r.eq(tiles[0].locked, false, "…and is not locked");
  r.expect(
    /Field Guide/.test(tiles[0].state ?? ""),
    "…and its own state line says it is a Field Guide challenge",
    `read: ${tiles[0].state}`
  );

  /* Duelist 2 is locked by the LADDER, which is right — beat the one before. */
  r.eq(tiles[1].locked, true, `duelist 2 (${tiles[1].name}) is locked by the ladder`);
  r.eq(tiles[1].pastLoaner, false, "…and not marked as out of the loaner's reach");
  r.expect(
    /Beat /i.test(tiles[1].state ?? ""),
    "…and says to beat the one before",
    `read: ${tiles[1].state}`
  );

  /* Duelist 3 is out of the loaner's REACH, which is a different sentence. */
  r.eq(tiles[2].pastLoaner, true, `duelist 3 (${tiles[2].name}) is past the Field Guide`);
  r.expect(
    /deck you own/i.test(tiles[2].state ?? ""),
    "…and says so, rather than telling the player to go and beat somebody",
    `read: ${tiles[2].state}`
  );
  r.expect(
    !/^Beat /i.test(tiles[2].state ?? ""),
    "…and does NOT say 'beat X first', which would send them after a win that changes nothing"
  );

  /* --- (3) a loaner duel really starts ------------------------------------ */
  const first = tiles[0].id;
  await page.evaluate((id) => {
    document.querySelector(`[data-duelist="${id}"]`)?.click();
  }, first);

  // The intro scene plays before the duel. Read it out.
  await readScene(page, { max: 24 });

  const board = await until(
    page,
    () => {
      const note = document.getElementById("dg-decknote");
      const seed = document.getElementById("dg-seed")?.textContent ?? "";
      if (!document.querySelector("#dg-hand .dc-card, #dg-hand .dg-slot")) return null;
      return {
        note: note && !note.hidden ? note.textContent.trim() : null,
        isLoaner: !!note?.classList.contains("is-loaner"),
        seed,
      };
    },
    { timeout: 30000 }
  );
  r.expect(!!board, "the duel deals with no wallet");
  if (board) {
    r.eq(board.isLoaner, true, "the deck note is marked as a loaner, not as a warning");
    r.expect(
      /not minted and are not yours/i.test(board.note ?? ""),
      "and it says the cards are not minted and not yours — rec 1's whole caution",
      `read: ${board.note}`
    );
    r.expect(
      /playing "Field Guide"/.test(board.seed),
      "the seed line names the deck being played",
      `read: ${board.seed}`
    );
    r.note(`deck note: ${board.note}`);
  }

  /* --- (4) winning mints nothing ------------------------------------------ */
  const before = await ledgerCensus(page);
  /* finishDuel directly, for the reason story-reward.mjs gives: playing a
     campaign duel out takes minutes and turns on whether the AI happens to lose,
     which is not what is being tested. */
  await page.evaluate(async (id) => {
    const Story = await import("./js/story.js");
    window.__done = Story.finishDuel({ duelist: id, won: true, seed: 777 });
  }, first);

  await readScene(page, { max: 24 });

  const after = await until(
    page,
    () => {
      const loanerPanel = document.querySelector(".dg-reward--loaner");
      const fan = document.querySelector(".dg-reward__fan");
      if (!loanerPanel && !fan) return null;
      return {
        sawFan: !!fan,
        text: loanerPanel?.textContent.replace(/\s+/g, " ").trim() ?? null,
      };
    },
    { timeout: 20000 }
  );
  r.expect(!!after, "something acknowledges the win");
  /* THE ASSERTION THIS FLOW EXISTS FOR. */
  r.eq(after?.sawFan, false, "NO reward fan — a loaner win hands out no card");
  r.expect(
    /mints nothing/i.test(after?.text ?? ""),
    "and it says so rather than silently skipping the reward",
    `read: ${after?.text}`
  );
  r.expect(
    /Connect a wallet/i.test(after?.text ?? ""),
    "…and says what a wallet would have got them"
  );

  /* NOTHING WAS MINTED ANYWHERE, read off the stub ledger itself. This used to
     ask `getHoldings()`, which returns [] whenever no wallet is connected — and
     this flow never connects one — so it could not fail: a loaner win that
     minted into the guest bucket would have passed it. The ledger is where a
     mint lands whoever it is for, so count every card in it. */
  const after2 = await ledgerCensus(page);
  r.eq(after2.total, before.total, "and no card was minted into any bucket of the ledger");
  r.eq(after2.guest, 0, "…the loaner's guest bucket included");
  r.note(`ledger census: ${JSON.stringify(after2.per)}`);

  await page.evaluate(() => {
    [...document.querySelectorAll(".dg-reward--loaner .pill")]
      .find((b) => /ladder/i.test(b.textContent))
      ?.click();
  });

  /* --- (5) the win opened duelist 2, and 3 is still out of reach ---------- */
  r.expect(
    !!(await until(
      page,
      () => !document.querySelector(".dg-reward") && document.querySelectorAll(".dg-duelist").length > 0,
      { timeout: 15000 }
    )),
    "Back to the ladder closes the note and shows the ladder"
  );
  tiles = await readLadder(page);

  r.eq(tiles[0].state, "Beaten — rematch", "duelist 1 reads as beaten");
  r.eq(tiles[1].locked, false, "duelist 2 is now open — a loaner win advances the ladder");
  r.eq(tiles[1].tag, "BUTTON", "…and is a live control");
  r.eq(
    tiles[2].pastLoaner,
    true,
    "duelist 3 is STILL past the Field Guide — it reaches two, and only two"
  );

  r.note(`after one win: ${tiles.slice(0, 3).map((t) => `${t.name}: ${t.state}`).join(" | ")}`);

  return r;
}
