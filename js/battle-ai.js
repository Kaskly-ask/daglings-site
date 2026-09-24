/**
 * DAGLINGS — opponent AI.
 *
 * Returns ONE legal action at a time, so the caller can pace it, animate it,
 * and later swap it for a network transport without the engine noticing: the
 * remote player's signed actions go through the same dispatch().
 *
 * It reads only what its own player can see — never a face-down card's stats
 * and never the opponent's hand. That restraint is not politeness; it is what
 * keeps the AI honest when the same code runs against a human.
 */

import * as E from "./battle-engine.js";

export function next(s, p) {
  const me = s.players[p], opp = s.players[1 - p];
  const C = (id) => s.cards[id];
  const mine = me.board.map(C), theirs = opp.board.map(C);
  const faceUpEnemies = theirs.filter((t) => !t.faceDown);
  if (s.phase === 'draw' && s.discardDue == null) return { type: 'draw', player: p };
  if (s.discardDue === p) {
    // Toss the card furthest from being playable; ties → lowest level.
    const hand = me.hand.map(C).sort((x, y) => (y.level - me.bank) - (x.level - me.bank));
    const far = hand[0].level - me.bank > 4 ? hand[0] : hand[hand.length - 1];
    return { type: 'discard', player: p, cardId: far.id };
  }
  const ok = (a) => (a.type === 'play' ? !E.checkPlay(s, a) : a.type === 'attack' ? !E.checkAttack(s, a) : !E.checkChangeMode(s, a));

  const boardFull = mine.length >= E.CONFIG.maxBoard;
  const bigInHand = me.hand.map(C).some((h) => h.level <= me.bank && h.level > Math.min(...mine.map((c) => c.level)));
  // Board clogged with weak cards while a better one waits: wake the weakest and throw it away.
  if (boardFull && bigInHand) {
    const weakest = mine.slice().sort((x, y) => x.level - y.level)[0];
    if (weakest.mode === 'defense') {
      const a = { type: 'changeMode', player: p, cardId: weakest.id };
      if (ok(a)) return a;
    }
  }
  // 1. Wake up defenders that are really attackers.
  for (const c of mine) {
    if (c.mode === 'defense' && E.effAtk(c) >= E.effDef(c) + 2) {
      const a = { type: 'changeMode', player: p, cardId: c.id };
      if (ok(a)) return a;
    }
  }

  // 2. Play a card.
  const play = choosePlay(s, p, mine, theirs, faceUpEnemies, ok);
  if (play) return play;

  // 3. Attack.
  const attackers = mine.filter((c) => !E.attackReason(s, c));
  if (attackers.length) {
    if (!theirs.length) {
      const c = attackers.sort((x, y) => E.effAtk(y) - E.effAtk(x))[0];
      return { type: 'attack', player: p, attackers: [c.id], target: 'player' };
    }
    const tNum = (t) => (t.mode === 'attack' ? E.effAtk(t) : E.effDef(t));
    const byValue = faceUpEnemies.slice().sort((x, y) => y.level - x.level);
    const weakFirst = attackers.slice().sort((x, y) => E.effAtk(x) - E.effAtk(y));
    // Clean single kills (attacker survives).
    for (const t of byValue) for (const c of weakFirst) {
      if (E.modAtk(c, t.type).val > tNum(t)) return { type: 'attack', player: p, attackers: [c.id], target: t.id };
    }
    // Even trades against bigger attack-mode cards.
    for (const t of byValue) if (t.mode === 'attack') for (const c of weakFirst) {
      if (E.modAtk(c, t.type).val === tNum(t) && t.level >= c.level) return { type: 'attack', player: p, attackers: [c.id], target: t.id };
    }
    // Double-teams.
    if (attackers.length >= 2) for (const t of byValue) {
      if (E.hasGuard(t)) continue;
      let best = null;
      for (let i = 0; i < attackers.length; i++) for (let j = i + 1; j < attackers.length; j++) {
        const sum = E.modAtk(attackers[i], t.type).val + E.modAtk(attackers[j], t.type).val;
        if (sum > tNum(t) && (!best || sum < best.sum)) best = { sum, ids: [attackers[i].id, attackers[j].id] };
      }
      if (best) return { type: 'attack', player: p, attackers: best.ids, target: t.id };
    }
    // Probe face-down cards with a big hitter.
    const hidden = theirs.filter((t) => t.faceDown);
    if (hidden.length) {
      const big = attackers.slice().sort((x, y) => E.effAtk(y) - E.effAtk(x))[0];
      const threshold = boardFull ? 1 : s.turn > 20 ? 4 : faceUpEnemies.length ? 9 : 6;
      if (E.effAtk(big) >= threshold) return { type: 'attack', player: p, attackers: [big.id], target: hidden[0].id };
    }
    // Clogged board: throw the weakest attacker at the softest target to free a slot either way.
    if (boardFull && bigInHand) {
      const c = attackers.slice().sort((x, y) => x.level - y.level)[0];
      const soft = theirs.slice().sort((x, y) => (x.faceDown ? 99 : tNum(x)) - (y.faceDown ? 99 : tNum(y)))[0];
      return { type: 'attack', player: p, attackers: [c.id], target: soft.id };
    }
  }

  // 4. Pull threatened attackers back into defense.
  const threat = Math.max(0, ...faceUpEnemies.filter((t) => t.mode === 'attack').map(E.effAtk));
  for (const c of mine) {
    if (c.mode === 'attack' && E.effAtk(c) < threat && E.effDef(c) > E.effAtk(c)) {
      const a = { type: 'changeMode', player: p, cardId: c.id };
      if (ok(a)) return a;
    }
  }
  return { type: 'endTurn', player: p };
}

