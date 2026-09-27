/**
 * DAGLINGS — a tiny deterministic LCG, for decoration that must come out the
 * same on every load: the card back's block field, the pack's teeth and tear,
 * the share image's background.
 *
 * NOT js/roll.js. That is the mint path, and a decoration reaching into it would
 * tie the card component to the thing that decides what a card is worth. Nor
 * the battle engine's mulberry32, which is part of the match-replay contract.
 * Changing this changes art, so it is byte-for-byte the four lines that were
 * copied into card.js, pack.js, open.js and share.js before they shared it.
 *
 * IMPORTS NOTHING, so a component may use it.
 */

/** @returns {() => number} uniform in [0, 1) */
export function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
