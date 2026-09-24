/**
 * DAGLINGS — battle rules tests.
 *
 *   node scripts/battle-rules.test.mjs
 *
 * One assertion per outcome the rules name, plus the rules ADDED by the battle
 * build (hand limit, evolution, face-down in either mode). Every case runs
 * against the ENGINE'S OWN placeholder species pool, never the site roster —
 * a rules test must not change meaning because an artist added a creature.
 *
 * The last block is the exception, and it is deliberate: it checks the seam
 * where the real roster is registered into the engine, which is the one piece
 * of this that a roster edit genuinely can break.
 */

import assert from "node:assert";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as E from "../js/battle-engine.js";

const root = new URL("..", import.meta.url);

/** A board built by hand: arrays of [species, atk, def, mode, faceDown, finish]. */
function setup(p0, p1) {
  const s = E.newGame({ seed: 5 });
  for (const pl of s.players) { pl.hand = []; pl.board = []; pl.deck = []; pl.bank = 20; }
  for (const id in s.cards) delete s.cards[id];
  const mk = (p, [sp, atk, def, mode, fd, finish]) => {
    const id = 't' + Object.keys(s.cards).length;
    const S = E.SPECIES[sp];
    const red = finish === 'red' || finish === 'gold';
    s.cards[id] = { id, owner: p, species: sp, name: S.name + id, origin: S.type,
      type: red ? E.BEATS[S.type] : S.type, level: (atk + def) / 2, atk, def,
      finish: finish || 'plain', ability: S.ability ? { ...S.ability } : null,
      zone: 'board', mode, faceDown: !!fd, summonedTurn: 0, rush: false,
      attackedTurn: null, modeChangedTurn: null, frozenUntil: null, shifts: [] };
    s.players[p].board.push(id);
    return id;
  };
  s.phase = 'main';
  return { s, a: p0.map((x) => mk(0, x)), b: p1.map((x) => mk(1, x)) };
}

const attack = (s, attackers, target) => E.dispatch(s, { type: 'attack', player: 0, attackers, target });

let { s, a, b } = setup([['sprigbyte', 7, 1, 'attack']], [['sparkit', 4, 4, 'attack']]);
let r;

// 1 single vs attack, neutral (Sprigbyte Root vs Sparkit Surge: neutral)
r = attack(s, [a[0]], b[0]);
assert(!r.error, r.error);
assert.equal(r.state.cards[b[0]].zone, 'grave');
assert.equal(r.state.players[1].life, 47);

// 2 type bonus: Root beats Ground: 6 → +2 = 8 vs bedrocker atk 7
({ s, a, b } = setup([['sprigbyte', 6, 0, 'attack']], [['bedrocker', 7, 1, 'attack']]));
r = attack(s, [a[0]], b[0]);
assert.equal(r.state.players[1].life, 49);

// 3 losing vs attack → attacker dies, owner takes diff; Ground beats Surge → −33% for the Surge attacker
({ s, a, b } = setup([['sparkit', 6, 0, 'attack']], [['bedrocker', 5, 1, 'attack']]));
r = attack(s, [a[0]], b[0]);
assert.equal(r.state.cards[a[0]].zone, 'grave');
assert.equal(r.state.players[0].life, 49);

// 4 equal vs attack → both die
({ s, a, b } = setup([['sprigbyte', 4, 0, 'attack']], [['sparkit', 4, 0, 'attack']]));
r = attack(s, [a[0]], b[0]);
assert.equal(r.state.cards[a[0]].zone, 'grave');
assert.equal(r.state.cards[b[0]].zone, 'grave');

