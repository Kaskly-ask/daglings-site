/**
 * DAGLINGS — battle engine. Pure rules, no DOM, no globals.
 *
 * dispatch(state, action) -> { state, events, hits, error }. Never mutates its
 * input. All randomness comes from the seeded RNG stored in state.rng, so a
 * game is fully reproducible from (seed, decks, action list) — which is what
 * lets this move to the server, and later to vProgs, unchanged.
 *
 * Nothing in here may reach for `document`, `window` or `fetch`. The UI reads
 * state and calls dispatch; it never edits state itself.
 *
 * Rules source: docs/DAGLINGS_RULES.md. Anything the rules leave OPEN is a
 * flagged entry in CONFIG below, never a number buried in a function.
 *
 * CARD ROLLS ARE NOT DEFINED HERE. js/roll.js owns them; this file imports
 * them for its fallback decks. See the note above rollCard.
 */

import { rollFor, rollFinish } from "./roll.js";
import { BEATS } from "./types.js";

/* ---- Tunables. Anything marked UNDECIDED/OPEN is a placeholder call. ---- */
export const CONFIG = {
  startLife: 50,
  startHand: 5,
  maxHand: 7,              // over 7 after a draw → must discard down to 7 before anything else
  evolveCost: (l) => Math.ceil(l / 2), // sacrifice the previous form → half price (rounded up; OPEN)
  blocksPerTurn: 2,
  /* THE BLOCK ECONOMY'S EXPERIMENT FLAGS (RULES "Open decisions"). Every one
     defaults to today's rule, and none is read from here during a game: a
     game reads them from its OWN state (`s.rules`, set by newGame's `rules`
     argument), because a rule that changes play has to travel with the match
     log or a replay would play a different game. See RULE_KEYS below.
       blockRamp      null | number[] — income on a player's 1st, 2nd, … OWN
                      turn; the last entry holds. [2,2,3,3,4] is candidate b.
                      Overrides blocksPerTurn when set.
       evolveDivisor  evolution pays ceil(level / d). 2 is today's "half,
                      rounded up"; 3 is candidate c, the steeper discount. */
  blockRamp: null,
  evolveDivisor: 2,
  maxBoard: 4,             // 4 monster slots (plus 4 trap slots — see the TRAPS block below)
  typeBonus: 0.33,         // ±33% of attacker's attack
  rounding: 'halfUp',      // OPEN — but 0.33×n never lands on .5 for n ≤ 49, so moot in practice
  firstPlayerDraws: true,  // UNDECIDED
  deckOut: 'skip',         // UNDECIDED: 'skip' (no draw) | 'lose'
  faceDownTriggersOnPlay: false, // set cards don't fire on-play abilities
  freezeStopsCurrentAttack: false, // a Freeze fired on reveal hits the attacker's NEXT attack; the one in progress still resolves
  maxTurns: 300,           // safety valve: game is a draw after this
  /* TRAP CARDS — AN EXPERIMENT, OFF BY DEFAULT. With `traps` false nothing below
     is read, newGame builds no trap state and dispatch refuses `setTrap` exactly
     as it refused it before traps existed, so a game is byte-for-byte the game
     it always was. A game is dealt with traps by `newGame({ traps: true })`, and
     the choice is then carried IN THE STATE (`s.trapCards`), never re-read from
     here — so flipping this flag can never change a game already in progress,
     and a match log replays with whatever its game was dealt with.
     Design note: docs/private/ops/DESIGN_TRAPS.md. */
  traps: false,
  trapCost: 1,             // blocks to set one trap, paid when it is set (never when it fires)
  maxTraps: 4,             // the 4 trap slots RULES §7 already draws on the table
  trapsPerTurn: 1,         // one trap set per turn — the bank is 2 a turn and a Dagling needs it more
  trapHand: 2,             // traps held ready, refilled from the trap pile on each draw
  /* NO `rates` AND NO `levelDecay` HERE ANY MORE. Both were second copies of
     numbers that belong to js/roll.js (PULL_RATES, EXTREME_RATE, LEVEL_BIAS,
     SPLIT_SAMPLES) and both had drifted away from it. Tune card rolls there;
     this CONFIG is for rules the BATTLE leaves open, not for the booster. */
};

/* The wheel lives in js/types.js so the printed card reads the same one. */
export { BEATS };

/**
 * The species pool the engine plays with.
 *
 * These ten are the ENGINE'S OWN fallback pool — placeholder names chosen so
 * every type has a low and a high species and every ability primitive gets
 * exercised. The tests and the simulator run against exactly this pool, which
 * is why it stays here rather than being read from data/daglings.json: a rules
 * test must not change its meaning because an artist added a creature.
 *
 * The site registers the real roster over the top of it at boot — see
 * js/battle-pool.js. Registration is additive; it never edits these entries.
 */
export const SPECIES = {
  cindercub:   { name: 'Cindercub',   type: 'Heat',    band: [1, 5],   copies: 7,
                 ability: { trigger: 'play', prim: 'burn', n: 1, cost: 1 } },
  thermaw:     { name: 'Thermaw',     type: 'Heat',    band: [10, 16], copies: 2, placeholder: true, evolvesFrom: 'cindercub',
                 ability: { trigger: 'play', prim: 'burn', n: 4, cost: 2 } },
  sprigbyte:   { name: 'Sprigbyte',   type: 'Root',    band: [1, 4],   copies: 7, placeholder: true, ability: null },
  wispire:     { name: 'Wispire',     type: 'Root',    band: [3, 8],   copies: 5, evolvesFrom: 'sprigbyte',
                 ability: { trigger: 'play', prim: 'blocks', mode: 'drain', n: 2, cost: 1 } },
  bedrocker:   { name: 'Bedrocker',   type: 'Ground',  band: [1, 4],   copies: 7, placeholder: true,
                 ability: { trigger: 'reveal', prim: 'shift', stat: 'def', n: 2, dur: 'perm', target: 'self', cost: 1 } },
  gattlurk:    { name: 'Gattlurk',    type: 'Ground',  band: [6, 11],  copies: 4, evolvesFrom: 'bedrocker',
                 ability: { trigger: 'static', prim: 'guard' } },
  sparkit:     { name: 'Sparkit',     type: 'Surge',   band: [1, 4],   copies: 7, placeholder: true, ability: null },
  voltrahound: { name: 'Voltrahound', type: 'Surge',   band: [9, 14],  copies: 2, evolvesFrom: 'sparkit',
                 ability: { trigger: 'play', prim: 'flip', target: 'enemy', cost: 2 } },
  /* NOTE: `carapip` is also a real roster id, so registerSpecies() replaces
     this entry with the real Carapip when the site boots — which is exactly
     what registration is for, and harmless, because the site's pool has its
     own Coolant traps (barrelice, clatter). The tests never call
     registerRoster before they use this one, so in scripts/ this stays the
     trap below. Keep it that way: moving the roster-seam test earlier in the
     file would quietly take the ability away from every case above it. */
  carapip:     { name: 'Carapip',     type: 'Coolant', band: [1, 5],   copies: 7,
                 ability: { trigger: 'reveal', prim: 'freeze', target: 'attacker', cost: 1 } },
  glacivore:   { name: 'Glacivore',   type: 'Coolant', band: [10, 16], copies: 2, placeholder: true, evolvesFrom: 'carapip',
                 ability: { trigger: 'play', prim: 'freeze', target: 'enemy', cost: 2 } },
};

/**
 * Add a species to the pool the engine can build cards from.
 *
 * The engine looks a card's name, type, band, ability and evolution line up by
 * key in SPECIES, so a deck spec can only name a species the engine knows.
 * This is the seam the real roster comes in through; it adds data, never rules.
 *
 * @param {string} key   the species id (matches data/daglings.json's `id`)
 * @param {object} def   { name, type, band: [lo, hi], copies?, ability?, evolvesFrom? }
 */
export function registerSpecies(key, def) {
  SPECIES[key] = def;
  return def;
}

