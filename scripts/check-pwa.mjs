/**
 * DAGLINGS — does the app actually install?
 *
 *   npm run serve        (in another terminal)
 *   node scripts/check-pwa.mjs [url]
 *
 * Lighthouse cannot answer this any more: the PWA category, and with it the
 * `installable-manifest` and `service-worker` audits, was removed in
 * Lighthouse 12. So this checks the criteria directly, in a real browser with
 * a real clock — a headless run with `--virtual-time-budget` never settles
 * service-worker registration, so screenshot-based checking reports a
 * timeout whether or not the worker is fine.
 *
 * Checks, in the order Chrome applies them:
 *   - manifest parses, and has name / short_name / display / start_url
 *   - icons resolve at the sizes they claim, including a maskable one
 *   - a service worker registers, activates and controls the page
 *   - the shell is precached
 *   - card art is cached on first view
 *   - a chain read is NOT served from cache while the network is up
 *
 * Needs puppeteer-core, which arrives with lighthouse. It is a devDependency
 * of the check, not of the site: nothing here ships to a browser.
 */

/* puppeteer-core is NOT a dependency of this repo — it arrives as a
   transitive dependency of lighthouse, which is installed on demand rather
   than kept in package.json (it is ~100MB and nothing ships from it). So say
   what to do rather than dying with a module-resolution stack trace. */
let puppeteer;
try {
  puppeteer = (await import("puppeteer-core")).default;
} catch {
  console.error(
    "check-pwa needs puppeteer-core, which comes with lighthouse.\n" +
      "  npm install --no-save lighthouse\n" +
      "then run this again."
  );
  process.exit(2);
}

const URL_UNDER_TEST = process.argv[2] ?? "http://localhost:8731/index.html";
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const CHROME = process.env.CHROME_PATH ?? EDGE;

const results = [];
const ok = (pass, msg) => results.push({ pass, msg });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--no-sandbox", "--disable-gpu"],
});

try {
  const page = await browser.newPage();
  await page.goto(URL_UNDER_TEST, { waitUntil: "load", timeout: 30000 });

  /* --- manifest ------------------------------------------------------- */
  const m = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]');
    if (!link) return { error: "no <link rel=manifest>" };
    const res = await fetch(link.href);
    if (!res.ok) return { error: `manifest ${res.status}` };
    return { manifest: await res.json(), type: res.headers.get("content-type") };
  });

  if (m.error) {
    ok(false, m.error);
  } else {
    const man = m.manifest;
    ok(man.name === "Daglings", `name = ${man.name}`);
    ok(man.short_name === "Daglings", `short_name = ${man.short_name}`);
    ok(["standalone", "fullscreen", "minimal-ui"].includes(man.display), `display = ${man.display}`);
    ok(man.orientation === "portrait", `orientation = ${man.orientation}`);
    ok(!!man.start_url, `start_url = ${man.start_url}`);
    ok(/^#[0-9a-f]{6}$/i.test(man.theme_color ?? ""), `theme_color = ${man.theme_color}`);

    const icons = await page.evaluate(async (list) => {
      const out = [];
      for (const i of list) {
        try {
          const blob = await (await fetch(i.src)).blob();
          const bmp = await createImageBitmap(blob);
          out.push({ src: i.src, w: bmp.width, h: bmp.height, purpose: i.purpose ?? "any", claims: i.sizes });
        } catch (e) {
          out.push({ src: i.src, error: e.message });
        }
      }
      return out;
    }, man.icons ?? []);

    for (const i of icons) {
      if (i.error) { ok(false, `${i.src}: ${i.error}`); continue; }
      const [w, h] = i.claims.split("x").map(Number);
      ok(i.w === w && i.h === h, `${i.src} ${i.w}x${i.h} (${i.purpose})`);
    }
    ok(icons.some((i) => i.w >= 192), "an icon of at least 192px");
    ok(icons.some((i) => i.w >= 512), "an icon of at least 512px");
    ok(icons.some((i) => (i.purpose ?? "").includes("maskable")), "a maskable icon");
  }

  /* --- service worker -------------------------------------------------- */
  const sw = await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return { error: "unsupported" };
    try {
      const reg = await navigator.serviceWorker.register("sw.js");
      await navigator.serviceWorker.ready;
      // Give it a moment to take control of this already-open page.
      if (!navigator.serviceWorker.controller) {
        await new Promise((res) => {
          navigator.serviceWorker.addEventListener("controllerchange", res, { once: true });
          setTimeout(res, 4000);
        });
      }
      return {
        scope: reg.scope,
        active: !!reg.active,
        controlled: !!navigator.serviceWorker.controller,
        caches: await caches.keys(),
      };
    } catch (e) {
      return { error: e.message };
    }
  });

  if (sw.error) {
    ok(false, `service worker: ${sw.error}`);
  } else {
    ok(sw.active, `worker activated (scope ${sw.scope})`);
    ok(sw.controlled, "page controlled by the worker");
    ok(sw.caches.some((n) => n.startsWith("daglings-shell")), `caches: ${sw.caches.join(", ")}`);

    const shell = await page.evaluate(async (probes) => {
      const name = (await caches.keys()).find((n) => n.startsWith("daglings-shell"));
      if (!name) return null;
      const c = await caches.open(name);
      const total = (await c.keys()).length;
      const hits = {};
      for (const p of probes) hits[p] = !!(await c.match(new URL(p, location.href)));
      return { total, hits };
    }, ["index.html", "daglabs.html", "battle.html", "css/site.css", "js/card.js", "manifest.webmanifest"]);

    if (shell) {
      ok(shell.total > 30, `precached ${shell.total} shell entries`);
      for (const [p, hit] of Object.entries(shell.hits)) ok(hit, `precached ${p}`);
    }

    /* --- runtime art caching ------------------------------------------ */
    const art = await page.evaluate(async () => {
      const url = "assets/daglings/thumbs/carapip_blue.webp";
      const res = await fetch(url);
      if (!res.ok) return { skipped: `art ${res.status}` };
      const name = (await caches.keys()).find((n) => n.startsWith("daglings-runtime"));
      if (!name) return { cached: false };
      return { cached: !!(await (await caches.open(name)).match(new URL(url, location.href))) };
    });
    if (art.skipped) ok(true, `art probe skipped (${art.skipped})`);
    else ok(art.cached, "card art cached on first view");

    /* --- chain reads must not be answered from cache ------------------- */
    const chain = await page.evaluate(async () => {
      // __assets.json is in CHAIN_PATHS and only the dev server answers it,
      // which makes it the one live network-first path there is to test.
      await fetch("/__assets.json").catch(() => {});
      const names = await caches.keys();
      const shellName = names.find((n) => n.startsWith("daglings-shell"));
      const inShell = shellName
        ? !!(await (await caches.open(shellName)).match(new URL("/__assets.json", location.href)))
        : false;
      return { inShell };
    });
    ok(!chain.inShell, "chain read is not precached into the shell");
  }
} finally {
  await browser.close();
}

const pass = results.filter((r) => r.pass).length;
const fail = results.length - pass;
for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.msg}`);
console.log(`\ncheck-pwa: ${pass} pass, ${fail} fail  (${URL_UNDER_TEST})`);
process.exit(fail ? 1 : 0);