// 5 vs defense: equal → nothing; lower → attacker dies, no damage
({ s, a, b } = setup([['sprigbyte', 4, 0, 'attack']], [['sparkit', 0, 4, 'defense']]));
r = attack(s, [a[0]], b[0]);
assert.equal(r.state.cards[a[0]].zone, 'board');
assert.equal(r.state.cards[b[0]].zone, 'board');
({ s, a, b } = setup([['sprigbyte', 3, 0, 'attack']], [['sparkit', 0, 4, 'defense']]));
r = attack(s, [a[0]], b[0]);
assert.equal(r.state.cards[a[0]].zone, 'grave');
assert.equal(r.state.players[0].life, 50);

// 6 double-team vs a wall: success and failure
({ s, a, b } = setup([['sprigbyte', 10, 0, 'attack'], ['cindercub', 10, 0, 'attack']], [['sparkit', 0, 19, 'defense']]));
r = attack(s, a, b[0]);
assert.equal(r.state.cards[b[0]].zone, 'grave');
({ s, a, b } = setup([['sprigbyte', 5, 0, 'attack'], ['sprigbyte', 5, 0, 'attack']], [['sparkit', 0, 19, 'defense']]));
r = attack(s, a, b[0]);
assert(a.every((i) => r.state.cards[i].zone === 'grave'));

// 7 Guard blocks a double-team face-up; a face-down Guard pushes the partner out
({ s, a, b } = setup([['sprigbyte', 5, 0, 'attack'], ['sprigbyte', 5, 0, 'attack']], [['gattlurk', 0, 6, 'defense']]));
r = attack(s, a, b[0]);
assert(r.error && /Guard/.test(r.error));
({ s, a, b } = setup([['sprigbyte', 5, 0, 'attack'], ['sprigbyte', 5, 0, 'attack']], [['gattlurk', 0, 8, 'defense', true]]));
r = attack(s, a, b[0]);
assert(!r.error);
assert.equal(r.state.cards[a[0]].zone, 'grave');
assert.equal(r.state.cards[a[1]].zone, 'board');
assert.equal(r.state.cards[a[1]].attackedTurn, null);

// 8 on-reveal Freeze hits the NEXT attack: this one still resolves, then the attacker is frozen
//   through its owner's next turn
({ s, a, b } = setup([['cindercub', 9, 0, 'attack']], [['carapip', 0, 2, 'defense', true]]));
r = attack(s, [a[0]], b[0]);
assert.equal(r.state.cards[b[0]].zone, 'grave');
assert.equal(r.state.players[1].bank, 19);
{
  const et = (st, p) => {
    st = E.dispatch(st, { type: 'endTurn', player: p }).state;
    return E.dispatch(st, { type: 'draw', player: 1 - p }).state;
  };
  let s2 = r.state;
  s2 = et(s2, 0); s2 = et(s2, 1);
  assert(/Frozen/.test(E.attackReason(s2, s2.cards[a[0]]) || ''));
  s2 = et(s2, 0); s2 = et(s2, 1);
  assert(!E.attackReason(s2, s2.cards[a[0]]));
}

// 9 must attack Daglings while any are on the board; direct attack only when it is empty
({ s, a, b } = setup([['cindercub', 9, 0, 'attack']], [['sparkit', 0, 2, 'defense', true]]));
r = attack(s, [a[0]], 'player');
assert(r.error);
({ s, a, b } = setup([['cindercub', 9, 0, 'attack']], []));
r = attack(s, [a[0]], 'player');
assert.equal(r.state.players[1].life, 41);

// 10 red prints the opposite type: red Coolant → Heat
({ s, a, b } = setup([['carapip', 4, 0, 'attack', false, 'red']], []));
assert.equal(s.cards[a[0]].type, 'Heat');

