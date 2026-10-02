/**
 * The duelists' mid-duel lines are lines that can actually get said.
 *
 *   node scripts/campaign-triggers.test.mjs
 *
 * A `during` line in the dialogue doc is written against a moment — "on playing
 * a Pinchill", "on being hit in the face", "when their life gets low". Between
 * the doc and the player's ear there are three places it can quietly go
 * missing, and only the first has any other cover:
 *
 *   1. the trigger is misspelt              caught by build-campaign.mjs
 *   2. the duelist's deck cannot produce
 *      the moment at all                    caught HERE
 *   3. the moment happens and the code
 *      does not notice it                   caught HERE
 *
 * (2) is the one worth having, and it is invisible everywhere else: a line
 * written for `play:carapex` in a deck with no Carapex in it is a line nobody
 * will ever hear, and NOTHING about the data is wrong. The deck is legal, the
 * trigger is spelt right, the scene parses, every other check is green.
 *
 * WHY THIS ASKS THE DECK RATHER THAN PLAYING GAMES. The first version of this
 * file played eight duels per duelist and asserted every line fired in one of
 * them. It was slow, and worse, it was WRONG: `low-life` only fires if the
 * duelist nearly loses, and a signature card is one copy in fifty on purpose —
 * so it reported lines as broken that were merely rare, and it would have
 * reported different ones on a different day. Rarity is a design decision;
 * IMPOSSIBILITY is a bug. This checks for impossibility.
 */

import assert from "node:assert";
import { readFileSync } from "node:fs";
import * as E from "../js/battle-engine.js";
import * as AI from "../js/battle-ai.js";
import { registerRoster } from "../js/battle-pool.js";
import {
  triggersFor,
  TRIGGERS,
  LOW_LIFE,
  WIDE_LEVEL,
  pickBark,
  noteBark,
  newBarkMemory,
} from "../js/campaign-triggers.js";

const root = new URL("..", import.meta.url);
const roster = JSON.parse(readFileSync(new URL("data/daglings.json", root), "utf8"));
const campaign = JSON.parse(readFileSync(new URL("data/campaign.json", root), "utf8"));
const pool = registerRoster(roster);

const YOU = 0;
const THEM = 1;
const SEATS = { me: YOU, them: THEM };

/* ---------------------------------------------------------------------------
   1. CAN THIS DECK PRODUCE THIS MOMENT?
   --------------------------------------------------------------------------- */

/** What a trigger needs to be present in the fifty cards. */
function reachable(trigger, d) {
  const cards = d.deck.cards;
  const has = (fn) => cards.some(fn);
  const ability = (sp) => E.SPECIES[sp]?.ability ?? null;

  const play = trigger.match(/^play:(.+)$/);
  if (play) return has((c) => c.species === play[1]) || `no ${play[1]} in the deck`;

  const lost = trigger.match(/^lost:(.+)$/);
  if (lost) return has((c) => c.species === lost[1]) || `no ${lost[1]} in the deck`;

  switch (trigger) {
    case "signature": {
      const sig = d.deck.signature;
      if (!sig) return "no signature card is marked";
      const card = cards[sig.index];
      if (!card || card.species !== sig.species) return "the signature index points at the wrong card";
      return true;
    }
    /* A primitive needs a card that carries it. Guard is STATIC and only counts
       face-up — the engine applies it to face-up targets only — so a deck of
       Guard walls can still say the line; it just has to play one openly. */
    case "guard":
    case "freeze":
    case "burn":
    case "flip":
    case "shift":
      return (
        has((c) => ability(c.species)?.prim === trigger) || `no card in the deck carries ${trigger}`
      );
    case "drain":
      return has((c) => ability(c.species)?.prim === "blocks") || "no Blocks card in the deck";
    case "reveal":
      // Any card can be played face-down, so any deck can be revealed.
      return true;
    case "rush":
      // Rush is a way of playing, not a card. Every deck can pay for it.
      return true;
    case "double-team":
      return cards.length >= 2 || "not enough cards to attack with two";
    case "attacked-direct":
    case "low-life":
    case "player-low-life":
    /* The new ones are properties of a duel too: every duel starts, anyone can
       dawdle, the duelist can win, lose a card or take one of yours, and the
       PLAYER's deck is what plays the wide card or the red one. */
    case "start":
    case "idle":
    case "lost":
    case "kill":
    case "player-wide":
    case "red-enters":
    case "finishing-blow":
      // Properties of a duel, not of a decklist.
      return true;
    default:
      return `unknown trigger`;
  }
}

