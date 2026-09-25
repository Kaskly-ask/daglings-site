/**
 * DAGLINGS — Story Mode: the data, the progress, and the unlocks.
 *
 * One module because these three are the same question asked three ways: what
 * is the ladder, how far up it is this wallet, and what has that earned. The
 * pages on top of it (story.html, the campaign hooks in battle.html, the lore
 * page's play buttons) only read.
 *
 * ############################################################################
 * # PROGRESS IS IN localStorage AND THAT IS NOT WHERE IT BELONGS.            #
 * #                                                                          #
 * # Today a player can open devtools and mark the whole ladder beaten. That  #
 * # is acceptable for exactly as long as beating a duelist is worth nothing  #
 * # but a line of dialogue — and it stops being acceptable at the reward,    #
 * # which mints a card. So the reward is already written as a request to a   #
 * # server that does not exist yet (see `claimReward`), and the progress     #
 * # below is a CACHE of what the server will say rather than the record      #
 * # itself. When the server lands, `readProgress` reads it and this file is  #
 * # the only one that changes. See HANDOFF for the server's half.            #
 * ############################################################################
 *
 * KEYED BY ADDRESS, not global. Two wallets on one browser are two players on
 * one browser, and a ladder that remembered the last one would show the second
 * a campaign they had not played.
 */

import { getAddress } from "./wallet.js";
import { REMATCH_STATES } from "./campaign-triggers.js";

const KEY = "daglings.campaign.v1";

let data = null;      // data/campaign.json, once
let loading = null;   // the in-flight fetch, so ten callers make one request

/* ======================================================================
   The ladder
   ====================================================================== */

/** @returns {Promise<{cutscenes: object[], duelists: object[]}>} */
export function loadCampaign() {
  if (data) return Promise.resolve(data);
  if (loading) return loading;
  loading = fetch("data/campaign.json")
    .then((r) => {
      if (!r.ok) throw new Error(`campaign.json: ${r.status}`);
      return r.json();
    })
    .then((json) => {
      data = json;
      loading = null;
      return json;
    })
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
}

/** Synchronous access, for code that has already awaited loadCampaign(). */
export const campaign = () => data;
export const duelists = () => data?.duelists ?? [];
export const duelist = (id) => duelists().find((d) => d.id === id) ?? null;
export const cutscene = (id) => (data?.cutscenes ?? []).find((c) => c.id === id) ?? null;

/* ======================================================================
   Progress
   ====================================================================== */

/*
 * `record` and `heard` are the story's memory of a player, not rewards:
 *   record[id] = { duels, losses }  finished duels against this duelist, and how
 *                                   many were lost — which rematch line to say,
 *                                   and where a bark pool starts (the doc's rule 6)
 *   heard[id]  = [trigger, …]       triggers whose [first-ever] line has been said
 * Same status as everything else here: a cache, editable in devtools, worth
 * exactly nothing. None of it is ever read by the reward path.
 */
const emptyProgress = () => ({ beaten: {}, seen: {}, record: {}, heard: {} });

function readAll() {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

function writeAll(all) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* A full or blocked store costs the player their progress and nothing
       else. The ladder still plays; it just will not remember. */
  }
}

/**
 * This wallet's progress.
 *
 * NO ADDRESS, NO PROGRESS — and deliberately not a shared "anonymous" bucket.
 * The campaign needs a deck of owned cards to play at all, so a disconnected
 * visitor cannot be mid-ladder; giving them a progress record would only
 * create one that later has to be reconciled with a real wallet's.
 */
export function readProgress(address = getAddress()) {
  if (!address) return emptyProgress();
  const row = readAll()[address];
  return { ...emptyProgress(), ...(row ?? {}) };
}

function saveProgress(address, progress) {
  if (!address) return progress;
  const all = readAll();
  all[address] = progress;
  writeAll(all);
  return progress;
}

export const hasBeaten = (id, address = getAddress()) => !!readProgress(address).beaten[id];

/** Every duelist this wallet has beaten, in ladder order. */
export const beatenIds = (address = getAddress()) => {
  const p = readProgress(address);
  return duelists().filter((d) => p.beaten[d.id]).map((d) => d.id);
};

/**
 * Record a win.
 *
 * Returns `{ progress, first }`. `first` is what the reward hangs on — the
 * brief is one card per duelist, on the first win only — so it is computed
 * here, where the before-and-after are both in hand, rather than by the caller
 * asking twice and racing itself.
 */
export function recordWin(id, address = getAddress(), meta = {}) {
  const progress = readProgress(address);
  const first = !progress.beaten[id];
  progress.beaten[id] = {
    at: progress.beaten[id]?.at ?? new Date().toISOString(),
    wins: (progress.beaten[id]?.wins ?? 0) + 1,
    ...meta,
  };
  bump(progress, id, false);
  return { progress: saveProgress(address, progress), first };
}

