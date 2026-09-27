/**
 * DAGLINGS — the campaign's box rule, for scripts/build-campaign.mjs.
 *
 * Split out of build-campaign.mjs. `npm run campaign` fails any box over it.
 */

/* ======================================================================
   The box rule

   DAGLINGS_CAMPAIGN_DIALOGUE.md defines a box and how it is measured, and
   this is that definition, word for word, and nothing looser: a lint that
   rounded up would let through exactly the boxes that wrap to a fourth line
   on a phone. If the doc's definition changes, this changes with it.

   THREE LINES since v3.1. The limit was two, and the v3.1 rewrite had 29
   boxes on three; splitting or trimming them cost more than the third line
   did. The cutscene box and the bark bubble are sized for three lines at 390px
   (css/story.css), and a box over three is the real problem.
   ====================================================================== */

export const BOX_WIDTH = 38;
export const BOX_LINES = 3;
export const BUTTON_WORDS = 6;

/**
 * Greedy word-wrap, in code points, splitting on spaces only.
 * @returns {string[]|null} the wrapped lines, or null if a word cannot fit
 */
export function wrapBox(text) {
  const len = (s) => [...s].length;
  const out = [];
  let cur = "";
  for (const w of text.trim().split(/ +/)) {
    if (len(w) > BOX_WIDTH) return null;
    const next = cur ? `${cur} ${w}` : w;
    if (len(next) <= BOX_WIDTH) cur = next;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** Why a box breaks the rule, or null if it does not. */
export function boxProblem(text, { button = false } = {}) {
  const lines = wrapBox(text);
  if (!lines) return `has a word longer than ${BOX_WIDTH} characters`;
  if (lines.length > BOX_LINES) return `wraps to ${lines.length} lines (max ${BOX_LINES}): ${lines.join(" | ")}`;
  if (text.trim().endsWith(",")) return "ends on a comma";
  if (button && text.trim().split(/ +/).length > BUTTON_WORDS) return `is a button of more than ${BUTTON_WORDS} words`;
  return null;
}

/** Parse the dialogue doc into cutscenes and duelists. */
