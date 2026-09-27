/**
 * THE SHARE IMAGES ACTUALLY DRAW, AND THERE IS NO PRICE IN THEM.
 *
 * `scripts/share.test.mjs` proves js/share.js cannot reach a price — clean
 * imports, no money-shaped strings, and call sites that hand it nothing but cards
 * and counts. What it cannot do is run the canvas, and a drawing module that
 * throws in a browser is a share button that says "Couldn't make the image".
 *
 * So this drives both images in a real browser and checks the pixels exist:
 *
 *   1. The pull image draws, at the OG frame's aspect, with ink on it.
 *   2. The binder image draws.
 *   3. Neither is blank — a canvas that threw halfway leaves a plausible-looking
 *      element behind, so "it returned a canvas" proves nothing. Both are sampled
 *      for non-background pixels.
 *   4. The handover path is exercised as far as a headless browser allows, and the
 *      button says something sensible rather than nothing.
 *
 * `navigator.share` and the clipboard both fail in headless, so the real path
 * under test is the download fallback — which is the one that has to work
 * everywhere anyway.
 */
import { acceptAgeGate, open, resetState, stubRate, until, report } from "./harness.mjs";

export const name = "share images: a pull and a binder draw, with no price on them";

/** Draw an image in the page and report what came out. */
const inspect = (page, fn) =>
  page.evaluate(async (body) => {
    const share = await import("./js/share.js");
    const canvas = await new Function("share", `return (${body})(share)`)(share);
    if (!canvas) return { ok: false, why: "no canvas" };

    const ctx = canvas.getContext("2d");
    const { width, height } = canvas;

    /* HOW MUCH INK IS ON IT. A canvas that threw halfway still exists and still
       has a size, so "it returned a canvas" proves nothing at all — this counts
       pixels that are not the void background. */
    const data = ctx.getImageData(0, 0, width, height).data;
    let lit = 0;
    for (let i = 0; i < data.length; i += 4 * 97) {
      // #0a0e16, with a little slack for the bloom.
      if (data[i] > 30 || data[i + 1] > 34 || data[i + 2] > 42) lit++;
    }

    /* And it has to be readable as a PNG — toBlob is where a tainted canvas
       throws, which is the failure a crossOrigin mistake produces. */
    const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));

    return {
      ok: true,
      width,
      height,
      ratio: Math.round((width / height) * 100) / 100,
      litShare: lit / (data.length / (4 * 97)),
      bytes: blob ? blob.size : 0,
    };
  }, fn.toString());

export async function run(page) {
  const r = report(name);
  await resetState(page);
  await acceptAgeGate(page);
  await stubRate(page, 0.04);

  /* Daglabs, because it has the roster and the art manifest loaded — the images
     draw from the same `?v=` thumbs the page has already fetched. */
  await open(page, "daglabs.html");

  /* --- (1) the pull image -------------------------------------------------- */
  const pull = await inspect(page, async (share) => {
    const { loadRoster } = await import("./js/data.js");
    const { squareThumbUrl } = await import("./js/card.js");
    const { species } = await loadRoster();
    const cards = species.slice(0, 10).map((sp, i) => ({
      name: sp.name,
      finish: i === 0 ? "gold" : i === 1 ? "red" : i === 2 ? "holo" : "plain",
      level: 4 + (i % 5),
      atk: 5,
      def: 3,
      art: squareThumbUrl(sp),
    }));
    return share.drawPull({ cards, seed: 42 });
  });

  r.expect(pull.ok, "the pull image draws", pull.why);
  if (pull.ok) {
    /* The OG frame, doubled. Every social preview crops to about 1.9:1. */
    r.expect(
      Math.abs(pull.ratio - 1.9) < 0.05,
      "at the social-preview aspect",
      `${pull.width}x${pull.height} = ${pull.ratio}:1`
    );
    r.expect(
      pull.litShare > 0.02,
      "and there is actually ink on it",
      `only ${(pull.litShare * 100).toFixed(1)}% of sampled pixels are not background`
    );
    /* toBlob throwing is what a tainted canvas does, and a tainted canvas is what
       a missing crossOrigin on the art produces — an image that looks right on
       screen and cannot be saved. */
    r.expect(
      pull.bytes > 10_000,
      "and it reads back as a PNG, so the canvas is not tainted",
      `${pull.bytes} bytes`
    );
    r.note(`pull: ${pull.width}x${pull.height}, ${(pull.litShare * 100).toFixed(1)}% ink, ${Math.round(pull.bytes / 1024)}KB`);
  }

  /* --- (2) the binder image ------------------------------------------------ */
  const binder = await inspect(page, async (share) => {
    const { loadRoster } = await import("./js/data.js");
    const { squareThumbUrl } = await import("./js/card.js");
    const { species } = await loadRoster();
    const cards = species.slice(0, 6).map((sp) => ({
      name: sp.name,
      finish: "plain",
      level: 3,
      atk: 4,
      def: 2,
      art: squareThumbUrl(sp),
    }));
    return share.drawBinder({
      held: 12,
      total: species.length,
      cards,
      titles: ["Catalogue Hand", "Foil-Struck"],
    });
  });

  r.expect(binder.ok, "the binder image draws", binder.why);
  if (binder.ok) {
    r.expect(binder.litShare > 0.02, "and there is ink on it too");
    r.expect(binder.bytes > 10_000, "and it reads back as a PNG");
    r.note(`binder: ${binder.width}x${binder.height}, ${Math.round(binder.bytes / 1024)}KB`);
  }

  /* --- (3) the button on Daglabs ------------------------------------------ */
  await page.evaluate(() => document.querySelector(".wallet__btn")?.click());
  r.expect(!!(await until(page, () => !!document.querySelector(".wallet__addr"), { timeout: 8000 })), "the wallet connects");

  const btn = await until(
    page,
    () => document.querySelector(".titles__share")?.textContent.trim() ?? null,
    { timeout: 10000 }
  );
  r.expect(!!btn, "Daglabs offers a binder share once a wallet is connected");

  /* Pressing it: headless has no share sheet and no clipboard permission, so this
     exercises the download fallback. What is being checked is that the button
     resolves to a REAL answer rather than the catch-all failure. */
  await page.evaluate(() => document.querySelector(".titles__share")?.click());
  const said = await until(
    page,
    () => {
      const t = document.querySelector(".titles__share")?.textContent.trim();
      return t && !/drawing/i.test(t) && !/show off/i.test(t) ? t : null;
    },
    { timeout: 20000 }
  );
  r.expect(!!said, "pressing it resolves to an answer");
  r.expect(
    said !== "Couldn't make the image",
    "and the image was made",
    `button said: ${said}`
  );
  r.note(`binder button: ${said}`);

  /* --- (4) no price anywhere on the page's share surface ------------------ */
  /* Belt and braces over the unit test: read the rendered button and its panel
     and check nothing money-shaped crept into the copy around it. */
  const around = await page.evaluate(
    () => document.getElementById("daglabs-titles")?.textContent.replace(/\s+/g, " ").trim() || null
  );
  /* ASSERTED PRESENT FIRST. This used to be `if (around) { … }`, so a panel
     that was missing altogether skipped the price check and passed it. */
  r.expect(!!around, "the binder panel is on the page to be read");
  r.expect(
    !!around && !/\$\d|\bKAS\b|\bworth\b/i.test(around),
    "the binder panel's copy mentions no price",
    `read: ${(around ?? "").slice(0, 160)}`
  );

  return r;
}
