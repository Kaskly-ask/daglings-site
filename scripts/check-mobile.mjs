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
 *   - at DESKTOP width, any block in <main> that starts left of the page's
 *     column (.wrap) — see THE COLUMN RULE below
 *
 * A REAL VIEWPORT MATTERS. The first version of this ran each page in a
 * 390px-wide iframe, which gets the media queries right and the rest wrong:
 * an iframe cannot report `pointer: coarse`, so every rule gated on it was
 * invisible, and it disagreed with a real 390px window about overflow in the
 * nav. Both were real bugs the iframe said were fixed.
 *
 * Needs puppeteer-core, a devDependency (`npm install`; it downloads no browser).
 */

let puppeteer;
try {
  puppeteer = (await import("puppeteer-core")).default;
} catch {
  console.error(
    "check-mobile: puppeteer-core is missing. It is a devDependency — run `npm install`."
  );
  process.exit(2);
}

/* The age key comes from js/agegate.js rather than being retyped, so a key
   bump cannot leave these checks seeding a key nothing reads. */
const { AGE_STORAGE_KEY } = await import("../js/agegate.js");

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

/* THE 18+ GATE, AS A MODAL. Audited on its own, with no answer stored, at the
   two phone/tablet widths and at desktop — the shipped version rendered inline,
   pinned to the left edge with its chamfer cut off, and every check below passed
   anyway because they audit the page behind it. So: is it centred on both axes,
   inside the viewport, over a page that cannot scroll or be clicked, with
   buttons a thumb can hit? */
const auditGate = (minTap) => {
  const veil = document.querySelector(".agegate-veil");
  const panel = document.querySelector(".agegate");
  if (!veil || !panel) return { missing: true };
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const v = veil.getBoundingClientRect();
  const r = panel.getBoundingClientRect();
  const nav = document.querySelector(".nav__link");
  const before = window.scrollY;
  window.scrollTo(0, 400);
  const scrolled = window.scrollY !== before;
  window.scrollTo(0, before);
  const hit = nav ? document.elementFromPoint(
    nav.getBoundingClientRect().left + 2, nav.getBoundingClientRect().top + 2) : null;
  return {
    fixed: getComputedStyle(veil).position === "fixed",
    covers: v.left <= 0 && v.top <= 0 && v.right >= vw && v.bottom >= vh,
    inside: r.left >= 0 && r.right <= vw + 0.5,
    centredX: Math.abs(r.left - (vw - r.right)) <= 1.5,
    centredY: r.height >= vh - 48 || Math.abs(r.top - (vh - r.bottom)) <= 1.5,
    width: Math.round(r.width),
    scrolled,
    navInert: !!nav && !!nav.closest("[inert]") && (!hit || !!hit.closest(".agegate-veil")),
    smallButtons: [...panel.querySelectorAll("button, a")]
      .map((b) => b.getBoundingClientRect())
      .filter((b) => b.height < minTap || b.width < minTap).length,
    buttons: panel.querySelectorAll("button").length,
  };
};

/* THE COLUMN RULE. Every block in <main> starts inside the page's column —
   the box a .wrap gets — unless it is a full-bleed band (edge to edge). Twice a
   panel shipped mounted straight into a <section> with no .wrap: the 18+ gate,
   then the home page's Field Journal. Each sat at x=0 with its chamfer cut off,
   and every other check here passed, because nothing overflowed and nothing was
   small. The column is measured from a probe .wrap, so it is whatever the CSS
   says it is. Cards, packs and anything transformed or in a horizontal
   scroller are left alone: those are placed by their own layouts. Only the
   outermost offender is reported. */
