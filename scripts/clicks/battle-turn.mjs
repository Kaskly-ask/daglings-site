/**
 * A whole turn against the AI: draw, play, attack a card, attack the face,
 * end turn.
 *
 * TWO GAME RULES SHAPE THIS AND NEITHER IS NEGOTIABLE FROM A TEST.
 *
 * A Dagling cannot attack the turn it is summoned, so an attack needs a card
 * played on an earlier turn — this plays on turn 1 and starts swinging on
 * turn 3. And the face can only be attacked when the RIVAL BOARD IS EMPTY
 * (attackTargetsValid returns ["player"] only then), so "attack face" is not a
 * button you can press whenever you like; it is a board state you have to
 * reach. So this drives real turns until both have happened rather than
 * pretending either can be forced.
 *
 * It fails if it never manages one of them, rather than reporting a pass for a
 * scenario it never reached — a check that can quietly test nothing is worse
 * than no check.
 */
import { open, resetState, until, wait, report, waitForMyTurn, clickUntil, seedAndHurry } from "./harness.mjs";

export const name = "battle: draw, play, attack a card, attack the face, end turn";

/**
 * GATING SINCE THE GAME WAS SEEDED (HANDOFF §27).
 *
 * This used to be excluded from `npm test` as `flaky = true`: the face is only
 * a legal target on an EMPTY rival board, and the AI replays what it loses
 * before your next turn, so reaching one depended on how that game happened to
 * be dealt — about two runs in three.
 *
 * The luck was the deal, and the deal was the only luck there was.
 * js/battle-page.js seeds each game from `Math.random()`, and from the seed on
 * the engine and the AI are deterministic (no Math.random, no clock, the search
 * capped in work — CLAUDE.md). `seedAndHurry` replaces Math.random with a
 * seeded generator before the page loads, so this is the SAME GAME every run:
 * SEED was chosen as one that reaches an empty rival board with an attacker
 * spare, and it does so every time.
 *
 * The assertion was not softened to get there. If a rules or AI change means
 * this seed no longer reaches the face, the flow still FAILS, and says how
 * close it got — pick a new seed (`BATTLE_TURN_SEED=n node
 * scripts/check-clicks.mjs battle-turn` tries one) rather than loosening the
 * check.
 */
/* 1 since the 256-bit deal seed (the page now deals from crypto.getRandomValues,
   which seedAndHurry pins): seed 4 was a different game on the new generator.
   1 reaches the face 10/10. It was 3, then 4 after the 2026-09 roster intake. */
const SEED = Number(process.env.BATTLE_TURN_SEED) || 1;

/* Nothing here asserts an animation, and under reduced motion a hit applies
   at once instead of behind 900–1250ms of animation. */
export const reducedMotion = true;

/* Generous, because reaching an EMPTY rival board is the slow part: the AI
   replaces what it loses, so the face only becomes a legal target after a turn
   where you clear it faster than it rebuilds. 24 of your turns is roughly a
   whole game. */
const MAX_TURNS = 24;

const table = () => {
  const lane = document.getElementById("dg-lane");
  return {
    phase: document.querySelector("#dg-piles-0 .dg-pile--deck.is-draw") ? "draw" : "main",
    hand: document.querySelectorAll("#dg-hand .dc-card").length,
    mine: document.querySelectorAll("#dg-board-0 .dg-slot").length,
    theirs: document.querySelectorAll("#dg-board-1 .dg-slot").length,
    myLife: document.querySelector("#dg-hud-0 .dg-life")?.textContent.replace(/\D+/g, "") ?? null,
    theirLife: document.querySelector("#dg-hud-1 .dg-life")?.textContent.replace(/\D+/g, "") ?? null,
    canEnd: !!document.querySelector('[data-act="end"]'),
    myTurn: !!document.querySelector('[data-act="end"]'),
    lane: lane?.textContent.replace(/\s+/g, " ").trim().slice(0, 120) ?? "",
    // The over sheet is the one offering a new game — not just any sheet.
    over: !!document.querySelector('#dg-sheet [data-act="new"]'),
  };
};

const click = (page, sel) => page.evaluate((s) => {
  const n = document.querySelector(s);
  if (!n) return false;
  n.click();
  return true;
}, sel);

/* The board's own marks for "a draw is due" and "cards in hand". */
const drawDone = () => !document.querySelector("#dg-piles-0 .dg-pile--deck.is-draw");
const handCount = () => document.querySelectorAll("#dg-hand .dc-card").length;