/* ---------------------------------------------------------------------------
   2. DOES THE CODE NOTICE THE MOMENT WHEN IT HAPPENS?

   Synthetic before/after pairs, so each branch is exercised exactly rather
   than waited for. These are hand-built states, not played ones — the point is
   the comparison, not the game.
   --------------------------------------------------------------------------- */

const seat = (life = 50) => ({ name: "x", life, bank: 0, deck: [], hand: [], board: [], grave: [] });
const base = () => ({
  players: [seat(), seat()],
  cards: {},
  turn: 3,
  active: THEM,
  over: false,
});

const D = campaign.duelists.find((x) => x.id === "pell");

{
  // play:<species>, and an ability that fired
  const before = base();
  const after = base();
  after.cards.c1 = { id: "c1", owner: THEM, species: "gravern", zone: "board", faceDown: false, finish: "plain", ability: { trigger: "static", prim: "guard" } };
  const got = triggersFor(before, { type: "play", player: THEM, cardId: "c1" }, after, D, SEATS);
  assert(got.includes("play:gravern"), `playing a card should fire play:<species> — got ${got}`);
  assert(got.includes("guard"), `a face-up static Guard should fire guard — got ${got}`);
}

{
  // A FACE-DOWN card fires no ability. RULES §7, and the engine agrees.
  const before = base();
  const after = base();
  after.cards.c1 = { id: "c1", owner: THEM, species: "gravern", zone: "board", faceDown: true, finish: "plain", ability: { trigger: "static", prim: "guard" } };
  const got = triggersFor(before, { type: "play", player: THEM, cardId: "c1" }, after, D, SEATS);
  assert(!got.includes("guard"), `a face-down card must not fire its ability — got ${got}`);
}

{
  // Rush, and an on-play ability only when it was actually used
  const before = base();
  const after = base();
  after.cards.c1 = { id: "c1", owner: THEM, species: "sapsik", zone: "board", faceDown: false, finish: "plain", ability: { trigger: "play", prim: "blocks" } };
  const withAb = triggersFor(before, { type: "play", player: THEM, cardId: "c1", rush: true, useAbility: true }, after, D, SEATS);
  assert(withAb.includes("rush"), `rush should fire — got ${withAb}`);
  assert(withAb.includes("drain"), `Blocks is called Drain in the dialogue — got ${withAb}`);
  const without = triggersFor(before, { type: "play", player: THEM, cardId: "c1" }, after, D, SEATS);
  assert(!without.includes("drain"), `an unused ability must not fire — got ${without}`);
}

{
  // double-team, and a direct hit only when life actually moved
  const before = base();
  const after = base();
  after.players[YOU].life = 44;
  const hit = triggersFor(before, { type: "attack", player: THEM, attackers: ["a", "b"], target: "player" }, after, D, SEATS);
  assert(hit.includes("double-team"), `two attackers should fire double-team — got ${hit}`);
  assert(hit.includes("attacked-direct"), `a face hit should fire attacked-direct — got ${hit}`);
  const blocked = triggersFor(before, { type: "attack", player: THEM, attackers: ["a"], target: "player" }, base(), D, SEATS);
  assert(!blocked.includes("attacked-direct"), `no damage, no line — got ${blocked}`);
  assert(!blocked.includes("double-team"), `one attacker is not a double-team — got ${blocked}`);
}

