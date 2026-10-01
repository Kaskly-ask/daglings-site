/**
 * DAGLINGS — which dialogue triggers an action just fired, and which ONE bark
 * gets said.
 *
 * The campaign's `during` lines are keyed to moments in a duel — "on playing a
 * Pinchill", "on being hit in the face", "when their life gets low" — and this
 * is the one place that decides a moment happened, and the one place that
 * decides which of the lines it earned is actually heard.
 *
 * READ OFF THE STATE, NOT OFF THE LOG. The engine's log is prose written for a
 * person to read, and matching on it would mean that rewording "Rival attacks
 * directly" silently costs a line of dialogue that nobody would ever notice
 * missing. Everything below compares the state BEFORE an action with the state
 * AFTER it, which is what actually happened rather than what was said about it.
 *
 * A BARK NEVER NAMES A FACE-DOWN CARD. `play:<species>` and `signature` fire
 * when the card is FACE-UP — played face-up, or revealed later — and never for
 * a face-down play. A duelist saying "Careful, that one's Dennis" as a card goes
 * down face-down tells the player exactly which card it is, which is the one
 * thing a face-down card may never say (CLAUDE.md, "A card back may never say
 * which card it is"). It did, until this file was changed.
 *
 * BARKS DECIDE NOTHING. They are read off the state, they never enter the match
 * log, and nothing downstream reads them — so the selection below may use the
 * player's progress (which duel this is, which first-ever lines have been
 * heard) without touching replayability. `idle` is the page's timer and is the
 * only clock anywhere in this system for the same reason.
 *
 * A PURE MODULE so it can be tested against real games without a browser —
 * scripts/campaign-triggers.test.mjs. The trigger names are the dialogue doc's
 * own, and scripts/build-campaign.mjs fails if a doc line ever names one that
 * is not in TRIGGERS, so a line that can never be heard is caught at build time.
 * The firing rules are the doc's "Firing rules", in the same order.
 */

/** Every trigger a doc line may name, as a pattern. The build check's set. */
export const TRIGGERS =
  /^(start|idle|signature|play:[a-z0-9-]+|lost:[a-z0-9-]+|lost|kill|player-wide|red-enters|finishing-blow|attacked-direct|low-life|player-low-life|double-team|rush|reveal|freeze|drain|guard|burn|blocks|flip|shift)$/;

/** Flags a doc line may carry, `- low-life [first-ever] → …`. */
export const FLAGS = ["first-ever"];

/** The rematch pool's keys, in the doc's order. See `rematchState` in js/campaign.js. */
export const REMATCH_STATES = ["lost-1", "lost-3", "beaten"];

/** Life at or below this fires the low-life lines: a quarter of 50. */
export const LOW_LIFE = 12;

/** A card of yours at this level or higher is a wide one. */
export const WIDE_LEVEL = 10;

/** Seconds of the player's turn with nothing done before `idle`. Page-side. */
export const IDLE_SECONDS = 45;

/** Finishes that came out of a red block. Gold and purple are reds (RULES §3b, §3c). */
const RED_FINISHES = new Set(["red", "gold", "purple"]);

/** Face-up on the board now, and was not a moment ago: played face-up, or revealed. */
function surfaced(was, now) {
  if (!now || now.zone !== "board" || now.faceDown) return false;
  return !was || was.zone !== "board" || !!was.faceDown;
}

/**
 * Is this card the duelist's signature? The species AND, for the two that have
 * one, the finish: Halloran's Terrorbyte is the RED one and Seraphine's
 * Overvolt is the GOLD one. A plain Overvolt is not the Gauge.
 */
function isSignature(c, duelist) {
  const sig = duelist?.deck?.signature;
  if (!sig || c.species !== sig.species) return false;
  const want = duelist?.deck?.cards?.[sig.index ?? -1]?.finish ?? "plain";
  return want === "plain" || c.finish === want;
}

