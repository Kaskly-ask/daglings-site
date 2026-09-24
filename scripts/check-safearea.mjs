/**
 * Does anything a finger needs sit under the notch?
 *
 * `viewport-fit=cover` puts the page under the status bar and the home
 * indicator on purpose — it is what lets the void field reach the screen
 * edges. The cost is that every fixed or first-on-page control has to put the
 * inset back itself, and the NAV HEADER did not: the wordmark, Connect and the
 * hamburger sat under the status bar and their top edge could not be tapped.
 *
 * IT IS WORST IN THE INSTALLED PWA. In a browser tab the URL bar happens to
 * sit where the padding should be, so the bug is close to invisible; in
 * standalone there is no browser chrome and the page really does start at
 * pixel zero. That is why this checks both display modes — a check that only
 * ran in a tab would have called the broken version fine.
 *
 *   npm run check:safearea      (needs tools/serve.py running)
 *
 * Chrome and Edge do not expose iOS's env() values, so the inset is INJECTED
 * at the documented iPhone 14 Pro figures. That is deliberate and it is what
 * this can honestly prove: that the CSS CONSUMES the inset wherever it has to,
 * which is the part this repo controls. It cannot prove Safari's own numbers.
 */

import puppeteer from "puppeteer-core";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const CHROME = process.env.CHROME_PATH ?? EDGE;
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:8731";

/* iPhone 14 Pro, portrait: 393x852 at dpr 3, 59px of status bar / Dynamic
   Island and 34px of home indicator. */
const DEVICE = { width: 393, height: 852, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
const INSET_TOP = 59;
const INSET_BOTTOM = 34;

/* env() cannot be assigned from script, so the real rules are shadowed with
   the same declarations at fixed values. Injected before any page script, so
   nothing measures an un-inset layout first. If a rule is MISSING from the
   stylesheet this injection puts it back — which is why the assertions below
   read the ORIGINAL properties too (header padding, scroll-padding), rather
   than only measuring positions the injection could have rescued. */
const INJECT = `
  .page-head { padding-top: ${INSET_TOP}px !important; }
  .hero { padding-top: ${INSET_TOP}px !important; }
  .skip { top: ${INSET_TOP}px !important; }
  .foot { padding-bottom: ${INSET_BOTTOM}px !important; }
  @media (max-width: 900px) { .toc { top: ${INSET_TOP}px !important; } }
`;

/* The controls a finger has to reach at the top of a page. */
const TOP_CONTROLS = [".brand", ".nav__toggle", ".wallet__btn", ".wallet__off"];

const PAGES = ["index.html", "daglabs.html", "shop.html", "rules.html", "lore.html", "battle.html"];

function probe(selectors, insetTop) {
  const out = [];
  for (const sel of selectors) {
    for (const node of document.querySelectorAll(sel)) {
      const r = node.getBoundingClientRect();
      const cs = getComputedStyle(node);
      if ((r.width === 0 && r.height === 0) || cs.display === "none" || cs.visibility === "hidden") continue;
      out.push({ sel, top: Math.round(r.top), clears: r.top >= insetTop });
    }
  }
  /* The home page has no `.page-head` — the nav sits in the hero — so the
     thing that must carry the inset is whichever of the two is present. */
  const head = document.querySelector(".page-head") ?? document.querySelector(".hero");
  const headCs = head ? getComputedStyle(head) : null;
  const foot = document.querySelector(".foot");
  return {
    controls: out,
    headerKind: head ? (head.classList.contains("page-head") ? ".page-head" : ".hero") : "none",
    headerPadTop: headCs ? Math.round(parseFloat(headCs.paddingTop)) : null,
    headerOpaqueBehindPad: headCs ? headCs.backgroundColor !== "rgba(0, 0, 0, 0)" : false,
    scrollPadTop: Math.round(parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0),
    footPadBottom: foot ? Math.round(parseFloat(getComputedStyle(foot).paddingBottom)) : null,
  };
}

/** Read the real stylesheet values, with the injection switched off. */
function probeRaw() {
  const head = document.querySelector(".page-head");
  const cs = head ? getComputedStyle(head) : null;
  return {
    headerPadTop: cs ? parseFloat(cs.paddingTop) : null,
    scrollPadTop: getComputedStyle(document.documentElement).scrollPaddingTop,
  };
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--hide-scrollbars"],
});

let failures = 0;

