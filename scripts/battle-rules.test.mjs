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

  // The rig pile: kept apart from the 50, at most 6 gear and 2 of any one.
  assert.equal(validateDeck({ cards: full, rig: E.STARTER_RIG }, new Set(full)).valid, true, 'a 50 with a legal rig plays');
  assert.equal(validateDeck({ cards: full, rig: [] }, new Set(full)).valid, true, 'an empty rig is legal');
  const sevenRig = validateDeck({ cards: full, rig: [...E.STARTER_RIG, 'sapwell'] }, new Set(full));
  assert.equal(sevenRig.valid, false); assert(/at most 6/.test(sevenRig.reason));
  const threeOf = validateDeck({ cards: full, rig: ['tripwire', 'tripwire', 'tripwire'] }, new Set(full));
  assert.equal(threeOf.valid, false); assert(/At most 2 of Tripwire/.test(threeOf.reason));
  assert.equal(validateDeck({ cards: full, rig: ['tripwire', 'tripwire'] }, new Set(full)).size, SIZE, 'gear never counts toward the 50');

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

/* ---------------------------------------------------------------------------
   TRAP CARDS — an experiment behind CONFIG.traps, which is OFF.

   Four things are proved here, in this order, because each leans on the last:

   1. OFF IS OFF. With the flag off a game is the game it always was: no trap
      state anywhere, and `setTrap` refused as the unknown action it used to be.
   2. THE RULES of placement and of all eight traps, one case each, on boards
      built by hand — the same way every rule above is tested.
   3. TRAPS ARE HIDDEN INFORMATION. The hidden-information test again, with every
      hidden trap rewritten as well as every hidden card, at every tier.
   4. A DUEL WITH TRAPS STILL REPLAYS, AI included, and the flag is part of the
      record — the same actions without it are a different game.

   Design: docs/private/ops/DESIGN_TRAPS.md.
   --------------------------------------------------------------------------- */
{
  const AI = await import('../js/battle-ai.js');
  const { redact, isHidden, hiddenIds, isTrapHidden, hiddenTrapIds } = await import('../js/ai-view.js');
  const { trapRisk } = await import('../js/ai-search.js');
  const { newLog, record, replay, replayWithAI } = await import('../js/match-log.js');

  // ---- 1. off is off -------------------------------------------------------
  assert.equal(E.CONFIG.traps, false, 'CONFIG.traps must ship OFF');
  {
    const plain = E.newGame({ seed: 5 });
    assert.deepEqual(E.newGame({ seed: 5, traps: false }), plain);
    assert(!('trapCards' in plain), 'a trap-less game carries trap state');
    for (const pl of plain.players) {
      assert.deepEqual(Object.keys(pl).sort(), ['bank', 'board', 'deck', 'grave', 'hand', 'life', 'name']);
    }
    const st = E.dispatch(plain, { type: 'draw', player: 0 }).state;
    const r0 = E.dispatch(st, { type: 'setTrap', player: 0, cardId: 'x00' });
    assert.equal(r0.error, 'Unknown action.', 'with traps off, setTrap must be refused exactly as before');
    assert(!('trapCards' in redact(st, 1)));
    for (const tier of AI.TIERS.map((t) => t.id)) assert.notEqual(AI.next(st, 0, { tier }).type, 'setTrap');

    // Turning traps ON deals the same Daglings in the same order: the trap
    // piles are built after both decks, so the only difference is traps.
    const on = E.newGame({ seed: 5, traps: true });
    assert.deepEqual(on.cards, plain.cards);
    for (const p of [0, 1]) {
      assert.deepEqual(on.players[p].deck, plain.players[p].deck);
      assert.deepEqual(on.players[p].hand, plain.players[p].hand);
      assert.equal(on.players[p].trapHand.length, E.CONFIG.trapHand);
      assert.equal(on.players[p].trapDeck.length, E.TRAP_SET.length - E.CONFIG.trapHand);
      assert.deepEqual(on.players[p].trapSlots, [null, null, null, null]);
      const mine = Object.values(on.trapCards).filter((t) => t.owner === p).map((t) => t.trap).sort();
      assert.deepEqual(mine, E.TRAP_SET.slice().sort(), 'each pile is the starter set, one of each');
    }
    // The starter set: eight traps, every type at least once, every trigger at least once.
    assert.equal(E.TRAP_SET.length, 8);
    for (const type of ['Heat', 'Root', 'Ground', 'Surge', 'Coolant']) {
      assert(E.TRAP_SET.some((k) => E.TRAPS[k].type === type), `no ${type} trap`);
    }
    for (const trig of ['attack', 'direct', 'play', 'evolve']) {
      assert(E.TRAP_SET.some((k) => E.TRAPS[k].trigger === trig), `no ${trig} trap`);
    }
    // An id says where a trap sat in the pile, never which trap it is.
    const trapAt = (seed) => E.newGame({ seed, traps: true }).trapCards.x00.trap;
    assert(new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(trapAt)).size > 1, 'trap id x00 is the same trap in every game — a fingerprint');
    console.log('traps off is off — and on deals the same Daglings');
  }

  // ---- 2. placement --------------------------------------------------------
  {
    let st = E.newGame({ seed: 31, traps: true });
    const setT = (s2, p, cardId, slot) => E.dispatch(s2, { type: 'setTrap', player: p, cardId, ...(slot != null ? { slot } : {}) });
    const t0 = st.players[0].trapHand[0];
    assert(/draw first/.test(setT(st, 0, t0).error), 'a trap cannot be set in the draw phase');
    st = E.dispatch(st, { type: 'draw', player: 0 }).state;
    assert.equal(st.players[0].trapHand.length, 2, 'the draw does not overfill the trap hand');
    assert(setT(st, 1, st.players[1].trapHand[0]).error, "not on the other player's turn");
    assert(setT(st, 0, st.players[1].trapHand[0]).error, 'not a trap you do not hold');
    const bank = st.players[0].bank;
    const r1 = setT(st, 0, t0, 2);
    assert(!r1.error, r1.error);
    assert.equal(r1.state.players[0].bank, bank - E.CONFIG.trapCost);
    assert.equal(r1.state.players[0].trapSlots[2], t0);
    assert.equal(r1.state.trapCards[t0].zone, 'set');
    assert(/set a trap\.$/.test(r1.state.log.at(-1).text));
    assert(!r1.state.log.at(-1).text.includes(E.TRAPS[st.trapCards[t0].trap].name), 'the log names a set trap');
    assert(/Already set/.test(setT(r1.state, 0, r1.state.players[0].trapHand[0]).error), 'one trap a turn');
    // Refill on the next draw, back to the trap hand size.
    st = E.dispatch(r1.state, { type: 'endTurn', player: 0 }).state;
    st = E.dispatch(st, { type: 'draw', player: 1 }).state;
    st = E.dispatch(st, { type: 'endTurn', player: 1 }).state;
    st = E.dispatch(st, { type: 'draw', player: 0 }).state;
    assert.equal(st.players[0].trapHand.length, 2, 'the trap hand refills on the draw');
    assert(/empty trap slot/.test(setT(st, 0, st.players[0].trapHand[0], 2).error), 'an occupied slot is refused');
    // Four slots, no fifth.
    st.players[0].trapSlots = ['a', 'b', 'c', 'd'];
    assert(/All 4 trap slots are full/.test(setT(st, 0, st.players[0].trapHand[0]).error));
    st.players[0].trapSlots = [null, null, null, null];
    st.players[0].bank = 0;
    assert(/Needs 1 block/.test(setT(st, 0, st.players[0].trapHand[0]).error));
    console.log('trap placement ok — cost, one a turn, four slots, refill');
  }

  // ---- 2b. the eight traps -------------------------------------------------
  /** Give a hand-built board trap zones, and set `keys` in `owner`'s slots. */
  const arm = (st, owner, keys) => {
    st.trapCards ??= {};
    for (const pl of st.players) {
      pl.trapDeck ??= []; pl.trapHand ??= []; pl.trapSpent ??= [];
      pl.trapSlots ??= [null, null, null, null]; pl.trapSetTurn ??= null; pl.trapSetCount ??= 0;
    }
    keys.forEach((key, i) => {
      const id = `y${owner}${i}`;
      st.trapCards[id] = { id, owner, trap: key, zone: 'set', setTurn: 0 };
      st.players[owner].trapSlots[i] = id;
    });
    return st;
  };
  const spent = (st, p) => st.players[p].trapSpent.map((id) => st.trapCards[id].trap);
  const handCard = (st, p, sp, lvl) => {
    const id = 'h' + Object.keys(st.cards).length;
    const S = E.SPECIES[sp];
    st.cards[id] = { id, owner: p, species: sp, name: S.name, origin: S.type, type: S.type, level: lvl,
      atk: lvl, def: lvl, finish: 'plain', ability: null, zone: 'hand', mode: null, faceDown: false,
      summonedTurn: null, rush: false, attackedTurn: null, modeChangedTurn: null, frozenUntil: null, shifts: [] };
    st.players[p].hand.push(id);
    return id;
  };

  { // Backdraft: the attacker's owner takes 3, and the attack still resolves.
    const { s: st, a: A, b: B } = setup([['sprigbyte', 7, 1, 'attack']], [['sparkit', 4, 4, 'attack']]);
    const r2 = attack(arm(st, 1, ['backdraft']), [A[0]], B[0]);
    assert(!r2.error, r2.error);
    assert.equal(r2.state.players[0].life, 47);
    assert.equal(r2.state.players[1].life, 47, 'the attack still resolved');
    assert.equal(r2.state.cards[B[0]].zone, 'grave');
    assert.deepEqual(spent(r2.state, 1), ['backdraft']);
    assert.deepEqual(r2.state.players[1].trapSlots, [null, null, null, null]);
    assert(r2.state.log.some((l) => /trap springs — Backdraft/.test(l.text)), 'the log names a sprung trap');
    // A trap's owner cannot spring it: player 0 attacking does not fire player 0's trap.
    const o = setup([['sprigbyte', 7, 1, 'attack']], [['sparkit', 4, 4, 'attack']]);
    const r3 = attack(arm(o.s, 0, ['backdraft']), [o.a[0]], o.b[0]);
    assert.equal(r3.state.players[0].life, 50);
    assert.deepEqual(spent(r3.state, 0), []);
  }
  { // Cinder Wake: a direct attack costs the attacker 5 first — and that can end it.
    const { s: st, a: A } = setup([['cindercub', 9, 0, 'attack']], []);
    const r2 = attack(arm(st, 1, ['cinderwake']), [A[0]], 'player');
    assert.equal(r2.state.players[0].life, 45);
    assert.equal(r2.state.players[1].life, 41);
    const { s: s2, a: A2 } = setup([['cindercub', 9, 0, 'attack']], []);
    s2.players[0].life = 4;
    const r3 = attack(arm(s2, 1, ['cinderwake']), [A2[0]], 'player');
    assert.equal(r3.state.winner, 1, 'burned out before the hit lands');
    assert.equal(r3.state.players[1].life, 50);
    // Direct and attack are disjoint: Cinder Wake ignores an attack on a Dagling.
    const o = setup([['sprigbyte', 7, 1, 'attack']], [['sparkit', 4, 4, 'attack']]);
    const r4 = attack(arm(o.s, 1, ['cinderwake']), [o.a[0]], o.b[0]);
    assert.deepEqual(spent(r4.state, 1), []);
  }
  { // Taproot: steal up to 2 banked blocks from the player who played; +1 if there are none.
    const { s: st } = setup([], []);
    const id = handCard(st, 0, 'sparkit', 3);
    arm(st, 1, ['taproot']);
    st.players[0].bank = 7; st.players[1].bank = 0;
    const r2 = E.dispatch(st, { type: 'play', player: 0, cardId: id, mode: 'attack' });
    assert(!r2.error, r2.error);
    assert.equal(r2.state.players[0].bank, 2); // 7 − 3 − 2
    assert.equal(r2.state.players[1].bank, 2);
    const { s: s2 } = setup([], []);
    const id2 = handCard(s2, 0, 'sparkit', 3);
    arm(s2, 1, ['taproot']);
    s2.players[0].bank = 3; s2.players[1].bank = 0;
    const r3 = E.dispatch(s2, { type: 'play', player: 0, cardId: id2, mode: 'attack' });
    assert.equal(r3.state.players[0].bank, 0);
    assert.equal(r3.state.players[1].bank, 1);
  }
  { // Bedrock Brace: +3 to the number the defender fights with, and Guard for this attack.
    const { s: st, a: A, b: B } = setup([['sprigbyte', 7, 0, 'attack']], [['sparkit', 0, 5, 'defense']]);
    const r2 = attack(arm(st, 1, ['bedrockbrace']), [A[0]], B[0]);
    assert.equal(r2.state.cards[A[0]].zone, 'grave', '7 now loses to 5 + 3');
    assert.equal(r2.state.cards[B[0]].zone, 'board');
    const { s: s2, a: A2, b: B2 } = setup([['sprigbyte', 5, 0, 'attack'], ['sprigbyte', 5, 0, 'attack']], [['sparkit', 0, 6, 'defense']]);
    const r3 = attack(arm(s2, 1, ['bedrockbrace']), A2, B2[0]);
    assert.equal(r3.state.cards[A2[1]].attackedTurn, null, 'the partner is pushed out and keeps its attack');
    assert.equal(r3.state.cards[A2[1]].zone, 'board');
    assert.equal(r3.state.cards[A2[0]].zone, 'grave', '5 alone against 6 + 3');
    // The shift is this turn only.
    const after = E.dispatch(r3.state, { type: 'endTurn', player: 0 }).state;
    assert.equal(E.effDef(after.cards[B2[0]]), 6);
  }
  { // Tripwire: the first attacker flips to defense; alone, the attack fizzles and reveals nothing.
    const { s: st, a: A, b: B } = setup([['sprigbyte', 9, 0, 'attack']], [['sparkit', 0, 2, 'defense', true]]);
    const r2 = attack(arm(st, 1, ['tripwire']), [A[0]], B[0]);
    assert(!r2.error, r2.error);
    assert.equal(r2.state.cards[A[0]].mode, 'defense');
    assert.equal(r2.state.cards[A[0]].attackedTurn, r2.state.turn, 'it has still spent its attack');
    assert.equal(r2.state.cards[B[0]].faceDown, true, 'a fizzled attack reveals nothing');
    assert.equal(r2.state.cards[B[0]].zone, 'board');
    assert(/fizzles/.test(r2.state.log.at(-1).text));
    // With a partner, the partner fights on alone.
    const { s: s2, a: A2, b: B2 } = setup([['sprigbyte', 1, 0, 'attack'], ['cindercub', 9, 0, 'attack']], [['sparkit', 0, 5, 'defense']]);
    const r3 = attack(arm(s2, 1, ['tripwire']), A2, B2[0]);
    assert.equal(r3.state.cards[A2[0]].mode, 'defense');
    assert.equal(r3.state.cards[B2[0]].zone, 'grave', 'the 9 alone still breaks the 5');
  }
  { // Static Snap: the played Dagling is flipped — face-down turns face-up attack; face-up switches mode.
    const { s: st } = setup([], []);
    const id = handCard(st, 0, 'sparkit', 2);
    arm(st, 1, ['staticsnap']);
    const r2 = E.dispatch(st, { type: 'play', player: 0, cardId: id, mode: 'defense', faceDown: true });
    assert.equal(r2.state.cards[id].faceDown, false);
    assert.equal(r2.state.cards[id].mode, 'attack');
    const { s: s2 } = setup([], []);
    const id2 = handCard(s2, 0, 'sparkit', 2);
    arm(s2, 1, ['staticsnap']);
    const r3 = E.dispatch(s2, { type: 'play', player: 0, cardId: id2, mode: 'attack', rush: true });
    assert.equal(r3.state.cards[id2].mode, 'defense');
    assert(E.attackReason(r3.state, r3.state.cards[id2]), 'a snapped Rush cannot attack');
  }
  { // Rime Lock: every attacker frozen; this attack resolves; the next one is skipped.
    const { s: st, a: A, b: B } = setup([['cindercub', 9, 0, 'attack'], ['sprigbyte', 9, 0, 'attack']], [['sparkit', 0, 2, 'defense']]);
    const r2 = attack(arm(st, 1, ['rimelock']), A, B[0]);
    assert.equal(r2.state.cards[B[0]].zone, 'grave', 'this attack still resolves');
    for (const id of A) assert.equal(r2.state.cards[id].frozenUntil, r2.state.turn + 2);
    let s3 = E.dispatch(r2.state, { type: 'endTurn', player: 0 }).state;
    s3 = E.dispatch(s3, { type: 'draw', player: 1 }).state;
    s3 = E.dispatch(s3, { type: 'endTurn', player: 1 }).state;
    s3 = E.dispatch(s3, { type: 'draw', player: 0 }).state;
    assert(/Frozen/.test(E.attackReason(s3, s3.cards[A[0]]) || ''));
  }
  { // Cold Snap: an evolution is frozen through its owner's next turn — and only an evolution.
    const { s: st, a: A } = setup([['sparkit', 1, 1, 'attack']], []);
    const id = handCard(st, 0, 'voltrahound', 10);
    arm(st, 1, ['coldsnap', 'taproot']);
    const r2 = E.dispatch(st, { type: 'play', player: 0, cardId: id, mode: 'attack', sacrifice: A[0] });
    assert(!r2.error, r2.error);
    assert.deepEqual(spent(r2.state, 1), ['coldsnap'], 'an evolution is not a play: Taproot stays set');
    assert.equal(r2.state.cards[id].frozenUntil, r2.state.turn + 2);
    const { s: s2 } = setup([], []);
    const id2 = handCard(s2, 0, 'sparkit', 2);
    arm(s2, 1, ['coldsnap']);
    const r3 = E.dispatch(s2, { type: 'play', player: 0, cardId: id2, mode: 'attack' });
    assert.deepEqual(spent(r3.state, 1), [], 'a plain play is not an evolution');
  }
  { // One trap per event, first matching slot first. No chains.
    const { s: st, a: A, b: B } = setup([['sprigbyte', 7, 1, 'attack']], [['sparkit', 4, 4, 'attack']]);
    arm(st, 1, ['taproot', 'rimelock', 'backdraft']);
    const r2 = attack(st, [A[0]], B[0]);
    assert.deepEqual(spent(r2.state, 1), ['rimelock']);
    assert.equal(r2.state.players[0].life, 50, 'Backdraft did not also fire');
    // A trap whose identity is unknown — the AI's prior — never fires.
    const { s: s2, a: A2, b: B2 } = setup([['sprigbyte', 7, 1, 'attack']], [['sparkit', 4, 4, 'attack']]);
    arm(s2, 1, ['backdraft']);
    s2.trapCards.y10.trap = null;
    const r3 = attack(s2, [A2[0]], B2[0]);
    assert.equal(r3.state.players[0].life, 50);
    assert.equal(r3.state.players[1].trapSlots[0], 'y10');
  }
  console.log('eight traps ok — each trigger, each effect, one per event');

  // ---- 2c. the gear set: twenty, and the rig ---------------------------------
  { // The set (DESIGN_TRAP_CARDS §3): four a type, one per trigger, two common and two rare.
    const keys = Object.keys(E.TRAPS);
    assert.equal(keys.length, 20, 'the set is twenty gear');
    for (const type of ['Heat', 'Root', 'Ground', 'Surge', 'Coolant']) {
      const mine = keys.filter((k) => E.TRAPS[k].type === type);
      assert.equal(mine.length, 4, `${type} has four gear`);
      assert.deepEqual(mine.map((k) => E.TRAPS[k].trigger).sort(), ['attack', 'direct', 'evolve', 'play'], `${type} answers each trigger once`);
      assert.deepEqual(mine.map((k) => E.TRAPS[k].rarity).sort(), ['common', 'common', 'rare', 'rare'], `${type}: two common, two rare`);
    }
    for (const k of keys) assert(E.TRAPS[k].text && E.TRAPS[k].flavor && E.TRAPS[k].name, `${k} lacks its text`);
    assert(E.TRAP_SET.every((k) => E.TRAPS[k]), 'the experiment set is part of the twenty');
    // The rig rules: six at most, two of any one, real gear only.
    assert.deepEqual(E.rigProblems(E.STARTER_RIG), []);
    assert.equal(E.STARTER_RIG.length, E.RIG_MAX);
    for (const type of ['Heat', 'Root', 'Ground', 'Surge', 'Coolant']) assert(E.STARTER_RIG.some((k) => E.TRAPS[k].type === type), `starter rig: no ${type}`);
    assert(E.STARTER_RIG.some((k) => E.TRAPS[k].rarity === 'rare') && E.STARTER_RIG.some((k) => E.TRAPS[k].rarity === 'common'), 'starter rig: commons and rares');
    assert.deepEqual(E.rigProblems(['tripwire', 'tripwire']), [], 'two copies are allowed');
    assert.equal(E.rigProblems(['tripwire', 'tripwire', 'tripwire']).length, 1, 'three copies are not');
    assert.equal(E.rigProblems([...E.STARTER_RIG, 'sapwell']).length, 1, 'seven gear is one too many');
    assert.equal(E.rigProblems(['tripwire', 'sparkit']).length, 1, 'a Dagling is not gear');
    assert.throws(() => E.newGame({ seed: 3, rig: ['tripwire', 'tripwire', 'tripwire'] }), /At most 2/);
    // A rig deals that rig, and only that rig; its composition is public, its order is not.
    const g = E.newGame({ seed: 9, rig: [E.STARTER_RIG, ['sapwell', 'sapwell', 'keystone']] });
    const pile = (p) => [...g.players[p].trapDeck, ...g.players[p].trapHand].map((id) => g.trapCards[id].trap).sort();
    assert.deepEqual(pile(0), E.STARTER_RIG.slice().sort());
    assert.deepEqual(pile(1), ['keystone', 'sapwell', 'sapwell']);
    assert.deepEqual(g.players[1].rig, ['keystone', 'sapwell', 'sapwell']);
    assert.equal(E.newGame({ seed: 9, traps: true }).players[0].rig, undefined, 'a rig-less trap game is the experiment it was');
    // The Dagling deal is the same with or without gear.
    assert.deepEqual(g.players[0].hand.map((id) => g.cards[id].species), E.newGame({ seed: 9 }).players[0].hand.map((id) => E.newGame({ seed: 9 }).cards[id].species));
  }
  { // Slag Dam: a play costs its player 2. Flashover: an evolution costs 4.
    const { s: st } = setup([], []);
    const id = handCard(st, 0, 'sparkit', 2);
    const r2 = E.dispatch(arm(st, 1, ['slagdam']), { type: 'play', player: 0, cardId: id, mode: 'attack' });
    assert.equal(r2.state.players[0].life, 48);
    const { s: s2, a: A } = setup([['sparkit', 1, 1, 'attack']], []);
    const id2 = handCard(s2, 0, 'voltrahound', 10);
    const r3 = E.dispatch(arm(s2, 1, ['slagdam', 'flashover']), { type: 'play', player: 0, cardId: id2, mode: 'attack', sacrifice: A[0] });
    assert.deepEqual(spent(r3.state, 1), ['flashover'], 'an evolution is not a play');
    assert.equal(r3.state.players[0].life, 46);
  }
  { // Burrline: steals one block, and the first attacker loses Guard for good.
    const { s: st, a: A, b: B } = setup([['sprigbyte', 7, 1, 'attack']], [['sparkit', 4, 4, 'attack']]);
    st.cards[A[0]].ability = { trigger: 'static', prim: 'guard' };
    st.players[0].bank = 3; st.players[1].bank = 0;
    const r2 = attack(arm(st, 1, ['burrline']), [A[0]], B[0]);
    assert.equal(r2.state.players[0].bank, 2);
    assert.equal(r2.state.players[1].bank, 1);
    assert.equal(E.hasGuard(r2.state.cards[A[0]]), false, 'its Guard is gone');
  }
  { // The four direct answers: Sapwell banks 2, Shale Wall −3 ATK, Overload swaps, Hoarfront halves and freezes.
    const direct = (key, atk, def) => {
      const { s: st, a: A } = setup([['cindercub', atk, def, 'attack']], []);
      st.players[1].bank = 0;
      return { r: attack(arm(st, 1, [key]), [A[0]], 'player'), A };
    };
    let { r: r2 } = direct('sapwell', 9, 0);
    assert.equal(r2.state.players[1].bank, 2); assert.equal(r2.state.players[1].life, 41);
    ({ r: r2 } = direct('shalewall', 9, 0));
    assert.equal(r2.state.players[1].life, 44, 'a 9 lands as a 6');
    ({ r: r2 } = direct('overload', 9, 1));
    assert.equal(r2.state.players[1].life, 49, 'a 9/1 hits as a 1/9');
    const o = direct('hoarfront', 9, 0);
    assert.equal(o.r.state.players[1].life, 46, 'half of 9, rounded down');
    assert.equal(o.r.state.cards[o.A[0]].frozenUntil, o.r.state.turn + 2);
    // The swap lasts the turn and no longer.
    const { r: r3, A: A3 } = direct('overload', 9, 1);
    const after = E.dispatch(r3.state, { type: 'endTurn', player: 0 }).state;
    assert.equal(E.effAtk(after.cards[A3[0]]), 9);
  }
  { // Canopy Lock: an evolution loses up to 2 banked blocks. Keystone: +1 DEF to every Dagling of yours, this turn.
    const { s: st, a: A, b: B } = setup([['sparkit', 1, 1, 'attack']], [['sparkit', 0, 4, 'defense'], ['sprigbyte', 1, 3, 'defense']]);
    const id = handCard(st, 0, 'voltrahound', 10);
    st.players[0].bank = 9;
    const r2 = E.dispatch(arm(st, 1, ['canopylock']), { type: 'play', player: 0, cardId: id, mode: 'attack', sacrifice: A[0] });
    const plain = (() => { const o = setup([['sparkit', 1, 1, 'attack']], []); const i = handCard(o.s, 0, 'voltrahound', 10); o.s.players[0].bank = 9;
      return E.dispatch(o.s, { type: 'play', player: 0, cardId: i, mode: 'attack', sacrifice: o.a[0] }).state.players[0].bank; })();
    assert.equal(r2.state.players[0].bank, Math.max(0, plain - 2));
    const { s: s2, a: A2, b: B2 } = setup([['sparkit', 1, 1, 'attack']], [['sparkit', 0, 4, 'defense'], ['sprigbyte', 1, 3, 'defense']]);
    const id2 = handCard(s2, 0, 'voltrahound', 10);
    s2.players[0].bank = 9;
    const r3 = E.dispatch(arm(s2, 1, ['keystone']), { type: 'play', player: 0, cardId: id2, mode: 'attack', sacrifice: A2[0] });
    assert.equal(E.effDef(r3.state.cards[B2[0]]), 5);
    assert.equal(E.effDef(r3.state.cards[B2[1]]), 4);
    const next = E.dispatch(r3.state, { type: 'endTurn', player: 0 }).state;
    assert.equal(E.effDef(next.cards[B2[0]]), 4, 'this turn only');
    void B;
  }
  { // Gravel Bed: a play turns face-up in defense. Short Circuit: an evolution does, and cannot attack.
    const { s: st } = setup([], []);
    const id = handCard(st, 0, 'sparkit', 2);
    const r2 = E.dispatch(arm(st, 1, ['gravelbed']), { type: 'play', player: 0, cardId: id, mode: 'attack', faceDown: true });
    assert.equal(r2.state.cards[id].faceDown, false); assert.equal(r2.state.cards[id].mode, 'defense');
    const { s: s2, a: A } = setup([['sparkit', 1, 1, 'attack']], []);
    const id2 = handCard(s2, 0, 'voltrahound', 10);
    s2.players[0].bank = 30;
    const r3 = E.dispatch(arm(s2, 1, ['shortcircuit']), { type: 'play', player: 0, cardId: id2, mode: 'attack', sacrifice: A[0], rush: true });
    assert(!r3.error, r3.error);
    assert.equal(r3.state.cards[id2].mode, 'defense');
    assert(E.attackReason(r3.state, r3.state.cards[id2]), 'a short-circuited evolution cannot attack this turn');
  }
  { // Brine Trap: a play is frozen through its owner's next turn; an evolution is not a play.
    const { s: st } = setup([], []);
    const id = handCard(st, 0, 'sparkit', 2);
    const r2 = E.dispatch(arm(st, 1, ['brinetrap']), { type: 'play', player: 0, cardId: id, mode: 'attack' });
    assert.equal(r2.state.cards[id].frozenUntil, r2.state.turn + 2);
  }
  { // A rig game replays from its record, and the rig is an input like the seed.
    const pool0 = (await import("../js/battle-pool.js")).registerRoster(JSON.parse(readFileSync(new URL("data/daglings.json", root), "utf8")));
    const seed = 17, decks = [pool0.deckFor(seed ^ 1), pool0.deckFor(seed ^ 2)], names = ['A', 'B'];
    const log = newLog({ seed, decks, names, aiPlayer: 1, tier: 'hard', rig: E.STARTER_RIG });
    let st = E.newGame({ seed, names, decks, rig: E.STARTER_RIG });
    let n = 0;
    while (!st.over && n++ < 4000) {
      const p = st.discardDue != null ? st.discardDue : st.active;
      const a = AI.next(st, p, { tier: p === 1 ? 'hard' : 'medium' });
      const r2 = E.dispatch(st, a);
      if (r2.error) { const pass = { type: 'endTurn', player: st.active }; record(log, pass); st = E.dispatch(st, pass).state; continue; }
      record(log, a); st = r2.state;
    }
    assert.deepEqual(log.rig, E.STARTER_RIG);
    const again = replay(JSON.parse(JSON.stringify(log)));
    assert(again.ok, again.error);
    assert.deepEqual(again.state.trapCards, st.trapCards);
    const checked = replayWithAI(JSON.parse(JSON.stringify(log)), AI);
    assert(checked.ok, checked.error);
    const { rig: _r, ...noRig } = log;
    const legacy = replay(noRig);
    assert(!legacy.ok || JSON.stringify(legacy.state.trapCards) !== JSON.stringify(st.trapCards), 'a rig game replayed the same without its rig');
  }
  console.log('gear set ok — twenty, the rig rules, the twelve new effects, a rig game replays');

  const roster = JSON.parse(readFileSync(new URL('data/daglings.json', root), 'utf8'));
  const { registerRoster } = await import('../js/battle-pool.js');
  const pool = registerRoster(roster);

  // ---- 3. hidden information, traps included -------------------------------
  {
    /** Every hidden card AND every hidden trap, rewritten. */
    const tamper = (s0, viewer) => {
      const t = structuredClone(s0);
      const keys = Object.keys(E.SPECIES);
      let n = 0, nt = 0;
      for (const id in t.cards) {
        const c = t.cards[id];
        if (!isHidden(c, viewer)) continue;
        const sp = keys[n % keys.length], S = E.SPECIES[sp];
        Object.assign(c, { species: sp, name: 'Tampered' + n, origin: S.type, type: S.type,
          level: 1 + ((n * 5) % 16), finish: n % 2 ? 'red' : 'plain', ability: S.ability ? { ...S.ability } : null });
        c.atk = 2 * c.level; c.def = 0;
        n++;
      }
      for (const id in t.trapCards) {
        const tc = t.trapCards[id];
        if (!isTrapHidden(tc, viewer)) continue;
        // Over all twenty gear, so a rig game's hidden gear can become anything.
        const ALL = Object.keys(E.TRAPS);
        tc.trap = ALL[(ALL.indexOf(tc.trap) + 3 + nt) % ALL.length];
        nt++;
      }
      return { state: t, changed: n, trapsChanged: nt };
    };

    /* SEVERAL probe positions, not one: a trap only changes a decision where an
       action would spring it, so the more positions, the likelier a leak shows.
       Each has the rival holding at least one SET trap and a Dagling to attack,
       in a live main phase. */
    const wanted = (st, p) =>
      !st.over && st.discardDue == null && st.phase === 'main' &&
      st.players[1 - p].trapSlots.some(Boolean) && st.players[1 - p].board.length > 0;
    const probes = [];
    /* More seeds than positions needed: which games reach a set-trap position
       depends on the decks the roster deals, and the 2026-09 intake (122
       species) moved them. The bar — 8 positions — is the check; the seeds are
       just where to look. */
    /* Half the seeds deal the beta's STARTER RIG instead of the experiment's
       eight: a rig's composition is public and the AI's risk reads it, so the
       tamper must leave the AI unmoved there too. */
    let rigProbes = 0;
    for (const [si, seed] of [20260927, 8, 101, 4321, 77777, 3, 14, 5, 9, 21, 99, 2024, 31337, 42, 7, 1000].entries()) {
      const withRig = si % 2 === 1;
      let g = E.newGame({ seed, names: ['You', 'Rival'], decks: [pool.deckFor(seed ^ 1), pool.deckFor(seed ^ 2)], ...(withRig ? { rig: E.STARTER_RIG } : { traps: true }) });
      let found = 0;
      for (let i = 0; i < 500 && !g.over && found < 2 && probes.length < 10; i++) {
        const p = g.discardDue != null ? g.discardDue : g.active;
        if (i % 5 === 0 && wanted(g, g.active)) { probes.push({ s: g, viewer: g.active }); found++; if (withRig) rigProbes++; }
        const r2 = E.dispatch(g, AI.next(g, p, { tier: 'medium' }));
        if (r2.error) break;
        g = r2.state;
      }
    }
    assert(probes.length >= 8, `only ${probes.length} probe positions with a set rival trap`);
    assert(rigProbes >= 3, `only ${rigProbes} probe positions from a starter-rig game`);

    let traps = 0, moves = 0;
    for (const { s: st, viewer } of probes) {
      const { state: tampered, changed, trapsChanged } = tamper(st, viewer);
      assert.equal(changed, hiddenIds(st, viewer).length);
      assert.equal(trapsChanged, hiddenTrapIds(st, viewer).length, 'tamper must rewrite every hidden trap');
      assert(trapsChanged > 0);
      for (const id in st.trapCards) {
        if (!isTrapHidden(st.trapCards[id], viewer)) assert.deepEqual(tampered.trapCards[id], st.trapCards[id], `tamper touched a visible trap: ${id}`);
      }
      traps += trapsChanged;
      for (const tier of AI.TIERS.map((t) => t.id)) {
        const before = AI.next(st, viewer, { tier });
        const after = AI.next(tampered, viewer, { tier });
        if (before.type !== 'draw') moves++;
        assert.deepEqual(after, before,
          `${tier} changed its move when hidden cards and traps were altered:\n  before ${JSON.stringify(before)}\n  after  ${JSON.stringify(after)}`);
      }
      // The COUNT is read: an attack into set traps is priced above zero — the
      // searching tiers know the traps are there, just not what they are.
      const view = redact(st, viewer);
      const target = view.players[1 - viewer].board[0];
      assert(trapRisk(view, viewer, { type: 'attack', player: viewer, attackers: ['z'], target }) > 0,
        'an attack into set traps must carry a risk');
      assert.equal(trapRisk(tampered, viewer, { type: 'attack', player: viewer, attackers: ['z'], target }),
        trapRisk(st, viewer, { type: 'attack', player: viewer, attackers: ['z'], target }), 'trap risk read a hidden trap');
    }
    assert(moves > probes.length, 'the probes only ever drew — no decision was exercised');
    console.log(`ai hidden-information with traps ok — ${probes.length} positions (${rigProbes} with the starter rig), ${traps} hidden traps rewritten, all 4 tiers unmoved`);
  }

  // ---- 4. a duel with traps replays ----------------------------------------
  {
    const playAndLog = (seed, tier) => {
      const decks = [pool.deckFor(seed ^ 0x51ed270b), pool.deckFor(seed ^ 0x9e3779b9)];
      const names = ['A', 'B'];
      const log = newLog({ seed, decks, names, aiPlayer: 1, tier, traps: true });
      let st = E.newGame({ seed, names, decks, traps: true });
      let guard = 0;
      while (!st.over && guard++ < 4000) {
        const p = st.discardDue != null ? st.discardDue : st.active;
        const a = AI.next(st, p, { tier: p === 1 ? tier : 'medium' });
        const r2 = E.dispatch(st, a);
        if (r2.error) { const pass = { type: 'endTurn', player: st.active }; record(log, pass); st = E.dispatch(st, pass).state; continue; }
        record(log, a);
        st = r2.state;
      }
      return { log, end: st };
    };
    /* The seed only decides WHICH duels are logged; the bars below are the check.
       It was 4242 until the 2026-09 intake (122 species) changed the dealt decks
       and that game stopped setting enough traps to prove anything; 1 sets 24
       and springs 15 across the four. If a roster
       or rules change moves it again, pick another (TRAP_LOG_SEED=n) — do not
       lower the bars. */
    const TRAP_LOG_SEED = Number(process.env.TRAP_LOG_SEED) || 1;
    let checkedAll = 0, setAll = 0, sprung = 0;
    for (const tier of AI.TIERS.map((t) => t.id)) {
      const { log, end } = playAndLog(TRAP_LOG_SEED, tier);
      assert.equal(log.traps, true, 'the record must say it was dealt with traps');
      setAll += log.actions.filter((a) => a.type === 'setTrap').length;
      sprung += end.players.reduce((n, pl) => n + pl.trapSpent.length, 0);
      const again = replay(log);
      assert(again.ok, `${tier} (traps): would not replay — ${again.error} at ${again.at}`);
      assert.equal(again.state.turn, end.turn);
      assert.equal(again.state.winner, end.winner);
      assert.deepEqual(again.state.trapCards, end.trapCards, `${tier} (traps): replay sprang different traps`);
      const checked = replayWithAI(JSON.parse(JSON.stringify(log)), AI);
      assert(checked.ok, `${tier} (traps): ${checked.error}`);
      assert(checked.checked > 15);
      checkedAll += checked.checked;
      // The flag is an INPUT: the same actions without it are not this game.
      const { traps: _t, ...stripped } = log;
      const without = replay(stripped);
      assert(!without.ok, `${tier}: a trap game's actions replayed without its traps flag`);
    }
    assert(setAll > 8, `only ${setAll} traps were set across four logged duels`);
    assert(sprung > 4, `only ${sprung} traps sprang across four logged duels`);
    console.log(`ai replay with traps ok — 4 tiers, ${checkedAll} AI decisions re-asked, ${setAll} traps set, ${sprung} sprung`);
  }
}