/**
 * @param {object} before   state before the action
 * @param {object} action   the action the engine accepted
 * @param {object} after    state after it
 * @param {object} duelist  the campaign duelist, for their signature card
 * @param {{ me: number, them: number }} seats  me = the player's seat, them = the duelist's
 * @returns {string[]} trigger names, in the order they happened
 */
export function triggersFor(before, action, after, duelist, seats) {
  const them = seats.them;
  const you = seats.me;
  const out = [];

  if (action.player === them && action.type === "play") {
    const c = after.cards[action.cardId] ?? before.cards[action.cardId];
    if (c) {
      /* Face-up only — see the header. A face-down card is announced when it
         is revealed, by the loop below, and not a moment before. */
      if (!c.faceDown) {
        out.push(`play:${c.species}`);
        if (isSignature(c, duelist)) out.push("signature");
      }

      if (action.rush) out.push("rush");

      /* An ability that actually fired. A face-down card does not fire its
         on-play ability (RULES §7), and these lines are about the effect
         landing, not about the card being in the deck. */
      const prim = c.ability?.prim;
      if (prim && !c.faceDown) {
        if (c.ability.trigger === "static") out.push(prim);
        else if (c.ability.trigger === "play" && action.useAbility) {
          // The Root primitive is called Blocks in the rules and Drain in the
          // dialogue, because that is what it does to you.
          out.push(prim === "blocks" ? "drain" : prim);
        }
      }
    }
  }

  if (action.player === them && action.type === "attack") {
    if ((action.attackers ?? []).length > 1) out.push("double-team");
    if (action.target === "player" && after.players[you].life < before.players[you].life) {
      out.push("attacked-direct");
    }
  }

  /* Cards changing state. Checked on EVERY action, not only on theirs: a
     face-down card of theirs is revealed by YOUR attack, and a card of theirs
     dies on your turn as often as on their own. */
  for (const id in after.cards) {
    const now = after.cards[id];
    const was = before.cards[id];
    if (!now) continue;
    const theirs = now.owner === them;
    const yours = now.owner === you;

    if (theirs && was && was.faceDown && !now.faceDown && now.zone === "board") {
      out.push("reveal");
      /* Revealed is when it may be named; the face-down play said nothing. */
      out.push(`play:${now.species}`);
      if (isSignature(now, duelist)) out.push("signature");
      /* A trap that fired on being revealed — Barrelice and Clatter both
         Freeze the attacker, which is a line Kestrel Duane has written for. */
      if (was.ability?.trigger === "reveal" && was.ability.prim) out.push(was.ability.prim);
    }

    /* A red, of either side, the moment it can be seen. */
    if (surfaced(was, now) && RED_FINISHES.has(now.finish)) out.push("red-enters");

    /* A wide card of yours, the moment it can be seen. Its level is public only
       once it is face-up, so a face-down play of one says nothing. */
    if (yours && surfaced(was, now) && (now.level ?? 0) >= WIDE_LEVEL) out.push("player-wide");

    if (was && was.zone === "board" && now.zone === "grave") {
      if (theirs) out.push(`lost:${now.species}`, "lost");
      else if (yours) out.push("kill");
    }
  }

  /* CROSSING the line, not being under it. Without the before-check these
     would fire on every action for the rest of the duel. */
  if (after.players[them].life <= LOW_LIFE && before.players[them].life > LOW_LIFE) {
    out.push("low-life");
  }
  if (after.players[you].life <= LOW_LIFE && before.players[you].life > LOW_LIFE) {
    out.push("player-low-life");
  }

  if (after.winner === them && before.winner == null) out.push("finishing-blow");

  return out;
}

/* ======================================================================
   Which bark is said — the dialogue doc's firing rules
   ====================================================================== */