{
  // reveal, the trap that fires on it, and a loss
  const before = base();
  before.cards.c1 = { id: "c1", owner: THEM, species: "barrelice", zone: "board", faceDown: true, ability: { trigger: "reveal", prim: "freeze" } };
  before.cards.c2 = { id: "c2", owner: THEM, species: "pinchill", zone: "board", faceDown: false, ability: null };
  const after = base();
  after.cards.c1 = { ...before.cards.c1, faceDown: false };
  after.cards.c2 = { ...before.cards.c2, zone: "grave" };
  const got = triggersFor(before, { type: "attack", player: YOU, attackers: ["x"], target: "c1" }, after, D, SEATS);
  assert(got.includes("reveal"), `a revealed card should fire reveal — got ${got}`);
  assert(got.includes("freeze"), `a reveal-trap should fire its primitive — got ${got}`);
  assert(got.includes("lost:pinchill"), `a destroyed card should fire lost:<species> — got ${got}`);
}

{
  // Low life fires on CROSSING the line, not on being under it.
  const before = base();
  before.players[THEM].life = LOW_LIFE + 1;
  const after = base();
  after.players[THEM].life = LOW_LIFE;
  const cross = triggersFor(before, { type: "endTurn", player: YOU }, after, D, SEATS);
  assert(cross.includes("low-life"), `crossing the low-life line should fire it — got ${cross}`);

  const under = base();
  under.players[THEM].life = LOW_LIFE - 1;
  const stillUnder = base();
  stillUnder.players[THEM].life = LOW_LIFE - 2;
  const again = triggersFor(under, { type: "endTurn", player: YOU }, stillUnder, D, SEATS);
  assert(!again.includes("low-life"), `already-low life must not re-fire — got ${again}`);
}

{
  // The signature is the species AND its finish. A plain Overvolt is not the Gauge.
  const ser = campaign.duelists.find((x) => x.id === "seraphine-okoro");
  const sigCard = ser.deck.cards[ser.deck.signature.index];
  assert.equal(sigCard.finish, "gold", "Seraphine's signature should be the gold one");
  const before = base();
  const gold = base();
  gold.cards.c1 = { id: "c1", owner: THEM, species: "overvolt", zone: "board", faceDown: false, finish: "gold", ability: null };
  const plainly = base();
  plainly.cards.c1 = { ...gold.cards.c1, finish: "plain" };
  const a = { type: "play", player: THEM, cardId: "c1" };
  assert(
    triggersFor(before, a, gold, ser, SEATS).includes("signature"),
    "the gold Overvolt should fire signature"
  );
  assert(
    !triggersFor(before, a, plainly, ser, SEATS).includes("signature"),
    "a plain Overvolt is not the Gauge and must not fire signature"
  );
}

{
  /* A BARK NEVER NAMES A FACE-DOWN CARD. Pell's signature is the Barrelice,
     and he has a line for it. Played face-down, it must say nothing that
     identifies it — no play:barrelice, no signature. Revealed, it may. */
  const hand = base();
  // The signature's own finish (Pell's Barrelice is the holo one): a signature is species AND finish.
  const sigFinish = D.deck.cards[D.deck.signature.index].finish;
  assert.equal(D.deck.signature.species, "barrelice", "this check is about Pell's Barrelice");
  hand.cards.c1 = { id: "c1", owner: THEM, species: "barrelice", zone: "hand", faceDown: false, finish: sigFinish, ability: { trigger: "reveal", prim: "freeze" } };
  const set = base();
  set.cards.c1 = { ...hand.cards.c1, zone: "board", faceDown: true };
  const down = triggersFor(hand, { type: "play", player: THEM, cardId: "c1", faceDown: true }, set, D, SEATS);
  assert(!down.some((t) => t.startsWith("play:")), `a face-down play must not name the card — got ${down}`);
  assert(!down.includes("signature"), `a face-down signature must not announce itself — got ${down}`);

  const shown = base();
  shown.cards.c1 = { ...set.cards.c1, faceDown: false };
  const up = triggersFor(set, { type: "attack", player: YOU, attackers: ["x"], target: "c1" }, shown, D, SEATS);
  assert(up.includes("reveal") && up.includes("play:barrelice") && up.includes("signature"),
    `revealed, it may be named — got ${up}`);
}