// 11 summoning sickness, and Rush paying the level again
({ s, a, b } = setup([], []));
s.players[0].hand = [];
{
  const id = 'h1';
  s.cards[id] = { id, owner: 0, species: 'sparkit', name: 'Sparkit', origin: 'Surge', type: 'Surge',
    level: 3, atk: 5, def: 1, finish: 'plain', ability: null, zone: 'hand', mode: null, faceDown: false,
    summonedTurn: null, rush: false, attackedTurn: null, modeChangedTurn: null, frozenUntil: null, shifts: [] };
  s.players[0].hand.push(id);
  r = E.dispatch(s, { type: 'play', player: 0, cardId: id, mode: 'attack', rush: false });
  assert(attack(r.state, [id], 'player').error);
  r = E.dispatch(s, { type: 'play', player: 0, cardId: id, mode: 'attack', rush: true });
  assert.equal(r.state.players[0].bank, 14);
  assert.equal(attack(r.state, [id], 'player').state.players[1].life, 45);
}

// 12 the .5 rounding case never occurs for attack ≤ 49, which closes that open item in practice
for (let x = 0; x <= 49; x++) {
  const f = x * 0.33 - Math.floor(x * 0.33);
  assert(Math.abs(f - 0.5) > 1e-9);
}
console.log('all rule tests pass');

// 13 hand limit 7: a draw to 8 blocks every other action until the discard
{
  let st = E.newGame({ seed: 9 });
  st = E.dispatch(st, { type: 'draw', player: 0 }).state;   // P0 has 6 after the first draw
  st.players[0].hand.push(st.players[0].deck.pop());        // 7
  st = E.dispatch(st, { type: 'endTurn', player: 0 }).state;
  st = E.dispatch(st, { type: 'draw', player: 1 }).state;
  st = E.dispatch(st, { type: 'endTurn', player: 1 }).state;
  st = E.dispatch(st, { type: 'draw', player: 0 }).state;   // P0 draws → 8
  assert.equal(st.players[0].hand.length, 8);
  assert.equal(st.discardDue, 0);
  assert(E.dispatch(st, { type: 'endTurn', player: 0 }).error);
  const d = E.dispatch(st, { type: 'discard', player: 0, cardId: st.players[0].hand[0] });
  assert(!d.error, d.error);
  assert.equal(d.state.players[0].hand.length, 7);
  assert.equal(d.state.discardDue, null);
  assert(!E.dispatch(d.state, { type: 'endTurn', player: 0 }).error);
  console.log('hand limit ok');
}

// 14 evolution: half price, direct previous form only, sacrifice frees the slot
{
  const { s: st, a: mine } = setup(
    [['sparkit', 1, 1, 'attack'], ['cindercub', 1, 1, 'attack'], ['cindercub', 1, 1, 'attack'], ['cindercub', 1, 1, 'attack']],
    []
  );
  E.SPECIES.__t3 = { name: 'Stage3', type: 'Surge', band: [14, 16], copies: 0, ability: null, evolvesFrom: 'voltrahound' };
  const mk = (id, sp, lvl) => {
    st.cards[id] = { id, owner: 0, species: sp, name: sp, origin: 'Surge', type: 'Surge', level: lvl,
      atk: lvl, def: lvl, finish: 'plain', ability: E.SPECIES[sp].ability ? { ...E.SPECIES[sp].ability } : null,
      zone: 'hand', mode: null, faceDown: false, summonedTurn: null, rush: false, attackedTurn: null,
      modeChangedTurn: null, frozenUntil: null, shifts: [] };
    st.players[0].hand.push(id);
  };
  mk('vh', 'voltrahound', 11);
  mk('s3', '__t3', 15);
  st.players[0].bank = 6;
  assert(E.checkPlay(st, { player: 0, cardId: 'vh', mode: 'attack' })); // board full + unaffordable
  let e = E.dispatch(st, { type: 'play', player: 0, cardId: 'vh', mode: 'attack', sacrifice: mine[0] });
  assert(!e.error, e.error);
  assert.equal(e.state.players[0].bank, 0);
  assert.equal(e.state.cards[mine[0]].zone, 'grave');
  assert.equal(e.state.cards.vh.zone, 'board');
  assert(E.checkPlay(st, { player: 0, cardId: 'vh', mode: 'attack', sacrifice: mine[1] })); // wrong species
  const s2 = e.state;
  s2.players[0].bank = 8;
  assert(/evolves from voltrahound/i.test(E.checkPlay(s2, { player: 0, cardId: 's3', mode: 'attack', sacrifice: mine[1] }) || '')); // can't skip a stage
  e = E.dispatch(s2, { type: 'play', player: 0, cardId: 's3', mode: 'attack', sacrifice: 'vh' });
  assert(!e.error, e.error);
  assert.equal(e.state.players[0].bank, 0);
  delete E.SPECIES.__t3;
  console.log('evolution ok');
}

