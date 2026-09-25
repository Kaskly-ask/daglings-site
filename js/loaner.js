/**
 * DAGLINGS — the Field Guide: loaner decks, and how far they get you.
 *
 * ==========================================================================
 * THE FIRST MATCH IS NOT BEHIND A WALLET, AND NEITHER ARE THE FIRST TWO
 * DUELISTS.
 * ==========================================================================
 *
 * "Don't gate the first match behind a wallet" is the last line of
 * docs/RESEARCH_TCG_RETENTION.md's "things not to do", and rec 1 is the fix:
 * loaner decks, clearly labelled, so anyone can play the tutorial, Easy AI and
 * the first two Story duelists with no wallet at all.
 *
 * The evidence for it is the whole of §4. NFT card games did not die of bad
 * gameplay — Gods Unchained was widely reviewed as good and lost on distribution
 * and retention after the earning incentive collapsed. Parallel is the named
 * anti-pattern: the wallet sits inside the core earning loop, so there is no way
 * to find out whether you like the game before you have one. Might & Magic: Fates
 * (Ubisoft/Immutable, Feb 2026) went the other way and made trading external and
 * entirely optional. The practical target the successful titles imply is a first
 * real decision inside a minute and a completed match inside about five, with no
 * account required.
 *
 * Quick Duel already met that: `playerDeck()` in js/battle-page.js has always
 * dealt a generated deck to a wallet-less player. What it did not do was SAY what
 * that deck was — it called it "a generated deck", which sounds like a
 * placeholder and reads like a downgrade.
 *
 * ==========================================================================
 * A LOANER IS LABELLED, AND THE LABEL IS THE POINT.
 * ==========================================================================
 *
 * Rec 1's only caution is "label loaners clearly so they aren't mistaken for
 * owned assets", and it is the one thing that could go wrong here: this site's
 * central claim is that every card is a real on-chain mint that belongs to you.
 * A deck of cards that look exactly like owned cards, are not owned, and are not
 * described as anything, quietly contradicts that claim on the first screen a new
 * player sees.
 *
 * So every surface that deals a loaner says three things: it is a loaner, the
 * cards in it are not minted, and nothing in it is yours. `LOANER_NOTE` is that
 * sentence and lives here so all of them use the same one.
 *
 * ==========================================================================
 * A LOANER DUEL MINTS NOTHING. THAT IS WHY IT NEEDS NO SERVER.
 * ==========================================================================
 *
 * Beating a campaign duelist normally hands out a minted card, which is what
 * makes a win worth lying about and is why js/campaign.js is written as a request
 * to a server that replays the match log before it mints.
 *
 * A loaner duel deliberately sidesteps all of that by paying out **nothing**: the
 * cutscenes play, the lore is read, the next tile opens, and no card is minted.
 * There is nothing to verify because there is nothing of value, which is the same
 * reasoning js/titles.js rests on.
 *
 * And loaner progress is its own bucket (`GUEST_ADDRESS`), NOT migrated into a
 * wallet's progress when one connects. Migrating would hand a real reward to a
 * win nobody can replay. So connecting a wallet starts the ladder fresh, the
 * player keeps the lore they have already read, and the first two duelists are
 * worth beating again — this time for the card. `LOANER_PREVIEW_NOTE` says so
 * before a loaner duel starts rather than after it.
 *
 * Pure and node-importable: no DOM, no storage, no imports.
 */

/**
 * How many duelists a loaner opens, from the top of the ladder.
 *
 * TWO, from rec 1, and the number is a judgement rather than a finding: enough to
 * meet a duelist, read a scene, win, and see what the ladder is for; short of
 * enough to play the campaign out for free and then be told none of it counted.
 * The second win is where the ladder's shape becomes clear, and that is the
 * moment worth reaching before asking anybody for a wallet.
 */
export const LOANER_DUELISTS = 2;

/**
 * The deck's name.
 *
 * "Field Guide" because a guide is the thing a cataloguer is handed, which is the
 * register Daglabs and DAGLINGS_LORE.md §11 already use — and because it is
 * plainly not a collection. Nobody reads "your Field Guide" as "your cards".
 */
export const LOANER_DECK_NAME = "Field Guide";

/**
 * The address loaner progress is stored under.
 *
 * NOT a real address and it must never look like one. js/campaign.js keys
 * progress by address and does nothing at all when there is no address, so a
 * wallet-less player could not have progress without this. The prefix makes it
 * unmistakable in localStorage and impossible to collide with a `kaspa:` address.
 */
export const GUEST_ADDRESS = "loaner:field-guide";

/** Is this the guest bucket rather than a wallet? */
export const isGuest = (address) => address === GUEST_ADDRESS;

/**
 * The label, wherever a loaner is dealt.
 *
 * ONE SENTENCE, THREE FACTS: it is a loaner, the cards are not minted, and they
 * are not yours. Rec 1's caution in full.
 */
export const LOANER_NOTE =
  `Playing the ${LOANER_DECK_NAME} — a loaner deck. These cards are not minted ` +
  `and are not yours; they exist so you can play before you own anything.`;

/**
 * The offer, as a headline.
 *
 * SPLIT FROM THE CAVEAT BELOW so a caller can set the two at different weights
 * without one of them repeating the other. They were one string first, and the
 * ladder's notice printed "Play the first 2 with the Field Guide. The first 2
 * duelists are open with the Field Guide. …" — the headline and the note each
 * opening with the same fact.
 */
export const LOANER_OFFER =
  `Play the first ${LOANER_DUELISTS} with the ${LOANER_DECK_NAME}.`;

/**
 * What a loaner duel is worth, said BEFORE it starts.
 *
 * Said before rather than after because "that did not count" is a thing to know
 * going in. It is also the honest framing: the lore is the reward here, and the
 * lore is real and is kept.
 */
export const LOANER_PREVIEW_NOTE =
  `A loaner duel mints nothing — you keep the story, and the ladder starts fresh ` +
  `when you connect a wallet, so these ${LOANER_DUELISTS} are worth beating again ` +
  `for the card.`;

/** Why a duelist past the loaner limit is closed. */
export const LOANER_LIMIT_NOTE =
  `Open once you are playing a deck you own. The ${LOANER_DECK_NAME} reaches the ` +
  `first ${LOANER_DUELISTS}.`;

/**
 * Is this duelist reachable on a loaner?
 *
 * TAKES THE LADDER INDEX, not an id, so it stays a statement about position and
 * cannot drift when a duelist is renamed or reordered. `hidden` duelists (Wren)
 * are never in the first two, so they need no special case — but a `hidden`
 * duelist at index 0 would be a ladder problem rather than a loaner one.
 *
 * @param {number} index  0-based position on the ladder
 */
export const loanerReaches = (index) =>
  Number.isInteger(index) && index >= 0 && index < LOANER_DUELISTS;