function choosePlay(s, p, mine, theirs, faceUpEnemies, ok) {
  const me = s.players[p];
  const hand = me.hand.map((id) => s.cards[id]);
  const sacFor = (c) => { const ids = E.evoCandidates(s, p, c); return ids.length ? ids.map((id) => s.cards[id]).sort((x, y) => x.level - y.level)[0].id : null; };
  const baseCost = (c) => (sacFor(c) ? E.CONFIG.evolveCost(c.level) : c.level);
  const affordable = hand.filter((c) => baseCost(c) <= me.bank).sort((a, b) => b.level - a.level);
  if (!affordable.length) return null;
  // Bank for a big card that becomes affordable next turn.
  const maxL = Math.max(...hand.map((c) => c.level));
  if (maxL > me.bank && maxL <= me.bank + 2 && maxL - affordable[0].level >= 4 && !hand.some((c) => c.level === maxL && sacFor(c))) return null;

  for (const c of affordable) {
    const ab = c.ability;
    const trap = ab && ab.trigger === 'reveal';
    const mode = !trap && E.effAtk(c) >= E.effDef(c) ? 'attack' : 'defense';
    // Defense goes face-down to hide the wall; big attackers go face-down to hide the threat.
    const a = { type: 'play', player: p, cardId: c.id, mode, faceDown: mode === 'defense' || c.level >= 6, rush: false, useAbility: false, target: null, sacrifice: sacFor(c) };
    if (ab && ab.trigger === 'play') {
      const target = pickTarget(s, p, c, ab, faceUpEnemies, theirs);
      const worth = ab.prim === 'blocks' && ab.mode !== 'gain' ? s.players[1 - p].bank > 0 : true;
      if (worth && target !== undefined) {
        const withAb = { ...a, faceDown: false, useAbility: true, target };
        if (ok(withAb)) Object.assign(a, withAb);
      }
    }
    if (mode === 'attack') {
      const r = { ...a, rush: true, faceDown: false };
      const hits = !theirs.length || faceUpEnemies.some((t) => E.modAtk(c, t.type).val > (t.mode === 'attack' ? E.effAtk(t) : E.effDef(t)));
      if (hits && ok(r)) return r;
    }
    if (ok(a)) return a;
  }
  return null;
}

// Returns a target id, null (no target needed), or undefined (don't use).
function pickTarget(s, p, c, ab, faceUpEnemies, theirs) {
  if (!E.needsTarget(ab)) return null;
  const ts = E.playTargets(s, p, ab).map((id) => s.cards[id]);
  if (!ts.length) return undefined;
  const attackersUp = ts.filter((t) => !t.faceDown && t.mode === 'attack').sort((x, y) => E.effAtk(y) - E.effAtk(x));
  switch (ab.prim) {
    case 'flip': case 'freeze':
      if (attackersUp.length) return attackersUp[0].id;
      return ab.prim === 'flip' ? (ts.find((t) => t.faceDown) || ts[0]).id : undefined;
    case 'reveal': return ts[0].id;
    case 'shift': {
      const sorted = ts.slice().sort((x, y) => y.level - x.level);
      const pick = ab.n > 0 ? sorted.find((t) => t.owner === p) : sorted.find((t) => t.owner !== p);
      return pick ? pick.id : undefined;
    }
    default: return ts.slice().sort((x, y) => (x.faceDown ? 0 : y.level) - (y.faceDown ? 0 : x.level))[0].id;
  }
}