export async function run(page) {
  const r = report(name);
  await resetState(page);
  await seedAndHurry(page, SEED);
  await open(page, "battle.html", {
    ready: () => document.querySelectorAll("#dg-hand .dc-card").length > 0,
  });

  let t0 = await page.evaluate(table);
  r.expect(t0.hand > 0, "the game deals a hand", `hand was ${t0.hand}`);
  r.eq(t0.mine, 0, "your board starts empty");

  // --- DRAW ----------------------------------------------------------------
  r.eq(t0.phase, "draw", "turn 1 starts in the draw phase");
  const drew = await click(page, "#dg-piles-0 .dg-pile--deck");
  r.expect(drew, "your own deck pile is there to tap");
  await until(page, (n) => document.querySelectorAll("#dg-hand .dc-card").length > n || null, { timeout: 4000, arg: t0.hand });
  let t = await page.evaluate(table);
  r.eq(t.hand, t0.hand + 1, "tapping the deck draws a card");
  r.eq(t.phase, "main", "drawing moves the turn into its main phase");

  // --- PLAY ----------------------------------------------------------------
  const played = await playAffordable(page);
  r.expect(!!played, "a card you can afford can be played", "nothing playable was found");
  t = await page.evaluate(table);
  r.eq(t.mine, 1, "the played card is on your board");
  r.eq(t.hand, t0.hand, "the played card left your hand");

  // --- END TURN ------------------------------------------------------------
  r.expect(t.canEnd, "an End turn control is offered on your turn");
  await clickUntil(page, '[data-act="end"]', () => !document.querySelector('[data-act="end"]'), { tries: 8, gap: 400 });

  /* --- and then play it out until both kinds of attack have happened ------
     With the seed pinned this is one deterministic game, and SEED is one that
     gets there in the first. The retry across up to three games is kept for
     the day a rules change moves the goalposts: a later deal from the same
     seeded stream is just another game, and the flow still fails loudly, with
     the low-water mark, if none of them reaches the face. */
  let attackedCard = false;
  let attackedFace = false;
  let faceDamage = null;
  let turns = 0;
  let games = 0;
  let minRivalBoard = 99; // so a failure can say how close it got

  while (games < 3 && !(attackedCard && attackedFace)) {
    games++;
    if (games > 1) {
      // A fresh deal, from the board's own New game. Everything already proved above stays proved.
      await page.evaluate(() => document.querySelector('[data-act="new"]')?.click());
      await until(
        page,
        () =>
          (!!document.querySelector("#dg-piles-0 .dg-pile--deck.is-draw") &&
            document.querySelectorAll("#dg-board-0 .dg-slot").length === 0 &&
            !document.querySelector('#dg-sheet [data-act="new"]')) ||
          null,
        { timeout: 10000 }
      );
      await clickUntil(page, "#dg-piles-0 .dg-pile--deck", drawDone, { tries: 8, gap: 300 });
      for (let i = 0; i < 4; i++) {
        if (!(await playAffordable(page))) break;
      }
      await clickUntil(page, '[data-act="end"]', () => !document.querySelector('[data-act="end"]'), { tries: 8, gap: 400 });
      turns = 0;
    }
    ({ attackedCard, attackedFace, faceDamage, turns, minRivalBoard } =
      await playOut(page, r, { attackedCard, attackedFace, faceDamage, minRivalBoard }));
  }

  r.expect(attackedCard, "an attack on a rival Dagling was reached and worked");
  r.expect(
    attackedFace,
    "an attack on the rival's face was reached and worked",
    `over ${games} game(s) from seed ${SEED} the rival board got down to ${minRivalBoard} but never to 0 ` +
      `with an attacker to spare — the engine only offers the face on an empty board`
  );
  r.note(
    `seed ${SEED}; games: ${games}; attacked a card: ${attackedCard}; attacked face: ${attackedFace}` +
      `; rival board low-water mark ${minRivalBoard}` +
      (faceDamage != null ? ` (face hit for ${faceDamage})` : "")
  );

  return r;
}