function bump(progress, id, lost) {
  const r = progress.record[id] ?? { duels: 0, losses: 0 };
  progress.record[id] = { duels: r.duels + 1, losses: r.losses + (lost ? 1 : 0) };
}

/** Record a loss. Worth nothing; it chooses which rematch line is said. */
export function recordLoss(id, address = getAddress()) {
  const progress = readProgress(address);
  bump(progress, id, true);
  return saveProgress(address, progress);
}

/** Finished duels against this duelist. Where a bark pool starts rotating from. */
export const duelCount = (id, address = getAddress()) => readProgress(address).record[id]?.duels ?? 0;

/**
 * Which rematch line this player gets, or null before the first duel.
 *
 * The dialogue doc's table: beaten at least once → "beaten"; three or more
 * losses → "lost-3" (warmer); one or two → "lost-1".
 */
export function rematchState(id, address = getAddress()) {
  const p = readProgress(address);
  if (p.beaten[id]) return "beaten";
  const losses = p.record[id]?.losses ?? 0;
  if (losses >= 3) return "lost-3";
  if (losses >= 1) return "lost-1";
  return null;
}

/** The rematch scene for this player: the one pool line their record earns, or []. */
export function rematchLines(d, address = getAddress()) {
  const state = rematchState(d.id, address);
  if (!state || !REMATCH_STATES.includes(state)) return [];
  return (d.scenes.rematch ?? []).filter((l) => l.state === state);
}

/** Triggers whose [first-ever] line this player has heard from this duelist. */
export const heardFirst = (id, address = getAddress()) => new Set(readProgress(address).heard[id] ?? []);
export function markHeard(id, trigger, address = getAddress()) {
  const progress = readProgress(address);
  const list = progress.heard[id] ?? [];
  if (!list.includes(trigger)) progress.heard[id] = [...list, trigger];
  return saveProgress(address, progress);
}

/** A cutscene that plays once. `seen` is the record of which ones have. */
export const hasSeen = (id, address = getAddress()) => !!readProgress(address).seen[id];
export function markSeen(id, address = getAddress()) {
  const progress = readProgress(address);
  progress.seen[id] = true;
  return saveProgress(address, progress);
}

/* ======================================================================
   What is open
   ====================================================================== */

/**
 * Is this duelist available to fight?
 *
 * The ladder is strictly in order — you beat 1 to reach 2 — with one exception
 * that is the story rather than a rule: Wren is `hidden`, and his slot shows a
 * silhouette until every other duelist is beaten. That is not "locked until the
 * one before", it is "locked until all nine", so it is asked separately.
 */
export function isOpen(id, address = getAddress()) {
  const list = duelists();
  const i = list.findIndex((d) => d.id === id);
  if (i < 0) return false;
  const p = readProgress(address);
  if (list[i].hidden) return list.every((d) => d.hidden || p.beaten[d.id]);
  return i === 0 || !!p.beaten[list[i - 1].id];
}

/** Still hidden entirely — drawn as a silhouette with no name. */
export function isConcealed(id, address = getAddress()) {
  const d = duelist(id);
  return !!d?.hidden && !isOpen(id, address);
}

/** The next duelist to fight, or null when the ladder is done. */
export function nextUp(address = getAddress()) {
  const p = readProgress(address);
  return duelists().find((d) => !p.beaten[d.id] && isOpen(d.id, address)) ?? null;
}

export const isComplete = (address = getAddress()) => {
  const p = readProgress(address);
  return duelists().length > 0 && duelists().every((d) => p.beaten[d.id]);
};

/* ======================================================================
   Lore unlocks
   ====================================================================== */

/**
 * Cards that unlock a lore block by being HELD rather than by being earned.
 *
 * From the campaign brief, and they are the two named individuals the ladder
 * also hands out: Seraphine freed the Gauge (a gold Overvolt) and Halloran
 * freed the Rejected (a red Terrorbyte). Someone who pulls one from a pack has
 * the thing the entry is about, so the entry opens — beating the duelist is one
 * route to it, owning the card is the other.
 */
const HELD_UNLOCKS = [
  { block: "named-gauge", speciesId: "overvolt", finish: "gold" },
  { block: "named-rejected", speciesId: "terrorbyte", finish: "red" },
];

/**
 * Every lore block id this wallet has unlocked.
 *
 * @param {Array} holdings  what the wallet holds, for the held-card rules
 * @returns {Set<string>}
 */
