/**
 * DAGLINGS — the shop's responsible-play panel: a monthly spend cap, the
 * purchase history in fiat, and self-exclusion.
 *
 * The rules live in js/responsible.js; this is only their controls, split out
 * of js/shop-page.js the way js/journal-panel.js sits beside js/journal.js.
 * The shop calls renderResponsible(paint) whenever it repaints, and every
 * control here hands back through that same paint.
 */

import * as wallet from "./wallet.js";
import * as care from "./responsible.js";
import { el } from "./dom.js";

/** The shop's repaint, as handed in by the last renderResponsible() call. */
let paint = () => {};

/**
 * What the limits panel last said about a cap change.
 *
 * MODULE STATE, not a node's text, for the same reason the shop's `buyState` is
 * (js/shop-page.js): the panel is rebuilt by paint(), so
 * a message written onto one of its nodes by a handler that then calls paint() is
 * written to a node that is already gone. See the note in renderCap().
 */
let capSaid = null;

/* --------------------------------------------------- responsible play panel --
   Rec 21: a monthly spend cap, a purchase history in fiat, and self-exclusion.
   The rules the controls follow — lowering a cap is immediate, raising it waits,
   an exclusion cannot be lifted early — are in js/responsible.js, along with why.

   IT SAYS WHAT IT IS. These are browser-side limits today, and a spend cap that
   a private window walks past is worth stating plainly rather than presenting as
   protection. The server's half is named. */
export function renderResponsible(onChange) {
  paint = onChange;
  const host = document.getElementById("responsible-mount");
  if (!host) return;

  const address = wallet.getAddress();
  const panel = el("section", "care framed cut");
  panel.id = "responsible";
  const inner = el("div", "framed__in cut");

  inner.append(
    el("h2", "care__title", "Your limits"),
    el("p", "care__lead",
      "Set a monthly cap, see what you have spent, or close the shop to " +
        "yourself. The game stays free and open either way.")
  );

  if (!address) {
    inner.append(
      el("p", "care__none",
        "Connect a wallet to set a cap or see your purchases — limits are kept " +
          "per address.")
    );
    panel.append(inner);
    host.replaceChildren(panel);
    return;
  }

  inner.append(renderCap(address), renderHistory(address), renderExclusion(address));

  /* The honest caveat, at the bottom of the panel rather than hidden in a
     tooltip. */
  inner.append(
    el("p", "care__caveat",
      "These limits are stored in this browser, so clearing its data clears " +
        "them. When purchases go through a server they will be held there " +
        "instead, which is where a limit has to live to mean anything.")
  );

  panel.append(inner);
  host.replaceChildren(panel);
}

function renderCap(address) {
  const box = el("div", "care__block");
  const current = care.cap(address);
  const pending = care.pendingCap(address);
  const spent = care.spentThisMonth(address);

  box.append(el("h3", "care__h", "Monthly spend cap"));
  box.append(
    el("p", "care__now",
      current == null
        ? `No cap set. You have spent ${care.money(spent)} this month.`
        : `${care.money(current)} a month. ${care.money(spent)} spent, ` +
          `${care.money(Math.max(0, current - spent))} left.`)
  );

  if (pending) {
    /* A DATE, NEVER A COUNTDOWN. See the note at the top of js/responsible.js. */
    const line = el("p", "care__pending");
    line.append(
      document.createTextNode(
        pending.removing
          ? `Removing your cap on ${care.dateText(pending.at)}. `
          : `Raising it to ${care.money(pending.usd)} on ${care.dateText(pending.at)}. `
      )
    );
    const undo = el("button", "care__undo", "Cancel that");
    undo.type = "button";
    undo.addEventListener("click", () => {
      care.cancelPendingCap(address);
      paint();
    });
    line.append(undo);
    box.append(line);
  }

  const form = el("form", "care__form");
  const label = el("label", "care__label", "Set a cap, in dollars a month");
  const input = el("input", "care__input");
  input.type = "number";
  input.min = "0";
  input.step = "1";
  input.inputMode = "numeric";
  input.placeholder = current == null ? "e.g. 20" : String(current);
  input.id = "care-cap";
  label.htmlFor = input.id;

  const set = el("button", "btn btn--primary cut", "Set cap");
  set.type = "submit";
  const clear = el("button", "btn cut", "Remove cap");
  clear.type = "button";

  /* WHAT THE PANEL LAST SAID LIVES IN PAGE STATE, NOT ON THIS NODE.
     Writing the message onto `say` and then calling paint() writes to a node that
     has already been thrown away — paint() rebuilds this whole panel, so the
     element the handler is holding is not the one on screen. It showed as the
     confirmation simply never appearing.

     This is the same trap `buyState` at the top of this file exists for, and its
     note says so in as many words. It has now bitten twice. */
  const say = el("p", "care__said");
  if (capSaid) say.textContent = capSaid;
  else say.hidden = true;

  const applyResult = (res) => {
    capSaid =
      res.applied === "now"
        ? "Done — that applies straight away."
        : `Asked for. Lowering a cap is immediate; raising or removing one takes ` +
          `effect on ${care.dateText(res.at)}, so a limit cannot be lifted the ` +
          `moment it starts to bind.`;
    paint();
  };

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = Number(input.value);
    if (!Number.isFinite(v) || v < 0) {
      capSaid = "That is not an amount.";
      paint();
      return;
    }
    applyResult(care.setCap(address, v));
  });
  clear.addEventListener("click", () => applyResult(care.setCap(address, null)));

  const row = el("div", "care__row");
  row.append(set, clear);
  form.append(label, input, row);
  box.append(form, say);

  box.append(
    el("p", "care__why",
      "Lowering a cap applies at once. Raising or removing one waits a day — a " +
        "limit you can lift the moment it binds is not a limit.")
  );
  return box;
}