/* ---------------- RNG ----------------
   TWO GENERATORS, chosen by the seed's shape, never by a flag.

   A DEAL SEED is 256 bits: 64 lowercase hex characters, from newSeed() (the
   platform's CSPRNG). It drives xoshiro128**, whose state is 128 bits, folded
   from the seed's eight 32-bit words. The old deal seed was 32 bits with 32 bits
   of state: anyone who had seen their opening hand could search all 2^32 deals
   offline and read the rival's hand and both draw orders (docs/private/ops/
   DESIGN_ONCHAIN_CARDS.md §9e). 2^128 is not searchable.

   A NUMBER seed keeps mulberry32 exactly as it was, so every recorded game,
   test fixture and fallback-deck build replays bit for bit. Only fresh deals
   use the 256-bit path — js/battle-page.js asks newSeed() for every game.

   state.rng is a number (mulberry32) or a four-word array (xoshiro128**); the
   AI never sees either (js/ai-view.js replaces both). */
function step(a) {
  a = (a + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [a, ((t ^ (t >>> 14)) >>> 0) / 4294967296];
}
const rotl = (x, k) => ((x << k) | (x >>> (32 - k))) >>> 0;
/** xoshiro128**: one draw from a four-word state, in place. */
function stepX(st) {
  const r = Math.imul(rotl(Math.imul(st[1], 5) >>> 0, 7), 9) >>> 0;
  const t = (st[1] << 9) >>> 0;
  st[2] = (st[2] ^ st[0]) >>> 0;
  st[3] = (st[3] ^ st[1]) >>> 0;
  st[1] = (st[1] ^ st[2]) >>> 0;
  st[0] = (st[0] ^ st[3]) >>> 0;
  st[2] = (st[2] ^ t) >>> 0;
  st[3] = rotl(st[3], 11);
  return r / 4294967296;
}
const SEED256 = /^[0-9a-f]{64}$/;
/** Is this a 256-bit deal seed (64 lowercase hex characters)? */
export const isSeed256 = (seed) => typeof seed === "string" && SEED256.test(seed);
/** A fresh 256-bit deal seed from the platform's CSPRNG. */
export function newSeed() {
  const b = new Uint8Array(32);
  globalThis.crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}
/** The 128-bit generator state a 256-bit seed folds to (never all zero). */
function stateOf(seed) {
  const w = [];
  for (let i = 0; i < 8; i++) w.push(parseInt(seed.slice(i * 8, i * 8 + 8), 16) >>> 0);
  const st = [0, 1, 2, 3].map((i) => (w[i] ^ rotl(w[i + 4], 13)) >>> 0);
  if (!(st[0] | st[1] | st[2] | st[3])) st[0] = 0x9e3779b9;
  for (let i = 0; i < 8; i++) stepX(st); // warm up past the seed's own words
  return st;
}
/**
 * A 32-bit number drawn from a deal seed, for the things that still take one —
 * the fallback deck's per-card rolls (buildDeck, battle-pool's deckFor). A
 * number seed gives `(seed ^ salt) >>> 0`, exactly the old derivation; a 256-bit
 * seed gives one word of its own generator, salted. It shapes a GENERATED
 * deck's rolls only: the deal itself — shuffles, draws, every random effect —
 * runs on the full 128-bit state.
 */
export function subSeed(seed, salt) {
  if (!isSeed256(seed)) return ((seed >>> 0) ^ (salt >>> 0)) >>> 0;
  const st = stateOf(seed);
  st[0] = (st[0] ^ (salt >>> 0)) >>> 0;
  for (let i = 0; i < 4; i++) stepX(st);
  return Math.floor(stepX(st) * 4294967296) >>> 0;
}
function rand(s) {
  if (Array.isArray(s.rng)) return stepX(s.rng);
  const [a, r] = step(s.rng); s.rng = a; return r;
}
export function makeRng(seed) { let a = seed >>> 0; return () => { const [n, r] = step(a); a = n; return r; }; }

/* ---------------- Card rolls (booster rules, RULES §3b) ----------------
   THE ROLL LIVES IN js/roll.js AND ONLY THERE. This file used to carry its own
   `rollLevel`/`rollCard` with its own constants, and the two drifted badly:

     extreme rate   engine 1/30     vs  roll.js 1/200   (6.7x more often)
     level weight   geometric 0.7   vs  power bias 2.4
     split shape    mean of 2       vs  mean of 3
     finish         two rng draws   vs  one
     gold gate      level >= 10, NO UPPER BOUND -- so a level-16 extreme red
                    was labelled GOLD, which RULES §3c says is PURPLE

   The last one is why this matters beyond tidiness: a fallback deck could deal
   a card the rules say cannot exist. Both are now the same code, and
   scripts/battle-rules.test.mjs asserts it card-for-card.

   This module stays pure and node-importable; roll.js is too, so the import
   costs the tests and the sim nothing. */

/**
 * One card for the engine's own deck.
 *
 * The species shapes differ — the engine stores `band: [lo, hi]` while roll.js
 * takes `{min, max}` — so the adapter is here rather than either side bending.
 *
 * The seed derivation mirrors `openPack` exactly: one draw from the shared
 * stream becomes a per-card seed, so a deck stays reproducible from
 * `buildDeck(seed)` while each card's level and split come from `rollFor`'s own
 * sub-stream. The finish then draws from the shared stream, as it does in a
 * pack. Same call shape, same constants, same cards.
 */
export function rollCard(rng, key) {
  const [min, max] = SPECIES[key].band;
  const roll = rollFor({ id: key, band: { min, max } }, `${key}-${rng()}`);
  return { species: key, level: roll.level, atk: roll.atk, def: roll.def, finish: rollFinish(rng, roll) };
}

/**
 * The engine's own test deck: every species in `keys`, `copies` times each.
 * Defaults to the whole pool, which is how the tests and the sim get a deck
 * without knowing anything about the site.
 *
 * The old `rates` parameter is GONE, not defaulted — the rates live in
 * roll.js's PULL_RATES now and nothing could override them from here, so
 * keeping the argument would have been a lie that still type-checked. No
 * caller ever passed one.
 */
export function buildDeck(seed, keys = Object.keys(SPECIES)) {
  const rng = makeRng(seed); const out = [];
  for (const key of keys) for (let i = 0; i < (SPECIES[key].copies ?? 0); i++) out.push(rollCard(rng, key));
  return out;
}

/* ---------------- State helpers ---------------- */
const boardDefaults = () => ({ mode: null, faceDown: false, summonedTurn: null, rush: false,
  attackedTurn: null, modeChangedTurn: null, frozenUntil: null, shifts: [] });

function makeCard(s, spec, owner) {
  const sp = SPECIES[spec.species];
  /* PURPLE IS A RED. RULES §3b/§3c: gold and purple are not finishes of their
     own, they are what a red is CALLED once the individual under it clears a
     level and split gate — so every one of the three prints the opposite type
     (§4). This list had red and gold only, which was harmless while the engine
     could not produce a purple and became a rules bug the moment it could. */
  const red = spec.finish === 'red' || spec.finish === 'gold' || spec.finish === 'purple';
  const c = { id: 'c' + (s.nextId++), owner, species: spec.species, name: sp.name,
    origin: sp.type, type: red ? BEATS[sp.type] : sp.type,
    level: spec.level, atk: spec.atk, def: spec.def, finish: spec.finish || 'plain',
    ability: sp.ability ? { ...sp.ability } : null, zone: 'deck', ...boardDefaults() };
  s.cards[c.id] = c;
  return c;
}

function moveCard(s, id, zone) {
  const c = s.cards[id]; const pl = s.players[c.owner];
  const from = pl[c.zone]; const i = from.indexOf(id); if (i >= 0) from.splice(i, 1);
  pl[zone].push(id); c.zone = zone;
  if (zone !== 'board') Object.assign(c, boardDefaults());
}

const log = (s, p, text) => s.log.push({ turn: s.turn, p, text });
const event = (s, p, text) => { s.events.push(text); log(s, p, text); };
const hit = (s, h) => s.hits.push(h); // { id | player, n, killed } — for the UI's hitsplats
const pname = (s, p) => s.players[p].name;
// Log grammar: a player literally named "You" gets second-person verbs.
const isYou = (s, p) => s.players[p].name === 'You';
const obj = (s, p) => (isYou(s, p) ? 'you' : pname(s, p));
const poss = (s, p, cap) => (isYou(s, p) ? (cap ? 'Your' : 'your') : `${pname(s, p)}'s`);
const vb = (s, p, he, you) => (isYou(s, p) ? you : he);

export const effAtk = (c) => Math.max(0, c.atk + c.shifts.filter((x) => x.stat === 'atk').reduce((a, x) => a + x.n, 0));
export const effDef = (c) => Math.max(0, c.def + c.shifts.filter((x) => x.stat === 'def').reduce((a, x) => a + x.n, 0));
export const hasGuard = (c) => !!(c.ability && c.ability.prim === 'guard' && !c.noGuard);
export const isFrozen = (s, c) => c.frozenUntil != null && s.turn <= c.frozenUntil;

/* ---------------- The economy, per game ----------------
   The rules a game was started with live in `s.rules` — and ONLY when they
   differ from CONFIG. A default game carries no `rules` key at all, so its
   state (and everything hashed, logged or cloned from it) is byte-for-byte
   what it was before these flags existed. */
export const RULE_KEYS = ['blocksPerTurn', 'blockRamp', 'evolveDivisor'];
const rule = (s, k) => (s && s.rules && s.rules[k] !== undefined ? s.rules[k] : CONFIG[k]);

/** A player's own-turn count at game turn `turn`: 1 on their first turn, 2 on their second… */
export const ownTurn = (turn) => Math.floor((turn + 1) / 2);

/**
 * Blocks of income on a player's `n`th own turn (1-based).
 * Both seats get the same schedule — the ramp is by OWN turn, not game turn,
 * so the second player is not a step behind on it.
 */
export function incomeAt(s, n) {
  const ramp = rule(s, 'blockRamp');
  if (Array.isArray(ramp) && ramp.length) return ramp[Math.min(Math.max(1, n), ramp.length) - 1];
  return rule(s, 'blocksPerTurn');
}
/** What the active player banks with this turn's draw. */
export const incomeNow = (s) => incomeAt(s, ownTurn(s.turn));

/** What an evolution costs in this game: ceil(level / evolveDivisor). */
export function evolveCost(s, level) {
  /* The default path calls CONFIG.evolveCost itself rather than re-deriving
     it, so a game with no rules is decided by exactly the code it always was. */
  if (!(s && s.rules && s.rules.evolveDivisor !== undefined)) return CONFIG.evolveCost(level);
  return Math.ceil(level / s.rules.evolveDivisor);
}

function roundHalf(x) {
  const f = Math.floor(x), frac = x - f;
  if (Math.abs(frac - 0.5) > 1e-9) return Math.round(x);
  if (CONFIG.rounding === 'halfDown') return f;
  if (CONFIG.rounding === 'halfEven') return f % 2 === 0 ? f : f + 1;
  return f + 1;
}
export function typeMult(att, def) { if (BEATS[att] === def) return 1; if (BEATS[def] === att) return -1; return 0; }
export function modAtk(c, targetType) {
  const base = effAtk(c); const m = targetType ? typeMult(c.type, targetType) : 0;
  const bonus = m ? m * roundHalf(base * CONFIG.typeBonus) : 0;
  return { base, bonus, val: Math.max(0, base + bonus) };
}

function damage(s, p, n) {
  if (n <= 0) return;
  s.players[p].life -= n;
  if (s.players[p].life <= 0 && s.winner == null) { s.players[p].life = 0; s.winner = 1 - p; }
}
function kill(s, id) {
  const c = s.cards[id];
  if (c.zone === 'board') moveCard(s, id, 'grave');
}
function draw(s, p) {
  const pl = s.players[p];
  if (!pl.deck.length) {
    if (CONFIG.deckOut === 'lose' && s.winner == null) { s.winner = 1 - p; event(s, p, `${pname(s, p)} ${vb(s, p, 'loses', 'lose')} — no cards left to draw.`); }
    else log(s, p, `${poss(s, p, true)} deck is empty — no draw.`);
    return;
  }
  moveCard(s, pl.deck[pl.deck.length - 1], 'hand');
  if (pl.hand.length > CONFIG.maxHand) {
    s.discardDue = p;
    log(s, p, `${pname(s, p)} ${vb(s, p, 'has', 'have')} ${pl.hand.length} cards — must discard down to ${CONFIG.maxHand}.`);
  }
}
function shuffle(s, arr) {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
}

/* ---------------- Abilities (RULES §9) ---------------- */
const PRIM_LABEL = { burn: 'Burn', draw: 'Draw', discard: 'Discard', blocks: 'Blocks', reveal: 'Reveal', flip: 'Flip',
  freeze: 'Freeze', shift: 'Shift', destroy: 'Destroy', bounce: 'Bounce', guard: 'Guard' };

export function abilityShort(ab) {
  if (!ab) return '';
  switch (ab.prim) {
    case 'guard': return 'Guard';
    case 'blocks': return `${ab.mode[0].toUpperCase() + ab.mode.slice(1)} ${ab.n}`;
    case 'shift': return `${ab.n > 0 ? '+' : '−'}${Math.abs(ab.n)} ${ab.stat.toUpperCase()}`;
    case 'burn': case 'draw': case 'discard': return `${PRIM_LABEL[ab.prim]} ${ab.n}`;
    default: return PRIM_LABEL[ab.prim];
  }
}
export function abilityText(ab) {
  if (!ab) return 'No ability.';
  if (ab.prim === 'guard') return "Guard — can't be double-teamed.";
  const when = ab.trigger === 'play' ? 'On play' : 'On reveal';
  const tgt = { enemy: 'an opposing Dagling', own: 'one of your Daglings', any: 'any Dagling', self: 'itself', attacker: 'the attacker' }[ab.target] || '';
  let what;
  switch (ab.prim) {
    case 'burn': what = `deal ${ab.n} damage to the opponent`; break;
    case 'draw': what = `draw ${ab.n}`; break;
    case 'discard': what = `opponent discards ${ab.n} at random`; break;
    case 'blocks': what = ab.mode === 'gain' ? `gain ${ab.n} blocks` : ab.mode === 'drain' ? `opponent loses ${ab.n} banked blocks` : `steal up to ${ab.n} banked blocks`; break;
    case 'reveal': what = `reveal ${tgt}`; break;
    case 'flip': what = `switch the mode of ${tgt}`; break;
    case 'freeze': what = `freeze ${tgt} (skips its next attack, can't change mode)`; break;
    case 'shift': what = `${ab.n > 0 ? '+' : '−'}${Math.abs(ab.n)} ${ab.stat.toUpperCase()} to ${tgt}${ab.dur === 'turn' ? ' this turn' : ''}`; break;
    case 'destroy': what = `destroy ${tgt}`; break;
    case 'bounce': what = `return ${tgt} to its owner's hand`; break;
  }
  return `${when}, pay ${ab.cost}: ${what}.`;
}
export const needsTarget = (ab) => !!ab && ['enemy', 'own', 'any'].includes(ab.target);

export function playTargets(s, p, ab) {
  if (!needsTarget(ab)) return [];
  const mine = s.players[p].board, theirs = s.players[1 - p].board;
  let ids = ab.target === 'enemy' ? theirs : ab.target === 'own' ? mine : [...mine, ...theirs];
  if (ab.prim === 'reveal') ids = ids.filter((id) => s.cards[id].faceDown);
  return ids.slice();
}

function applyEffect(s, src, ab, targetId, ctx = {}) {
  const me = src.owner, opp = 1 - me, P = s.players;
  let t = null;
  if (ab.target === 'self') t = src;
  else if (ab.target === 'attacker') t = ctx.attackers && ctx.attackers[0] ? s.cards[ctx.attackers[0]] : null;
  else if (targetId) t = s.cards[targetId];
  if (needsTarget(ab) || ab.target === 'self' || ab.target === 'attacker') {
    if (!t || t.zone !== 'board') { log(s, me, `${src.name}'s ${PRIM_LABEL[ab.prim]} had no target.`); return; }
  }
  switch (ab.prim) {
    case 'burn': damage(s, opp, ab.n); hit(s, { player: opp, n: ab.n }); event(s, me, `${src.name} burns ${obj(s, opp)} for ${ab.n}.`); break;
    case 'draw': for (let i = 0; i < ab.n; i++) draw(s, me); log(s, me, `${src.name}: ${pname(s, me)} ${vb(s, me, 'draws', 'draw')} ${ab.n}.`); break;
    case 'discard': for (let i = 0; i < ab.n && P[opp].hand.length; i++) {
      const id = P[opp].hand[Math.floor(rand(s) * P[opp].hand.length)]; moveCard(s, id, 'grave');
    } event(s, me, `${src.name}: ${pname(s, opp)} ${vb(s, opp, 'discards', 'discard')} ${ab.n}.`); break;
    case 'blocks': {
      if (ab.mode === 'gain') { P[me].bank += ab.n; log(s, me, `${src.name}: +${ab.n} blocks.`); }
      else if (ab.mode === 'drain') { const k = Math.min(ab.n, P[opp].bank); P[opp].bank -= k; event(s, me, `${src.name} drains ${k} of ${poss(s, opp)} blocks.`); }
      else { const k = Math.min(ab.n, P[opp].bank); P[opp].bank -= k; P[me].bank += k; event(s, me, `${src.name} steals ${k} blocks.`); }
      break;
    }
    case 'reveal': t.faceDown = false; event(s, me, `${src.name} reveals ${t.name}.`); break;
    case 'flip':
      if (t.faceDown) { t.faceDown = false; t.mode = 'attack'; }
      else t.mode = t.mode === 'attack' ? 'defense' : 'attack';
      event(s, me, `${src.name} flips ${t.name} into ${t.mode} mode.`); break;
    case 'freeze': {
      // Frozen through the target owner's next turn. If it's frozen mid-attack on its own turn and the
      // current attack is allowed to finish, the freeze lands on its next turn instead.
      const ownTurn = t.owner === s.active;
      t.frozenUntil = ownTurn ? (CONFIG.freezeStopsCurrentAttack || !ctx.attackers ? s.turn : s.turn + 2) : s.turn + 1;
      event(s, me, `${src.name} freezes ${t.name}${ownTurn && !CONFIG.freezeStopsCurrentAttack && ctx.attackers ? ' — it skips its next attack' : ''}.`); break;
    }
    case 'shift': t.shifts.push({ stat: ab.stat, n: ab.n, exp: ab.dur === 'turn' ? s.turn : null });
      event(s, me, `${src.name}: ${t.name} ${abilityShort(ab)}.`); break;
    case 'destroy': kill(s, t.id); event(s, me, `${src.name} destroys ${t.name}.`); break;
    case 'bounce': moveCard(s, t.id, 'hand'); event(s, me, `${src.name} returns ${t.name} to hand.`); break;
  }
}

/* ---------------- Traps (experimental; CONFIG.traps) ----------------
   A trap is not a Dagling. It has no level, no stats and no roll, lives in its
   own zones (trap pile → trap hand → a trap slot → spent) and never enters the
   deck, hand, board or graveyard a Dagling uses — so the 50-card deck rule
   (RULES §7) and every count over those zones are untouched by it.

   THE FOUR TRIGGERS, all on the OPPONENT's action, never the owner's:
     attack  — an attack is declared against one of your Daglings
     direct  — an attack is declared against you (your board is empty)
     play    — a Dagling is played that is not an evolution
     evolve  — a Dagling is played by sacrificing its previous form
   The pairs are disjoint on purpose, so one event is one trigger.

   NO CHAINS, NO INTERRUPTS (RULES §7, §9). A trap is not a decision made at
   trigger time: it fires by itself, and only ONE fires per event — the first
   set trap, in slot order, whose trigger matches. A trap's effect never
   triggers another trap. That keeps the "on reveal, without chains" shape the
   rules already give the ability that was the trap mechanic until now.

   Every effect is a primitive the rules already have (§9) and a small flat
   number (§9's core rule: nothing scales off a stat). Each type's traps use its
   own signature: Heat burns, Root takes blocks, Ground guards, Surge flips,
   Coolant freezes. Numbers are PROVISIONAL, like every ability magnitude. */
/* RIG GEAR — THE SET (docs/private/ops/DESIGN_TRAP_CARDS.md §3): 20 gear, four a
   type, one per trigger per type. The first eight are the experiment's traps,
   unchanged; the other twelve are the set's. `rarity` is the print rate a gear
   would have in a pack, and nothing in a duel reads it. `flavor` is what the
   gear does on a RIG, never in a duel (catalogue voice).

   Where the doc's wording could not be built from the primitives as they are,
   the closest flat reading is used and says so here:
     - "Burn N to a Dagling" (Slag Dam, Flashover): burn is damage to a PLAYER
       (RULES §9), so it burns the player who played it — as Backdraft's "burn 3
       to the attacker" already did.
     - Shale Wall: a direct attack is only legal into an EMPTY board, so there is
       never a Dagling to redirect it to. It braces the hit instead: the attacker
       fights at −3 ATK this turn (a flat Shift, Ground's other primitive).
     - Overload: swaps the attacker's ATK and DEF for the turn, as a pair of
       Shifts — the one effect in the set that reads a stat, as the doc asks. */
export const TRAPS = {
  // Heat — gear that burns
  backdraft:   { name: 'Backdraft',     type: 'Heat',    trigger: 'attack', rarity: 'common',
    text: "When a Dagling of yours is attacked: the attacking player takes 3 damage. The attack still resolves.",
    flavor: 'A vent that opens the wrong way on purpose. The rig gets hot. So does whatever is near it.' },
  cinderwake:  { name: 'Cinder Wake',   type: 'Heat',    trigger: 'direct', rarity: 'common',
    text: 'When you are attacked directly: the attacking player takes 5 damage first.',
    flavor: 'The trail a red block leaves when it is dragged out. Walk through it once.' },
  slagdam:     { name: 'Slag Dam',      type: 'Heat',    trigger: 'play', rarity: 'rare',
    text: 'When your opponent plays a Dagling (not an evolution): they take 2 damage.',
    flavor: 'Cooled slag poured across the mouth of a block. It does not stop anything. It makes arriving expensive.' },
  flashover:   { name: 'Flashover',     type: 'Heat',    trigger: 'evolve', rarity: 'rare',
    text: 'When your opponent evolves a Dagling: they take 4 damage.',
    flavor: 'The spark that jumps when a Dagling changes width. Rigs that are not earthed for it do not stay rigs.' },
  // Root — gear that takes
  taproot:     { name: 'Taproot',       type: 'Root',    trigger: 'play', rarity: 'common',
    text: 'When your opponent plays a Dagling (not an evolution): steal up to 2 of their banked blocks; if they have none, gain 1.',
    flavor: "A root driven into the rig's bank. Whatever is drawn, it drinks first." },
  burrline:    { name: 'Burrline',      type: 'Root',    trigger: 'attack', rarity: 'common',
    text: 'When a Dagling of yours is attacked: steal 1 banked block, and the first attacker loses Guard for good.',
    flavor: 'A line of burrs across the approach. Nothing crosses it with its coat intact.' },
  sapwell:     { name: 'Sapwell',       type: 'Root',    trigger: 'direct', rarity: 'rare',
    text: 'When you are attacked directly: gain 2 blocks.',
    flavor: 'A well sunk under the rig floor. A direct hit is what fills it.' },
  canopylock:  { name: 'Canopy Lock',   type: 'Root',    trigger: 'evolve', rarity: 'rare',
    text: 'When your opponent evolves a Dagling: they lose up to 2 banked blocks.',
    flavor: 'Branches that close over a block as it widens. Growing costs more under a canopy.' },
  // Ground — gear that holds
  bedrockbrace:{ name: 'Bedrock Brace', type: 'Ground',  trigger: 'attack', rarity: 'common',
    text: 'When a Dagling of yours is attacked: it gets +3 to the number it fights with (ATK in attack mode, DEF in defense mode) this turn, and it has Guard for this attack — a second attacker is pushed out and keeps its attack.',
    flavor: 'A brace cut from the floor of the block itself. The one thing in the rig that was there first.' },
  shalewall:   { name: 'Shale Wall',    type: 'Ground',  trigger: 'direct', rarity: 'common',
    text: 'When you are attacked directly: the attacker fights at −3 ATK this turn.',
    flavor: 'A wall that is not where it was. Attacks arrive where the wall decided.' },
  gravelbed:   { name: 'Gravel Bed',    type: 'Ground',  trigger: 'play', rarity: 'rare',
    text: 'When your opponent plays a Dagling (not an evolution): it is turned face-up in defense mode.',
    flavor: 'Loose ground under a new arrival. Nothing stands up straight on gravel.' },
  keystone:    { name: 'Keystone',      type: 'Ground',  trigger: 'evolve', rarity: 'rare',
    text: 'When your opponent evolves a Dagling: every Dagling of yours gets +1 DEF this turn.',
    flavor: 'The one stone that holds the arch. Pull it and everything leans on everything else.' },
  // Surge — gear that flips
  tripwire:    { name: 'Tripwire',      type: 'Surge',   trigger: 'attack', rarity: 'common',
    text: 'When a Dagling of yours is attacked: flip the first attacker into defense mode. It has still spent its attack; if no attacker is left, the attack fizzles and nothing is revealed.',
    flavor: 'A wire across the rig floor, live. Step on it and you are no longer attacking anything.' },
  staticsnap:  { name: 'Static Snap',   type: 'Surge',   trigger: 'play', rarity: 'common',
    text: 'When your opponent plays a Dagling (not an evolution): flip it — a face-down card turns face-up in attack mode, a face-up card switches mode.',
    flavor: 'A crackle at the mouth of the block. Whatever comes out, comes out the other way round.' },
  overload:    { name: 'Overload',      type: 'Surge',   trigger: 'direct', rarity: 'rare',
    text: "When you are attacked directly: the attacker's ATK and DEF swap for this turn, before the hit.",
    flavor: 'Too much current through too small a wire. The numbers swap before the lights come back.' },
  shortcircuit:{ name: 'Short Circuit', type: 'Surge',   trigger: 'evolve', rarity: 'rare',
    text: 'When your opponent evolves a Dagling: the evolved form is turned face-up in defense mode, so it cannot attack this turn.',
    flavor: "The rig's own breaker. It does not care what tripped it." },
  // Coolant — gear that freezes
  rimelock:    { name: 'Rime Lock',     type: 'Coolant', trigger: 'attack', rarity: 'common',
    text: 'When a Dagling of yours is attacked: freeze every attacker. This attack resolves; each skips its next one and cannot change mode.',
    flavor: 'Frost laid across the cable. Everything on it stops where it is.' },
  coldsnap:    { name: 'Cold Snap',     type: 'Coolant', trigger: 'evolve', rarity: 'common',
    text: "When your opponent evolves a Dagling: freeze the evolved form through its owner's next turn.",
    flavor: 'The temperature drop when a block widens. The new form arrives before it has warmed up.' },
  brinetrap:   { name: 'Brine Trap',    type: 'Coolant', trigger: 'play', rarity: 'rare',
    text: "When your opponent plays a Dagling (not an evolution): freeze it through its owner's next turn.",
    flavor: 'A pool of coolant where the block opens. Nothing is awake when it climbs out.' },
  hoarfront:   { name: 'Hoarfront',     type: 'Coolant', trigger: 'direct', rarity: 'rare',
    text: 'When you are attacked directly: the hit lands at half (rounded down), and the attacker is frozen — it skips its next attack.',
    flavor: 'The front that moves through the rig before a wide run. Cold enough to slow a hit.' },
};

/** The experiment's fixed eight — each pile, when a game is dealt with traps and no rig. */
export const TRAP_SET = ['backdraft', 'cinderwake', 'taproot', 'bedrockbrace', 'tripwire', 'staticsnap', 'rimelock', 'coldsnap'];

/* THE RIG PILE (DESIGN_TRAP_CARDS §2). A rig is up to RIG_MAX gear, at most
   RIG_COPIES of any one, kept apart from the 50 — so a deck's Dagling count and
   every count over the Dagling zones are untouched by it. */
export const RIG_MAX = 6;
export const RIG_COPIES = 2;

/* THE BETA'S STARTER RIG, which both sides play while gear is a beta: every
   type, four commons and two rares, every trigger answered at least once. */
export const STARTER_RIG = ['backdraft', 'taproot', 'bedrockbrace', 'tripwire', 'hoarfront', 'canopylock'];

/** What is wrong with a rig, in words; an empty array when it is legal. */
export function rigProblems(rig) {
  if (!Array.isArray(rig)) return ['A rig is a list of gear.'];
  const out = [];
  if (rig.length > RIG_MAX) out.push(`A rig holds at most ${RIG_MAX} gear — this one has ${rig.length}.`);
  const n = {};
  for (const k of rig) {
    if (!TRAPS[k]) { out.push(`"${k}" is not a piece of rig gear.`); continue; }
    n[k] = (n[k] ?? 0) + 1;
  }
  for (const [k, c] of Object.entries(n)) if (c > RIG_COPIES) out.push(`At most ${RIG_COPIES} of ${TRAPS[k].name} — this rig has ${c}.`);
  return out;
}

export const TRIGGER_LABEL = { attack: 'On attack', direct: 'On direct attack', play: 'On play', evolve: 'On evolve' };

/** Are traps part of THIS game? Read from the state, never from CONFIG. */
export const trapsOn = (s) => !!s.trapCards;

function moveTrap(s, id, zone, slot = null) {
  const t = s.trapCards[id], pl = s.players[t.owner];
  if (t.zone === 'set') pl.trapSlots[pl.trapSlots.indexOf(id)] = null;
  else { const from = t.zone === 'trapDeck' ? pl.trapDeck : t.zone === 'trapHand' ? pl.trapHand : pl.trapSpent;
    const i = from.indexOf(id); if (i >= 0) from.splice(i, 1); }
  if (zone === 'set') pl.trapSlots[slot] = id;
  else (zone === 'trapDeck' ? pl.trapDeck : zone === 'trapHand' ? pl.trapHand : pl.trapSpent).push(id);
  t.zone = zone;
  t.setTurn = zone === 'set' ? s.turn : null;
}

function drawTrap(s, p) {
  const pl = s.players[p];
  if (pl.trapHand.length >= CONFIG.trapHand || !pl.trapDeck.length) return;
  moveTrap(s, pl.trapDeck[pl.trapDeck.length - 1], 'trapHand');
}

/**
 * Build both trap piles. Runs AFTER both Dagling decks are dealt, so turning
 * traps on deals the same Daglings, in the same order, as turning them off.
 *
 * IDS ARE HANDED OUT AFTER THE SHUFFLE, so an id says where a trap sat in the
 * pile and nothing about which trap it is — otherwise `tr3` would be Tripwire in
 * every game and an id would be a fingerprint on a face-down card.
 */
function dealTraps(s, rigs = null) {
  s.trapCards = {};
  for (let p = 0; p < 2; p++) {
    Object.assign(s.players[p], { trapDeck: [], trapHand: [], trapSlots: Array(CONFIG.maxTraps).fill(null), trapSpent: [], trapSetTurn: null, trapSetCount: 0 });
    /* A dealt RIG's composition is PUBLIC in the beta, where both sides play the
       same starter rig — so it is on the player, sorted, where the AI's risk
       reads it. Which gear sits where is still hidden. When rigs become a
       player's own, ai-view's redact must replace this with a generic prior. */
    if (rigs) s.players[p].rig = rigs[p].slice().sort();
    const keys = (rigs ? rigs[p] : TRAP_SET).slice();
    shuffle(s, keys);
    keys.forEach((key, i) => {
      const id = `x${p}${i}`;
      s.trapCards[id] = { id, owner: p, trap: key, zone: 'trapDeck', setTurn: null };
      s.players[p].trapDeck.push(id);
    });
    for (let i = 0; i < CONFIG.trapHand; i++) drawTrap(s, p);
  }
}

/**
 * Spring the first of `owner`'s set traps that answers `trigger`.
 *
 * A trap whose identity is unknown — `trap: null`, which is what js/ai-view.js
 * turns every hidden trap into — matches nothing and never fires. That is what
 * makes the AI's search legal here too: in its model an opposing trap is inert,
 * so a simulated attack cannot find out what the real one does.
 *
 * @returns {object|null} ctx, possibly with `atks` narrowed, or null if none fired
 */
function fireTrap(s, owner, trigger, ctx) {
  if (!s.trapCards) return null;
  const pl = s.players[owner];
  const id = pl.trapSlots.find((x) => x && TRAPS[s.trapCards[x].trap]?.trigger === trigger);
  if (!id) return null;
  const key = s.trapCards[id].trap, T = TRAPS[key], opp = 1 - owner;
  moveTrap(s, id, 'trapSpent');
  const head = `${poss(s, owner, true)} trap springs — ${T.name}`;
  switch (key) {
    case 'backdraft': case 'cinderwake': {
      const n = key === 'backdraft' ? 3 : 5;
      damage(s, opp, n); hit(s, { player: opp, n });
      event(s, owner, `${head}: ${obj(s, opp)} ${vb(s, opp, 'takes', 'take')} ${n}.`); break;
    }
    case 'taproot': {
      const k = Math.min(2, s.players[opp].bank);
      s.players[opp].bank -= k; s.players[owner].bank += k || 1;
      event(s, owner, k ? `${head}: ${k} block${k === 1 ? '' : 's'} stolen.` : `${head}: nothing to steal, +1 block.`); break;
    }
    case 'bedrockbrace': {
      const t = s.cards[ctx.target], stat = t.mode === 'attack' ? 'atk' : 'def';
      t.shifts.push({ stat, n: 3, exp: s.turn });
      let extra = '';
      if (ctx.atks.length === 2) { ctx.atks[1].attackedTurn = null; extra = ` ${ctx.atks[1].name} is pushed out of the double-team.`; ctx.atks = [ctx.atks[0]]; }
      event(s, owner, `${head}: the defender braces, +3 ${stat.toUpperCase()} this turn.${extra}`); break;
    }
    case 'tripwire': {
      const c = ctx.atks[0]; c.mode = 'defense';
      ctx.atks = ctx.atks.slice(1);
      event(s, owner, `${head}: ${c.name} is flipped into defense mode.`); break;
    }
    case 'staticsnap': {
      const c = s.cards[ctx.played];
      if (c.faceDown) { c.faceDown = false; c.mode = 'attack'; } else c.mode = c.mode === 'attack' ? 'defense' : 'attack';
      event(s, owner, `${head}: ${c.name} is flipped into ${c.mode} mode.`); break;
    }
    case 'rimelock':
      for (const c of ctx.atks) c.frozenUntil = s.turn + 2; // its owner's NEXT turn; this attack resolves (RULES §8)
      event(s, owner, `${head}: ${ctx.atks.map((c) => c.name).join(' and ')} ${ctx.atks.length > 1 ? 'are' : 'is'} frozen — ${ctx.atks.length > 1 ? 'each skips its' : 'it skips its'} next attack.`); break;
    case 'coldsnap': case 'brinetrap': {
      const c = s.cards[ctx.played]; c.frozenUntil = s.turn + 2;
      event(s, owner, `${head}: ${c.name} is frozen through ${poss(s, opp)} next turn.`); break;
    }
    case 'slagdam': case 'flashover': {
      const n = key === 'slagdam' ? 2 : 4;
      damage(s, opp, n); hit(s, { player: opp, n });
      event(s, owner, `${head}: ${obj(s, opp)} ${vb(s, opp, 'takes', 'take')} ${n}.`); break;
    }
    case 'burrline': {
      const k = Math.min(1, s.players[opp].bank);
      s.players[opp].bank -= k; s.players[owner].bank += k;
      const c = ctx.atks[0], guard = hasGuard(c);
      if (guard) c.noGuard = true;
      event(s, owner, `${head}: ${k ? '1 block stolen' : 'no block to steal'}${guard ? `, and ${c.name} loses Guard` : ''}.`); break;
    }
    case 'sapwell':
      s.players[owner].bank += 2;
      event(s, owner, `${head}: +2 blocks.`); break;
    case 'canopylock': {
      const k = Math.min(2, s.players[opp].bank);
      s.players[opp].bank -= k;
      event(s, owner, `${head}: ${k ? `${k} of ${poss(s, opp)} blocks lost` : 'no blocks to lose'}.`); break;
    }
    case 'shalewall': {
      const c = ctx.atks[0]; c.shifts.push({ stat: 'atk', n: -3, exp: s.turn });
      event(s, owner, `${head}: ${c.name} fights at −3 ATK this turn.`); break;
    }
    case 'gravelbed': {
      const c = s.cards[ctx.played]; c.faceDown = false; c.mode = 'defense';
      event(s, owner, `${head}: ${c.name} is turned face-up in defense mode.`); break;
    }
    case 'keystone':
      for (const id of s.players[owner].board) s.cards[id].shifts.push({ stat: 'def', n: 1, exp: s.turn });
      event(s, owner, `${head}: every Dagling of ${poss(s, owner)} gets +1 DEF this turn.`); break;
    case 'overload': {
      const c = ctx.atks[0], a0 = effAtk(c), d0 = effDef(c);
      c.shifts.push({ stat: 'atk', n: d0 - a0, exp: s.turn }, { stat: 'def', n: a0 - d0, exp: s.turn });
      event(s, owner, `${head}: ${c.name}'s ATK and DEF swap — ${d0}/${a0} this turn.`); break;
    }
    case 'shortcircuit': {
      const c = s.cards[ctx.played]; c.faceDown = false; c.mode = 'defense';
      event(s, owner, `${head}: ${c.name} is turned face-up in defense mode.`); break;
    }
    case 'hoarfront': {
      const c = ctx.atks[0]; c.frozenUntil = s.turn + 2; ctx.half = true;
      event(s, owner, `${head}: the hit lands at half, and ${c.name} is frozen — it skips its next attack.`); break;
    }
  }
  return ctx;
}

export function checkSetTrap(s, a) {
  if (!s.trapCards) return 'Unknown action.';
  const p = a.player, pl = s.players[p], t = s.trapCards[a.cardId];
  if (!t || t.owner !== p || t.zone !== 'trapHand') return "That trap isn't in your hand.";
  if (pl.trapSetTurn === s.turn && pl.trapSetCount >= CONFIG.trapsPerTurn) return `Already set ${CONFIG.trapsPerTurn === 1 ? 'a trap' : `${CONFIG.trapsPerTurn} traps`} this turn.`;
  const slot = a.slot ?? pl.trapSlots.indexOf(null);
  if (slot < 0) return `All ${CONFIG.maxTraps} trap slots are full.`;
  if (!Number.isInteger(slot) || slot >= CONFIG.maxTraps || pl.trapSlots[slot] != null) return 'Pick an empty trap slot.';
  if (pl.bank < CONFIG.trapCost) return `Needs ${CONFIG.trapCost} block${CONFIG.trapCost === 1 ? '' : 's'} — you have ${pl.bank}.`;
  return null;
}

function doSetTrap(s, a) {
  const pl = s.players[a.player];
  pl.bank -= CONFIG.trapCost;
  moveTrap(s, a.cardId, 'set', a.slot ?? pl.trapSlots.indexOf(null));
  pl.trapSetCount = pl.trapSetTurn === s.turn ? pl.trapSetCount + 1 : 1;
  pl.trapSetTurn = s.turn;
  // The log is public, so it says THAT a trap was set and never which.
  event(s, a.player, `${pname(s, a.player)} set a trap.`);
}

/* ---------------- Validation (pure) ---------------- */
// Evolution: `evolvesFrom` on a species names the form directly before it. Only that form can be
// sacrificed (no skipping stages). Base cost halves; Rush still adds the full level.
export const evolvesFrom = (c) => SPECIES[c.species].evolvesFrom || null;
export const evolvesInto = (key) => Object.keys(SPECIES).filter((k) => SPECIES[k].evolvesFrom === key);
export function evoCandidates(s, p, c) {
  const from = evolvesFrom(c);
  return from ? s.players[p].board.filter((id) => s.cards[id].species === from) : [];
}
export const playCost = (c, a, s = null) => (a.sacrifice ? evolveCost(s, c.level) : c.level) + (a.rush ? c.level : 0) + (a.useAbility && c.ability ? c.ability.cost : 0);

export function checkPlay(s, a, { skipTarget = false } = {}) {
  const p = a.player, me = s.players[p], c = s.cards[a.cardId];
  if (!c || c.owner !== p || c.zone !== 'hand') return "That card isn't in your hand.";
  if (a.sacrifice) {
    const v = s.cards[a.sacrifice];
    if (!v || v.owner !== p || v.zone !== 'board') return 'The form to sacrifice must be on your board.';
    const from = evolvesFrom(c);
    if (!from) return `${c.name} doesn't evolve from anything.`;
    if (v.species !== from) return `${c.name} evolves from ${SPECIES[from].name}, not ${v.name}.`;
  }
  if (me.board.length - (a.sacrifice ? 1 : 0) >= CONFIG.maxBoard) return `Board is full (${CONFIG.maxBoard} max).`;
  if (a.mode !== 'attack' && a.mode !== 'defense') return 'Pick attack or defense mode.';
  if (a.faceDown && a.rush) return "Rush attacks this turn, so the card can't stay face-down.";
  if (a.rush && a.mode !== 'attack') return 'Rush only works in attack mode.';
  if (a.useAbility) {
    const ab = c.ability;
    if (!ab || ab.trigger !== 'play') return 'This card has no on-play ability.';
    if (a.faceDown && !CONFIG.faceDownTriggersOnPlay) return "Face-down cards don't use on-play abilities.";
    if (needsTarget(ab)) {
      const ts = playTargets(s, p, ab);
      if (!ts.length) return 'No valid target for the ability.';
      if (!skipTarget && !ts.includes(a.target)) return 'Choose a valid target.';
    }
  }
  const cost = playCost(c, a, s);
  if (cost > me.bank) return `Needs ${cost} blocks — you have ${me.bank}.`;
  return null;
}

export function attackReason(s, c) {
  if (!c || c.zone !== 'board') return 'Not on the board.';
  if (c.owner !== s.active) return 'Not your Dagling.';
  if (c.mode !== 'attack') return 'Only attack-mode Daglings can attack.';
  if (c.attackedTurn === s.turn) return 'Already attacked this turn.';
  if (c.summonedTurn === s.turn && !c.rush) return 'Played this turn — needs Rush to attack.';
  if (isFrozen(s, c)) return 'Frozen — skips its next attack.';
  return null;
}

export function checkAttack(s, a) {
  const p = a.player, o = 1 - p, ids = a.attackers;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 2) return 'Pick one or two attackers.';
  if (ids.length === 2 && ids[0] === ids[1]) return 'Pick two different attackers.';
  for (const id of ids) {
    const c = s.cards[id];
    if (!c || c.owner !== p) return 'Not your Dagling.';
    const r = attackReason(s, c); if (r) return `${c.name}: ${r}`;
  }
  if (a.target === 'player') {
    if (ids.length !== 1) return 'Double-teams can only target a Dagling.';
    if (s.players[o].board.length) return 'You must attack a Dagling while the opponent has any on the board.';
    return null;
  }
  const t = s.cards[a.target];
  if (!t || t.owner !== o || t.zone !== 'board') return "Pick a Dagling on the opponent's board.";
  if (ids.length === 2 && !t.faceDown && hasGuard(t)) return `${t.name} has Guard — it can't be double-teamed.`;
  return null;
}