/** Rule 3's tiers. Lower is more specific and wins. */
const TIER = {
  "finishing-blow": 1, signature: 1, "red-enters": 1, "low-life": 1, "player-low-life": 1,
  reveal: 3, freeze: 3, drain: 3, guard: 3, burn: 3, flip: 3, shift: 3, blocks: 3, rush: 3,
  "double-team": 3, "attacked-direct": 3,
  "player-wide": 4, kill: 4, lost: 4,
  start: 5, idle: 5,
};
export const tierOf = (t) => TIER[t] ?? (/^(play|lost):/.test(t) ? 2 : 4);

/** Rule 5. `lost` and `lost:<species>` share one budget. */
const groupOf = (t) => (t === "lost" || t.startsWith("lost:") ? "lost" : t);
const ONCE = new Set(["start", "idle", "player-wide", "red-enters", "finishing-blow", "low-life", "player-low-life"]);
const CAP = { signature: 2, lost: 3, kill: 2 };
const SPACING = { lost: 2, kill: 2 };

/** A fresh duel's memory. One per duel; thrown away when it ends. */
export const newBarkMemory = () => ({ said: new Set(), lastTurn: null, count: {}, lastAt: {} });

/**
 * Pick the one line this moment earns, or null.
 *
 * @param {string[]} fired   triggers from one action, in the order they happened
 * @param {object[]} during  the duelist's `scenes.during`
 * @param {object} mem       newBarkMemory(), for this duel
 * @param {object} ctx
 * @param {number} ctx.turn          the engine's turn counter
 * @param {number} [ctx.rotation]    duels played against this duelist before this one
 * @param {Set<string>} [ctx.heard]  triggers whose [first-ever] line has been said, ever
 * @returns {{ index: number, entry: object, trigger: string } | null}
 */
export function pickBark(fired, during, mem, ctx) {
  const heard = ctx.heard ?? new Set();
  const order = fired
    .map((t, i) => ({ t, i }))
    .sort((a, b) => tierOf(a.t) - tierOf(b.t) || a.i - b.i)
    .map((x) => x.t);

  for (const t of order) {
    // Rule 1: one bark per turn, except the one the duel ends on.
    if (mem.lastTurn === ctx.turn && t !== "finishing-blow") continue;

    // Rule 5: caps and spacing.
    const g = groupOf(t);
    const n = mem.count[g] ?? 0;
    if (ONCE.has(g) && n >= 1) continue;
    if (CAP[g] != null && n >= CAP[g]) continue;
    if (SPACING[g] != null && mem.lastAt[g] != null && ctx.turn - mem.lastAt[g] < SPACING[g]) continue;

    const pool = [];
    during.forEach((entry, index) => {
      if (entry.trigger === t) pool.push({ entry, index });
    });
    // Rule 4: nothing here, so a more general trigger in `fired` may speak.
    if (!pool.length) continue;

    // The [first-ever] line pre-empts its pool until it has been said once.
    const first = pool.find((p) => p.entry.flag === "first-ever" && !heard.has(t) && !mem.said.has(p.index));
    if (first) return { ...first, trigger: t };

    // Rule 6: the first unsaid line, from a start point that rotates per duel.
    const plain = pool.filter((p) => p.entry.flag !== "first-ever");
    const k = plain.length ? (ctx.rotation ?? 0) % plain.length : 0;
    for (let j = 0; j < plain.length; j++) {
      const p = plain[(k + j) % plain.length];
      if (!mem.said.has(p.index)) return { ...p, trigger: t };
    }
    // Rule 2 and 4: this pool is spent for the duel; fall through.
  }
  return null; // Rule 7: nothing could speak, and nothing is queued.
}

/** Record that a pick was said. Returns true if it was a [first-ever] line. */
export function noteBark(mem, pick, turn) {
  const g = groupOf(pick.trigger);
  mem.said.add(pick.index);
  mem.lastTurn = turn;
  mem.count[g] = (mem.count[g] ?? 0) + 1;
  mem.lastAt[g] = turn;
  return pick.entry.flag === "first-ever";
}