function renderHistory(address) {
  const box = el("div", "care__block");
  const rows = care.history(address);

  box.append(
    el("h3", "care__h", "What you have spent"),
    el("p", "care__now",
      `${care.money(care.spentThisMonth(address))} this month · ` +
        `${care.money(care.spentEver(address))} in total`)
  );

  if (!rows.length) {
    box.append(el("p", "care__none", "No purchases in this browser."));
    return box;
  }

  /* IN FIAT, with the KAS beside it rather than instead of it. The dollar figure
     is the price; the KAS is what the payment carried, and both belong on a
     statement somebody might be arguing a refund from. */
  const list = el("ul", "care__history");
  for (const h of rows.slice(0, 20)) {
    const li = el("li", "care__entry");
    li.append(
      el("span", "care__when", care.stampText(h.at)),
      el("span", "care__what", h.name),
      el("span", "care__usd", care.money(h.usd)),
      el("span", "care__kas", `${Number(h.kas).toFixed(2)} KAS`)
    );
    list.append(li);
  }
  box.append(list);
  if (rows.length > 20) {
    box.append(el("p", "care__none", `${rows.length - 20} older purchases not shown.`));
  }
  return box;
}

function renderExclusion(address) {
  const box = el("div", "care__block");
  box.append(el("h3", "care__h", "Close the shop to yourself"));

  const until = care.exclusion(address);
  if (until) {
    box.append(
      el("p", "care__now",
        until === "forever"
          ? "The shop is closed to you. This does not lift."
          : `The shop is closed to you until ${care.dateText(until)}.`),
      el("p", "care__why",
        "It cannot be ended early, which is the point of it. Trading is closed " +
          "too. Everything free — duels, the campaign, the catalogue, the lore — " +
          "is unaffected.")
    );
    return box;
  }

  box.append(
    el("p", "care__now",
      "Stop yourself buying anything for a while. The free game is unaffected."),
    el("p", "care__why",
      "It cannot be ended early. That is what makes it worth using, and it is " +
        "why it asks twice.")
  );

  const row = el("div", "care__row");
  for (const days of care.EXCLUSION_DAYS) {
    const b = el("button", "btn cut", `${days} days`);
    b.type = "button";
    b.addEventListener("click", () => askExclude(address, days, `${days} days`));
    row.append(b);
  }
  const forever = el("button", "btn cut care__forever", "Permanently");
  forever.type = "button";
  forever.addEventListener("click", () => askExclude(address, "forever", "permanently"));
  row.append(forever);
  box.append(row);
  return box;
}

/**
 * Confirm an exclusion.
 *
 * IT ASKS TWICE, and it is the only thing on this site that does. Everything else
 * here is either reversible or cheap to redo; this one cannot be undone at all, so
 * a mis-tap has to be survivable. The confirmation is built rather than a
 * `confirm()` because this is the one dialogue on the page whose wording matters.
 */
function askExclude(address, days, label) {
  const overlay = el("div", "cooldown");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "Confirm closing the shop");

  const box = el("div", "cooldown__box framed cut");
  const inner = el("div", "framed__in cut");
  inner.append(
    el("p", "cooldown__kicker", "Confirm"),
    el("h2", "cooldown__title", `Close the shop to yourself ${label}?`),
    el("p", "cooldown__note",
      days === "forever"
        ? "This does not lift, and there is no way to reverse it here. Trading closes too."
        : `This lifts on ${care.dateText(Date.now() + days * 86400000)} and not before. ` +
          "Trading closes too."),
    el("p", "cooldown__note",
      "Everything free stays open: duels, the campaign, Daglabs and the lore.")
  );

  const row = el("div", "cooldown__row");
  const yes = el("button", "btn btn--primary cut", "Yes, close it");
  yes.type = "button";
  const no = el("button", "btn cut", "Cancel");
  no.type = "button";
  row.append(yes, no);
  inner.append(row);
  box.append(inner);
  overlay.append(box);
  document.body.append(overlay);

  no.addEventListener("click", () => overlay.remove());
  yes.addEventListener("click", () => {
    care.exclude(address, days);
    overlay.remove();
    paint();
  });
}
