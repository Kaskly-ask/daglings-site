/**
 * DAGLINGS — catalogue titles.
 *
 * ==========================================================================
 * COMPLETING THE CATALOGUE GRANTS A NAME. IT NEVER GRANTS A CARD.
 * ==========================================================================
 *
 * This is the one collection mechanic a regulator has explicitly outlawed, and
 * it is worth knowing the case rather than the slogan.
 *
 * On 18 May 2012 Japan's Consumer Affairs Agency ruled that "complete gacha" —
 * kompu gacha — is prohibited "card matching" under the Act against
 * Unjustifiable Premiums and Misleading Representations, effective 1 July 2012.
 * The banned shape is precise: awarding a PRIZE for completing a SET of RANDOM
 * items. GREE's and DeNA's shares fell more than 20% around the reports. Lexology
 * notes it was an interpretation of an existing premiums law rather than a
 * gambling ban, which is why it bites on a product that is not gambling.
 *
 * Daglabs is a set. Packs are random. Packs are paid. So the only thing standing
 * between this catalogue and the one mechanic with a written prohibition against
 * it is that completing it must not pay out anything of value.
 *
 * docs/private/ops/RESEARCH_TCG_RETENTION.md rec 14 is the design that follows: track
 * completion per species and per finish, reward it with **cosmetic titles and
 * lore**, and never with a minted or valuable prize.
 *
 * ==========================================================================
 * SO THE TITLES ARE DERIVED, NOT GRANTED, AND THAT IS THE ENFORCEMENT.
 * ==========================================================================
 *
 * A title is a pure function of what the wallet has discovered. There is no
 * "award" step, nothing is written anywhere when one is earned, and there is no
 * claim endpoint — so there is no code path from completion to a mint, and none
 * can be added here without deleting this file's whole shape. Compare
 * js/campaign.js, where beating a duelist DOES mint a card and therefore needs a
 * server, a replayable match log and a client whose win state is never trusted.
 * None of that machinery exists here because none of it is needed: a title is
 * worth nothing, so nobody has any reason to lie about one.
 *
 * It also means a title cannot go stale or be lost. Trade a card away and
 * js/discovery.js still remembers you mined it, so the title holds — which is
 * the same rule the catalogue itself follows.
 *
 * Pure, DOM-free and node-importable, so scripts/titles.test.mjs can assert all
 * of the above.
 */

/* --------------------------------------------------------------- the titles --
   Written in the cataloguer's register — DAGLINGS_LORE.md §11 puts "researchers
   / cataloguers documenting the tangled" in the world, and Daglabs is their
   surface. None of these reuses a campaign duelist's role (Archivist,
   Cartographer, Miner, LabTech, Monk, RigOperator) so a player's title cannot be
   mistaken for a character.

   NO TITLE NAMES A QUANTITY OF MONEY, a price, or a rarity's value. They name
   what was seen. */

/** Milestones on the count of species ever held. */
const COUNT_TITLES = [
  { at: 1, title: "First Sighting", why: "held a Dagling" },
  { at: 5, title: "Tangle-Watcher", why: "held five species" },
  { at: 12, title: "Catalogue Hand", why: "held twelve species" },
  { at: 24, title: "Deep Surveyor", why: "held twenty-four species" },
];

/**
 * Titles for holding a finish at all. Not for completing anything — these are
 * "you have seen one of these", which is a fact about a card rather than about a
 * set, and so is nowhere near the kompu gacha shape.
 */
const FINISH_TITLES = {
  holo: { title: "Foil-Struck", why: "held a holo" },
  red: { title: "Saw It Run Red", why: "held a red" },
  gold: { title: "Held a Gold", why: "held a gold" },
  purple: { title: "Held the Sixteen", why: "held a purple — a red at the chain's widest" },
};

/** Every species of one type. */
const typeTitle = (type) => `${type} Cataloguer`;

/** The whole catalogue. */
const FULL_TITLE = "Keeper of the Catalogue";

/**
 * What this wallet has earned.
 *
 * @param {Array<{id: string, type: string}>} species  the roster
 * @param {Map<string, {discovered: boolean, finishes: Set<string>}>} standings
 *   from js/discovery.js. A species absent from the map is undiscovered.
 * @returns {{
 *   titles: Array<{title: string, why: string}>,
 *   discovered: number,
 *   total: number,
 *   byType: Array<{type: string, held: number, total: number, complete: boolean}>,
 *   byFinish: Array<{finish: string, held: boolean}>,
 *   complete: boolean
 * }}
 */
export function titlesFor(species, standings) {
  const held = (id) => standings?.get(id)?.discovered === true;
  const discovered = species.filter((s) => held(s.id)).length;
  const total = species.length;

  /* Every finish this wallet has ever held, across all species. */
  const finishes = new Set();
  for (const s of species) {
    for (const f of standings?.get(s.id)?.finishes ?? []) finishes.add(f);
  }

  /* Types in roster order rather than alphabetical, so the panel reads the same
     way as the filter row on the page. */
  // A provisional species with no type yet belongs to no type's set.
  const types = [...new Set(species.map((s) => s.type).filter(Boolean))];
  const byType = types.map((type) => {
    const of = species.filter((s) => s.type === type);
    const n = of.filter((s) => held(s.id)).length;
    return { type, held: n, total: of.length, complete: n === of.length && of.length > 0 };
  });

  const titles = [];
  for (const m of COUNT_TITLES) {
    if (discovered >= m.at) titles.push({ title: m.title, why: m.why });
  }
  for (const [finish, t] of Object.entries(FINISH_TITLES)) {
    if (finishes.has(finish)) titles.push({ title: t.title, why: t.why });
  }
  for (const t of byType) {
    if (t.complete) {
      titles.push({ title: typeTitle(t.type), why: `held every ${t.type} Dagling` });
    }
  }
  const complete = total > 0 && discovered === total;
  if (complete) titles.push({ title: FULL_TITLE, why: "held every species in the catalogue" });

  return {
    titles,
    discovered,
    total,
    byType,
    byFinish: Object.keys(FINISH_TITLES).map((finish) => ({
      finish,
      held: finishes.has(finish),
    })),
    complete,
  };
}

/**
 * The sentence the panel prints about what completion is worth.
 *
 * IT SAYS SO OUTRIGHT rather than leaving it to be inferred. A catalogue with a
 * completion tracker and no statement about the payout is a catalogue that looks
 * like it is building toward one, and a player who assumes a prize is coming has
 * been misled by omission. Saying "there is no prize" is also the thing that
 * makes the tracker safe to have at all.
 */
export const COMPLETION_NOTE =
  "Titles are cosmetic. Completing a set of the catalogue mints nothing, " +
  "unlocks no card and changes nothing in a duel — the reward for filling " +
  "Daglabs is the filled Daglabs, and a name for having done it.";

export { FULL_TITLE, typeTitle };
