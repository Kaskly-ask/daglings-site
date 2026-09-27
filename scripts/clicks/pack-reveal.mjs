/**
 * BUY A PACK, AND THE REVEAL DOES NOT TELEGRAPH WHAT IS IN IT.
 *
 * Two flows in one browser session, because they were the same ten-card
 * reveal walked twice (this file absorbed pack-purchase.mjs; HANDOFF §27):
 *
 * THE PURCHASE — the longest click chain on the site. Buy enables once a
 * price is on screen, the quote names a KAS amount, Cancel dismisses it,
 * Confirm credits a pack, and opening a pack consumes it. The rate is served
 * locally (`stubRate`): a check that needs the internet goes red for reasons
 * nobody here can fix, and a fixed rate makes every quote figure deterministic.
 *
 * THE REVEAL WORKS — ten cards, one click each (HANDOFF §16 warns that a script
 * which only waits measures an empty grid), a summary at the end — AND IS
 * HONEST. Every assertion below corresponds to a pattern in
 * docs/private/ops/RESEARCH_TCG_RETENTION.md §2 that the sequence used to exhibit.
 *
 *   1. EVERY CARD IS SEATED FACE-DOWN. It used to be seated face-up, so the
 *      finish was on screen before any "reveal" happened at all.
 *   2. THE WIND-UP IS THE SAME LENGTH FOR EVERY CARD. It used to be 0ms for a
 *      blue, 520ms for a holo and 900ms for a red or better — so the pause told
 *      you what you had. This reads the computed `animation-duration` off each
 *      card as it winds up and asserts all of them are identical, which is a
 *      property no amount of reading the CSS can confirm once a modifier exists.
 *   3. THE GLOW NEVER NAMES THE PACK'S CONTENTS. It used to add `is-holo` /
 *      `is-red` / `is-gold` / `is-purple` mid-bloom, read off the best card,
 *      before a single card was turned over — the colour-coded pre-reveal tell
 *      Larche et al. (2021) measured as raising arousal and urge to continue.
 *   4. "REVEAL ALL" EXISTS AND WORKS, from the first card rather than after nine.
 *   5. THERE IS NO "OPEN ANOTHER" ON THE REVEAL SCREEN, and the three options
 *      that are there are the three rec 9 names. The control lives on the shop.
 *
 * HOW (2) AND (3) ARE OBSERVED: a MutationObserver installed in the page before
 * the pack is opened, recording every class change under the overlay. Polling
 * cannot see a 420ms class reliably, and a flow that missed it would pass by
 * accident — which for a check about a manipulative pattern is worse than not
 * having one.
 */
import { acceptAgeGate, open, resetState, stubRate, until, report, clickUntil } from "./harness.mjs";

export const name = "pack: buy → quote → confirm, then a face-down reveal with no tell";

