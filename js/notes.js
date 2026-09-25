/**
 * DAGLINGS — nicknames and field notes on a card you own.
 *
 * ==========================================================================
 * NAMING A THING IS HOW IT BECOMES YOURS.
 * ==========================================================================
 *
 * docs/RESEARCH_TCG_RETENTION.md rec 15: "Let owners nickname a Dagling and add a
 * short note shown on their binder and trade listings." §5 names the endowment
 * effect and points at Pokémon nicknames; §4's conclusion is the one that makes it
 * worth building here specifically —
 *
 *   > "On-chain ownership retains collectors when it attaches to IDENTITY
 *   > (provenance, finish, display). It destroys retention when it attaches to
 *   > YIELD (tokens, earnings multipliers)."
 *
 * A nickname is identity in its purest form: it costs nothing, it is worth
 * nothing, it changes no number, and it makes card S1-000117 into Pip.
 *
 * ==========================================================================
 * A NOTE IS ABOUT THE CARD. IT IS NEVER ABOUT THE CARD'S VALUE.
 * ==========================================================================
 *
 * The one way this feature could go wrong is by becoming a place to write "worth
 * 40 KAS" and then showing it on a trade listing — which would put a price in the
 * game loop through the back door, and put it there in the player's own words
 * where none of the site's own copy rules reach.
 *
 * So `clean()` strips money. Not as a moral filter — as the same rule every other
 * surface here follows, applied to the one surface whose text this site does not
 * write. It is stated on the input rather than done silently.
 *
 * ==========================================================================
 * PER OWNER, PER CARD, AND NOT ON THE CHAIN.
 * ==========================================================================
 *
 * Keyed by `(address, serial)`. Two consequences worth keeping:
 *
 *   * A card that is traded away arrives at its new owner with NO nickname. The
 *     name belonged to the person, not to the card — somebody else's pet name for
 *     a Dagling is not a thing you inherit, and a name that travelled would be a
 *     way to write on a stranger's property.
 *   * Trade away and trade back, and the name is still there, because the record
 *     is still keyed to you. That is the same shape as js/discovery.js's "a
 *     Dagling you traded away is still a Dagling you mined".
 *
 * Rec 15 says "store it off-chain or as cheap metadata", and this is the off-chain
 * half. The server contract is written at the bottom.
 *
 * Pure apart from `localStorage`, and node-importable so the filter can be tested
 * without a browser.
 */

const KEY = "daglings.notes.v1";

/** A nickname has to fit on a card and in a trade row. */
export const MAX_NICKNAME = 24;
/** A note is a note, not an essay. */
export const MAX_NOTE = 140;

/* ------------------------------------------------------------- the filter --
   MODERATION IS A SERVER'S JOB and this is not it. What `clean` does is the part
   that is about THIS product rather than about language in general: it takes the
   money out, caps the length, and flattens the whitespace that would let somebody
   push a row out of shape.

   Rec 15's own caution is "moderate names (abuse filters)", and a real one needs a
   list, a queue and an appeal — none of which can live in a browser, and all of
   which arrive with the server. What must not happen in the meantime is a
   client-side word filter that pretends to be that: it would be trivially
   bypassed, it would catch the Scunthorpe problem on the first day, and it would
   make the site look like it had moderated something it had not. So the honest
   position is: strip what is about the product, cap what is about layout, and say
   plainly that nothing else is checked yet. */

/**
 * Control characters, zero-width marks, and the line/paragraph separators.
 *
 * See the note in `clean` for why this is a built regex rather than a literal:
 * a character class of invisible code points is one that no diff can show you.
 */
const INVISIBLE = new RegExp(
  "[" +
    "\\u0000-\\u001f" + // C0 controls, including newline and tab
    "\\u007f" + //        delete
    "\\u00ad" + //        soft hyphen
    "\\u200b-\\u200f" + // zero-width space/joiners, bidi marks
    "\\u2028\\u2029" + // line and paragraph separators
    "\\u202a-\\u202e" + // bidi overrides
    "\\ufeff" + //        byte-order mark
    "]",
  "g"
);

/**
 * Money, in the forms somebody would actually write.
 *
 * EACH PATTERN SWALLOWS ITS CONNECTIVE, which is the difference between a filter
 * that reads and one that leaves debris. "Selling for 200 kas, chews wires"
 * matched on "selling" and "200 kas" alone leaves "for , chews wires" — a note
 * mangled badly enough that the writer cannot tell what the site objected to, and
 * a worse outcome than refusing it outright. Taking "selling for" and "for 200
 * kas" as single units leaves "chews wires".
 *
 * Ordered longest-first: the phrases have to match before the bare words they
 * contain, or "selling" is gone before "selling for" can see it.
 */
const MONEY = [
  // "selling for", "sold at", "buying for"
  /\b(sell(ing)?|sold|buy(ing)?|bought|trading|swap(ping)?)\s+(for|at)\b/gi,
  // "worth 40 KAS", "for $4.00", "at 200 kas", and the bare amounts
  /\b(worth|valued?\s+at|priced?\s+at|for|at|paid)\s+\$?\s?\d[\d,.]*\s*(kas|usd|eur|gbp|dollars?|bucks?)?\b/gi,
  /\$\s?\d[\d,.]*/g,
  /\b\d[\d,.]*\s?(kas|usd|eur|gbp|dollars?|bucks?)\b/gi,
  // And the bare valuation words, last.
  /\b(worth|price[d]?|selling|value[d]?|paid)\b/gi,
];