{
  // lost (general) beside lost:<species>, and kill for a card of yours
  const before = base();
  before.cards.a = { id: "a", owner: THEM, species: "pinchill", zone: "board", faceDown: false };
  before.cards.b = { id: "b", owner: YOU, species: "rublet", zone: "board", faceDown: false };
  const after = base();
  after.cards.a = { ...before.cards.a, zone: "grave" };
  after.cards.b = { ...before.cards.b, zone: "grave" };
  const got = triggersFor(before, { type: "attack", player: YOU, attackers: ["b"], target: "a" }, after, D, SEATS);
  assert(got.includes("lost:pinchill") && got.includes("lost"), `their loss fires both — got ${got}`);
  assert(got.includes("kill"), `a card of yours to the grave fires kill — got ${got}`);
}

{
  // player-wide: face-up at WIDE_LEVEL or above, never face-down, never below
  const hand = base();
  hand.cards.w = { id: "w", owner: YOU, species: "dredgmaw", zone: "hand", faceDown: false, level: WIDE_LEVEL, finish: "plain" };
  const up = base();
  up.cards.w = { ...hand.cards.w, zone: "board" };
  const down = base();
  down.cards.w = { ...hand.cards.w, zone: "board", faceDown: true };
  const low = base();
  low.cards.w = { ...up.cards.w, level: WIDE_LEVEL - 1 };
  const a = { type: "play", player: YOU, cardId: "w" };
  assert(triggersFor(hand, a, up, D, SEATS).includes("player-wide"), "a wide card played face-up fires player-wide");
  assert(!triggersFor(hand, a, down, D, SEATS).includes("player-wide"), "a face-down wide card must say nothing");
  assert(!triggersFor(hand, a, low, D, SEATS).includes("player-wide"), "below the line is not wide");
  // …and turning the face-down one over is when it is seen
  assert(triggersFor(down, { type: "flip", player: YOU, cardId: "w" }, up, D, SEATS).includes("player-wide"),
    "a wide card turned face-up fires player-wide");
}

{
  // red-enters: either side, red/gold/purple, only once it can be seen
  for (const finish of ["red", "gold", "purple"]) {
    for (const owner of [YOU, THEM]) {
      const hand = base();
      hand.cards.r = { id: "r", owner, species: "terrorbyte", zone: "hand", faceDown: false, level: 12, finish };
      const up = base();
      up.cards.r = { ...hand.cards.r, zone: "board" };
      const got = triggersFor(hand, { type: "play", player: owner, cardId: "r" }, up, D, SEATS);
      assert(got.includes("red-enters"), `a ${finish} card of seat ${owner} should fire red-enters — got ${got}`);
      const down = base();
      down.cards.r = { ...up.cards.r, faceDown: true };
      assert(!triggersFor(hand, { type: "play", player: owner, cardId: "r" }, down, D, SEATS).includes("red-enters"),
        "a face-down red must not announce itself");
    }
  }
  const hand = base();
  hand.cards.p = { id: "p", owner: THEM, species: "pinchill", zone: "hand", faceDown: false, level: 2, finish: "holo" };
  const up = base();
  up.cards.p = { ...hand.cards.p, zone: "board" };
  assert(!triggersFor(hand, { type: "play", player: THEM, cardId: "p" }, up, D, SEATS).includes("red-enters"),
    "a blue holo is not a red");
}