// 15 attacking a face-down DEFENSE card: higher DEF kills the attacker; equal → nothing, but it
//    stays face-up; lower → it dies. No life is lost either way.
for (const [atk, def, expect] of [[3, 5, 'attacker dies'], [5, 5, 'nothing'], [7, 5, 'defender dies']]) {
  const { s: st, a: mine, b: theirs } = setup([['sparkit', atk, 0, 'attack']], [['sprigbyte', 0, def, 'defense', true]]);
  const res = attack(st, [mine[0]], theirs[0]);
  const A = res.state.cards[mine[0]], B = res.state.cards[theirs[0]];
  if (expect === 'attacker dies') { assert.equal(A.zone, 'grave'); assert.equal(B.zone, 'board'); }
  if (expect === 'nothing') { assert.equal(A.zone, 'board'); assert.equal(B.zone, 'board'); assert.equal(B.faceDown, false); }
  if (expect === 'defender dies') { assert.equal(A.zone, 'board'); assert.equal(B.zone, 'grave'); }
  assert.equal(res.state.players[0].life, 50);
  assert.equal(res.state.players[1].life, 50);
  console.log(`${atk} vs face-down DEF ${def}: ${expect} —`, res.state.log.slice(-1)[0].text);
}

// 16 face-down in EITHER mode (RULES ADDED 3): a face-down ATTACK-mode card turns face-up when it
//    declares its attack, and does not fire an on-reveal ability doing so.
{
  const { s: st, a: mine } = setup([['carapip', 6, 0, 'attack', true]], []);
  const res = attack(st, [mine[0]], 'player');
  assert(!res.error, res.error);
  assert.equal(res.state.cards[mine[0]].faceDown, false);
  assert.equal(res.state.players[1].life, 44);
  console.log('face-down attacker ok');
}

