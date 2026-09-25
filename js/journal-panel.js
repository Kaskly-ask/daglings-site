/**
 * DAGLINGS — the Field Journal's panel.
 *
 * The view for `js/journal.js`, kept separate so the streak logic stays pure and
 * node-testable and so the two pages that show it (Home and Battle) render the
 * same thing from one place rather than two.
 *
 * ==========================================================================
 * THE COPY RULES, WHICH ARE MOST OF THE DESIGN.
 * ==========================================================================
 *
 * Rec 12's caution is "keep notifications opt-in and non-guilt-tripping,
 * especially for minors", and §10's whole point is that the thing to import from
 * casino UX is harm-reduction tooling and the thing to leave behind is the
 * pressure. A streak panel is where that line is easiest to cross, so:
 *
 *   * **No countdown and no deadline.** Not "4 hours left", not "keep it alive
 *     today". `state()` does not even expose one. Countdown timers are on the
 *     never-build list.
 *   * **No loss framing.** Never "don't lose your streak", never "your streak is
 *     at risk". The panel says what the record IS, and the record includes the
 *     days a freeze covered.
 *   * **The streak does not read zero before you play.** A run is alive while
 *     yesterday is in it, so the panel says "4 days" all morning and marks today
 *     as not yet logged — rather than saying "0" and then congratulating you for
 *     fixing it.
 *   * **Freezes are stated plainly, as a thing you have.** They are the feature
 *     that makes the streak forgiving, and hiding them until one is spent would
 *     waste the reassurance they exist to give.
 *   * **Nothing is for sale.** There is no control here to buy a freeze or repair
 *     a run, because `js/journal.js` has no such function to call.
 */

import * as J from "./journal.js";

const el = (tag, className, text) => {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
};

/**
 * Render the journal into `host`.
 *
 * @param {HTMLElement} host
 * @param {string} address  a wallet address, or the loaner's guest key
 */
export function mountJournal(host, address) {
  if (!host) return;
  const s = J.state(address);

  /* A journal with nothing in it is not shown as an empty streak. "0 days" with a
     row of blank squares is a chore board on a page somebody has just arrived at,
     and it is the exact shape of the guilt this panel is trying not to have. It
     appears the first time something is logged. */
  if (!s.streak && !s.titles.length) {
    host.hidden = true;
    host.replaceChildren();
    return;
  }

  const panel = el("section", "journal framed cut");
  const inner = el("div", "framed__in cut");

  inner.append(el("p", "journal__kicker", "Field Journal"));

  const head = el("div", "journal__head");
  head.append(
    el("p", "journal__streak", `${s.streak}`),
    el(
      "p",
      "journal__unit",
      `${s.streak === 1 ? "day" : "days"} running` +
        (s.includesToday ? "" : " · today not logged yet")
    )
  );
  inner.append(head);

  /* THE LAST 28 DAYS, with a played day and a frozen day drawn apart. A reader
     counting their own days is entitled to know which ones they actually showed up
     for — a calendar that blurred the two would be flattering rather than a
     record. */
  const cal = el("div", "journal__cal");
  cal.setAttribute("role", "img");
  cal.setAttribute(
    "aria-label",
    `${s.recent.filter((d) => d.logged).length} of the last 28 days logged`
  );
  for (const d of s.recent) {
    const cell = el("i", "journal__day");
    if (d.logged) cell.classList.add("is-logged");
    else if (d.frozen) cell.classList.add("is-frozen");
    cell.title = d.day + (d.frozen && !d.logged ? " — covered by a freeze" : "");
    cal.append(cell);
  }
  inner.append(cal);

  /* FREEZES, SAID PLAINLY. They are what makes this forgiving and there is
     nothing to buy — so the line names them, says where they come from, and stops.
     Two, because three measured no better than two (Duolingo, via the research
     §10). */
  const freezes = el("p", "journal__freezes");
  freezes.append(
    el("strong", null, `${s.freezes} of ${s.maxFreezes} freezes`),
    document.createTextNode(
      s.freezes > 0
        ? " — a missed day is covered automatically. You earn one back by playing."
        : " — the next missed day will end the run. You earn one back by playing."
    )
  );
  inner.append(freezes);

  /* EARN-BACK, offered only when there is a run to win back. Framed as a thing
     that can be done rather than as a thing that was lost. */
  if (s.earnBack) {
    const left = Math.max(0, s.earnBack.needs - s.earnBack.done);
    inner.append(
      el(
        "p",
        "journal__earnback",
        left > 0
          ? `Your ${s.earnBack.length}-day run is still within reach: ${left} more ` +
            `${left === 1 ? "duel or deck edit" : "duels or deck edits"} today wins it back.`
          : `Won back.`
      )
    );
  }

  if (s.titles.length) {
    const list = el("ul", "journal__titles");
    for (const t of s.titles) list.append(el("li", "journal__title", t));
    inner.append(el("p", "journal__sub", "Titles"), list);
  }

  /* The next milestone as a DISTANCE, never as a date or a clock. */
  if (s.next) {
    inner.append(
      el(
        "p",
        "journal__next",
        `${s.toNext} more ${s.toNext === 1 ? "day" : "days"} to “${s.next.title}”.`
      )
    );
  }

  inner.append(
    el(
      "p",
      "journal__note",
      "The journal logs a duel, a deck edit or a find in Daglabs. All free, " +
        "nothing to buy, and the milestones are titles."
    )
  );

  panel.append(inner);
  host.replaceChildren(panel);
  host.hidden = false;
}

/**
 * Log a day's activity and refresh whichever panel is on screen.
 *
 * ONE ENTRY POINT so every caller — the battle page, the deck builder, Daglabs —
 * does the same three things in the same order: log, top the freezes back up, and
 * repaint. A caller that forgot the refresh would leave somebody's freezes stuck
 * at whatever they were when they last reloaded.
 *
 * @returns {object} what `log` returned, so a caller can react to a milestone
 */
export function logDay(address, what, host) {
  const res = J.log(address, what);
  J.refreshFreezes(address);
  if (host) mountJournal(host, address);
  return res;
}