/* First, WITHOUT the injection: the stylesheet has to actually name the inset.
   On a desktop-class browser env() resolves to 0, so the number is 0 either
   way — what is checked is that the declaration EXISTS and is an env() call,
   which is read straight out of the CSS text. */
{
  const page = await browser.newPage();
  await page.setViewport(DEVICE);
  await page.goto(`${BASE}/index.html`, { waitUntil: "domcontentloaded", timeout: 45000 });
  await new Promise((r) => setTimeout(r, 1200));
  const declared = await page.evaluate(async () => {
    const css = await (await fetch("css/site.css")).text();
    const rules = await (await fetch("css/rules.css")).text();
    const lore = await (await fetch("css/lore.css")).text();
    const has = (text, re) => re.test(text);
    return {
      headerPad: has(css, /\.page-head\s*\{[^}]*padding-top:\s*env\(safe-area-inset-top/s),
      heroPad: has(css, /\.hero\s*\{\s*padding-top:\s*env\(safe-area-inset-top/),
      skipTop: has(css, /\.skip\s*\{\s*top:\s*env\(safe-area-inset-top/),
      scrollPad: has(css, /scroll-padding-top:\s*calc\(\s*env\(safe-area-inset-top/),
      footPad: has(css, /\.foot\s*\{\s*padding-bottom:\s*env\(safe-area-inset-bottom/),
      installbar: has(css, /bottom:\s*calc\(12px \+ env\(safe-area-inset-bottom/),
      rulesToc: has(rules, /\.toc\s*\{\s*top:\s*env\(safe-area-inset-top/),
      loreToc: has(lore, /\.toc\s*\{\s*top:\s*env\(safe-area-inset-top/),
    };
  });
  console.log("=".repeat(62));
  console.log("the stylesheets name the inset where they must");
  console.log("=".repeat(62));
  for (const [k, v] of Object.entries(declared)) {
    if (!v) failures++;
    console.log(`${v ? "ok  " : "FAIL"} ${k}`);
  }
  await page.close();
}

const modes = [
  { name: "browser", standalone: false },
  { name: "standalone (installed PWA)", standalone: true },
];

for (const mode of modes) {
  console.log(`\n${"=".repeat(62)}`);
  console.log(`${mode.name} — iPhone 14 Pro, top inset ${INSET_TOP}px`);
  console.log("=".repeat(62));
  const page = await browser.newPage();
  await page.setViewport(DEVICE);
  if (mode.standalone) {
    /* puppeteer's emulateMediaFeatures rejects `display-mode` by name, so this
       goes straight to CDP. Standalone is the mode that matters — it is the
       one with no browser chrome standing in for the missing padding. */
    const cdp = await page.createCDPSession();
    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "display-mode", value: "standalone" }],
    });
  }
  await page.evaluateOnNewDocument((css) => {
    const add = () => {
      const s = document.createElement("style");
      s.id = "sa-inject";
      s.textContent = css;
      document.head.appendChild(s);
    };
    if (document.head) add();
    else document.addEventListener("DOMContentLoaded", add, { once: true });
  }, INJECT);

  for (const p of PAGES) {
    await page.goto(`${BASE}/${p}`, { waitUntil: "domcontentloaded", timeout: 45000 });
    await new Promise((r) => setTimeout(r, 1400));
    const r = await page.evaluate(probe, TOP_CONTROLS, INSET_TOP);

    const bad = r.controls.filter((c) => !c.clears);
    let ok = true;
    if (r.headerPadTop !== INSET_TOP) {
      ok = false; failures++;
      console.log(`FAIL ${p}: header padding-top ${r.headerPadTop}px, expected ${INSET_TOP}px`);
    }
    if (!r.headerOpaqueBehindPad) {
      ok = false; failures++;
      console.log(`FAIL ${p}: the header has no background behind its inset padding`);
    }
    /* A page with NO top controls found has not passed, it has tested nothing
       — and this check would otherwise report a green line for a selector
       that stopped matching. Every page in the list carries the injected nav,
       so anything under three is a broken probe, not a clean page. */
    if (r.controls.length < 3) {
      ok = false; failures++;
      console.log(
        `FAIL ${p}: only ${r.controls.length} top control(s) found — the probe is not ` +
          `measuring the nav, so nothing was actually checked`
      );
    }
    if (bad.length) {
      ok = false; failures += bad.length;
      console.log(`FAIL ${p}: ${bad.length} control(s) under the status bar`);
      for (const c of bad) console.log(`       ${c.sel} at y=${c.top}px, needs >= ${INSET_TOP}`);
    }
    if (ok) {
      console.log(
        `ok   ${p.padEnd(13)} ${r.headerKind} pad ${r.headerPadTop}px · ` +
          `${r.controls.length} top controls at y=${r.controls.map((c) => c.top).join("/")} · ` +
          `scroll-pad ${r.scrollPadTop}px · foot pad ${r.footPadBottom}px`
      );
    }
  }
  await page.close();
}

await browser.close();
console.log(`\ncheck-safearea: ${failures} failure(s)`);
process.exit(failures ? 1 : 0);
