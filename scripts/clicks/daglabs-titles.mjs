/**
 * THE COMPLETION TRACKER IS ON THE PAGE, AND IT SAYS THERE IS NO PRIZE.
 *
 * `scripts/titles.test.mjs` proves the module grants nothing but text. This
 * proves the two things it cannot see:
 *
 *   1. The panel appears once a wallet is connected, and NOT before — an empty
 *      tracker on a cold browser is a progress bar at zero, which reads as a
 *      demand rather than as a record of what you have held.
 *   2. The "titles are cosmetic, completion mints nothing" sentence is actually
 *      RENDERED. A disclosure that exists only as a string in a module is not a
 *      disclosure, which is the same reasoning the odds panel is built on.
 *
 * It also checks the panel offers no claim control, because that is the shape the
 * kompu gacha prohibition is about (Japan's CAA, 2012) and a "Claim" button is
 * how it would arrive.
 */
import { open, resetState, until, report } from "./harness.mjs";

export const name = "daglabs: completion tracker, cosmetic titles, no claim";

export async function run(page) {
  const r = report(name);
  await resetState(page);
  await open(page, "daglabs.html", { settle: 2600 });

  /* --- (1) nothing before a wallet ---------------------------------------- */
  const cold = await page.evaluate(() => {
    const host = document.getElementById("daglabs-titles");
    return host ? { present: true, hidden: host.hidden, text: host.textContent.trim() } : null;
  });
  r.expect(!!cold, "the page carries a standing panel");
  r.eq(cold?.hidden, true, "it is hidden on a cold browser — no progress bar at zero");
  r.eq(cold?.text, "", "…and renders nothing at all until there is a wallet to read");

  /* --- connect; the stub holds four sample cards -------------------------- */
  await page.evaluate(() => document.querySelector(".wallet__btn")?.click());
  await until(page, () => !!document.querySelector(".wallet__addr"), { timeout: 8000 });

  const panel = await until(
    page,
    () => {
      const host = document.getElementById("daglabs-titles");
      if (!host || host.hidden) return null;
      return {
        count: host.querySelector(".titles__count")?.textContent.trim() ?? null,
        types: [...host.querySelectorAll(".titles__type")].map((n) =>
          n.textContent.replace(/\s+/g, " ").trim()
        ),
        titles: [...host.querySelectorAll(".titles__name")].map((n) => n.textContent.trim()),
        note: host.querySelector(".titles__note")?.textContent.trim() ?? null,
        /* ANY control at all. A tracker that pays out would need one. */
        controls: [...host.querySelectorAll("button, a, input")].map((n) =>
          (n.textContent || n.value || "").trim()
        ),
      };
    },
    { timeout: 10000 }
  );

  r.expect(!!panel, "the panel appears once a wallet is connected");
  if (!panel) return r;

  r.expect(
    /\d+ of \d+ species held/.test(panel.count ?? ""),
    "it counts species held against the catalogue",
    `read ${JSON.stringify(panel.count)}`
  );

  /* Every type gets a row whether or not anything of it is held — the same rule
     the filter pills follow, and the same rule the catalogue follows for an
     unmined species: the gap is the information. */
  r.eq(panel.types.length, 5, "all five types have a row, including the empty ones");

  /* The stub wallet holds four cards, so there is at least a first milestone. */
  r.expect(
    panel.titles.length > 0,
    "the sample wallet has earned at least one title",
    `titles: ${panel.titles.join(", ")}`
  );

  /* --- (2) THE NOTE IS RENDERED ------------------------------------------- */
  r.expect(!!panel.note, "the completion note is on the page");
  r.expect(
    /cosmetic/i.test(panel.note ?? ""),
    "the note says the titles are cosmetic",
    `read ${JSON.stringify(panel.note)}`
  );
  r.expect(
    /mints nothing/i.test(panel.note ?? ""),
    "the note says completing a set mints nothing"
  );
  r.expect(
    /duel/i.test(panel.note ?? ""),
    "the note says completion changes nothing in a duel"
  );

  /* --- no claim, no payout -------------------------------------------------
     NOT "no controls at all", which is what this said first and which was wrong
     as soon as the binder share landed. Sharing a picture of a collection is a
     control that hands over nothing; what must not exist is a control that
     COLLECTS something, because that is the shape the kompu gacha prohibition is
     about (Japan's CAA, 2012) and a "Claim" button is how it would arrive.

     So the check is on what a control would DO, by name. It is a weaker
     invariant than "none" and it is the one that was actually meant — the earlier
     version would have been satisfied by a panel with a Claim button on it if the
     button had been the only one and somebody had loosened the count. */
  const CLAIMS = /claim|collect|redeem|unlock|reward|get (your|my)|mint/i;
  const claiming = panel.controls.filter((t) => CLAIMS.test(t));
  r.eq(
    claiming.length,
    0,
    `the panel offers nothing to claim. Found: ${claiming.join(", ")}`
  );
  /* Every control on it is one that gives nothing out. */
  r.expect(
    panel.controls.every((t) => /show off|share/i.test(t)),
    "and every control on it only shares",
    `controls: ${panel.controls.join(", ")}`
  );

  r.note(`count: ${panel.count}`);
  r.note(`titles: ${panel.titles.join(" · ")}`);
  r.note(`types: ${panel.types.join(" · ")}`);

  return r;
}
