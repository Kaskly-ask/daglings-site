/**
 * Music (js/music.js): nothing is requested before a gesture, one tap starts
 * it, the toggle stops it and is remembered, battles alternate, and the menu
 * track carries on across home -> deck.
 *
 *   1. The battle page loads and deals with NO request under assets/music/.
 *   2. One tap on the board fetches the manifest and a track, and the Sound
 *      box says what is playing.
 *   3. A new game plays the OTHER battle track (alternate, never repeat).
 *   4. The music toggle stops it, says so, and is remembered — and with music
 *      off, taps fetch nothing at all.
 *   5. A FRESH session: the on-load probe is refused, silently — no error, no
 *      request, no prompt — and the footer carries the toggle.
 *   6. The first interaction anywhere on the page starts the menu track, and
 *      the session remembers it.
 *   7. The NEXT page, reached by a click on a link, AUTOPLAYS with no
 *      interaction on it, the same menu track, from where the last page left it.
 *
 * What it cannot check: that anything is AUDIBLE — headless Edge has no ears and
 * no iOS. The element's state and the requests are the evidence here.
 */
import { readFileSync } from "node:fs";
import { open, resetState, until, wait, report } from "./harness.mjs";
import * as H from "./harness.mjs";
const BASE_URL = () => `${H.BASE}/`;

const ROOT = new URL("../../", import.meta.url);
/* Serve the music as PRODUCTION does: Cloudflare Pages ignores Range and
   answers 200 with the whole file. tools/serve.py answers 206, which is kinder
   than the real site, and the resume once passed here and failed there. */
const likeCloudflare = (page) => page.__routes.unshift({
  match: (url) => /\/assets\/music\/[^?]+\.(m4a|ogg)(\?|$)/.test(new URL(url).pathname + "?"),
  handle: (req) => {
    const path = new URL(req.url()).pathname.slice(1);
    req.respond({ status: 200, contentType: path.endsWith(".ogg") ? "audio/ogg" : "audio/mp4",
      body: readFileSync(new URL(path, ROOT)) });
  },
});

export const name = "music: blocked is silent, first interaction starts it, the next page autoplays";
export const reducedMotion = true;

const musicReqs = (page) => page.__musicReqs ?? [];
/* PUPPETEER RUNS EVERY page.evaluate AS A USER GESTURE, which a real reader
   never gets: one `until()` and the browser counts the page as interacted with,
   and an on-load probe that runs after it is let through. So where the point is
   what happens WITHOUT an interaction, the page is loaded with a bare goto, left
   alone for a while, and judged from node — the request log — before anything
   is evaluated in it. */
const quietly = async (page, path, ms = 3000) => {
  await page.goto(new URL(path, page.url().startsWith("http") ? page.url() : BASE_URL()).href, { waitUntil: "domcontentloaded" });
  await wait(ms);
};
const watch = (page) => {
  page.__musicReqs = [];
  page.on("request", (r) => { if (new URL(r.url()).pathname.startsWith("/assets/music/")) page.__musicReqs.push(new URL(r.url()).pathname); });
};
const st = (page) => page.evaluate(async () => {
  const m = await import("./js/music.js");
  return { ...m.state(), pos: m.position() };
});
const tapBoard = (page) => page.evaluate(() => {
  const t = document.querySelector("#dg-battle .dg-panel h3") ?? document.getElementById("dg-battle");
  t.dispatchEvent(new MouseEvent("click", { bubbles: true }));
});