const auditColumn = () => {
  const vw = document.documentElement.clientWidth;
  const probe = document.createElement("div");
  probe.className = "wrap";
  probe.style.height = "1px";
  document.body.append(probe);
  const col = probe.getBoundingClientRect();
  probe.remove();
  const main = document.querySelector("main");
  if (!main) return { col: null, bad: [] };
  const sel = (el) => {
    const id = el.id ? `#${el.id}` : "";
    const cls =
      typeof el.className === "string" && el.className
        ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".")
        : "";
    return `${el.tagName.toLowerCase()}${id}${cls}`.slice(0, 58);
  };
  const bad = [];
  const flagged = new Set();
  for (const el of main.querySelectorAll("*")) {
    if (el.closest(".dc-card, .pack, .tilt-scene")) continue;
    const cs = getComputedStyle(el);
    if (["none", "contents"].includes(cs.display) || ["fixed", "absolute"].includes(cs.position)) continue;
    let n = el.parentElement;
    let skip = false;
    while (n && n !== main.parentElement) {
      const c = getComputedStyle(n);
      if (flagged.has(n) || c.display === "none" || c.visibility === "hidden" ||
          c.transform !== "none" || /auto|scroll/.test(c.overflowX)) { skip = true; break; }
      n = n.parentElement;
    }
    if (skip) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (r.left <= 1 && r.right >= vw - 1) continue; // a full-bleed band
    if (r.left < col.left - 1) {
      flagged.add(el);
      bad.push(`${sel(el)} left=${Math.round(r.left)} (column starts ${Math.round(col.left)})`);
    }
  }
  return { col: [Math.round(col.left), Math.round(col.right)], bad };
};

/* THE CORNER RULE. A .cut element clips a triangle --c deep off each corner
   (css/site.css), so any text or control that reaches into one of those
   triangles is drawn with a piece missing — "FIELD JOURNAL" rendered as
   "ELD JOURNAL". This measures the real thing: the cut size is read off the
   element's own computed clip-path, text is measured by its LINE BOXES (a
   Range), not by its block, and a control by its box. A point (x, y) inside
   the box is clipped at the top-left when (x - left) + (y - top) < c, and
   likewise at the other three corners; a rectangle meets that triangle when
   its nearest corner does. Cards are the card component's business. */
const auditCorners = () => {
  const sel = (el) => {
    const id = el.id ? `#${el.id}` : "";
    const cls =
      typeof el.className === "string" && el.className
        ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".")
        : "";
    return `${el.tagName.toLowerCase()}${id}${cls}`.slice(0, 48);
  };
  const shown = (el) => {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return false;
    }
    return true;
  };
  const bad = [];
  const seen = new Set();
  for (const box of document.querySelectorAll(".cut")) {
    if (box.closest(".dc-card") || !shown(box)) continue;
    const m = /polygon\(\s*([\d.]+)px/.exec(getComputedStyle(box).clipPath);
    if (!m) continue;
    const c = parseFloat(m[1]);
    const B = box.getBoundingClientRect();
    if (B.width < 1 || B.height < 1 || c <= 0) continue;
    const rects = [];
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (!t.textContent.trim() || !shown(t.parentElement)) continue;
      const range = document.createRange();
      range.selectNodeContents(t);
      for (const r of range.getClientRects()) rects.push({ r, what: `"${t.textContent.trim().slice(0, 18)}"` });
    }
    for (const ctl of box.querySelectorAll("a[href], button, input, select, textarea, summary")) {
      if (shown(ctl)) rects.push({ r: ctl.getBoundingClientRect(), what: sel(ctl) });
    }
    for (const { r, what } of rects) {
      if (r.width < 1 || r.height < 1) continue;
      if (r.right <= B.left || r.left >= B.right || r.bottom <= B.top || r.top >= B.bottom) continue;
      const tol = 0.5;
      const corner =
        r.left - B.left + (r.top - B.top) < c - tol ? "top-left"
        : B.right - r.right + (r.top - B.top) < c - tol ? "top-right"
        : r.left - B.left + (B.bottom - r.bottom) < c - tol ? "bottom-left"
        : B.right - r.right + (B.bottom - r.bottom) < c - tol ? "bottom-right"
        : null;
      const key = sel(box) + corner + what;
      if (corner && !seen.has(key)) {
        seen.add(key);
        bad.push(`${sel(box)} (cut ${c.toFixed(1)}px): ${what} meets its ${corner} corner`);
      }
    }
  }
  return bad;
};

/* The panels that only render with state behind them. The column pass seeds that
   state and then insists each one is ON the page, or a clean result would only
   mean the panel was never drawn. */
const COLUMN_EXTRA = ["deck.html?tab=build", "deck.html?tab=lists", "trade.html?view=create"];
const COLUMN_EXPECT = {
  "index.html": "#journal-mount .journal",
  "shop.html": ".care",
  "daglabs.html": "#daglabs-titles:not([hidden])",
  "deck.html?tab=lists": ".lists",
};

