/**
 * DAGLINGS — the campaign's placeholder decks, for scripts/build-campaign.mjs.
 *
 * Each duelist's deck is generated from the theme the cast doc gives it, so
 * replacing a placeholder with a designed decklist is a data edit. Split out of
 * build-campaign.mjs; the drift check in `npm test` proves the output unchanged.
 */

import { rollFor, isGoldRoll, validateRoll } from "../../js/roll.js";

/** RULES §7. */
const DECK_SIZE = 50;

/* ======================================================================
   The prose the docs use that is not a species name

   The cast doc describes decks the way a person describes a deck — "the
   Wattson line", "Bedrock-type walls", "Guard walls". Those are not roster
   ids and no amount of regex makes them into roster ids, so they are written
   down here once, deliberately, where they can be read and argued with.

   WHAT IS *NOT* GUESSED: anything the doc names as a species. Those are matched
   against the roster by name and the build FAILS if one does not resolve, so a
   renamed creature breaks this loudly instead of quietly dropping out of
   somebody's deck.
   ====================================================================== */

/** Evolution lines, by the name of the card they start from. */
const LINES = {
  "carapip line": ["carapip", "carapace", "carapex"],
  "wattson line": ["wattson", "galvin", "overvolt"],
  "megabyte line": ["megabyte", "gigabyte", "terrorbyte"],
  "scalder line": ["scalder", "scaldra", "eruptide"],
  "kindling line": ["kindling", "forgeling", "forgekin"],
  "rublet line": ["rublet", "dredgill", "dredgmaw"],
};

/** Descriptions of a ROLE rather than of a card. */
const ROLES = {
  // Ground is the wall type (RULES §9: Ground→Guard). "Bedrock" is not a
  // roster name; in the cast doc it always appears as a stand-in for Ground.
  "bedrock-type walls": ["gravern", "thumper", "ruckus"],
  "bedrock types": ["gravern", "thumper", "ruckus"],
  "guard walls": ["gravern", "dredgmaw"],
  // Root is the Blocks type. "Wispire" is likewise not a roster name.
  "wispire-type": ["bramblet", "sapsik"],
  "blocks primitives": ["sapsik", "bramblet"],
  "freeze and reveal": ["barrelice", "clatter", "carapex"],
};

/**
 * Phrases that describe HOW a deck plays rather than what is in it.
 *
 * "double-team heavy", "all-attack rolls", "walls that never move" are not
 * cards and never will be, so they are not an unresolved species — they are
 * kept as `deck.style`, where a designed decklist can be checked against them
 * later. They earn their place in the data because two of them are the
 * difference between a deck that matches its duelist and one that does not:
 * the twins' `double-team` dialogue trigger needs a deck that can double-team,
 * and Seraphine says "this deck has no defence. None." out loud.
 */
const STYLE = [
  "double-team heavy",
  "all-attack rolls",
  "walls that never move",
  "one hammer",
  "freeze and reveal",
];

/** Which types a theme's filler comes from, by the words the theme opens with. */
const THEME_TYPES = {
  pell: ["Coolant"],
  "marrow-vey": ["Ground"],
  "odile-rask": ["Surge"],
  /* Root and Ground. Root alone would be a three-species pool — huskrit,
     bramblet, sapsik, none of whose bands reach past 7 — so a pure Root deck
     cannot put a single card above level 9 on the board and Tam would be the
     one rung on the ladder that cannot fight back. Ground is what Root beats
     (RULES §4), so walls to stall behind while the drain does its work is the
     natural second colour rather than an arbitrary one. */
  "brother-tam": ["Root", "Ground"],
  halloran: ["Heat"],
  "ilse-varga": ["Ground"],
  "colt-twins": ["Heat"],
  "seraphine-okoro": ["Surge"],
  "kestrel-duane": ["Coolant", "Surge"],
  /* Coolant only, even though his signature Forgekin is Heat. His theme is
     "walls that never move, one hammer" — ONE. Letting Heat into the filler
     pool gave him twenty Heat cards and turned the last duel on the ladder into
     a generic aggro deck; the Forgekin stays because the theme names it, and
     naming it is what keeps it in the pool. */
  "wren-achterberg": ["Coolant"],
};

/**
 * The signature card, and what it has to be.
 *
 * Three of these are named in the docs as the thing the duelist is known for,
 * and two of those carry a finish: Halloran freed the red Terrorbyte and
 * Seraphine freed the gold Overvolt, which are the same two cards the lore page
 * unlocks `named-rejected` and `named-gauge` for. The rest get the deck's
 * deepest card, which is the one a `signature` line would want to fire on.
 */
const SIGNATURES = {
  pell: { species: "barrelice" },
  "marrow-vey": { species: "thumper" },
  "odile-rask": { species: "kiwatt" },
  "brother-tam": { species: "bramblet" },
  halloran: { species: "terrorbyte", finish: "red" },
  "ilse-varga": { species: "dredgmaw" },
  "colt-twins": { species: "forgekin" },
  "seraphine-okoro": { species: "overvolt", finish: "gold" },
  "kestrel-duane": { species: "clatter" },
  "wren-achterberg": { species: "forgekin" },
};