export function checkFlip(s, a) {
  const c = s.cards[a.cardId];
  if (!c || c.owner !== a.player || c.zone !== 'board') return 'Not your Dagling.';
  if (!c.faceDown) return 'Already face-up.';
  return null;
}

export function checkDiscard(s, a) {
  if (s.discardDue !== a.player) return 'No discard is due.';
  const c = s.cards[a.cardId];
  if (!c || c.owner !== a.player || c.zone !== 'hand') return "That card isn't in your hand.";
  return null;
}

export function checkChangeMode(s, a) {
  const c = s.cards[a.cardId];
  if (!c || c.owner !== a.player || c.zone !== 'board') return 'Not your Dagling.';
  if (c.summonedTurn === s.turn) return "Can't change mode the turn it was played.";
  if (c.modeChangedTurn === s.turn) return 'Already changed mode this turn.';
  if (isFrozen(s, c)) return "Frozen — can't change mode.";
  if (c.mode === 'attack' && c.attackedTurn === s.turn) return 'Attacked this turn — stays in attack mode.';
  return null;
}

/* ---------------- Actions ---------------- */
function doPlay(s, a) {
  const c = s.cards[a.cardId], p = a.player;
  s.players[p].bank -= playCost(c, a, s);
  if (a.sacrifice) {
    const v = s.cards[a.sacrifice];
    moveCard(s, v.id, 'grave');
    event(s, p, `${v.name} is sacrificed — it evolves into ${c.name}.`);
  }
  moveCard(s, c.id, 'board');
  Object.assign(c, { mode: a.mode, faceDown: !!a.faceDown, summonedTurn: s.turn, rush: !!a.rush });
  if (c.faceDown) log(s, p, `${pname(s, p)} set a card face-down.`);
  else event(s, p, `${pname(s, p)} played ${c.name} (Lv ${c.level}) in ${c.mode} mode${c.rush ? ' with Rush' : ''}.`);
  if (a.useAbility) applyEffect(s, c, c.ability, a.target);
  // A trap answers the play once it has fully resolved, ability included.
  if (s.trapCards && c.zone === 'board') fireTrap(s, 1 - p, a.sacrifice ? 'evolve' : 'play', { played: c.id });
}