// 17 ONE ROLL ENGINE: the fallback deck and a booster pack are rolled by the
//    SAME code. js/battle-engine.js used to carry its own copy with its own
//    constants and the two drifted — a 1/30 extreme rate against roll.js's
//    1/200, and a gold gate with no upper bound that called a level-16 extreme
//    red GOLD where RULES §3c says PURPLE. Nothing compared them, so the drift
//    was free. This block is what makes that no longer true.
//
//    It runs BEFORE the roster seam below, so it reads the engine's own
//    placeholder pool rather than the real roster.
{
  const R = await import("../js/roll.js");

  // The duplicates are GONE from the engine, not merely unused by it.
  assert.equal(E.CONFIG.rates, undefined,
    'battle-engine CONFIG.rates is back — that is a second copy of roll.js PULL_RATES');
  assert.equal(E.CONFIG.levelDecay, undefined,
    'battle-engine CONFIG.levelDecay is back — that is a second copy of roll.js LEVEL_BIAS');

  // The constants themselves, pinned so a silent edit to either side trips.
  assert.equal(R.EXTREME_RATE, 1 / 200);
  assert.equal(R.LEVEL_BIAS, 2.4);
  assert.equal(R.SPLIT_SAMPLES, 3);
  assert.deepEqual(R.PULL_RATES, { red: 1 / 100, holo: 1 / 20 });

  /* CARD FOR CARD, not statistically. Two identical generators: one driven
     through the engine's rollCard, one through roll.js by hand in the same
     order. Any divergence in constants, call order or rng consumption shows up
     as a mismatched card rather than as a distribution that looks close. */
  const keys = Object.keys(E.SPECIES);
  const a = E.makeRng(20260924);
  const b = E.makeRng(20260924);
  for (const key of keys) {
    const fromEngine = E.rollCard(a, key);
    const [min, max] = E.SPECIES[key].band;
    const roll = R.rollFor({ id: key, band: { min, max } }, `${key}-${b()}`);
    const fromRollJs = {
      species: key, level: roll.level, atk: roll.atk, def: roll.def,
      finish: R.rollFinish(b, roll),
    };
    assert.deepEqual(fromEngine, fromRollJs, `${key}: engine and roll.js disagree`);
  }

  /* And the gates the drift actually broke, sampled wide enough to reach them.
     Conditional on purpose: the placeholder pool may have no band touching 16,
     in which case purple cannot occur and that is correct, not a skip. */
  const rng = E.makeRng(7);
  let sawExtreme = false;
  for (let i = 0; i < 40000; i++) {
    const c = E.rollCard(rng, keys[i % keys.length]);
    const extreme = c.atk === 0 || c.def === 0;
    if (extreme) sawExtreme = true;
    assert(['plain', 'holo', 'red', 'gold', 'purple'].includes(c.finish),
      `unknown finish ${c.finish}`);
    if (c.finish === 'gold') {
      assert(c.level >= R.GOLD_LEVEL && c.level < R.PURPLE_LEVEL,
        `gold at level ${c.level} — 16 belongs to purple (RULES §3c)`);
      assert(extreme, 'gold without a true extreme split');
    }
    if (c.finish === 'purple') {
      assert.equal(c.level, R.PURPLE_LEVEL, 'purple must be level 16 exactly');
      assert(extreme, 'purple without a true extreme split');
    }
  }
  assert(sawExtreme, '40000 rolls produced no true extreme — the split rate is wrong');

  console.log('one roll engine ok — fallback deck and pack share js/roll.js');
}

// 18 THE SITE SEAM: the real roster registers into the engine and yields a legal 50-card deck.
//    Everything above is the engine alone; this is the only case that reads data/daglings.json.
{
  const { registerRoster, DECK_SIZE } = await import("../js/battle-pool.js");
  const roster = JSON.parse(readFileSync(fileURLToPath(new URL("data/daglings.json", root)), "utf8"));
  const pool = registerRoster(roster);

  assert.equal(pool.keys.length, roster.length);
  const deck = pool.deckFor(1234);
  assert.equal(deck.length, DECK_SIZE, `deck is ${deck.length}, want ${DECK_SIZE}`);

  for (const spec of deck) {
    const sp = E.SPECIES[spec.species];
    assert(sp, `deck names an unregistered species: ${spec.species}`);
    assert(spec.level >= sp.band[0] && spec.level <= sp.band[1],
      `${spec.species} rolled level ${spec.level} outside its band ${sp.band}`);
    assert.equal(spec.atk + spec.def, 2 * spec.level,
      `${spec.species} rolled ${spec.atk}/${spec.def}, which is not 2 x level ${spec.level}`);
    // 'purple' included: the roster HAS band-16 species (Forgekin, Overvolt),
    // so a 50-card deck can legitimately contain one now.
    assert(['plain', 'holo', 'red', 'gold', 'purple'].includes(spec.finish));
  }

  // Every evolution line the roster declares has to survive registration, or
  // half the evolve rule quietly stops being reachable in the real game.
  const lines = roster.filter((sp) => sp.evolves_from);
  assert(lines.length > 0, 'the roster declares no evolution lines');
  for (const sp of lines) {
    assert.equal(E.SPECIES[sp.id].evolvesFrom, sp.evolves_from, `${sp.id} lost its evolution line`);
  }

  // The engine must be able to deal the registered deck without reaching for
  // a species it does not know.
  const g = E.newGame({ seed: 7, names: ['You', 'Rival'], decks: [pool.deckFor(1), pool.deckFor(2)] });
  assert.equal(Object.keys(g.cards).length, DECK_SIZE * 2);
  assert.equal(g.players[0].hand.length, E.CONFIG.startHand);

  /* "A play deck is 50 cards" is written down twice: once on the engine's side
     (battle-pool) and once on the site's (decks.js, which the builder counts
     against). They cannot be one constant — battle-pool is imported by these
     node tests and must not reach into browser code — so they are pinned
     together here instead. js/decks.js touches localStorage only inside
     functions, which is what makes it importable from node at all. */
  const { DECK_SIZE: SITE_DECK_SIZE } = await import("../js/decks.js");
  assert.equal(SITE_DECK_SIZE, DECK_SIZE,
    `deck size disagrees: decks.js says ${SITE_DECK_SIZE}, battle-pool.js says ${DECK_SIZE}`);

  console.log(`roster seam ok — ${roster.length} species, ${DECK_SIZE}-card deck, ${lines.length} evolution lines`);
}