/* ======================================================================
   The placeholder decks
   ====================================================================== */

/**
 * Resolve a deck theme into the species it names, with counts.
 *
 * Returns `{ named: Map<id, count>, unresolved: string[] }`. Anything the theme
 * says that is neither a roster name, an evolution line nor a listed role comes
 * back in `unresolved` and is REPORTED — a theme that mentions a creature this
 * cannot find is a theme that will silently build the wrong deck.
 */
function resolveTheme(theme, byName) {
  const named = new Map();
  const unresolved = [];
  const style = [];
  const add = (id, n) => named.set(id, Math.max(named.get(id) ?? 0, n));

  // Only the parenthesised part lists cards; the words before it are the style.
  const inner = (theme.match(/\((.+)\)\s*$/)?.[1] ?? theme).trim();

  for (const rawPart of inner.split(/[;,]/)) {
    let part = rawPart.trim();
    if (!part) continue;

    // `... x8` / `... ×3` — the count belongs to whatever precedes it.
    const count = part.match(/[x×]\s*(\d+)\s*$/i);
    const n = count ? Number(count[1]) : 1;
    if (count) part = part.slice(0, count.index).trim();

    const key = part.toLowerCase().replace(/^(?:the|a)\s+/, "").trim();

    /* A description of play style. Recorded, not resolved — and checked first,
       because "freeze and reveal" is both a style and a set of cards and the
       cards are what a deck is built from, so it has to reach ROLES as well. */
    if (STYLE.includes(key)) {
      style.push(key);
      if (!ROLES[key]) continue;
    }

    // An evolution line, named by its first card.
    const lineKey = Object.keys(LINES).find((k) => key.startsWith(k.replace(/ line$/, "")) && /\bline\b/.test(key));
    if (lineKey) {
      /* "Rublet line to Dredgmaw" means the whole line; "Wattson line to GOLD
         Overvolt" likewise. The "to X" is where it ends up, and it always ends
         at the line's top, so the whole line is right either way. */
      for (const id of LINES[lineKey]) add(id, n);
      continue;
    }

    if (ROLES[key]) {
      for (const id of ROLES[key]) add(id, n);
      continue;
    }

    // A plain species name, possibly with a finish shouted in front of it.
    const bare = key.replace(/^(red|gold|purple|holo)\s+/, "").replace(/[^a-z-]/g, "");
    if (byName.has(bare)) { add(byName.get(bare), n); continue; }

    // A role phrase that carries a type word — "Bedrock-type walls" variants.
    const role = Object.keys(ROLES).find((k) => key.includes(k.split(" ")[0]));
    if (role) { for (const id of ROLES[role]) add(id, n); continue; }

    unresolved.push(part);
  }
  return { named, unresolved, style };
}

/**
 * The curve a 50-card deck wants.
 *
 * Blocks come in at `blocksPerTurn` (2) and a card costs its level, so a deck
 * whose cards are mostly deep is a deck that sits in hand for six turns doing
 * nothing. This is the same principle as the generated deck in js/battle-pool.js
 * — "a second copy of the fifteen cheapest, so the early turns have something to
 * spend two blocks on" — written as an explicit target because these decks are
 * themed and cannot simply take the cheapest thing on the roster.
 */
const CURVE = [
  { max: 3, want: 16 },   // turns 1-3
  { max: 6, want: 16 },   // the middle
  { max: 9, want: 11 },
  { max: 99, want: 7 },   // what the game is played to reach
];

const bucketOf = (level) => CURVE.findIndex((b) => level <= b.max);

/**
 * One deck. Deterministic: the same doc produces the same fifty cards forever,
 * which matters because these are the cards a campaign duel is replayed with.
 */
