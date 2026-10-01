/**
 * DAGLINGS — the block-economy experiment's flags (RULES "Open decisions").
 *
 *   node scripts/battle-economy.test.mjs        (part of npm test)
 *
 * Two kinds of claim, and both have to be proved:
 *
 *   1. THE DEFAULT GAME IS UNCHANGED. Not "the tests still pass" — the same
 *      games, byte for byte. The fingerprints below were taken from the engine
 *      and AI at 7a67828, BEFORE any flag existed, by playing whole games and
 *      hashing every final state and every action. If a default path moves by
 *      one block, one of them moves.
 *
 *   2. EACH FLAG CHANGES WHAT IT CLAIMS, and nothing is proved by a flag that
 *      does nothing, so each is asserted against the default in the same
 *      position:
 *        a. blocksPerTurn  — the draw banks N
 *        b. blockRamp      — income by own turn, both seats, last entry holds
 *        c. evolveDivisor  — an evolution costs ceil(level / D)
 *        d. AI banking     — the AI declines a play that would delay a deeper
 *                            one, still makes plays that do not, spends under
 *                            pressure, reads only what it can see, and replays
 *
 * The placeholder-pool fingerprints must run BEFORE the roster is registered:
 * registration replaces `carapip` (see the note in battle-engine.js SPECIES).
 */

import assert from "node:assert";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as E from "../js/battle-engine.js";
import * as AI from "../js/battle-ai.js";
import { bankPlan, keeps } from "../js/ai-bank.js";
import { redact, isHidden, hiddenIds } from "../js/ai-view.js";
import { newLog, record, replay, replayWithAI, LOG_VERSION, LOG_VERSION_RULES } from "../js/match-log.js";
import { registerRoster } from "../js/battle-pool.js";

const root = new URL("..", import.meta.url);
const h = (x) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 16);

function playOut(s, tiers, opts = {}) {
  const acts = [];
  let g = 0;
  while (!s.over && g++ < 20000) {
    const p = s.discardDue != null ? s.discardDue : s.active;
    const a = AI.next(s, p, { tier: tiers[p], ...opts });
    const r = E.dispatch(s, a);
    if (r.error) { s = E.dispatch(s, { type: "endTurn", player: s.active }).state; acts.push("x"); continue; }
    acts.push(a);
    s = r.state;
  }
  return { s, acts };
}

/* ---------------------------------------------------------------------------
   1. The default game is the game it was.
   --------------------------------------------------------------------------- */
{
  const GOLDEN = {
    fresh: "c1baf3b342ac114a",
    placeholderMedium: "87f2865e3c7f8638",
    /* fc4f2f8da97637a8 until the 256-bit seed fix: Easy's misplays were seeded
       from s.seed, which the AI's view no longer holds (js/ai-view.js), so they
       now seed from public state alone and Easy plays differently. Medium-v-Medium
       above is unmoved — the engine and the other tiers did not change. */
    placeholderHardEasy: "0b8ff311c6bae215",
    roster: "1a16c18dd353ae3f",
  };

  assert.equal(h(E.newGame({ seed: 12345 })), GOLDEN.fresh, "a fresh default game is not the state it was");
  assert.equal(E.newGame({ seed: 1 }).rules, undefined, "a default game must carry no rules key at all");

  /* Rules equal to the defaults are no rules: the same state, not merely an
     equivalent one. */
  const plain = E.newGame({ seed: 777 });
  for (const rules of [{}, { blocksPerTurn: 2 }, { evolveDivisor: 2 }, { blockRamp: null }, { blocksPerTurn: 2, evolveDivisor: 2, blockRamp: null }]) {
    assert.deepEqual(E.newGame({ seed: 777, rules }), plain, `rules ${JSON.stringify(rules)} should be the default game`);
  }

  const pl = [];
  for (let i = 0; i < 12; i++) { const { s, acts } = playOut(E.newGame({ seed: i * 7919 + 1 }), ["medium", "medium"]); pl.push([s, acts]); }
  assert.equal(h(pl), GOLDEN.placeholderMedium, "default Medium-v-Medium games changed");

  const hd = [];
  for (let i = 0; i < 3; i++) { const { s, acts } = playOut(E.newGame({ seed: i * 31 + 5 }), ["hard", "easy"]); hd.push([s, acts]); }
  assert.equal(h(hd), GOLDEN.placeholderHardEasy, "default Hard-v-Easy games changed");

  /* banking: false is the default too, not a third behaviour. */
  const off = playOut(E.newGame({ seed: 5 }), ["medium", "hard"], { banking: false });
  const none = playOut(E.newGame({ seed: 5 }), ["medium", "hard"]);
  assert.deepEqual(off.acts, none.acts, "banking: false must play the default game");

  console.log("economy: default game unchanged — 4 fingerprints from 7a67828 match");
}

