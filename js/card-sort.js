/**
 * DAGLINGS — one sort order for cards, everywhere.
 *
 * My cards, the deck builder's collection pane and its deck pane all show the
 * same wallet from different angles, and a card that is third in one list and
 * thirtieth in another is a card you cannot find twice. So the comparators
 * live here and every list imports them.
 *
 * The DEFAULT is name A–Z, then level descending, then finish. Name first
 * because looking for a card means looking for a creature — you know what it
 * is called before you know what level it rolled. Level descending inside a
 * name because the copies of one species are told apart by their roll, and
 * the big one is the one being looked for. Finish last, because it is the
 * tiebreak between two otherwise identical cards.
 *
 * Every comparator ends on serial. Two cards can match on every printed
 * value — same species, same roll, same finish — and a sort that leaves them
 * in whatever order the wallet happened to return is a list that reshuffles
 * itself between renders.
 */

/** Rarest first. Purple outranks gold (DAGLINGS_RULES.md §3b). */
export const FINISH_RANK = { purple: 0, gold: 1, red: 2, holo: 3, plain: 4 };

/** The type wheel's own order, not alphabetical — Heat beats Root beats … */
export const TYPE_ORDER = ["Heat", "Root", "Ground", "Surge", "Coolant"];

/** The sort control's options. `id` goes in the URL and in storage. */
export const SORTS = [
  { id: "name", label: "Name" },
  { id: "level", label: "Level" },
  { id: "type", label: "Type" },
];

export const DEFAULT_SORT = "name";

const finishRank = (h) => FINISH_RANK[h.finish] ?? 99;
const typeRank = (sp) => {
  const i = TYPE_ORDER.indexOf(sp?.type);
  return i === -1 ? 99 : i;
};

/**
 * Sort a list of holdings. Returns a NEW array; the caller's list is left
 * alone, because the collection pane and the deck pane sort the same
 * underlying holdings differently at the same time.
 *
 * @param {Array<{speciesId: string, roll: {level: number}, finish: string, serial: string}>} items
 * @param {"name"|"level"|"type"} mode
 * @param {Map<string, object>} speciesById
 */
export function sortCards(items, mode, speciesById) {
  const name = (h) => speciesById.get(h.speciesId)?.name ?? h.speciesId;
  const level = (h) => h.roll?.level ?? 0;

  const byName = (a, b) =>
    name(a).localeCompare(name(b)) ||
    level(b) - level(a) ||
    finishRank(a) - finishRank(b) ||
    a.serial.localeCompare(b.serial);

  const byLevel = (a, b) =>
    level(b) - level(a) ||
    name(a).localeCompare(name(b)) ||
    finishRank(a) - finishRank(b) ||
    a.serial.localeCompare(b.serial);

  const byType = (a, b) =>
    typeRank(speciesById.get(a.speciesId)) - typeRank(speciesById.get(b.speciesId)) ||
    byName(a, b);

  const cmp = mode === "level" ? byLevel : mode === "type" ? byType : byName;
  return items.slice().sort(cmp);
}

/**
 * Split an already-sorted list into type groups, in wheel order.
 * Used by the deck pane's "group by type", which is a different question from
 * sorting by type: the groups get headings and counts.
 *
 * @returns {Array<{type: string, items: Array}>} only the non-empty groups
 */
export function groupByType(items, speciesById) {
  const groups = new Map(TYPE_ORDER.map((t) => [t, []]));
  const unknown = [];
  for (const h of items) {
    const t = speciesById.get(h.speciesId)?.type;
    if (groups.has(t)) groups.get(t).push(h);
    else unknown.push(h);
  }
  const out = [...groups]
    .filter(([, list]) => list.length)
    .map(([type, list]) => ({ type, items: list }));
  if (unknown.length) out.push({ type: "Unknown", items: unknown });
  return out;
}

/**
 * The sort control: a labelled row of pills.
 *
 * @param {string} current
 * @param {(id: string) => void} onPick
 * @param {{label?: string, extra?: Array<{id: string, label: string, on: boolean}>}} [opts]
 *   `extra` are independent toggles shown after the sort options — the deck
 *   pane's "Group by type" is one. They are not sort modes and do not clear
 *   the current one, which is why they are pressed rather than selected.
 * @returns {HTMLElement}
 */
export function buildSortControl(current, onPick, { label = "Sort", extra = [] } = {}) {
  const row = document.createElement("div");
  row.className = "sortbar";

  const name = document.createElement("span");
  name.className = "sortbar__label";
  name.textContent = label;
  row.append(name);

  const group = document.createElement("div");
  group.className = "sortbar__group";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", label);

  for (const s of SORTS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pill cut";
    b.textContent = s.label;
    b.setAttribute("aria-pressed", String(s.id === current));
    b.addEventListener("click", () => onPick(s.id));
    group.append(b);
  }
  row.append(group);

  for (const x of extra) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "pill cut";
    b.textContent = x.label;
    b.setAttribute("aria-pressed", String(x.on));
    b.addEventListener("click", () => x.onToggle());
    row.append(b);
  }
  return row;
}