function doDiscard(s, a) {
  const c = s.cards[a.cardId];
  moveCard(s, c.id, 'grave');
  event(s, a.player, `${pname(s, a.player)} ${vb(s, a.player, 'discards', 'discard')} ${c.name}.`);
  if (s.players[a.player].hand.length <= CONFIG.maxHand) s.discardDue = null;
}

// Turning a card face-up yourself is not an "on reveal" — that only fires when an attack flips it.
function doFlip(s, a) {
  const c = s.cards[a.cardId];
  c.faceDown = false;
  event(s, a.player, `${pname(s, a.player)} ${vb(s, a.player, 'turns', 'turn')} ${c.name} face-up (${c.mode} mode).`);
}

function doChangeMode(s, a) {
  const c = s.cards[a.cardId];
  c.mode = c.mode === 'attack' ? 'defense' : 'attack';
  c.faceDown = false;
  c.modeChangedTurn = s.turn;
  event(s, a.player, `${c.name} switches to ${c.mode} mode.`);
}

function doAttack(s, a) {
  const p = a.player, o = 1 - p;
  let atks = a.attackers.map((id) => s.cards[id]);
  atks.forEach((c) => {
    c.attackedTurn = s.turn;
    if (c.faceDown) { c.faceDown = false; event(s, p, `${c.name} turns face-up to attack.`); }
  });

  if (a.target === 'player') {
    const ctx = s.trapCards ? fireTrap(s, o, 'direct', { atks }) : null;
    if (s.winner != null) return;
    const c = atks[0], full = Math.max(0, effAtk(c)), n = ctx?.half ? Math.floor(full / 2) : full;
    damage(s, o, n); hit(s, { player: o, n });
    event(s, p, `${c.name} hits ${obj(s, o)} directly for ${n}.`);
    return;
  }

  const t = s.cards[a.target];
  /* A trap answers the DECLARATION, before anything is revealed: an attack it
     stops (Tripwire) never reaches the face-down card it was aimed at. */
  if (s.trapCards) {
    const ctx = fireTrap(s, o, 'attack', { atks, target: t.id });
    if (s.winner != null) return;
    if (ctx) {
      atks = ctx.atks.filter((c) => c.zone === 'board' && c.mode === 'attack');
      if (!atks.length) { event(s, p, 'The attack fizzles.'); return; }
    }
  }
  if (t.faceDown) {
    t.faceDown = false;
    event(s, o, `Revealed: ${t.name} — ${t.type}, ${effAtk(t)}/${effDef(t)}.`);
    const ab = t.ability;
    if (ab && ab.trigger === 'reveal') {
      if (s.players[o].bank >= ab.cost) { s.players[o].bank -= ab.cost; applyEffect(s, t, ab, null, { attackers: a.attackers }); }
      else log(s, o, `${t.name} can't pay ${ab.cost} for its ability.`);
    }
    if (atks.length === 2 && hasGuard(t)) {
      atks[1].attackedTurn = null;
      event(s, o, `${t.name} has Guard — ${atks[1].name} is pushed out of the double-team.`);
      atks = [atks[0]];
    }
    atks = atks.filter((c) => c.zone === 'board' && c.mode === 'attack' && !(CONFIG.freezeStopsCurrentAttack && isFrozen(s, c)));
    if (t.zone !== 'board') return;
    if (!atks.length) { event(s, p, 'The attack fizzles.'); return; }
  }

  const mods = atks.map((c) => ({ c, ...modAtk(c, t.type) }));
  const sum = mods.reduce((x, m) => x + m.val, 0);
  const vsAtk = t.mode === 'attack';
  const tNum = vsAtk ? effAtk(t) : effDef(t);
  const desc = mods.map((m) => `${m.c.name} ${m.base}${m.bonus ? (m.bonus > 0 ? ` +${m.bonus}` : ` −${-m.bonus}`) : ''}`).join(' + ');
  const lhs = `${desc}${mods.length > 1 || mods[0].bonus ? ` = ${sum}` : ''}`;
  const rhs = `${t.name} ${vsAtk ? 'ATK' : 'DEF'} ${tNum}`;
  let out;

  hit(s, { id: t.id, n: sum, killed: sum > tNum || (mods.length === 1 && vsAtk && sum === tNum) });
  if (mods.length === 1) {
    const c = atks[0];
    if (sum > tNum) { kill(s, t.id); if (vsAtk) { damage(s, o, sum - tNum); hit(s, { player: o, n: sum - tNum }); } out = `${t.name} destroyed${vsAtk ? `, ${pname(s, o)} ${vb(s, o, 'takes', 'take')} ${sum - tNum}` : ''}.`; }
    else if (sum < tNum) { kill(s, c.id); hit(s, { id: c.id, n: tNum, killed: true }); if (vsAtk) { damage(s, p, tNum - sum); hit(s, { player: p, n: tNum - sum }); } out = `${c.name} destroyed${vsAtk ? `, ${pname(s, p)} ${vb(s, p, 'takes', 'take')} ${tNum - sum}` : ''}.`; }
    else if (vsAtk) { kill(s, c.id); kill(s, t.id); hit(s, { id: c.id, n: tNum, killed: true }); out = 'Both destroyed.'; }
    else out = 'Blocked — both survive.';
  } else {
    if (sum > tNum) { kill(s, t.id); if (vsAtk) { damage(s, o, sum - tNum); hit(s, { player: o, n: sum - tNum }); } out = `${t.name} destroyed${vsAtk ? `, ${pname(s, o)} ${vb(s, o, 'takes', 'take')} ${sum - tNum}` : ''}.`; }
    else if (sum < tNum) { atks.forEach((c) => { kill(s, c.id); hit(s, { id: c.id, n: tNum, killed: true }); }); out = 'Double-team fails — both attackers destroyed.'; }
    else out = 'Even — nothing happens.';
  }
  event(s, p, `${lhs} vs ${rhs}. ${out}`);
}

