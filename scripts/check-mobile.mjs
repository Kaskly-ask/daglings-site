/**
 * DAGLINGS — mobile audit.
 *
 *   npm run serve                 (in another terminal)
 *   node scripts/check-mobile.mjs
 *
 * Opens every page at phone and tablet width in a REAL viewport with touch
 * emulation on, and reports what a phone would actually hit:
 *
 *   - horizontal overflow, and which elements cause it
 *   - tap targets under 44px
 *   - text under the type floor
 *   - fixed-position elements (they are what collide with the iOS safe areas)
 *
 * A REAL VIEWPORT MATTERS. The first version of this ran each page in a
 * 390px-wide iframe, which gets the media queries right and the rest wrong:
 * an iframe cannot report `pointer: coarse`, so every rule gated on it was
 * invisible, and it disagreed with a real 390px window about overflow in the
 * nav. Both were real bugs the iframe said were fixed.
 *
 * Needs puppeteer-core, which comes with lighthouse — see check-pwa.mjs.
 */

let puppeteer;
try {
  puppeteer = (await import("puppeteer-core")).default;
} catch {
  console.error(
    "check-mobile needs puppeteer-core, which comes with lighthouse.\n" +
      "  npm install --no-save lighthouse"
  );
  process.exit(2);
}

const BASE = process.argv[2] ?? "http://localhost:8731";
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const CHROME = process.env.CHROME_PATH ?? EDGE;

const PAGES = [
  "index.html", "daglabs.html", "shop.html", "trade.html", "deck.html", "battle.html",
  // A long read with a sticky TOC, a rotated card and two diagrams — more
  // small type and more fixed-width figures than any other page on the site.
  "rules.html",
  // The longest read on the site: the same sticky TOC, 39 cards, and three
  // different two-column rows that all have to collapse to one.
  "lore.html",
  // The error page is a real page with real chrome, and it is the one a reader
  // is most likely to meet on a phone, from a stale link.
  "404.html",
];
const VIEWPORTS = [
  { name: "phone 390", width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  { name: "tablet 768", width: 768, height: 1024, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
];

const MIN_TAP = 44;
const MIN_FONT = 12; // the label floor; prose is checked at 14 separately

const audit = (minTap, minFont) => {
  const de = document.documentElement;
  const vw = de.clientWidth;
  const sel = (el) => {
    const id = el.id ? `#${el.id}` : "";
    const cls =
      typeof el.className === "string" && el.className
        ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".")
        : "";
    return `${el.tagName.toLowerCase()}${id}${cls}`.slice(0, 58);
  };
  const buried = (el) => {
    let n = el;
    while (n && n.nodeType === 1) {
      const cs = getComputedStyle(n);
      if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return true;
      n = n.parentElement;
    }
    return false;
  };

  const res = {
    overflow: de.scrollWidth > vw + 1 ? `${de.scrollWidth} > ${vw}` : null,
    wide: [], taps: [], small: [], fixed: [],
    pointer: matchMedia("(pointer: coarse)").matches ? "coarse" : "fine",
  };
  const seen = new Set();
  const once = (k) => (seen.has(k) ? false : (seen.add(k), true));

  for (const el of document.querySelectorAll("body *")) {
    const cs = getComputedStyle(el);
    if (cs.display === "none") continue;
    const r = el.getBoundingClientRect();
    const shown = r.width > 0 && r.height > 0 && !buried(el);
    if (!shown) continue;

    if (r.right > vw + 1 && once("w" + sel(el))) {
      res.wide.push(`${sel(el)} right=${Math.round(r.right)}`);
    }
    if (cs.position === "fixed" && once("f" + sel(el))) res.fixed.push(sel(el));

    if (el.matches("a[href], button, [role='button'], input, select, summary")) {
      if ((r.width < minTap || r.height < minTap) && once("t" + sel(el))) {
        res.taps.push(`${sel(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
    }
    const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (ownText) {
      const fs = parseFloat(cs.fontSize);
      /* Print on an illustrated OBJECT is not UI text and is not held to the
         type floor: a card's footer and a booster pack's "10 CARDS" are
         scaled with the thing they are printed on, the way they would be in
         the hand. The card's own legibility at small sizes is handled by the
         compact-card container queries in css/card.css instead. */
      const onAnObject = el.closest(".dc-card, .pack");
      if (fs < minFont && !onAnObject && once("s" + sel(el))) {
        res.small.push(`${sel(el)} ${fs.toFixed(1)}px`);
      }
    }
  }
  return res;
};

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--no-sandbox", "--disable-gpu"],
});

let failures = 0;
try {
  for (const vp of VIEWPORTS) {
    console.log(`\n${"=".repeat(58)}\n${vp.name}\n${"=".repeat(58)}`);
    const page = await browser.newPage();
    await page.setViewport(vp);

    /* PAST THE 18+ GATE, or this audits the gate instead of the shop.
       shop.html and trade.html mount js/agegate.js before they build anything, so
       with no answer stored this loop would measure a two-button interstitial and
       report both pages clean — silently dropping mobile coverage from the two
       pages with the most controls on them. Answered here rather than in the audit
       so it is visible at the top of the run.

       Set on 404.html first because localStorage is per origin and needs a
       document on that origin to write to. */
    await page.goto(`${BASE}/404.html`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.evaluate(() => {
      try { localStorage.setItem("daglings.age.v1", "over"); } catch {}
    });

    for (const p of PAGES) {
      await page.goto(`${BASE}/${p}`, { waitUntil: "networkidle2", timeout: 30000 });
      await new Promise((r) => setTimeout(r, 900)); // async modules build cards
      const r = await page.evaluate(audit, MIN_TAP, MIN_FONT);

      const bad = (r.overflow ? 1 : 0) + r.wide.length + r.taps.length + r.small.length;
      failures += (r.overflow ? 1 : 0) + r.taps.length + r.small.length;
      console.log(`\n-- ${p}  (pointer: ${r.pointer})`);
      console.log(`   overflow : ${r.overflow ?? "none"}`);
      if (r.wide.length) console.log("   wide     :\n" + r.wide.slice(0, 6).map((s) => "     " + s).join("\n"));
      console.log(`   taps<${MIN_TAP}  : ${r.taps.length}` + (r.taps.length ? "\n" + r.taps.slice(0, 8).map((s) => "     " + s).join("\n") : ""));
      console.log(`   font<${MIN_FONT}  : ${r.small.length}` + (r.small.length ? "\n" + r.small.slice(0, 8).map((s) => "     " + s).join("\n") : ""));
      console.log(`   fixed    : ${r.fixed.join(", ") || "none"}`);
      if (!bad) console.log("   clean");
    }
    await page.close();
  }
} finally {
  await browser.close();
}

console.log(`\ncheck-mobile: ${failures} issue(s)`);
process.exit(failures ? 1 : 0);