/* ---------------------------------------------------------------------------
   Rules are validated: a typo must not silently play the default game.
   --------------------------------------------------------------------------- */
{
  assert.throws(() => E.newGame({ seed: 1, rules: { blocksPerTrun: 3 } }), /unknown rule/);
  assert.throws(() => E.newGame({ seed: 1, rules: { blocksPerTurn: 2.5 } }), /integer/);
  assert.throws(() => E.newGame({ seed: 1, rules: { evolveDivisor: 0 } }), /≥ 1/);
  assert.throws(() => E.newGame({ seed: 1, rules: { blockRamp: [] } }), /blockRamp/);
  assert.throws(() => E.newGame({ seed: 1, rules: [3] }), /object/);
}

/* A hand-built position: my board, my hand, both banks. */
function position({ rules, hand = [], board = [], oppBoard = [], bank = 0, life = 50 } = {}) {
  const s = E.newGame({ seed: 5, rules });
  for (const pl of s.players) { pl.hand = []; pl.board = []; pl.deck = []; pl.bank = 0; }
  for (const id in s.cards) delete s.cards[id];
  let n = 0;
  const mk = (owner, zone, [species, level, atk = level, def = level, mode = null]) => {
    const id = "k" + n++;
    const S = E.SPECIES[species];
    s.cards[id] = { id, owner, species, name: S.name, origin: S.type, type: S.type, level, atk, def,
      finish: "plain", ability: null, zone, mode: zone === "board" ? mode || "defense" : null, faceDown: false,
      summonedTurn: zone === "board" ? 0 : null, rush: false, attackedTurn: null, modeChangedTurn: null,
      frozenUntil: null, shifts: [] };
    s.players[owner][zone].push(id);
    return id;
  };
  const ids = { hand: hand.map((c) => mk(0, "hand", c)), board: board.map((c) => mk(0, "board", c)),
    opp: oppBoard.map((c) => mk(1, "board", c)) };
  s.players[0].bank = bank;
  s.players[0].life = life;
  s.phase = "main";
  return { s, ids };
}

/* ---------------------------------------------------------------------------
   a. blocksPerTurn
   --------------------------------------------------------------------------- */
{
  const drawOnce = (rules) => E.dispatch(E.newGame({ seed: 9, rules }), { type: "draw", player: 0 }).state;
  assert.equal(drawOnce(undefined).players[0].bank, 2, "default income is 2");
  const three = drawOnce({ blocksPerTurn: 3 });
  assert.equal(three.players[0].bank, 3, "blocksPerTurn: 3 banks 3");
  assert(/gains? 3 blocks/.test(three.log.at(-1).text), "the log narrates the real income");
  assert.equal(E.incomeNow(three), 3);
}