// 18 A DECK IS A LIST OF CARD IDS: the builder's rules, without a browser.
{
  const { validateDeck, activeDeckSpecs, DECK_SIZE: SIZE } = await import("../js/decks.js");
  const owned = new Set(['a', 'b', 'c']);

  // Short, over, and exact.
  assert.equal(validateDeck({ cards: ['a'] }, owned).valid, false);
  assert.equal(validateDeck({ cards: [] }, owned).size, 0);
  const full = Array.from({ length: SIZE }, (_, i) => `s${i}`);
  assert.equal(validateDeck({ cards: full }, new Set(full)).valid, true);

  // A card the wallet no longer holds fails the deck even at the right size,
  // and is reported as MISSING rather than as a size problem — the two need
  // different things done about them.
  const withGone = [...full.slice(1), 'gone'];
  const bad = validateDeck({ cards: withGone }, new Set(full));
  assert.equal(bad.valid, false);
  assert.deepEqual(bad.missing, ['gone']);
  assert(/no longer in your wallet/.test(bad.reason));

  // activeDeckSpecs never half-answers: no active deck is a reason, not a throw.
  const none = activeDeckSpecs(null, []);
  assert.equal(none.ok, false);
  assert(typeof none.reason === 'string' && none.reason.length);

  console.log('decklist rules ok');
}