export async function run(page) {
  const r = report(name);
  await resetState(page);
  watch(page);
  likeCloudflare(page);

  // --- 1. no request before a gesture -----------------------------------------
  await quietly(page, "battle.html");
  r.eq(musicReqs(page).length, 0, "the battle page requests no music before a gesture");
  await until(page, () => (document.getElementById("dg-sound")?.childElementCount ? true : null), { timeout: 15000 });
  const before = await page.$eval("#dg-sound .dg-sound__now", (e) => e.textContent);
  r.expect(/first tap/.test(before), "and says it starts on the first tap", before);

  // --- 2. one tap starts it ------------------------------------------------------
  await page.click("#dg-battle .dg-panel h3");
  const playing = await until(page, async () => {
    const m = await import("./js/music.js");
    return m.state().playing ? m.state() : null;
  }, { timeout: 12000 });
  r.expect(!!playing, "one tap on the board starts the music", JSON.stringify(await st(page)));
  r.expect(musicReqs(page).some((p) => p.endsWith("manifest.json")), "the manifest is fetched after the tap", musicReqs(page).join(" "));
  // The track is fetched whole and played from a blob (js/music.js says why),
  // so the request log holds its real URL.
  const file = (await st(page)).pos?.file ?? "";
  r.expect(musicReqs(page).some((p) => /\.(m4a|ogg)$/.test(p)) && /\.(m4a|ogg)\?v=/.test(file),
    "and one track, fetched and loaded", `${musicReqs(page).join(" ")} | ${file}`);
  const first = playing?.title;
  const now = (await until(page, (t) => {
    const s = document.querySelector("#dg-sound .dg-sound__now")?.textContent ?? "";
    return t && s.includes(t) ? s : null;
  }, { timeout: 5000, arg: first })) ?? await page.$eval("#dg-sound .dg-sound__now", (e) => e.textContent);
  r.expect(first && now.includes(first), "the Sound box says what is playing", now);
  r.note(`duel 1: ${first}`);

  // --- 3. the next duel alternates -------------------------------------------------
  await page.evaluate(() => document.querySelector('[data-act="new"]')?.click());
  await wait(500);
  await page.click("#dg-battle .dg-panel h3");
  const second = await until(page, async (prev) => {
    const m = await import("./js/music.js");
    const s = m.state();
    return s.playing && s.title && s.title !== prev ? s.title : null;
  }, { timeout: 12000, arg: first });
  r.expect(!!second && second !== first, "the next duel plays the other battle track", `${first} -> ${second}`);

  // --- 4. the toggle, remembered; off means no requests -------------------------------
  const musicBtn = '#dg-sound button[data-sound="music"]';
  await page.click(musicBtn);
  const off = await until(page, async () => {
    const m = await import("./js/music.js");
    const p = m.position();
    return !m.state().on && p && p.paused ? true : null;
  }, { timeout: 5000 });
  r.expect(!!off, "the toggle turns music off and the track stops");
  r.eq(await page.$eval(musicBtn, (b) => b.textContent), "Music off", "the toggle says so");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("daglings.music.v1") ?? "null"));
  r.eq(stored?.on, false, "and it is remembered");
  watch(page);
  await open(page, "battle.html");
  await until(page, () => (document.getElementById("dg-sound")?.childElementCount ? true : null), { timeout: 15000 });
  await page.click("#dg-battle .dg-panel h3");
  await page.click("#dg-battle .dg-panel h3");
  await wait(1500);
  r.eq(musicReqs(page).length, 0, "with music off, taps fetch nothing");
  r.eq(await page.$eval(musicBtn, (b) => b.textContent), "Music off", "still off after a reload");
  await page.evaluate(() => localStorage.removeItem("daglings.music.v1"));

  // --- 5. a fresh session: play() is blocked, and nothing breaks ---------------------
  /* A new session with no interaction: the browser refuses the on-load probe.
     That must be silent — no error, no request, no prompt — and leave the page
     waiting for its first interaction. */
  await page.evaluate(() => sessionStorage.clear());
  watch(page);
  const errorsBefore = (page.__errors ?? []).length;
  await quietly(page, "index.html");
  r.eq(musicReqs(page).length, 0, "a fresh session requests no music while play() is blocked");
  const blocked = await st(page);
  r.expect(!blocked.playing, "and does not start music on its own", JSON.stringify(blocked));
  r.eq((page.__errors ?? []).length - errorsBefore, 0, "and a blocked play() raises no error");
  r.eq(await page.$$eval(".dg-showcase, [role='dialog']", (x) => x.length), 0, "and asks for nothing — no prompt, no overlay");
  const toggle = await page.$eval("footer.foot .musictoggle", (b) => b.textContent).catch(() => null);
  r.expect(/Music on/.test(toggle ?? ""), "the footer carries the music toggle", toggle);

  // --- 6. the first interaction anywhere starts the menu track -------------------------
  await page.mouse.click(5, 300);
  const home = await until(page, async () => {
    const m = await import("./js/music.js");
    const p = m.position();
    return m.state().playing && p && p.t > 1.5 ? { title: m.state().title, t: p.t } : null;
  }, { timeout: 15000 });
  r.expect(!!home, "a click anywhere on the home page starts the menu track", JSON.stringify(await st(page)));
  r.eq(await page.evaluate(() => sessionStorage.getItem("daglings.music.touched.v1")), "1", "and the session remembers it has interacted");
  r.note(`home: ${home?.title} at ${home?.t?.toFixed(1)}s`);

  // --- 7. the next page AUTOPLAYS, without an interaction --------------------------------
  /* Reached the way a reader reaches it: a click on one of our links. Nothing
     is clicked, tapped or pressed on the lore page itself. */
  watch(page);
  await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), page.click('footer.foot a[href*="lore"]')]);
  // Nothing is evaluated on the new page until the track has been asked for.
  await wait(3000);
  r.expect(musicReqs(page).some((p) => /\.(m4a|ogg)$/.test(p)), "the lore page fetches the menu track on load, untouched", musicReqs(page).join(" "));
  const lore = await until(page, async () => {
    const m = await import("./js/music.js");
    const p = m.position();
    return location.pathname.endsWith("lore.html") && m.state().playing && p ? { title: m.state().title, t: p.t } : null;
  }, { timeout: 15000 });
  r.expect(!!lore, "the lore page plays on load, with no interaction on it", JSON.stringify(await st(page)));
  r.eq(lore?.title, home?.title, "the same menu track — every page but battle plays it");
  r.expect(lore && home && lore.t >= home.t - 0.5, "picked up where home left it, not from the start", `home ${home?.t?.toFixed(2)}s -> lore ${lore?.t?.toFixed(2)}s`);
  return r;
}