{
  // finishing-blow: the action that makes THEM the winner, once
  const before = base();
  before.winner = null;
  const after = base();
  after.winner = THEM;
  after.players[YOU].life = 0;
  const got = triggersFor(before, { type: "attack", player: THEM, attackers: ["a"], target: "player" }, after, D, SEATS);
  assert(got.includes("finishing-blow"), `their winning blow fires finishing-blow — got ${got}`);
  const youWin = base();
  youWin.winner = YOU;
  assert(!triggersFor(before, { type: "attack", player: YOU, attackers: ["a"], target: "player" }, youWin, D, SEATS)
    .includes("finishing-blow"), "your win is not their finishing blow");
}

{
  // Low life is a QUARTER of 50, for both sides.
  assert.equal(LOW_LIFE, 12, "low life is 12 of 50");
  const before = base();
  before.players[YOU].life = LOW_LIFE + 1;
  const after = base();
  after.players[YOU].life = LOW_LIFE;
  assert(triggersFor(before, { type: "attack", player: THEM }, after, D, SEATS).includes("player-low-life"),
    "your life crossing 12 fires player-low-life");
}

console.log("campaign triggers: the code notices every moment it should, and none it should not");

/* ---------------------------------------------------------------------------
   2b. THE FIRING RULES — which ONE line is said
   --------------------------------------------------------------------------- */

{
  const during = [
    { trigger: "lost:pinchill", lines: [{ who: "x", text: "specific" }] },
    { trigger: "lost", lines: [{ who: "x", text: "general 1" }] },
    { trigger: "lost", lines: [{ who: "x", text: "general 2" }] },
    { trigger: "low-life", flag: "first-ever", lines: [{ who: "x", text: "first ever" }] },
    { trigger: "low-life", lines: [{ who: "x", text: "usual" }] },
    { trigger: "signature", lines: [{ who: "x", text: "sig A" }] },
    { trigger: "signature", lines: [{ who: "x", text: "sig B" }] },
    { trigger: "start", lines: [{ who: "x", text: "hello" }] },
    { trigger: "finishing-blow", lines: [{ who: "x", text: "curtain" }] },
  ];
  const text = (p) => p && p.entry.lines[0].text;

  // Specific beats general, and a spent specific falls through to the general.
  let mem = newBarkMemory();
  let p = pickBark(["lost:pinchill", "lost"], during, mem, { turn: 1 });
  assert.equal(text(p), "specific", "lost:<species> beats lost");
  noteBark(mem, p, 1);
  p = pickBark(["lost:pinchill", "lost"], during, mem, { turn: 3 });
  assert.equal(text(p), "general 1", "a spent specific pool falls through to the general one");

  // One bark per turn.
  mem = newBarkMemory();
  noteBark(mem, pickBark(["start"], during, mem, { turn: 1 }), 1);
  assert.equal(pickBark(["signature"], during, mem, { turn: 1 }), null, "never two barks in one turn");
  assert(pickBark(["signature"], during, mem, { turn: 2 }), "the next turn may speak");

  // …except the blow the duel ends on.
  assert.equal(text(pickBark(["finishing-blow"], during, mem, { turn: 1 })), "curtain",
    "the finishing blow speaks even if the turn has spoken");

  // Tier 1 beats tier 5 in the same action.
  mem = newBarkMemory();
  assert.equal(text(pickBark(["start", "signature"], during, mem, { turn: 1 })), "sig A", "signature outranks start");

  // lost/kill are spaced two turns apart and capped.
  mem = newBarkMemory();
  noteBark(mem, pickBark(["lost"], during, mem, { turn: 4 }), 4);
  assert.equal(pickBark(["lost"], during, mem, { turn: 5 }), null, "lost is spaced two turns apart");
  assert(pickBark(["lost"], during, mem, { turn: 6 }), "…and may speak again after two");

  // Each line once per duel; signature at most twice.
  mem = newBarkMemory();
  noteBark(mem, pickBark(["signature"], during, mem, { turn: 1 }), 1);
  noteBark(mem, pickBark(["signature"], during, mem, { turn: 2 }), 2);
  assert.equal(pickBark(["signature"], during, mem, { turn: 3 }), null, "a pool is spent after each line is said");

  // Pools rotate across duels.
  assert.equal(text(pickBark(["signature"], during, newBarkMemory(), { turn: 1, rotation: 1 })), "sig B",
    "the second duel starts on the second line");

  // [first-ever]: pre-empts until heard, and never again after.
  assert.equal(text(pickBark(["low-life"], during, newBarkMemory(), { turn: 9, heard: new Set() })), "first ever",
    "the first-ever line wins the first time");
  const m2 = newBarkMemory();
  const fe = pickBark(["low-life"], during, m2, { turn: 9 });
  assert.equal(noteBark(m2, fe, 9), true, "noteBark reports a first-ever line so the page can remember it");
  assert.equal(text(pickBark(["low-life"], during, newBarkMemory(), { turn: 9, heard: new Set(["low-life"]) })), "usual",
    "once heard, the first-ever line never fires again");
}