export function unlockedBlocks(holdings = [], address = getAddress()) {
  const p = readProgress(address);
  const out = new Set();
  for (const d of duelists()) {
    if (!p.beaten[d.id]) continue;
    for (const u of d.unlocks) out.add(u.id);
  }
  for (const rule of HELD_UNLOCKS) {
    if (holdings.some((c) => c.speciesId === rule.speciesId && c.finish === rule.finish)) {
      out.add(rule.block);
    }
  }
  return out;
}

/**
 * Who unlocks a given block, for the locked state's "Unlocked by …" label.
 *
 * @returns {{ by: string[], held: string|null }}  duelist names, and the card
 *   that also opens it if there is one.
 */
export function unlockedBy(blockId) {
  const by = duelists().filter((d) => d.unlocks.some((u) => u.id === blockId)).map((d) => d.name);
  const rule = HELD_UNLOCKS.find((r) => r.block === blockId);
  const held = rule ? `a ${rule.finish} ${rule.speciesId}` : null;
  return { by, held };
}

/* ======================================================================
   The reward
   ====================================================================== */

/**
 * The five face-down cards offered after a first win, and what each one is.
 *
 * FIVE DISTINCT SPECIES FROM THAT DUELIST'S DECK, rolled fresh — not five
 * copies of the same thing, and not a card lifted out of their decklist, which
 * would hand out a placeholder as if it were a real card. The species is theirs;
 * the individual is new.
 *
 * ALL FIVE ARE DECIDED BEFORE THE PLAYER PICKS, and that is the honest way
 * round. Deciding the card at the moment of the tap would mean the fan of five
 * was a prop and the pick did not matter — and it would also mean the server
 * could not have issued the outcome in advance, which is what it has to do.
 *
 * @param {object} d      the duelist
 * @param {number} seed   THE MATCH SEED, which the server issues. Stubbed as
 *                        the seed the client played with; see claimReward.
 */
export function rewardOptions(d, seed, rollFor, speciesById) {
  const species = [];
  for (const c of d.deck.cards) {
    if (!species.includes(c.species)) species.push(c.species);
  }
  /* Deterministic pick of five, from the seed. A stride co-prime with the list
     length walks it without repeating, which is a lot less code than a shuffle
     and does the one thing a shuffle is needed for here. */
  const n = species.length;
  const stride = 1 + (Math.abs(seed >>> 0) % Math.max(1, n - 1));
  const start = Math.abs((seed >>> 3) >>> 0) % Math.max(1, n);
  const chosen = [];
  for (let i = 0; chosen.length < Math.min(5, n) && i < n * 2; i++) {
    const s = species[(start + i * stride) % n];
    if (!chosen.includes(s)) chosen.push(s);
  }
  return chosen.map((id, i) => {
    const sp = speciesById.get(id);
    const roll = rollFor(sp, `campaign:${d.id}:${seed}:${i}`);
    return { speciesId: id, roll, finish: "plain" };
  });
}

/**
 * Take the card the player picked into their holdings.
 *
 * ############################################################################
 * # STUB, AND THE SEAM IS THE POINT. This writes straight to the stub ledger #
 * # through the same mint() a pack uses, so a campaign card and a pulled     #
 * # card are the same kind of thing in the wallet from the first day.        #
 * #                                                                          #
 * # WHAT THE SERVER DOES INSTEAD: it issued the match seed, it read the      #
 * # player's deck from their chain holdings, it validated each action as it  #
 * # arrived, it replayed the whole log to confirm the win — and only then    #
 * # does it mint. The client's win state is never trusted. One mint per      #
 * # (wallet, duelist), enforced server-side. The mint wallet pays the fee.   #
 * # `first` below is a CLIENT-SIDE COURTESY so the UI does not offer a       #
 * # reward twice; it is not the enforcement and must never be mistaken for   #
 * # it. See HANDOFF, beside the mint and quote contracts.                    #
 * ############################################################################
 */
export function claimReward(d, card, mint, address = getAddress()) {
  if (!address) return { ok: false, error: "no wallet" };
  const res = mint(address, [{ ...card, source: `campaign:${d.id}` }]);
  if (!res.ok) return res;
  const progress = readProgress(address);
  if (progress.beaten[d.id]) {
    progress.beaten[d.id].rewarded = true;
    progress.beaten[d.id].serial = res.cards[0]?.serial ?? null;
    saveProgress(address, progress);
  }
  return res;
}

/** Has this duelist already paid out? Rematches show no reward. */
export const hasReward = (id, address = getAddress()) => !!readProgress(address).beaten[id]?.rewarded;

/** Test affordance: forget this wallet's campaign. */
export function forgetProgress(address = getAddress()) {
  const all = readAll();
  delete all[address];
  writeAll(all);
}