/** One game, played until both kinds of attack have happened or it runs out. */
async function playOut(page, r, carried) {
  let { attackedCard, attackedFace, faceDamage, minRivalBoard } = carried;
  let turns = 0;
  let t;

  while (turns < MAX_TURNS && !(attackedCard && attackedFace)) {
    turns++;
    // Wait for the AI and any hit animations to finish and the turn to come
    // back. A turn arrives in the DRAW phase, so this cannot wait on the End
    // turn button — see waitForMyTurn.
    let mine = await waitForMyTurn(page);
    // Left mid-selection by a previous step: back out and re-read the turn.
    if (mine === "selecting") {
      await click(page, '[data-act="cancel"]');
      mine = await waitForMyTurn(page);
    }
    if (!mine) { r.note(`turn never came back on loop ${turns}`); break; }
    if (mine === "over") { r.note(`game ended on turn ${turns}`); break; }

    if (mine === "draw") {
      await clickUntil(page, "#dg-piles-0 .dg-pile--deck", drawDone, { tries: 8, gap: 300 });
    }
    /* Over the hand limit. Shed one and carry on; the discard itself is
       asserted properly in battle-sheets.mjs. (waitForMyTurn only sees a
       discard once a card is picked, so the hand count is checked too.) */
    const mustShed = await page.evaluate(
      () =>
        !!document.querySelector('[data-act="discard-confirm"], [data-act="discard-cancel"]') ||
        (document.querySelectorAll("#dg-hand .dc-card").length > 7 &&
          /discard/i.test(document.getElementById("dg-lane")?.textContent ?? ""))
    );
    if (mustShed) {
      const n = await page.evaluate(handCount);
      await page.evaluate(() => document.querySelector("#dg-hand .dc-card")?.click());
      await until(page, () => !!document.querySelector('[data-act="discard-confirm"]'), { timeout: 3000 });
      await page.evaluate(() => document.querySelector('[data-act="discard-confirm"]')?.click());
      await until(page, (n) => document.querySelectorAll("#dg-hand .dc-card").length < n || null, { timeout: 3000, arg: n });
    }
    t = await page.evaluate(table);
    minRivalBoard = Math.min(minRivalBoard, t.theirs);
    if (t.over) { r.note(`game ended on turn ${turns}`); break; }

    // attack with everything ready
    for (;;) {
      const before = await page.evaluate(table);
      const res = await attackOnce(page);
      if (!res) break;
      /* The attack has resolved when the board, the rival's life or the lane
         says something new and nothing is mid-selection. Under reduced motion
         that is immediate. */
      await until(
        page,
        (b) => {
          const lane = document.getElementById("dg-lane")?.textContent.replace(/\s+/g, " ").trim().slice(0, 120) ?? "";
          const theirs = document.querySelectorAll("#dg-board-1 .dg-slot").length;
          const life = document.querySelector("#dg-hud-1 .dg-life")?.textContent.replace(/\D+/g, "") ?? null;
          const changed = lane !== b.lane || theirs !== b.theirs || life !== b.theirLife;
          return (changed && !document.querySelector('[data-act="cancel"]')) || null;
        },
        { timeout: 3000, arg: before }
      );
      const after = await page.evaluate(table);
      minRivalBoard = Math.min(minRivalBoard, after.theirs);

      if (res === "card") {
        attackedCard = true;
        r.expect(
          after.theirs < before.theirs || after.lane !== before.lane,
          "attacking a rival card resolves combat",
          `their board ${before.theirs} → ${after.theirs}, lane unchanged`
        );
      } else if (res === "face") {
        attackedFace = true;
        const drop = Number(before.theirLife) - Number(after.theirLife);
        faceDamage = drop;
        r.expect(
          drop > 0,
          "attacking the rival directly takes their life down",
          `life ${before.theirLife} → ${after.theirLife}`
        );
      }
      if (after.over) break;
    }

    /* PLAY EVERYTHING AFFORDABLE, not one card. Clearing the rival board
       spends the attackers that cleared it, and the AI replays before your
       next turn — so the face is only ever a legal target on a turn where you
       empty the board AND still have an unspent attacker. That needs a bench,
       and one card a turn never builds one. */
    for (let i = 0; i < 4; i++) {
      if (!(await playAffordable(page))) break;
    }

    t = await page.evaluate(table);
    if (t.over) break;
    /* RE-CLICK End turn. `act()` in js/battle-page.js returns early while
       `busy` — mid hit-animation — so a single click here can be swallowed and
       the loop then waits out its timeout for a turn it never ended. */
    if (t.canEnd) {
      await clickUntil(page, '[data-act="end"]', () => !document.querySelector('[data-act="end"]'), {
        tries: 8,
        gap: 400,
      });
    }
  }

  return { attackedCard, attackedFace, faceDamage, turns, minRivalBoard };
}