export function buildDeck(duelist, theme, roster, byName, problems) {
  const byId = new Map(roster.map((sp) => [sp.id, sp]));
  const { named, unresolved, style } = resolveTheme(theme, byName);
  for (const u of unresolved) {
    problems.push(`${duelist}: deck theme mentions "${u}", which is not a species, a line or a listed role`);
  }

  const sig = SIGNATURES[duelist];
  if (!sig) problems.push(`${duelist}: no signature card is declared`);
  if (sig && !byId.has(sig.species)) problems.push(`${duelist}: signature "${sig.species}" is not on the roster`);
  if (sig && !named.has(sig.species)) named.set(sig.species, Math.max(1, named.get(sig.species) ?? 1));

  /* The filler pool: the theme's own types, plus anything the theme named, so a
     Coolant deck with one Surge card in it can still draw more of both. */
  const types = THEME_TYPES[duelist] ?? [];
  const pool = roster
    .filter((sp) => types.includes(sp.type) || named.has(sp.id))
    .map((sp) => sp.id);
  if (!pool.length) problems.push(`${duelist}: nothing in the roster matches this theme`);

  const cards = [];
  const filled = CURVE.map(() => 0);

  /** Roll a card, steering the level into `bucket` where the band allows. */
  const make = (speciesId, bucket, finish) => {
    const sp = byId.get(speciesId);
    let best = null;
    /* Up to 24 seeded attempts to land in the wanted bucket, then take the
       closest. Deterministic because the attempt index is part of the seed. */
    for (let attempt = 0; attempt < 24; attempt++) {
      const roll = rollFor(sp, `campaign:${duelist}:${speciesId}:${cards.length}:${attempt}`);
      if (bucket == null || bucketOf(roll.level) === bucket) { best = roll; break; }
      if (!best) best = roll;
    }
    const spec = { species: speciesId, level: best.level, atk: best.atk, def: best.def, finish: finish ?? "plain" };
    const errs = validateRoll(sp, best);
    if (errs.length) problems.push(`${duelist}: ${speciesId} rolled illegally — ${errs.join("; ")}`);
    cards.push(spec);
    filled[bucketOf(best.level)]++;
    return spec;
  };

  // ---- the cards the doc names, at the counts it gives them ---------------
  for (const [id, n] of named) {
    for (let i = 0; i < n && cards.length < DECK_SIZE; i++) make(id, null);
  }

  // ---- fill to fifty, steering the curve ----------------------------------
  /* Which bucket is furthest from its target decides the next card, and the
     species is whichever of the theme's own can reach that bucket and has the
     FEWEST COPIES SO FAR.

     Round-robin rather than a random draw, and that is not a detail: picking
     uniformly at random gave Brother Tam fourteen Bramblets and thirteen cards
     above level 8, because a small pool sampled fifty times clumps badly. A
     deck that is a quarter one creature is not a themed deck, it is an
     accident. Ties break on roster order, so the result is stable. */
  const count = new Map(pool.map((id) => [id, 0]));
  for (const c of cards) count.set(c.species, (count.get(c.species) ?? 0) + 1);

  let guard = 0;
  while (cards.length < DECK_SIZE && guard++ < 500) {
    let bucket = 0;
    let worst = -Infinity;
    CURVE.forEach((b, i) => {
      const short = b.want - filled[i];
      if (short > worst) { worst = short; bucket = i; }
    });
    const lo = bucket === 0 ? 1 : CURVE[bucket - 1].max + 1;
    const hi = CURVE[bucket].max;
    const reachable = pool.filter((id) => {
      const b = byId.get(id).band;
      return b.max >= lo && b.min <= hi;
    });
    const from = reachable.length ? reachable : pool;
    let pick = from[0];
    for (const id of from) if ((count.get(id) ?? 0) < (count.get(pick) ?? 0)) pick = id;
    make(pick, reachable.length ? bucket : null);
    count.set(pick, (count.get(pick) ?? 0) + 1);
  }

  // ---- the signature, made into what it has to be -------------------------
  let signatureIndex = -1;
  if (sig) {
    signatureIndex = cards.findIndex((c) => c.species === sig.species);
    if (signatureIndex < 0) {
      cards[cards.length - 1] = { species: sig.species, level: 0, atk: 0, def: 0, finish: "plain" };
      signatureIndex = cards.length - 1;
    }
    const sp = byId.get(sig.species);
    if (sig.finish === "gold") {
      /* RULES §3b: gold is not a finish you roll, it is what a RED is called
         once the individual under it is level 10-15 with a true extreme split.
         So the card has to actually be one, or the name on it is a lie. */
      const level = Math.min(15, Math.max(10, sp.band.max));
      cards[signatureIndex] = { species: sig.species, level, atk: 2 * level, def: 0, finish: "gold" };
      if (!isGoldRoll(cards[signatureIndex])) {
        problems.push(`${duelist}: the gold signature does not satisfy isGoldRoll`);
      }
    } else if (sig.finish) {
      const roll = rollFor(sp, `campaign:${duelist}:signature`);
      cards[signatureIndex] = { species: sig.species, ...roll, finish: sig.finish };
    }
  }

  if (cards.length !== DECK_SIZE) problems.push(`${duelist}: built ${cards.length} cards, not ${DECK_SIZE}`);

  /* A deck with nothing at the top of the curve cannot win a long game, and a
     deck with nothing at the bottom cannot survive a short one. Both are
     failures of the theme rather than of the generator — the fix is a wider
     type list above, or a real decklist — so both are reported. */
  if (!filled[CURVE.length - 1]) {
    problems.push(`${duelist}: no card above level ${CURVE[CURVE.length - 2].max} — this deck cannot close a game`);
  }
  if (filled[0] < 8) {
    problems.push(`${duelist}: only ${filled[0]} cards at level 1-${CURVE[0].max} — nothing to play on turn one`);
  }

  const curve = CURVE.map((b, i) => filled[i]);
  return {
    placeholder: true,
    theme,
    style,
    size: cards.length,
    signature: sig ? { species: sig.species, index: signatureIndex } : null,
    curve,
    cards,
  };
}
