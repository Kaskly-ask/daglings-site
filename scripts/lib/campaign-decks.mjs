/**
 * DAGLINGS — the campaign's decks, for scripts/build-campaign.mjs.
 *
 * THE DECKS ARE DESIGNED, AND THE DOC IS THE DECKLIST. Each duelist's fifty
 * cards and rig come from their table in
 * docs/private/story/DESIGN_CAMPAIGN_DECKS.md — species and counts, fixed
 * signature rolls, deck-wide rules — and nothing here decides what is in a
 * deck. What is decided here is only what the tables leave open: the level and
 * split of each copy that is not fixed, rolled inside its band from a seed of
 * the duelist and the copy, so a deck is the same fifty cards every duel (these
 * are the cards a campaign duel is replayed with).
 *
 * The doc's "Transcription notes" say how a row is read; this file is that
 * reading. A name that is not on the roster, a level outside a band, a gold that
 * is not a gold roll, more than four of a species (a red counts with its blue),
 * a deck that is not fifty, or a rig the gear rules refuse is a PROBLEM, and the
 * build fails on it — a designed deck that cannot be played is a design bug,
 * reported, never quietly repaired.
 */

import { rollFor, isGoldRoll, isPurpleRoll, validateRoll } from "../../js/roll.js";
import { TRAPS, rigProblems } from "../../js/battle-engine.js";

/** RULES §7. */
const DECK_SIZE = 50;
const MAX_COPIES = 4;

/** The curve the build REPORTS (and the deck test checks the ends of). */
const CURVE = [3, 6, 9, 99];
const bucketOf = (level) => CURVE.findIndex((max) => level <= max);

/**
 * Split the doc into one section per duelist, keyed by the name before " — ".
 * @returns {Map<string, {n: number, head: string, body: string}>}
 */
