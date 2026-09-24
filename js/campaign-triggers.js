/**
 * DAGLINGS — which dialogue triggers an action just fired.
 *
 * The campaign's `during` lines are keyed to moments in a duel — "on playing a
 * Pinchill", "on being hit in the face", "when their life gets low" — and this
 * is the one place that decides a moment happened.
 *
 * READ OFF THE STATE, NOT OFF THE LOG. The engine's log is prose written for a
 * person to read, and matching on it would mean that rewording "Rival attacks
 * directly" silently costs a line of dialogue that nobody would ever notice
 * missing. Everything below compares the state BEFORE an action with the state
 * AFTER it, which is what actually happened rather than what was said about it.
 *
 * A PURE FUNCTION IN ITS OWN FILE so it can be tested against real games
 * without a browser — scripts/campaign-triggers.test.mjs plays ten duels and
 * checks that the lines the docs wrote are lines that actually fire. It lived
 * inside js/battle-page.js first, where it could only ever have been tested by
 * playing a duel by hand.
 *
 * The trigger names are the dialogue doc's own, and scripts/build-campaign.mjs
 * fails if a doc line ever names one that is not in this set — so a written
 * line that can never be heard is caught at build time rather than never.
 */

/** Every trigger this module can produce, as a pattern. The build check's set. */
export const TRIGGERS =
  /^(play:[a-z-]+|lost:[a-z-]+|signature|attacked-direct|low-life|player-low-life|double-team|rush|reveal|freeze|drain|guard|burn|blocks|flip|shift)$/;

/** Life at or below this fires the low-life lines. */
export const LOW_LIFE = 15;

/**
 * @param {object} before   state before the action
 * @param {object} action   the action the engine accepted
 * @param {object} after    state after it
 * @param {object} duelist  the campaign duelist, for their signature card
 * @param {{ me: number, them: number }} seats  which seat is the duelist's
 * @returns {string[]} trigger names, in the order they happened
 */
export function triggersFor(before, action, after, duelist, seats) {
  const { me: them, them: you } = { me: seats.them, them: seats.me };
  const out = [];
  const theirs = (c) => c && c.owner === them;

  if (action.player === them && action.type === "play") {
    const c = after.cards[action.cardId] ?? before.cards[action.cardId];
    if (c) {
      out.push(`play:${c.species}`);

      /* The signature is a species AND, for the two that have one, a finish:
         Halloran's Terrorbyte is the RED one and Seraphine's Overvolt is the
         GOLD one. A plain Overvolt is not the Gauge. */
      const sig = duelist?.deck?.signature;
      const sigCard = duelist?.deck?.cards?.[sig?.index ?? -1];
      if (sig && c.species === sig.species) {
        const wantFinish = sigCard?.finish ?? "plain";
        if (wantFinish === "plain" || c.finish === wantFinish) out.push("signature");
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

  /* Their cards changing state. Checked on EVERY action, not only on theirs:
     a face-down card of theirs is revealed by YOUR attack, and a card of theirs
     dies on your turn as often as on their own. */
  for (const id in after.cards) {
    const now = after.cards[id];
    const was = before.cards[id];
    if (!theirs(now) || !was) continue;
    if (was.faceDown && !now.faceDown && now.zone === "board") {
      out.push("reveal");
      /* A trap that fired on being revealed — Barrelice and Clatter both
         Freeze the attacker, which is a line Kestrel Duane has written for. */
      if (was.ability?.trigger === "reveal" && was.ability.prim) out.push(was.ability.prim);
    }
    if (was.zone === "board" && now.zone === "grave") out.push(`lost:${now.species}`);
  }

  /* CROSSING the line, not being under it. Without the before-check these
     would fire on every action for the rest of the duel, and "each line at most
     once" would be the only thing stopping a duelist saying "Hm." forever. */
  if (after.players[them].life <= LOW_LIFE && before.players[them].life > LOW_LIFE) {
    out.push("low-life");
  }
  if (after.players[you].life <= LOW_LIFE && before.players[you].life > LOW_LIFE) {
    out.push("player-low-life");
  }

  return out;
}