/* ---------------------------------------------------------------------------
   THE AI READS ONLY WHAT ITS PLAYER CAN SEE.

   This is the one test that cannot be written by checking what the AI does. It
   is written by checking what it does NOT notice: take a real position, ask
   every tier for a move, then rewrite the hidden fields of every card the AI
   cannot see — the opponent's hand, its deck, its face-down board cards — and
   ask again. The answer has to be identical.

   It fails loudly if it ever stops being a real test: a position where the AI
   only ever draws, or where there is nothing hidden to alter, proves nothing,
   so both are asserted before the comparison is trusted.
   --------------------------------------------------------------------------- */
{
  const AI = await import('../js/battle-ai.js');
  const { isHidden, hiddenIds } = await import('../js/ai-view.js');

  /** Rewrite every hidden card into something as different as the rules allow. */
  const tamper = (s, viewer) => {
    const t = structuredClone(s);
    const keys = Object.keys(E.SPECIES);
    let n = 0;
    for (const id in t.cards) {
      const c = t.cards[id];
      if (!isHidden(c, viewer)) continue;
      const sp = keys[n % keys.length];
      const S = E.SPECIES[sp];
      c.species = sp;
      c.name = 'Tampered' + n;
      c.origin = S.type;
      c.type = S.type;
      c.level = 1 + ((n * 5) % 16);
      c.atk = 2 * c.level;
      c.def = 0;
      c.finish = n % 2 ? 'red' : 'plain';
      c.ability = S.ability ? { ...S.ability } : null;
      n++;
    }
    return { state: t, changed: n };
  };

  /* A position several turns in, so there are face-down cards, a stocked
     opponent hand and a board worth thinking about. Played out by the medium
     AI from a fixed seed, so the position is the same every run. */
  const roster = JSON.parse(readFileSync(new URL('data/daglings.json', root), 'utf8'));
  const { registerRoster } = await import('../js/battle-pool.js');
  const pool = registerRoster(roster);

  /* SEARCH FORWARD FOR A POSITION THAT ACTUALLY TESTS SOMETHING, rather than
     stopping at a ply number and hoping. What is needed is a live main phase
     where the rival has a face-down card on the board — that is the position
     in which reading hidden state would actually pay, so it is the only
     position where this test means anything. */
  const wanted = (st, p) =>
    !st.over &&
    st.discardDue == null &&
    st.phase === 'main' &&
    st.players[1 - p].board.some((id) => st.cards[id].faceDown) &&
    hiddenIds(st, p).length > 4;

  let s = null;
  let viewer = 0;
  outer:
  for (const seed of [20260924, 7, 99, 1234, 55555]) {
    let g = E.newGame({
      seed,
      names: ['You', 'Rival'],
      decks: [pool.deckFor(seed ^ 1), pool.deckFor(seed ^ 2)],
    });
    for (let i = 0; i < 400 && !g.over; i++) {
      const p = g.discardDue != null ? g.discardDue : g.active;
      if (wanted(g, g.active)) { s = g; viewer = g.active; break outer; }
      const r = E.dispatch(g, AI.next(g, p, { tier: 'medium' }));
      if (r.error) break;
      g = r.state;
    }
  }
  assert(s, 'no probe position found with a face-down rival card in a live main phase');

  const hidden = hiddenIds(s, viewer);
  assert(hidden.length > 4, `nothing meaningful is hidden (${hidden.length} cards) — the test would pass vacuously`);

  const { state: tampered, changed } = tamper(s, viewer);
  assert.equal(changed, hidden.length, 'tamper must rewrite every hidden card');

  // The visible position must be untouched, or the comparison proves nothing.
  for (const id in s.cards) {
    if (isHidden(s.cards[id], viewer)) continue;
    assert.deepEqual(tampered.cards[id], s.cards[id], `tamper touched a visible card: ${id}`);
  }

  let sawRealMove = false;
  for (const tier of AI.TIERS.map((t) => t.id)) {
    /* No budget override. Ultra used to need a generous one here so that a
       slow moment on the test machine could not change its answer; a budget
       counted in evaluated states cannot be affected by the machine at all, so
       the shipped default is now the honest thing to test. */
    const before = AI.next(s, viewer, { tier });
    const after = AI.next(tampered, viewer, { tier });
    if (before.type !== 'draw') sawRealMove = true;
    assert.deepEqual(
      after,
      before,
      `${tier} changed its move when hidden cards were altered:\n` +
        `  before ${JSON.stringify(before)}\n  after  ${JSON.stringify(after)}`
    );
  }
  assert(sawRealMove, 'every tier only drew — the probe position is not exercising a decision');

  /* And the same again for the tier that has randomness in it: Easy must be
     deterministic, so the same state twice must give the same move. */
  const e1 = AI.next(s, viewer, { tier: 'easy' });
  const e2 = AI.next(s, viewer, { tier: 'easy' });
  assert.deepEqual(e2, e1, 'easy is not deterministic on a repeated state');

  console.log(`ai hidden-information ok — ${hidden.length} hidden cards rewritten, all 4 tiers unmoved`);
}