/**
 * What a strip leaves behind.
 *
 * Doubled spaces, orphaned punctuation and a comma with nothing in front of it.
 * A note is short, so the wreckage of an edit is most of what is left.
 */
function tidy(text) {
  return text
    .replace(/\s+([,.;:!?])/g, "$1") // " ," -> ","
    .replace(/([,;:])\s*(?=[,;:])/g, "") // ",," -> ","
    .replace(/^[\s,.;:—–-]+/, "") // leading debris
    .replace(/[\s,;:]+$/, "") // trailing debris
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Tidy a nickname or a note.
 *
 * @param {string} text
 * @param {number} max
 * @returns {{text: string, strippedMoney: boolean}}
 */
export function clean(text, max) {
  let out = String(text ?? "");
  let strippedMoney = false;

  for (const re of MONEY) {
    if (re.test(out)) strippedMoney = true;
    out = out.replace(re, "");
    re.lastIndex = 0;
  }

  /* Control characters and every flavour of whitespace down to single spaces. A
     nickname with a newline in it breaks a table row; one with a zero-width space
     in it is a way to make two different names look identical, which on a trade
     listing is a way to pass a card off as somebody else's.

     BUILT WITH `new RegExp` FROM AN ESCAPED STRING, not written as a literal. A
     literal character class of invisible code points is a class whose contents no
     editor, diff or review can show you — and one of them can be replaced by the
     actual character it names without anything looking different. This form is
     legible and cannot be silently corrupted. */
  /* WHITESPACE IS COLLAPSED FIRST, THEN THE INVISIBLES ARE STRIPPED, and the
     order is the whole of it. Doing it the other way removes a newline outright
     instead of turning it into a space, so "Pip\nthe brave" becomes "Pipthe
     brave" — two words silently welded together. A newline is a SEPARATOR and has
     to be treated as one; a zero-width space is not, and joining across it is
     exactly what it is for. */
  out = out
    .replace(/\s+/g, " ")
    .replace(INVISIBLE, "")
    .replace(/\s+/g, " ")
    .trim();

  /* Only when something was actually removed. `tidy` strips leading punctuation,
     and a note somebody deliberately began with a dash is theirs to begin that
     way. */
  if (strippedMoney) out = tidy(out);

  if (out.length > max) out = out.slice(0, max).trim();
  return { text: out, strippedMoney };
}

/* ---------------------------------------------------------------- storage -- */

function readAll() {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : null;
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

function writeAll(all) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* Private window or blocked site data. Nothing is remembered past this visit,
       which for a nickname costs nothing that was paid for. */
  }
}

/**
 * What this owner has written on this card.
 * @returns {{nickname: string, note: string}}
 */
export function get(address, serial) {
  if (!address || !serial) return { nickname: "", note: "" };
  const row = readAll()[address]?.[serial];
  return { nickname: row?.nickname ?? "", note: row?.note ?? "" };
}

/**
 * Write a nickname and a note.
 *
 * BOTH GO THROUGH `clean` HERE, not at the call site, so a second caller cannot
 * skip it. Returns what was actually stored plus whether anything was stripped,
 * so the UI can say so rather than silently editing somebody's words.
 *
 * @returns {{nickname: string, note: string, strippedMoney: boolean}}
 */
export function set(address, serial, { nickname = "", note = "" } = {}) {
  const n = clean(nickname, MAX_NICKNAME);
  const t = clean(note, MAX_NOTE);
  const strippedMoney = n.strippedMoney || t.strippedMoney;

  if (!address || !serial) return { nickname: n.text, note: t.text, strippedMoney };

  const all = readAll();
  all[address] ??= {};
  if (!n.text && !t.text) delete all[address][serial];
  else all[address][serial] = { nickname: n.text, note: t.text };
  writeAll(all);

  return { nickname: n.text, note: t.text, strippedMoney };
}

/** Every card this owner has written on. For a binder view. */
export function all(address) {
  return address ? { ...(readAll()[address] ?? {}) } : {};
}

/** How many cards this owner has named. */
export const count = (address) => Object.keys(all(address)).length;

/** Forget an owner's notes. Not wired to any UI. */
export function forget(address) {
  const rows = readAll();
  delete rows[address];
  writeAll(rows);
}

/* ==========================================================================
 * THE SERVER'S HALF, WHEN THERE IS ONE
 * ==========================================================================
 *
 * Rec 15 says "store it off-chain or as cheap metadata". Off-chain is right for
 * this: a nickname is not a fact about the token and putting it on the chain would
 * make an idle rename cost a transaction.
 *
 * What a server has to add, none of which this can do:
 *
 *   * REAL MODERATION. A list, a queue and an appeal, applied when a note becomes
 *     visible to anyone but its author — which today is the trade listing. The
 *     client-side `clean` above is about money and layout, and says so.
 *   * OWNERSHIP AT WRITE TIME. Right now anything can write a note against any
 *     serial, because there is nobody to check. The server checks the address
 *     holds the card.
 *   * VISIBILITY. A note on a trade listing is published to a stranger; a note in
 *     a binder is private. They are the same field today and should not be.
 *
 * The shape here does not change when that lands: `get`/`set` keep their
 * signatures and gain a network round trip, the same way js/wallet.js will.
 */
