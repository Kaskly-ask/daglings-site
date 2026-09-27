/**
 * DAGLINGS — the type wheel. One copy (docs/DAGLINGS_TYPES_AND_CLASSES.md).
 *
 * THE PRINTED CARD AND THE BATTLE READ THE SAME WHEEL. A red card prints the
 * type its species beats, and the engine battles it as that type; with two
 * copies of the ring, a red card could print one type and fight as another.
 *
 * IMPORTS NOTHING: the card component may use it, and the battle engine's
 * replay contract gains no dependency by importing it.
 */

/** The battle axis, in wheel order. Fixed at five. */
export const TYPES = ["Heat", "Root", "Ground", "Surge", "Coolant"];

/** Each type beats the next one round the wheel. */
export const BEATS = { Heat: "Root", Root: "Ground", Ground: "Surge", Surge: "Coolant", Coolant: "Heat" };
