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
import { open, resetState, until, wait, report, waitForMyTurn, clickUntil } from "./harness.mjs";

export const name = "battle: draw, play, attack a card, attack the face, end turn";

/**
 * NOT IN `npm test`. Run by `npm run check:clicks`.
 *
 * Every assertion here is real and the flow passes most runs — but ONE of them
 * depends on a board state the AI has to concede. The engine only offers the
 * face as a target when the rival board is EMPTY, and the AI replays what it
 * loses before your next turn, so hitting the face needs a turn where you
 * clear the board and still hold an unspent attacker. Measured over repeated
 * runs that lands about two times in three, even with three fresh games and a
 * bench of attackers.
 *
 * A test that fails one run in three trains people to re-run it, and then to
 * ignore the suite it belongs to — which would undo the point of every other
 * flow here. So it is kept out of the gate and kept honest: it still FAILS
 * when it cannot reach the face, rather than being softened into passing.
 *
 * To make it gate-worthy, the page needs a way to set up a board state without
 * playing a whole game against a live opponent. That is a real piece of work
 * and it is written down in HANDOFF as an open item, not hidden here.
 */
export const flaky = true;

/* Generous, because reaching an EMPTY rival board is the slow part: the AI
   replaces what it loses, so the face only becomes a legal target after a turn
   where you clear it faster than it rebuilds. 24 of your turns is roughly a
   whole game and still finishes in well under a minute. */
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

export async function run(page) {
  const r = report(name);
  await resetState(page);
  await open(page, "battle.html", { settle: 2800 });

  let t0 = await page.evaluate(table);
  r.expect(t0.hand > 0, "the game deals a hand", `hand was ${t0.hand}`);
  r.eq(t0.mine, 0, "your board starts empty");

  // --- DRAW ----------------------------------------------------------------
  r.eq(t0.phase, "draw", "turn 1 starts in the draw phase");
  const drew = await click(page, "#dg-piles-0 .dg-pile--deck");
  r.expect(drew, "your own deck pile is there to tap");
  await wait(1100);
  let t = await page.evaluate(table);
  r.eq(t.hand, t0.hand + 1, "tapping the deck draws a card");
  r.eq(t.phase, "main", "drawing moves the turn into its main phase");

  // --- PLAY ----------------------------------------------------------------
  const played = await playAffordable(page);
  r.expect(!!played, "a card you can afford can be played", "nothing playable was found");
  await wait(1200);
  t = await page.evaluate(table);
  r.eq(t.mine, 1, "the played card is on your board");
  r.eq(t.hand, t0.hand, "the played card left your hand");

  // --- END TURN ------------------------------------------------------------
  r.expect(t.canEnd, "an End turn control is offered on your turn");
  await click(page, '[data-act="end"]');

  /* --- and then play it out until both kinds of attack have happened ------
     ACROSS UP TO THREE GAMES, each with a fresh seed. Attacking a Dagling is
     reachable every game; attacking the FACE is not, because the engine only
     offers it on an empty rival board and the AI replays what it loses before
     your next turn. So the face needs a turn where you clear the board AND
     still hold an unspent attacker, which depends on how the AI happened to
     play. Measured over several runs that lands somewhere between often and
     not-this-time.

     A retry is the honest fix. Loosening the assertion to "if we got there"
     would let the check pass having never exercised the path, which is the
     failure mode this whole suite exists to avoid; faking the board state
     would stop it being a click check. A different seed is just another
     game. */
  let attackedCard = false;
  let attackedFace = false;
  let faceDamage = null;
  let turns = 0;
  let games = 0;
  let minRivalBoard = 99; // so a failure can say how close it got

  while (games < 3 && !(attackedCard && attackedFace)) {
    games++;
    if (games > 1) {
      // A fresh deal. Everything already proved above stays proved.
      await open(page, "battle.html", { settle: 2600 });
      await click(page, "#dg-piles-0 .dg-pile--deck");
      await wait(1000);
      for (let i = 0; i < 4; i++) {
        if (!(await playAffordable(page))) break;
        await wait(600);
      }
      await click(page, '[data-act="end"]');
      turns = 0;
    }
    ({ attackedCard, attackedFace, faceDamage, turns, minRivalBoard } =
      await playOut(page, r, { attackedCard, attackedFace, faceDamage, minRivalBoard }));
  }

  r.expect(attackedCard, "an attack on a rival Dagling was reached and worked");
  r.expect(
    attackedFace,
    "an attack on the rival's face was reached and worked",
    `over ${games} game(s) the rival board got down to ${minRivalBoard} but never to 0 ` +
      `with an attacker to spare — the engine only offers the face on an empty board`
  );
  r.note(
    `games: ${games}; attacked a card: ${attackedCard}; attacked face: ${attackedFace}` +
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
      await wait(500);
      mine = await waitForMyTurn(page);
    }
    if (!mine) { r.note(`turn never came back on loop ${turns}`); break; }
    if (mine === "over") { r.note(`game ended on turn ${turns}`); break; }

    if (mine === "draw") {
      await click(page, "#dg-piles-0 .dg-pile--deck");
      await wait(1000);
    }
    if (mine === "discard") {
      // Over the hand limit. Shed one and carry on; the discard itself is
      // asserted properly in battle-sheets.mjs.
      await page.evaluate(() => document.querySelector("#dg-hand .dc-card")?.click());
      await wait(500);
      await page.evaluate(() => document.querySelector('[data-act="discard-confirm"]')?.click());
      await wait(900);
    }
    t = await page.evaluate(table);
    minRivalBoard = Math.min(minRivalBoard, t.theirs);
    if (t.over) { r.note(`game ended on turn ${turns}`); break; }

    // attack with everything ready
    for (;;) {
      const before = await page.evaluate(table);
      const res = await attackOnce(page);
      if (!res) break;
      await wait(1600);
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
      await wait(700);
    }

    t = await page.evaluate(table);
    if (t.over) break;
    /* RE-CLICK End turn. `act()` in js/battle-page.js returns early while
       `busy` — mid hit-animation — so a single click here can be swallowed and
       the loop then waits out its timeout for a turn it never ended. */
    if (t.canEnd) {
      await clickUntil(page, '[data-act="end"]', () => !document.querySelector('[data-act="end"]'), {
        tries: 8,
        gap: 500,
      });
    }
  }

  return { attackedCard, attackedFace, faceDamage, turns, minRivalBoard };
}

/* Tap a hand card the page itself marks affordable, then take the first mode
   the sheet does not refuse. `.is-playable` is the page's own arithmetic, so
   this asks the page rather than recomputing playCost here. */
async function playAffordable(page) {
  const opened = await page.evaluate(() => {
    const c = [...document.querySelectorAll("#dg-hand .dc-card")].find((x) =>
      x.classList.contains("is-playable")
    );
    if (!c) return null;
    c.click();
    return c.dataset.id;
  });
  if (!opened) return null;
  await wait(700);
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
    return null;
  }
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
  await wait(500);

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
  await wait(500);

  /* DOUBLE-TEAM WHERE THE GAME ALLOWS IT. A single attacker rarely gets
     through a defence-mode Dagling, so a one-at-a-time script grinds the rival
     board down to one card and stalls there — which is what this flow did
     before, and it meant the face was never a legal target and the last third
     of the check never ran. `.is-partner` is the page's own mark for a ready
     attacker that can join, and tapping it adds it (RULES: up to two). */
  await page.evaluate(() => {
    document.querySelector("#dg-board-0 .dc-card.is-partner")?.click();
  });
  await wait(450);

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