// A turn opens in the 'draw' phase: the active player must take the draw action (tap the deck)
// to draw and bank their blocks. Nothing else is legal until then.
function startTurn(s) {
  s.phase = 'draw';
  log(s, s.active, `Turn ${s.turn}: ${pname(s, s.active)} to draw.`);
}
function doDraw(s, a) {
  const p = a.player;
  if (!(s.turn === 1 && !CONFIG.firstPlayerDraws)) draw(s, p);
  if (s.trapCards) drawTrap(s, p);
  const income = incomeNow(s);
  s.players[p].bank += income;
  s.phase = 'main';
  log(s, p, `${pname(s, p)} ${vb(s, p, 'draws and gains', 'draw and gain')} ${income} blocks.`);
}

function doEndTurn(s) {
  for (const pl of s.players) for (const id of pl.board) {
    const c = s.cards[id]; c.shifts = c.shifts.filter((x) => x.exp == null || x.exp > s.turn);
  }
  s.turn++; s.active = 1 - s.active;
  if (s.turn > CONFIG.maxTurns) { s.over = true; s.draw = true; event(s, s.active, 'Turn limit reached — draw.'); return; }
  startTurn(s);
}

/* ---------------- Public API ---------------- */
/**
 * Validate and normalise a `rules` object: unknown keys THROW (a typo must not
 * silently play the default game), and keys equal to CONFIG are dropped, so
 * `{}` and `{ blocksPerTurn: 2 }` both mean "no rules" and give an identical
 * state to passing nothing. Returns null when nothing differs.
 */