/* ---------------------------------------------------------------------------
   THE DEAL SEED IS 256 BITS, AND THE AI NEVER HOLDS IT.

   A 32-bit seed could be recovered offline from one's own opening hand
   (DESIGN_ONCHAIN_CARDS §9e), and it, or the generator state, re-runs the deal
   and reveals every hidden card. So: a fresh deal seed is 64 hex characters on
   a 128-bit generator; a number seed still deals exactly as before; the AI's
   view carries no seed and a fixed public generator state; and rewriting the
   real seed and stream does not move any tier's decision.
   --------------------------------------------------------------------------- */
{
  const AI = await import('../js/battle-ai.js');
  const { redact } = await import('../js/ai-view.js');
  const roster = JSON.parse(readFileSync(new URL('data/daglings.json', root), 'utf8'));
  const { registerRoster } = await import('../js/battle-pool.js');
  const pool = registerRoster(roster);
  const decks = [pool.deckFor(11), pool.deckFor(12)];
  const hands = (g) => g.players.map((pl) => pl.hand.map((id) => g.cards[id].species));

  const seed = E.newSeed();
  assert(E.isSeed256(seed), 'newSeed gives 64 lowercase hex characters');
  assert.notEqual(seed, E.newSeed(), 'two fresh seeds differ');
  const a = E.newGame({ seed, decks }), b = E.newGame({ seed, decks });
  assert.deepEqual(hands(a), hands(b), 'the same 256-bit seed deals the same game');
  assert(Array.isArray(a.rng) && a.rng.length === 4, 'a 256-bit seed runs the 128-bit generator');
  const other = E.newGame({ seed: seed.slice(0, 63) + (seed[63] === '0' ? '1' : '0'), decks });
  assert.notDeepEqual(hands(other), hands(a), 'one bit of seed changes the deal');
  assert.equal(typeof E.newGame({ seed: 12345, decks }).rng, 'number', 'a number seed keeps the old generator');
  assert.throws(() => E.newGame({ seed: 'abc', decks }), /deal seed/);

  // The view: no seed, and a generator state that is not the real one.
  const view = redact(a, 1);
  assert(!('seed' in view), "the AI's view holds no seed");
  assert.notDeepEqual(view.rng, a.rng, "the AI's view holds no real generator state");
  assert.deepEqual(redact(other, 1).rng, view.rng, 'and the stand-in is the same for every game');

  /* EVERY decision of a game, not one position: Easy misplays three times in
     ten, so one position can pass with Easy reading the seed and simply not
     misplaying there (it did, on the first draft of this check). At each ply
     the real seed and stream are rewritten and every tier must answer the same. */
  let g = a, compared = 0;
  for (let i = 0; i < 60 && !g.over; i++) {
    const who = g.discardDue != null ? g.discardDue : g.active;
    const forged = structuredClone(g);
    forged.seed = E.newSeed();
    forged.rng = [1 + i, 2, 3, 4];
    for (const tier of AI.TIERS.map((t) => t.id)) {
      assert.deepEqual(AI.next(forged, who, { tier }), AI.next(g, who, { tier }), `${tier} moved when the seed changed (ply ${i})`);
      compared++;
    }
    g = E.dispatch(g, AI.next(g, who, { tier: 'easy' })).state;
  }
  assert(compared >= 120, `only ${compared} decisions compared`);
  console.log('deal seed ok — 256 bits, 128-bit generator, never in the AI\'s view, every tier unmoved by it');
}