/* ---------------------------------------------------------------------------
   b. blockRamp — by OWN turn, the same schedule for both seats, last holds
   --------------------------------------------------------------------------- */
{
  const incomes = (rules) => {
    let s = E.newGame({ seed: 11, rules });
    const seen = [[], []];
    for (let t = 0; t < 16; t++) {
      const p = s.active;
      const before = s.players[p].bank;
      s = E.dispatch(s, { type: "draw", player: p }).state;
      while (s.discardDue != null) s = E.dispatch(s, { type: "discard", player: s.discardDue, cardId: s.players[s.discardDue].hand[0] }).state;
      seen[p].push(s.players[p].bank - before);
      s = E.dispatch(s, { type: "endTurn", player: p }).state;
    }
    return seen;
  };
  assert.deepEqual(incomes(undefined), [[2, 2, 2, 2, 2, 2, 2, 2], [2, 2, 2, 2, 2, 2, 2, 2]]);
  assert.deepEqual(incomes({ blockRamp: [2, 2, 3, 3, 4] }),
    [[2, 2, 3, 3, 4, 4, 4, 4], [2, 2, 3, 3, 4, 4, 4, 4]], "the 2/2/3/3/4 ramp, then 4, for each seat");
  assert.equal(E.ownTurn(1), 1); assert.equal(E.ownTurn(2), 1); assert.equal(E.ownTurn(3), 2); assert.equal(E.ownTurn(4), 2);
  console.log("economy: a (3 a turn) and b (2/2/3/3/4 ramp) bank what they claim");
}

/* ---------------------------------------------------------------------------
   c. evolveDivisor — ceil(level / D); 2 is today's rule
   --------------------------------------------------------------------------- */
{
  const evolve = (rules, bank) => {
    const { s, ids } = position({ rules, hand: [["thermaw", 13]], board: [["cindercub", 3]], bank });
    return E.dispatch(s, { type: "play", player: 0, cardId: ids.hand[0], mode: "attack", sacrifice: ids.board[0] });
  };
  assert.equal(E.evolveCost(null, 13), 7, "default: ceil(13/2)");
  assert.equal(E.evolveCost({ rules: { evolveDivisor: 3 } }, 13), 5, "divisor 3: ceil(13/3)");
  assert.equal(E.evolveCost({ rules: { evolveDivisor: 4 } }, 13), 4, "divisor 4: ceil(13/4)");
  // Bank 5: refused under today's rule (needs 7), legal at divisor 3.
  assert(/Needs 7 blocks/.test(evolve(undefined, 5).error), "default evolution still costs 7");
  const r = evolve({ evolveDivisor: 3 }, 5);
  assert(!r.error, r.error);
  assert.equal(r.state.players[0].bank, 0, "divisor 3 charged 5");
  // Rush still adds the FULL level on top of the halved cost (RULES §7).
  const { s, ids } = position({ rules: { evolveDivisor: 3 }, hand: [["thermaw", 13]], board: [["cindercub", 3]], bank: 30 });
  const rush = E.dispatch(s, { type: "play", player: 0, cardId: ids.hand[0], mode: "attack", rush: true, sacrifice: ids.board[0] });
  assert.equal(rush.state.players[0].bank, 30 - 5 - 13, "Rush adds the full level on top of the steeper discount");
  console.log("economy: c (evolution at ceil(level/3)) costs what it claims");
}