/* ---------------------------------------------------------------------------
   A LOGGED MATCH REPLAYS TO THE SAME MATCH, AI INCLUDED.

   The campaign hands out a card for a first win, so a win is worth lying
   about, so the server has to replay the match rather than believe the client
   (HANDOFF; js/match-log.js). That is only possible if a duel is a pure
   function of (seed, decks, actions) — and the half of it most likely to stop
   being pure is the opponent, because the opponent SEARCHES, and a search is
   where a wall clock or a Math.random hides.

   Which is what this catches. Ultra used to stop at a 150ms deadline: the same
   position on a slower machine searched fewer candidates and could pick a
   different move, so a match played on a phone would not have replayed on a
   server, and nothing said so. It is capped in evaluated states now, and this
   is the check that says the cap held.

   Played at every tier, because they fail differently: Easy has the seeded
   rng in it, Hard and Ultra have the search, Medium has neither and is the
   control that proves the harness itself works.
   --------------------------------------------------------------------------- */
{
  const AI = await import('../js/battle-ai.js');
  const { newLog, record, replay, replayWithAI } = await import('../js/match-log.js');
  const { registerRoster } = await import('../js/battle-pool.js');
  const roster = JSON.parse(readFileSync(new URL('data/daglings.json', root), 'utf8'));
  const pool = registerRoster(roster);

  /** One whole game, AI on both seats, written down as it goes. */
  const playAndLog = (seed, tier) => {
    const decks = [pool.deckFor(seed ^ 0x51ed270b), pool.deckFor(seed ^ 0x9e3779b9)];
    const names = ['A', 'B'];
    /* Seat 1 is the one the log claims for the AI and the one replayWithAI
       re-asks. Seat 0 is also played by an AI here — it stands in for the
       human, whose moves a replay takes as given. */
    const log = newLog({ seed, decks, names, aiPlayer: 1, tier });
    let s = E.newGame({ seed, names, decks });
    let guard = 0;
    while (!s.over && guard++ < 4000) {
      const p = s.discardDue != null ? s.discardDue : s.active;
      const a = AI.next(s, p, { tier: p === 1 ? tier : 'medium' });
      const r = E.dispatch(s, a);
      if (r.error) {
        const pass = { type: 'endTurn', player: s.active };
        record(log, pass);
        s = E.dispatch(s, pass).state;
        continue;
      }
      record(log, a);
      s = r.state;
    }
    return { log, end: s };
  };

  let totalChecked = 0;
  for (const tier of AI.TIERS.map((t) => t.id)) {
    const { log, end } = playAndLog(4242, tier);
    assert(log.actions.length > 40, `${tier}: the logged match is too short to prove anything`);

    // The engine half: the same inputs reach the same ending.
    const again = replay(log);
    assert(again.ok, `${tier}: the logged match would not replay — ${again.error} at ${again.at}`);
    assert.equal(again.state.turn, end.turn, `${tier}: replay ended on a different turn`);
    assert.equal(again.state.winner, end.winner, `${tier}: replay produced a different winner`);
    assert.deepEqual(
      again.state.players.map((pl) => pl.life),
      end.players.map((pl) => pl.life),
      `${tier}: replay produced different life totals`
    );

    // The AI half: re-asked at every one of its own moves, it says the same.
    const checked = replayWithAI(log, AI);
    assert(checked.ok, `${tier}: ${checked.error}`);
    assert(
      checked.checked > 15,
      `${tier}: only ${checked.checked} AI moves were re-asked — not enough to mean anything`
    );
    totalChecked += checked.checked;
  }

  /* And the record is portable, not just re-runnable in this process: round-trip
     it through JSON the way a request body would, and replay THAT. A log that
     only replays while the original objects are still in memory is a log that
     will fail on the server for reasons nobody can reproduce locally. */
  const { log } = playAndLog(99881, 'ultra');
  const posted = JSON.parse(JSON.stringify(log));
  const overWire = replayWithAI(posted, AI);
  assert(overWire.ok, `a JSON round-tripped match did not replay: ${overWire.error}`);

  console.log(`ai replay ok — 4 tiers, ${totalChecked} AI decisions re-asked and identical`);
}