export function normaliseRules(rules) {
  if (rules == null) return null;
  if (typeof rules !== 'object' || Array.isArray(rules)) throw new Error('rules must be an object');
  const out = {};
  for (const k of Object.keys(rules)) {
    if (!RULE_KEYS.includes(k)) throw new Error(`unknown rule "${k}" (known: ${RULE_KEYS.join(', ')})`);
    const v = rules[k];
    if (k === 'blockRamp') {
      if (v == null) continue;
      if (!Array.isArray(v) || !v.length || !v.every((n) => Number.isInteger(n) && n >= 0)) throw new Error('blockRamp must be a non-empty array of non-negative integers');
      out[k] = v.slice();
    } else {
      if (!Number.isInteger(v) || v < (k === 'evolveDivisor' ? 1 : 0)) throw new Error(`${k} must be an integer${k === 'evolveDivisor' ? ' ≥ 1' : ' ≥ 0'}`);
      if (v !== CONFIG[k]) out[k] = v;
    }
  }
  return Object.keys(out).length ? out : null;
}

export function newGame({ seed = newSeed(), names = ['Player 1', 'Player 2'], decks, rules, traps = CONFIG.traps, rig = null } = {}) {
  /* `rig`: one list of gear for both sides, or [mine, theirs]. A rig implies
     traps, and an illegal one throws — a game is never dealt from a rig the
     deck rules would refuse. */
  const rigs = rig ? (Array.isArray(rig[0]) ? rig : [rig, rig]) : null;
  if (rigs) for (const r of rigs) { const bad = rigProblems(r); if (bad.length) throw new Error(bad.join(' ')); }
  const r = normaliseRules(rules);
  if (typeof seed === 'string' && !isSeed256(seed)) throw new Error('a deal seed is a number or 64 lowercase hex characters');
  const s = { seed, rng: isSeed256(seed) ? stateOf(seed) : seed >>> 0, turn: 1, active: 0, phase: 'draw', winner: null, over: false, draw: false, discardDue: null, nextId: 1,
    players: names.map((name) => ({ name, life: CONFIG.startLife, bank: 0, deck: [], hand: [], board: [], grave: [] })),
    cards: {}, log: [], events: [] };
  if (r) s.rules = r;
  for (let p = 0; p < 2; p++) {
    const list = decks && decks[p] ? decks[p] : buildDeck(subSeed(seed, (0x9e3779b9 * (p + 1)) >>> 0));
    for (const spec of list) { const c = makeCard(s, spec, p); s.players[p].deck.push(c.id); }
    shuffle(s, s.players[p].deck);
    for (let i = 0; i < CONFIG.startHand; i++) draw(s, p);
  }
  if (traps || rigs) dealTraps(s, rigs);
  startTurn(s);
  s.events = [];
  return s;
}