console.log("campaign triggers: the firing rules pick one line, the right one");

/* ---------------------------------------------------------------------------
   3. EVERY WRITTEN LINE IS REACHABLE, AND A REAL DUEL ONLY EVER FIRES KNOWN ONES
   --------------------------------------------------------------------------- */

const broken = [];
let lines = 0;

for (const d of campaign.duelists) {
  const misses = [];
  for (const t of d.scenes.during) {
    lines++;
    const why = reachable(t.trigger, d);
    if (why !== true) misses.push(`${t.trigger} (${why})`);
  }

  /* And one real duel, to check the other direction: everything that actually
     fires is a trigger this module admits to producing. A typo in a species id
     would make `play:carapipp` — spelt right, matching nothing, silent. */
  const seed = 909 + d.order * 131;
  let s = E.newGame({
    seed,
    names: ["Challenger", d.name],
    decks: [pool.deckFor(seed ^ 0x9e3779b9), d.deck.cards],
  });
  const fired = new Set();
  let guard = 0;
  while (!s.over && guard++ < 4000) {
    const p = s.discardDue != null ? s.discardDue : s.active;
    const a = AI.next(s, p, { tier: p === THEM ? d.tier : "medium" });
    const r = E.dispatch(s, a);
    if (r.error) {
      s = E.dispatch(s, { type: "endTurn", player: s.active }).state;
      continue;
    }
    for (const t of triggersFor(s, a, r.state, d, SEATS)) {
      assert(TRIGGERS.test(t), `${d.id}: fired "${t}", which is not a known trigger`);
      fired.add(t);
    }
    s = r.state;
  }
  const heard = d.scenes.during.filter((t) => fired.has(t.trigger)).length;

  console.log(
    `  ${String(d.order).padStart(2)}. ${d.id.padEnd(16)} ` +
      `${String(d.scenes.during.length).padStart(2)} lines, all reachable` +
      `  ·  one duel fired ${String(fired.size).padStart(2)} triggers, ${heard} of them theirs` +
      (misses.length ? `  — UNREACHABLE: ${misses.join("; ")}` : "")
  );
  if (misses.length) broken.push({ id: d.id, misses });
}

if (broken.length) {
  assert.fail(
    `These written lines can never fire, because the duelist's deck cannot produce the moment:\n` +
      broken.map((b) => `  ${b.id}: ${b.misses.join("; ")}`).join("\n") +
      `\n\nA "play:<species>" line needs that species among their fifty cards. Fix the deck\n` +
      `theme in docs/private/story/DAGLINGS_CAMPAIGN_CAST.md or the resolver in scripts/build-campaign.mjs,\n` +
      `then re-run: npm run campaign`
  );
}

console.log(`campaign triggers ok — ${lines} written lines across 10 duelists, every one reachable`);