export function parseDeckDoc(md) {
  const out = new Map();
  const text = md.replace(/\r\n/g, "\n");
  for (const chunk of text.split(/\n## /).slice(1)) {
    const head = chunk.split("\n")[0];
    const m = head.match(/^(\d+)\.\s+(.+?)\s+—/);
    if (!m) continue;
    out.set(m[2].trim(), { n: Number(m[1]), head, body: chunk.split(/\n---/)[0] });
  }
  return out;
}

const GEAR_BY_NAME = new Map(Object.entries(TRAPS).map(([k, t]) => [t.name.toLowerCase(), k]));

/** "Rime Lock ×2, Brine Trap, Tripwire" -> ["rimelock", "rimelock", "brinetrap", "tripwire"]. */
function parseRig(line, where, problems) {
  const rig = [];
  for (const raw of line.split(",")) {
    const part = raw.trim().replace(/\.$/, "");
    if (!part) continue;
    const m = part.match(/^(.+?)\s*[×x]\s*(\d+)$/);
    const name = (m ? m[1] : part).trim().toLowerCase();
    const n = m ? Number(m[2]) : 1;
    const key = GEAR_BY_NAME.get(name);
    if (!key) { problems.push(`${where}: rig gear "${part}" is not one of the twenty`); continue; }
    for (let i = 0; i < n; i++) rig.push(key);
  }
  for (const p of rigProblems(rig)) problems.push(`${where}: rig — ${p}`);
  return rig;
}

/** A signature note: level, finish, split, and how many copies. */
function parseSignature(note) {
  const text = note.replace(/\*\*signatures?\*\*:\s*/i, "");
  const level = Number(text.match(/level\s+(\d+)/i)?.[1] ?? NaN);
  const holo = /\bholo\b/i.test(text);
  const extreme = text.match(/extreme\s+(\d+)\s*\/\s*(\d+)/i);
  const trueExtreme = /true extreme/i.test(text);
  const count = /^\s*two\b/i.test(text) ? 2 : 1;
  return { level, holo, extreme: extreme ? [Number(extreme[1]), Number(extreme[2])] : null, trueExtreme, count };
}

/**
 * One designed deck.
 *
 * @param {object} duelist  { id, name }
 * @param {object} section  from parseDeckDoc
 * @returns the deck object campaign.json carries
 */
export function buildDesignedDeck(duelist, section, roster, problems) {
  const where = duelist.id;
  const byName = new Map(roster.map((sp) => [sp.name.toLowerCase(), sp]));
  if (!section) {
    problems.push(`${where}: no deck table in DESIGN_CAMPAIGN_DECKS.md for "${duelist.name}"`);
    return null;
  }
  const lines = section.body.split("\n");
  const prose = lines.filter((l) => !l.startsWith("|")).join(" ");
  const cap = Number(prose.match(/No card above level (\d+)/i)?.[1] ?? Infinity);
  const skewAttack = /stats skew to attack/i.test(prose);
  const rigLine = prose.match(/Rig:\s*(.+?\.)(\s|$)/)?.[1] ?? null;
  if (!rigLine) problems.push(`${where}: no "Rig:" line`);
  const rig = rigLine ? parseRig(rigLine, where, problems) : [];

  const cards = [];
  const signatures = [];
  const copies = new Map();

  for (const l of lines) {
    const m = l.match(/^\|\s*([^|]+?)\s*\|\s*(\d+)\s*\|\s*([^|]*)\|/);
    if (!m || /^Species$/i.test(m[1])) continue;
    const [, label, countText, noteRaw] = m;
    const note = noteRaw.trim();
    const tag = label.match(/\((red|gold|purple)\)/i)?.[1]?.toLowerCase() ?? null;
    const sp = byName.get(label.replace(/\s*\((red|gold|purple)\)/i, "").trim().toLowerCase());
    if (!sp) { problems.push(`${where}: "${label}" is not on the roster`); continue; }
    const count = Number(countText);
    copies.set(sp.id, (copies.get(sp.id) ?? 0) + count);
    const fixedLevel = Number(note.match(/(?:^|[\s,;])level\s+(\d+)/i)?.[1] ?? NaN);
    const sig = /\*\*signatures?\*\*/i.test(note) ? parseSignature(note) : null;

    for (let i = 0; i < count; i++) {
      let spec;
      const isSig = sig && i < sig.count;
      if (isSig) {
        const L = sig.level;
        let atk = L, def = L;
        if (sig.extreme) [atk, def] = sig.extreme;
        else if (sig.trueExtreme) [atk, def] = [2 * L, 0];
        const finish = tag ?? (sig.holo ? "holo" : "plain");
        spec = { species: sp.id, level: L, atk, def, finish };
      } else if (tag === "gold" && Number.isFinite(fixedLevel)) {
        spec = { species: sp.id, level: fixedLevel, atk: 2 * fixedLevel, def: 0, finish: "gold" };
      } else if (Number.isFinite(fixedLevel)) {
        spec = { species: sp.id, level: fixedLevel, atk: fixedLevel, def: fixedLevel, finish: tag ?? "plain" };
      } else {
        /* Rolled inside the band, under the deck's cap. Seeded by the duelist,
           the species and the copy; up to 64 attempts to land under a cap,
           deterministic because the attempt is part of the seed. */
        let roll = null;
        for (let attempt = 0; attempt < 64; attempt++) {
          const r = rollFor(sp, `campaign:${where}:${sp.id}:${tag ?? "blue"}:${i}:${attempt}`);
          if (r.level <= cap) { roll = r; break; }
        }
        if (!roll) { problems.push(`${where}: ${sp.id} cannot roll under the cap of ${cap}`); continue; }
        let { atk, def } = roll;
        if (skewAttack && def > atk) [atk, def] = [def, atk];
        spec = { species: sp.id, level: roll.level, atk, def, finish: tag ?? "plain" };
      }
      const errs = validateRoll(sp, spec);
      if (errs.length) problems.push(`${where}: ${label} at level ${spec.level} ${spec.atk}/${spec.def} — ${errs.join("; ")}`);
      if (spec.level > cap) problems.push(`${where}: ${label} at level ${spec.level} breaks "no card above level ${cap}"`);
      if (spec.finish === "gold" && !isGoldRoll(spec)) problems.push(`${where}: ${label} is printed gold but is not a gold roll (${spec.level}, ${spec.atk}/${spec.def})`);
      if (spec.finish === "purple" && !isPurpleRoll(spec)) problems.push(`${where}: ${label} is printed purple but is not a purple roll (${spec.level}, ${spec.atk}/${spec.def})`);
      if (isSig) signatures.push({ species: sp.id, index: cards.length });
      cards.push(spec);
    }
  }

  for (const [id, n] of copies) if (n > MAX_COPIES) problems.push(`${where}: ${n} copies of ${id} (at most ${MAX_COPIES}, reds counted with their blue)`);
  if (cards.length !== DECK_SIZE) problems.push(`${where}: the table is ${cards.length} cards, not ${DECK_SIZE}`);
  if (!signatures.length) problems.push(`${where}: no signature card`);

  const curve = CURVE.map(() => 0);
  for (const c of cards) curve[bucketOf(c.level)]++;
  return {
    placeholder: false,
    source: `docs/private/story/DESIGN_CAMPAIGN_DECKS.md §${section.n}`,
    size: cards.length,
    // The first signature in the table is THE signature the dialogue fires on.
    signature: signatures[0] ?? null,
    signatures,
    curve,
    rig,
    cards,
  };
}