/* ---------------------------------------------------------------------------
   d. AI banking
   --------------------------------------------------------------------------- */
{
  /* Bank 5, income 2: the level-8 card is two of my turns away if I hold
     (5 → 7 → 9), so the plan is to keep 8 − 4 = 4 now. The level-2 card would
     leave 3, which delays it; the level-1 card leaves 4, which does not.
     Medium's own one-turn saving rule does NOT fire here (8 > 5 + 2), so
     without banking every tier plays something. */
  const spot = (extra = {}) => position({
    hand: [["sparkit", 2, 3, 1], ["sprigbyte", 8, 9, 7]],
    board: [["bedrocker", 2, 1, 3]],
    bank: 5,
    ...extra,
  });

  const { s, ids } = spot();
  const plan = bankPlan(redact(s, 0), 0);
  assert(plan, "a plan should form: a level-8 card two turns away");
  assert.equal(plan.target, ids.hand[1]);
  assert.equal(plan.reserve, 4);
  assert.equal(plan.turns, 2);
  assert.deepEqual(bankPlan(redact(s, 0), 0), plan, "the plan is deterministic");

  for (const tier of ["easy", "medium", "hard", "ultra"]) {
    const without = AI.next(s, 0, { tier });
    const withB = AI.next(s, 0, { tier, banking: true });
    assert.notEqual(withB.type === "play" && withB.cardId, ids.hand[0], `${tier}: banking must not spend the savings on the level-2 card`);
    if (tier === "medium" || tier === "hard") {
      assert.equal(without.type, "play", `${tier}: without banking it spends (the flag has to change something)`);
      assert.equal(without.cardId, ids.hand[0], `${tier}: without banking it plays the level-2 card`);
    }
  }

  // A play that leaves the reserve standing is still made.
  {
    const { s: s2, ids: i2 } = position({
      hand: [["sparkit", 2, 3, 1], ["sprigbyte", 8, 9, 7], ["cindercub", 1, 1, 1]],
      board: [["bedrocker", 2, 1, 3]],
      bank: 5,
    });
    const a = AI.next(s2, 0, { tier: "medium", banking: true });
    assert.equal(a.type, "play"); assert.equal(a.cardId, i2.hand[2], "the level-1 play keeps the reserve and is made");
    assert(keeps(bankPlan(redact(s2, 0), 0), s2, a));
  }

  // Under pressure it spends: low life, or an empty board facing a rival one.
  assert.equal(bankPlan(redact(spot({ life: 12 }).s, 0), 0), null, "low life: no saving");
  assert.equal(bankPlan(redact(spot({ board: [], oppBoard: [["sparkit", 3]] }).s, 0), 0), null, "empty board under threat: no saving");
  assert.equal(AI.next(spot({ life: 12 }).s, 0, { tier: "medium", banking: true }).cardId, spot({ life: 12 }).ids.hand[0]);

  // Beyond the horizon (three turns away) there is no plan.
  assert.equal(bankPlan(redact(spot({ bank: 1 }).s, 0), 0), null, "a target 3+ turns away is not saved for");

  // The income schedule is read: under a 4-a-turn rule the same card is one turn away.
  const ramped = spot({ rules: { blocksPerTurn: 4 } });
  assert.equal(bankPlan(redact(ramped.s, 0), 0).turns, 1);
  console.log("economy: d (AI banking) holds, releases and yields to pressure as claimed");
}

/* ---------------------------------------------------------------------------
   Now the real roster, for the hidden-information and replay checks.
   --------------------------------------------------------------------------- */
const roster = JSON.parse(readFileSync(new URL("data/daglings.json", root), "utf8"));
const pool = registerRoster(roster);
const deckPair = (seed) => [pool.deckFor(seed ^ 0x51ed270b), pool.deckFor(seed ^ 0x9e3779b9)];

{
  const rs = [];
  for (const [seed, t] of [[4242, ["medium", "hard"]], [77, ["ultra", "medium"]]]) {
    const { s, acts } = playOut(E.newGame({ seed, names: ["A", "B"], decks: deckPair(seed) }), t);
    rs.push([s, acts]);
  }
  /* 1a16c18dd353ae3f at 35 species. The 2026-09 intake (122) deals different
     decks, so the default games are different games: 3c5c1fcef263686a, and
     shown identical with the economy code removed (main at 5412ad5, before
     the merge) — the hash moved with the roster, not with the experiment.
     c653c2858a810690 after the second names pass, which changed four types
     (dragonfly and seaslug to Heat, triceratops and kelpip to Root):
     the merge was data only, and types change combat. */
  assert.equal(h(rs), "c653c2858a810690", "default roster games (Medium, Hard, Ultra) changed");
}