/* Tap a hand card the page itself marks affordable, then take the first mode
   the sheet does not refuse. `.is-playable` is the page's own arithmetic, so
   this asks the page rather than recomputing playCost here. Resolves once the
   card is on the board (or with null, having closed the sheet again). */
async function playAffordable(page) {
  const board = await page.evaluate(() => document.querySelectorAll("#dg-board-0 .dg-slot").length);
  const opened = await page.evaluate(() => {
    const c = [...document.querySelectorAll("#dg-hand .dc-card")].find((x) =>
      x.classList.contains("is-playable")
    );
    if (!c) return null;
    c.click();
    return c.dataset.id;
  });
  if (!opened) return null;
  await until(page, () => !!document.querySelector("#dg-sheet .dg-opt"), { timeout: 3000 });
  const picked = await page.evaluate(() => {
    const b = [...document.querySelectorAll("#dg-sheet .dg-opt")].find((x) => !x.disabled);
    if (!b) return null;
    b.click();
    return b.dataset.opt;
  });
  if (!picked) {
    // Close the sheet again so the next step is not blocked by it.
    await page.evaluate(() =>
      [...document.querySelectorAll("#dg-sheet button")]
        .find((b) => /cancel/i.test(b.textContent))?.click()
    );
    await until(page, () => !document.querySelector("#dg-sheet .dg-sheet-back"), { timeout: 3000 });
    return null;
  }
  /* Wait for the board to grow, or the sheet to go (a play that wants a
     target moves on to a target pick instead). */
  await until(
    page,
    (n) =>
      document.querySelectorAll("#dg-board-0 .dg-slot").length > n ||
      !document.querySelector("#dg-sheet .dg-sheet-back") ||
      null,
    { timeout: 3000, arg: board }
  );
  return picked;
}

/**
 * Select a ready attacker, press Attack, then take a target: a rival card if
 * the board has one, otherwise the rival's HUD, which is only a target when
 * their board is empty.
 * @returns {"card"|"face"|null}
 */
async function attackOnce(page) {
  const ready = await page.evaluate(() => {
    const mine = [...document.querySelectorAll("#dg-board-0 .dc-card")];
    for (const c of mine) {
      if (c.classList.contains("is-spent")) continue;
      c.click();
      return c.dataset.id;
    }
    return null;
  });
  if (!ready) return null;
  await until(page, () => !!document.querySelector('[data-act="attack"], [data-act="cancel"]'), { timeout: 1500 });

  const begun = await page.evaluate(() => {
    const b = document.querySelector('[data-act="attack"]');
    if (!b || b.disabled) return false;
    b.click();
    return true;
  });
  if (!begun) {
    await page.evaluate(() => document.querySelector('[data-act="cancel"]')?.click());
    return null;
  }
  await until(
    page,
    () => !!document.querySelector('#dg-board-1 .is-target, #dg-hud-1[data-act="hud"], #dg-board-0 .dc-card.is-partner'),
    { timeout: 1500 }
  );

  /* DOUBLE-TEAM WHERE THE GAME ALLOWS IT. A single attacker rarely gets
     through a defence-mode Dagling, so a one-at-a-time script grinds the rival
     board down to one card and stalls there — which is what this flow did
     before, and it meant the face was never a legal target and the last third
     of the check never ran. `.is-partner` is the page's own mark for a ready
     attacker that can join, and tapping it adds it (RULES: up to two). */
  const partnered = await page.evaluate(() => {
    const p = document.querySelector("#dg-board-0 .dc-card.is-partner");
    p?.click();
    return !!p;
  });
  if (partnered) await wait(120);

  const hit = await page.evaluate(() => {
    const target = document.querySelector("#dg-board-1 .dg-slot .dc-card.is-target, #dg-board-1 .is-target .dc-card");
    if (target) { target.click(); return "card"; }
    const hud = document.querySelector('#dg-hud-1[data-act="hud"]');
    if (hud) { hud.click(); return "face"; }
    return null;
  });
  if (!hit) {
    await page.evaluate(() => document.querySelector('[data-act="cancel"]')?.click());
    return null;
  }
  return hit;
}