export function dispatch(state, action) {
  if (state.over || state.winner != null) return { state, events: [], hits: [], error: 'The game is over.' };
  if (!action) return { state, events: [], hits: [], error: 'No action.' };
  if (state.discardDue != null) {
    if (action.type !== 'discard' || action.player !== state.discardDue) return { state, events: [], hits: [], error: `Discard down to ${CONFIG.maxHand} cards first.` };
  } else if (action.player !== state.active) return { state, events: [], hits: [], error: "It's not your turn." };
  else if (state.phase === 'draw' && action.type !== 'draw') return { state, events: [], hits: [], error: 'Tap your deck to draw first.' };
  else if (state.phase !== 'draw' && action.type === 'draw') return { state, events: [], hits: [], error: 'Already drew this turn.' };
  let err = null;
  switch (action.type) {
    case 'discard': err = checkDiscard(state, action); break;
    case 'draw': break;
    case 'play': err = checkPlay(state, action); break;
    case 'changeMode': err = checkChangeMode(state, action); break;
    case 'flip': err = checkFlip(state, action); break;
    case 'attack': err = checkAttack(state, action); break;
    case 'endTurn': break;
    // With traps off this is 'Unknown action.', exactly as before traps existed.
    case 'setTrap': err = checkSetTrap(state, action); break;
    default: err = 'Unknown action.';
  }
  if (err) return { state, events: [], hits: [], error: err };
  const s = structuredClone(state); s.events = []; s.hits = [];
  ({ play: doPlay, changeMode: doChangeMode, flip: doFlip, attack: doAttack, endTurn: doEndTurn, discard: doDiscard, draw: doDraw, setTrap: doSetTrap })[action.type](s, action);
  if (s.winner != null) { s.over = true; log(s, s.winner, `${pname(s, s.winner)} ${vb(s, s.winner, 'wins', 'win')}.`); }
  const hits = s.hits; delete s.hits;
  return { state: s, events: s.events, hits, error: null };
}