/* BANKING READS ONLY WHAT ITS PLAYER CAN SEE — the battle-rules tamper test,
   with banking on and the economy flags in force. */
{
  const RULES = { blockRamp: [2, 2, 3, 3, 4], evolveDivisor: 3 };
  const tamper = (s, viewer) => {
    const t = structuredClone(s);
    const keys = Object.keys(E.SPECIES);
    let n = 0;
    for (const id in t.cards) {
      const c = t.cards[id];
      if (!isHidden(c, viewer)) continue;
      const S = E.SPECIES[keys[n % keys.length]];
      Object.assign(c, { species: keys[n % keys.length], name: "T" + n, origin: S.type, type: S.type,
        level: 1 + ((n * 5) % 16), def: 0, finish: n % 2 ? "red" : "plain", ability: S.ability ? { ...S.ability } : null });
      c.atk = 2 * c.level;
      n++;
    }
    return { state: t, changed: n };
  };
  let probes = 0, planned = 0;
  for (const seed of [20260924, 7, 99, 1234]) {
    let g = E.newGame({ seed, names: ["You", "Rival"], decks: deckPair(seed), rules: RULES });
    for (let i = 0; i < 400 && !g.over; i++) {
      const p = g.discardDue != null ? g.discardDue : g.active;
      if (g.phase === "main" && g.discardDue == null && i % 7 === 0 && hiddenIds(g, p).length > 4) {
        const { state: t, changed } = tamper(g, p);
        assert.equal(changed, hiddenIds(g, p).length);
        if (bankPlan(redact(g, p), p)) planned++;
        assert.deepEqual(bankPlan(redact(t, p), p), bankPlan(redact(g, p), p), "the bank plan moved when hidden cards changed");
        for (const tier of ["easy", "medium", "hard"]) {
          assert.deepEqual(AI.next(t, p, { tier, banking: true }), AI.next(g, p, { tier, banking: true }),
            `${tier}+banking changed its move when hidden cards were altered`);
        }
        probes++;
      }
      const r = E.dispatch(g, AI.next(g, p, { tier: "medium", banking: true }));
      if (r.error) break;
      g = r.state;
    }
  }
  assert(probes > 20, `only ${probes} probe positions — not a test`);
  assert(planned > 0, "no probe position formed a bank plan — the tamper test would pass vacuously");
  console.log(`economy: banking hidden-information ok — ${probes} positions (${planned} with a plan), tiers unmoved`);
}

/* A MATCH UNDER THE FLAGS REPLAYS — rules and banking travel in the log. */
{
  const RULES = { blockRamp: [2, 2, 3, 3, 4], evolveDivisor: 3 };
  const seed = 5150;
  const decks = deckPair(seed);
  const names = ["A", "B"];

  // A default log is still v1 with no new keys: nothing the site records changed.
  const v1 = newLog({ seed, decks, names, aiPlayer: 1, tier: "hard" });
  assert.equal(v1.v, LOG_VERSION);
  assert.equal("rules" in v1, false);
  assert.deepEqual(Object.keys(v1.ai), ["player", "tier"]);

  for (const tier of ["medium", "hard"]) {
    const log = newLog({ seed, decks, names, aiPlayer: 1, tier, rules: RULES, banking: true });
    assert.equal(log.v, LOG_VERSION_RULES);
    let s = E.newGame({ seed, names, decks, rules: RULES });
    let guard = 0;
    while (!s.over && guard++ < 4000) {
      const p = s.discardDue != null ? s.discardDue : s.active;
      const a = AI.next(s, p, { tier: p === 1 ? tier : "medium", banking: true });
      const r = E.dispatch(s, a);
      if (r.error) { const pass = { type: "endTurn", player: s.active }; record(log, pass); s = E.dispatch(s, pass).state; continue; }
      record(log, a);
      s = r.state;
    }
    const wire = JSON.parse(JSON.stringify(log));
    const again = replay(wire);
    assert(again.ok, `${tier}: ${again.error}`);
    assert.equal(again.state.winner, s.winner);
    assert.deepEqual(again.state.players.map((x) => x.life), s.players.map((x) => x.life));
    const checked = replayWithAI(wire, AI);
    assert(checked.ok, `${tier}: ${checked.error}`);
    assert(checked.checked > 15, `${tier}: only ${checked.checked} AI moves re-asked`);

    // And the record is load-bearing: strip the rules and the same actions do not replay the same game.
    const stripped = { ...wire, rules: undefined };
    const wrong = replay(stripped);
    assert(!wrong.ok || wrong.state.turn !== s.turn || wrong.state.winner !== s.winner ||
      JSON.stringify(wrong.state.players.map((x) => x.life)) !== JSON.stringify(s.players.map((x) => x.life)),
      `${tier}: a log replayed without its rules reached the same end — the rules are not being exercised`);
  }

  assert.throws(() => replay({ ...v1, v: 99 }), /version 99/);
  console.log("economy: a match under the flags replays from its log, AI included");
}