/** Recorded in the page. Kept here so the shape has one definition. */
async function instrument(page) {
  await page.evaluate(() => {
    window.__reveal = { glow: [], seat: [], wind: [], flipped: [], turned: new Set() };
    const mount = document.getElementById("open-mount");
    if (!mount) return;

    const noteGlow = (n) => {
      if (n.classList?.contains("opening__glow")) {
        window.__reveal.glow.push([...n.classList].join(" "));
      }
    };
    const noteCard = (n) => {
      if (!n.classList?.contains("opening__card")) return;
      if (n.classList.contains("is-winding")) {
        window.__reveal.wind.push({
          /* The computed duration, read while the class is actually on. This is
             the number that used to depend on the finish. */
          duration: getComputedStyle(n).animationDuration,
          /* And what the card turns out to be, so the two can be compared. A
             `dc-card--gold` on a FACE-DOWN card is fine — the face is behind the
             back and this is the owner's own card — but the wind-up must not
             know about it. */
          finish: ["plain", "holo", "red", "gold", "purple"].find(
            (f) => n.classList.contains(`dc-card--${f}`)
          ) ?? (n.classList.contains("dc-card--windowed") ? "plain" : "?"),
          faceDown: n.classList.contains("dc-card--flipped"),
        });
      }
    };

    new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === "childList") {
          for (const n of m.addedNodes) {
            if (n.nodeType !== 1) continue;
            noteGlow(n);
            for (const g of n.querySelectorAll?.(".opening__glow") ?? []) noteGlow(g);
            /* Counted, not inspected. See the note on `seat` below: a
               MutationObserver callback runs a microtask later, so `n.classList`
               here is the element's CURRENT state and not its state when it was
               added. */
            if (n.classList?.contains("opening__card")) window.__reveal.seat.push(1);
          }
        }
        if (m.type === "attributes" && m.attributeName === "class") {
          noteGlow(m.target);
          noteCard(m.target);
          /* A card going from face-down to face-up: the actual reveal. */
          const was = (m.oldValue ?? "").includes("dc-card--flipped");
          const now = m.target.classList.contains("dc-card--flipped");
          if (was && !now) window.__reveal.flipped.push(true);
          /* Counted per ELEMENT, not per mutation. A card's class attribute is
             written several times on its way through the sequence (is-winding on
             and off, is-shown on and off, opening__card to opening__landed), and
             a naive "oldValue had flipped, now it does not" counter fires more
             than once per card. Identity is the thing being counted, so count
             identities. */
          if (was && !now) window.__reveal.turned.add(m.target);
        }
      }
    }).observe(mount, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
      attributeOldValue: true,
    });
  });
}