let failures = 0;
try {
  for (const vp of [...VIEWPORTS, { name: "desktop 1440", width: 1440, height: 900 }]) {
    const page = await browser.newPage();
    await page.setViewport(vp);
    await page.goto(`${BASE}/404.html`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.evaluate((key) => { try { localStorage.removeItem(key); } catch {} }, AGE_STORAGE_KEY);
    for (const p of ["shop.html", "trade.html"]) {
      await page.goto(`${BASE}/${p}`, { waitUntil: "networkidle2", timeout: 30000 });
      await new Promise((r) => setTimeout(r, 500));
      const g = await page.evaluate(auditGate, MIN_TAP);
      const corners = await page.evaluate(auditCorners);
      const problems = [...corners, ...(g.missing
        ? ["no gate modal"]
        : [
            !g.fixed && "veil not fixed",
            !g.covers && "veil does not cover the viewport",
            !g.inside && "panel leaves the viewport",
            !g.centredX && "panel not centred horizontally",
            !g.centredY && "panel not centred vertically",
            g.width > 560 && `panel ${g.width}px wide (max 560)`,
            g.scrolled && "page scrolls behind the gate",
            !g.navInert && "page behind is not inert",
            g.smallButtons && `${g.smallButtons} gate control(s) under ${MIN_TAP}px`,
            g.buttons !== 2 && `${g.buttons} buttons, expected 2`,
          ].filter(Boolean))];
      failures += problems.length;
      console.log(`-- gate ${p} @ ${vp.name}: ${problems.length ? problems.join("; ") : `clean (${g.width}px, centred)`}`);
    }
    await page.close();
  }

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
    await page.evaluate((key) => {
      try { localStorage.setItem(key, "over"); } catch {}
    }, AGE_STORAGE_KEY);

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

  /* LAST, because it connects the stub wallet and logs a journal day, and that
     state lives in this browser's profile for every page opened after it — which
     is the point: the journal, the limits, the titles and the community decks
     only draw with state behind them. The COLUMN rule gates at desktop; the
     CORNER rule at desktop and phone. The nickname editor is a modal, so it is
     opened and audited on its own. */
  for (const vp of [
    { name: "desktop 1440", width: 1440, height: 900, column: true },
    { name: "phone 390", width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  ]) {
    const rules = vp.column ? "column + corner" : "corner";
    console.log(`\n${"=".repeat(58)}\n${rules} rules @ ${vp.name}\n${"=".repeat(58)}`);
    const page = await browser.newPage();
    await page.setViewport(vp);
    await page.goto(`${BASE}/404.html`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.evaluate(async (key) => {
      localStorage.setItem(key, "over");
      const w = await import("/js/wallet.js");
      const address = await w.connect();
      const J = await import("/js/journal.js");
      if (!J.state(address).streak) J.log(address, "duel");
    }, AGE_STORAGE_KEY);
    for (const p of [...PAGES, ...COLUMN_EXTRA, "deck.html#note-editor"]) {
      await page.goto(`${BASE}/${p.replace("#note-editor", "")}`, { waitUntil: "networkidle2", timeout: 30000 });
      await new Promise((r) => setTimeout(r, 900));
      const problems = [];
      if (p.endsWith("#note-editor")) {
        await page.click(".deck-cell__name");
        await new Promise((r) => setTimeout(r, 400));
        if (!(await page.$(".noteedit__box"))) problems.push("the nickname editor did not open");
      }
      if (vp.column) {
        const r = await page.evaluate(auditColumn);
        const want = COLUMN_EXPECT[p];
        if (want && !(await page.$(want))) problems.push(`expected ${want} on the page, and it is not`);
        problems.push(...r.bad);
      }
      problems.push(...(await page.evaluate(auditCorners)));
      failures += problems.length;
      const detail = problems.length ? "\n     " + problems.slice(0, 10).join("\n     ") : "clean";
      console.log(`-- ${p}: ${detail}`);
    }
    await page.close();
  }
} finally {
  await browser.close();
}

console.log(`\ncheck-mobile: ${failures} issue(s)`);
process.exit(failures ? 1 : 0);