export async function run(page) {
  const r = report(name);
  await resetState(page);
  /* shop.html is 18+ (js/agegate.js). This flow is about the reveal behind the
     gate; scripts/clicks/shop-agegate.mjs tests the gate itself. */
  await acceptAgeGate(page);
  await stubRate(page, 0.04);
  await open(page, "shop.html");

  // --- connect, because everything here needs a wallet ---------------------
  await page.evaluate(() => document.querySelector(".wallet__btn")?.click());
  r.expect(
    !!(await until(page, () => !!document.querySelector(".wallet__addr"), { timeout: 6000 })),
    "the wallet connects"
  );

  /* ======================================================================
     THE PURCHASE (was pack-purchase.mjs)
     ====================================================================== */

  // --- the price has to land before Buy is offered -------------------------
  const priced = await until(
    page,
    () => {
      const b = [...document.querySelectorAll(".shop__cta")].find((x) => /buy/i.test(x.textContent));
      return b && !b.disabled ? b.textContent.trim() : null;
    },
    { timeout: 12000 }
  );
  r.expect(!!priced, "the Buy button enables once a price is on screen");
  if (!priced) return r;

  const packsBefore = await page.evaluate(() => document.querySelectorAll(".inv__slot").length);

  // --- Buy → a quote panel -------------------------------------------------
  const pressBuy = () =>
    page.evaluate(() => {
      [...document.querySelectorAll(".shop__cta")].find((x) => /buy/i.test(x.textContent))?.click();
    });
  await pressBuy();
  const quote = await until(
    page,
    () => {
      const panel = document.querySelector(".quote");
      if (!panel) return null;
      const confirm = [...panel.querySelectorAll("button")].find((b) => /confirm/i.test(b.textContent));
      return confirm
        ? {
            amount: panel.querySelector(".quote__amount")?.textContent.trim() ?? null,
            hasCancel: !!panel.querySelector(".quote__cancel"),
          }
        : null;
    },
    { timeout: 8000 }
  );
  r.expect(!!quote, "Buy opens a quote panel with a Confirm button");
  if (!quote) return r;
  r.expect(/\d/.test(quote.amount ?? ""), "the quote names a KAS amount", `amount read ${JSON.stringify(quote.amount)}`);
  r.expect(quote.hasCancel, "the quote offers Cancel as well as Confirm");

  /* Cancel first, and assert it actually dismisses — a quote you cannot back
     out of is a worse bug than one that will not open, because by then the
     reader has committed to nothing and cannot say so. */
  await page.evaluate(() => document.querySelector(".quote__cancel")?.click());
  r.expect(!!(await until(page, () => !document.querySelector(".quote"), { timeout: 4000 })), "Cancel dismisses the quote");

  // --- buy again and go through with it ------------------------------------
  await pressBuy();
  await until(page, () => !!document.querySelector(".quote button"), { timeout: 8000 });
  await page.evaluate(() => {
    const panel = document.querySelector(".quote");
    [...panel.querySelectorAll("button")].find((b) => /confirm/i.test(b.textContent))?.click();
  });
  const bought = await until(page, (n) => document.querySelectorAll(".inv__slot").length > n, {
    timeout: 10000,
    arg: packsBefore,
  });
  r.expect(!!bought, "confirming credits a pack to the inventory", `slots stayed at ${packsBefore}`);
  if (!bought) return r;
  r.expect(!!(await until(page, () => !document.querySelector(".quote"), { timeout: 4000 })), "the quote panel closes once paid");
  const packsBought = await page.evaluate(() => document.querySelectorAll(".inv__slot").length);

  /* ======================================================================
     THE REVEAL
     ====================================================================== */

  /* Five more packs from the dev button, so the single-card path and Reveal
     all can both be walked without buying each one. */
  const dev = await page.evaluate(() => {
    const b = [...document.querySelectorAll(".shop__dev")].find((x) => /booster/i.test(x.textContent));
    if (!b) return false;
    b.click();
    return true;
  });
  r.expect(dev, "the dev server offers the +5 packs button", "is /__assets.json answering?");
  if (!dev) return r;
  await until(page, (n) => document.querySelectorAll(".inv__slot").length === n + 5 || null, {
    timeout: 6000,
    arg: packsBought,
  });
  const stocked = await page.evaluate(() => document.querySelectorAll(".inv__slot").length);
  r.eq(stocked, packsBought + 5, "the dev button adds five packs to the one bought");

  /* --- (5b) the shop carries "Open another" ------------------------------- */
  const again = await page.evaluate(() => {
    const b = document.querySelector(".inv__again");
    return b ? b.textContent.trim() : null;
  });
  r.expect(
    /open (another|it)/i.test(again ?? ""),
    "the shop offers Open another beside the sealed inventory",
    `read ${JSON.stringify(again)}`
  );

  /* --- FORCE A RARE CARD INTO THE SAMPLE ---------------------------------
     The wind-up assertion is the centre of this flow, and it is only worth
     anything if the sample contains more than one kind of card. On a natural
     pack that is a coin toss: blue is 94% of cards, so three revealed cards are
     all plain about 83% of the time — and a run that compares three identical
     finishes and finds one duration has proved nothing at all.

     `?force=gold` (js/shop-page.js, dev-gated) upgrades the best card in the
     pack to a legal gold. Every card in this pack is then revealed BY HAND, so
     the gold is certainly in the sample whichever slot it landed in, and the
     comparison is across a real spread of finishes. The dev packs live in
     localStorage and survive the reload. */
  await open(page, "shop.html?force=gold");

  // --- open one, watching everything ---------------------------------------
  await instrument(page);
  /* WAIT FOR THE SLOT. open() proves the page booted, not that the shop has
     read the wallet and drawn its inventory — under a parallel run that comes
     later, and a `?.click()` on a slot not drawn yet clicks nothing, so the
     overlay never opened and this read as "not sealed". */
  const slot = await until(page, () => !!document.querySelector(".inv__slot"), { timeout: 10000 });
  r.expect(!!slot, "the sealed pack is in the inventory to open");
  await page.evaluate(() => document.querySelector(".inv__slot")?.click());
  const sealed = await until(page, () => !!document.querySelector(".opening__unopened"), { timeout: 8000 });
  r.expect(!!sealed, "the overlay arrives sealed");
  if (!sealed) return r;

  await page.evaluate(() => document.querySelector(".opening__unopened")?.click());
  const dealt = await until(page, () => !!document.querySelector(".opening__grid"), { timeout: 20000 });
  r.expect(!!dealt, "the pack tears and the deck comes out");
  if (!dealt) return r;

  /* --- (1) the first card is face-down before anybody clicks -------------- */
  const seated = await until(
    page,
    () => {
      const c = document.querySelector(".opening__seat .dc-card");
      return c
        ? {
            faceDown: c.classList.contains("dc-card--flipped"),
            flippable: c.classList.contains("dc-card--flippable"),
          }
        : null;
    },
    { timeout: 8000 }
  );
  r.expect(!!seated, "a card is seated on the deck");
  r.eq(seated?.faceDown, true, "the seated card is FACE-DOWN before any click");
  r.eq(seated?.flippable, true, "…and is marked flippable, so the turn animates");

  /* --- (4) Reveal all is on screen from the first card --------------------
     POLLED, not read once. The control is appended at the END of runReveal(),
     after emerge() has glided the deck out of the pack — about a second and a
     half after `.opening__grid` exists. Reading it the instant the grid appears
     is a race, and it is a race that fails in the direction of "the button is
     missing", which would be a very convincing false alarm. */
  const hasAll = await until(
    page,
    () => {
      const b = document.querySelector(".opening__all");
      return b
        ? { text: b.textContent.trim(), h: Math.round(b.getBoundingClientRect().height) }
        : null;
    },
    { timeout: 10000 }
  );
  r.expect(!!hasAll, "Reveal all is offered from the start, not after nine cards");
  r.expect((hasAll?.h ?? 0) >= 20, "Reveal all is laid out", `height ${hasAll?.h}px`);

  /* --- reveal three by hand, then the rest at once ------------------------ */
  const countUp = () =>
    page.evaluate(() => document.querySelectorAll(".opening__landed, .opening__slot .dc-card").length);

  /* PACK_SIZE is read from the page rather than typed here, so this cannot
     quietly stop covering the whole pack if the pack size changes. */
  const packSize = await page.evaluate(async () => (await import("/js/roll.js")).PACK_SIZE);
  r.expect(packSize > 0, "PACK_SIZE is readable from the roll engine");

  /* EVERY card by hand, so the forced gold is certainly among the wind-ups. */
  let landed = await countUp();
  for (let i = 0; i < packSize && landed < packSize; i++) {
    const grew = await clickUntil(
      page,
      ".opening__stage",
      (n) => {
        const c = document.querySelectorAll(".opening__landed, .opening__slot .dc-card").length;
        return c > n ? c : null;
      },
      { tries: 16, gap: 500, arg: landed }
    );
    if (grew == null) break;
    landed = grew;
  }
  r.eq(landed, packSize, `all ${packSize} cards reveal, one click at a time`);

  /* --- (2) THE WIND-UP WAS THE SAME LENGTH EVERY TIME ---------------------
     This is the assertion the whole flow is built around. Before the rewrite the
     answer here would have been three different durations — 0s for a blue, 0.52s
     for a holo, 0.9s for a red or better — which is the pause telling a player
     what they have before the card does. */
  const wind = await page.evaluate(() => window.__reveal.wind);
  r.expect(wind.length >= packSize - 1, "the wind-up was observed on each card", `saw ${wind.length}`);

  const finishes = [...new Set(wind.map((w) => w.finish))];
  /* THE SAMPLE HAS TO BE MIXED or the comparison is vacuous. If ?force=gold did
     not take — the dev gate is off, say — this says so rather than passing on a
     pack of ten identical blues. */
  r.expect(
    finishes.length >= 2,
    "the sample contains more than one finish, so the comparison means something",
    `only saw ${finishes.join(", ")} — did ?force=gold apply?`
  );

  const durations = [...new Set(wind.map((w) => w.duration))];
  r.eq(
    durations.length,
    1,
    "every card winds up for exactly the same time, whatever it turns out to be"
  );
  r.expect(
    wind.every((w) => w.faceDown),
    "the wind-up plays while the card is still face-down",
    `face-up during wind-up on ${wind.filter((w) => !w.faceDown).length} card(s)`
  );
  r.note(
    `wind-up ${durations.join(" / ")} across finishes: ${wind.map((w) => w.finish).join(", ")}`
  );

  /* --- (3) the glow never named the contents ------------------------------ */
  const glow = await page.evaluate(() => window.__reveal.glow);
  r.expect(glow.length > 0, "the glow beat was observed", "no .opening__glow seen at all");
  const tells = glow.filter((c) => /\bis-(holo|red|gold|purple)\b/.test(c));
  r.eq(
    tells.length,
    0,
    "the glow never carries a finish class — no pre-reveal rarity tell"
  );
  if (tells.length) r.note(`glow classes seen: ${tells.join(" | ")}`);

  /* --- the summary arrives on its own once the last card lands ------------ */
  const summary = await until(page, () => !!document.querySelector(".opening__summary"), {
    timeout: 15000,
  });
  r.expect(!!summary, "the summary appears once the pack is fully revealed");

  /* EVERY CARD WENT FACE-DOWN → FACE-UP, and this is the assertion that carries
     the whole claim. `turned` is a Set of elements for which a class mutation's
     `oldValue` CONTAINED `dc-card--flipped` and whose new value did not — so it
     counts cards that were genuinely turned over, once each.

     IT HAS TO BE oldValue, NOT classList. The first version of this checked
     `n.classList.contains("dc-card--flipped")` on each card as it was added to
     the seat, and reported one card in ten as seated face-up. That was the check
     being wrong, not the page: a MutationObserver callback runs a microtask after
     the mutation, so `classList` there is the element's state NOW — and a card
     seated and then turned up before the batch was delivered read as face-up at
     seat time. `oldValue` is the only snapshot a mutation record carries, so it
     is the only thing safe to reason about here. */
  const turned = await page.evaluate(() => ({
    seated: window.__reveal.seat.length,
    turned: window.__reveal.turned.size,
    /* And the end state, read off the page rather than off the recording. */
    stillFaceDown: document.querySelectorAll(".opening__slot .dc-card.dc-card--flipped").length,
  }));

  /* One short of the pack, and that is correct: the FIRST card is seated in
     runReveal() before the deck is attached to the document, deliberately — the
     seat is what gives the deck its height, so an empty one emerges as a sliver.
     A detached mutation is invisible to the observer. The first card's face-down
     state is asserted directly above instead, by polling the page. */
  r.expect(
    turned.seated >= packSize - 1,
    "every card was seated",
    `observed ${turned.seated} of ${packSize}`
  );
  r.eq(
    turned.turned,
    packSize,
    "EVERY card went from face-down to face-up — none was ever shown face-up"
  );
  r.eq(turned.stillFaceDown, 0, "no card was left face-down in the grid");

  /* --- (5) the summary options -------------------------------------------- */
  const opts = await page.evaluate(() => {
    const bar = document.querySelector(".opening__summary");
    if (!bar) return null;
    return {
      opts: [...bar.querySelectorAll(".opening__opt")].map((n) => n.textContent.trim()),
      hrefs: [...bar.querySelectorAll("a.opening__opt")].map((a) => a.getAttribute("href")),
      /* Anything at all on this bar that offers another pack. */
      sells: [...bar.querySelectorAll("button, a")]
        .map((n) => n.textContent.trim())
        .filter((t) => /open another|buy|another pack|one more/i.test(t)),
      tally: bar.querySelector(".opening__tally")?.textContent.trim() ?? null,
      hasDone: !!bar.querySelector(".opening__done"),
    };
  });
  r.expect(!!opts, "the summary bar rendered");
  if (!opts) return r;

  r.eq(
    opts.opts.join(" · "),
    "Add to deck · Show off · View in Daglabs",
    "the three post-pack options are the ones rec 9 names, in that order"
  );
  r.eq(opts.sells.length, 0, "NOTHING on the reveal screen offers another pack");
  r.expect(opts.hasDone, "there is still a way out");
  r.expect(
    opts.hrefs.includes("deck.html?tab=build") && opts.hrefs.includes("daglabs.html"),
    "Add to deck and View in Daglabs go where they say",
    `hrefs: ${opts.hrefs.join(", ")}`
  );
  r.expect(!!opts.tally, "the summary says what was in the pack", `tally was ${JSON.stringify(opts.tally)}`);
  r.note(`tally: ${opts.tally}`);

  /* --- back on the shop, the pack is spent ------------------------------- */
  await page.evaluate(() => document.querySelector(".opening__done")?.click());
  await until(page, (n) => document.querySelectorAll(".inv__slot").length < n || null, { timeout: 6000, arg: stocked });
  const left = await page.evaluate(() => document.querySelectorAll(".inv__slot").length);
  r.eq(left, stocked - 1, "opening consumes the pack");

  /* --- (4) REVEAL ALL, on a second pack ----------------------------------
     It needs its own pack because the first one was revealed card by card, to
     get the forced gold into the wind-up sample. Opening a second one is also
     the honest way round: "Reveal all" has to work from the FIRST card, which
     cannot be checked on a pack that is already nine-tenths open. */
  await page.evaluate(() => {
    window.__reveal = { glow: [], seat: [], wind: [], flipped: [], turned: new Set() };
  });
  await instrument(page);
  await page.evaluate(() => document.querySelector(".inv__slot")?.click());
  const sealed2 = await until(page, () => !!document.querySelector(".opening__unopened"), {
    timeout: 8000,
  });
  r.expect(!!sealed2, "a second pack opens");
  if (!sealed2) return r;
  await page.evaluate(() => document.querySelector(".opening__unopened")?.click());

  const allBtn = await until(page, () => !!document.querySelector(".opening__all"), {
    timeout: 20000,
  });
  r.expect(!!allBtn, "Reveal all is there on a freshly opened pack");

  /* Pressed with NOTHING yet revealed — the case a player most often actually
     wants, and the one a flow that reveals nine first would never exercise. */
  await page.evaluate(() => document.querySelector(".opening__all")?.click());
  const summary2 = await until(page, () => !!document.querySelector(".opening__summary"), {
    timeout: 30000,
  });
  r.expect(!!summary2, "Reveal all turns the whole pack over and finishes");

  const bulk = await page.evaluate(() => ({
    landed: document.querySelectorAll(".opening__landed, .opening__slot .dc-card").length,
    turned: window.__reveal.turned.size,
    stillFaceDown: document.querySelectorAll(".opening__slot .dc-card.dc-card--flipped").length,
    /* NO PER-CARD WIND-UP in a bulk reveal. If one crept in it would be a beat
       per card again, and a beat per card is a beat that can vary per card. */
    winds: window.__reveal.wind.length,
    bars: document.querySelectorAll(".opening__summary").length,
  }));
  r.eq(bulk.landed, packSize, "Reveal all landed every card");
  r.eq(bulk.turned, packSize, "…and every one of them was turned from face-down");
  r.eq(bulk.stillFaceDown, 0, "…with none left face-down");
  r.eq(bulk.winds, 0, "Reveal all runs no per-card wind-up, so it cannot become a tell");
  /* The summary is built once. seatNext(false) exists precisely so revealAll()
     does not trigger it mid-run and then again at the end. */
  r.eq(bulk.bars, 1, "the summary bar is built exactly once");

  await page.evaluate(() => document.querySelector(".opening__done")?.click());
  await until(page, (n) => document.querySelectorAll(".inv__slot").length < n || null, { timeout: 6000, arg: left });
  const left2 = await page.evaluate(() => document.querySelectorAll(".inv__slot").length);
  r.eq(left2, stocked - 2, "and that pack is spent too");

  return r;
}
