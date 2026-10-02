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
 *   5. The home page plays the menu track from a tap; the deck page picks it up
 *      from where home left it, not from the start.
 *
 * What it cannot check: that anything is AUDIBLE — headless Edge has no ears and
 * no iOS. The element's state and the requests are the evidence here.
 */
import { readFileSync } from "node:fs";
import { open, resetState, until, wait, report } from "./harness.mjs";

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

export const name = "music: no request before a gesture, toggle, alternate, menu carries on";
export const reducedMotion = true;

const musicReqs = (page) => page.__musicReqs ?? [];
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
  await open(page, "battle.html");
  await until(page, () => (document.getElementById("dg-sound")?.childElementCount ? true : null), { timeout: 15000 });
  await wait(1500);
  r.eq(musicReqs(page).length, 0, "the battle page requests no music before a gesture");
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

  // --- 5. the menu track carries on from home to the deck page ----------------------
  watch(page);
  await open(page, "index.html");
  await wait(800);
  r.eq(musicReqs(page).length, 0, "the home page requests no music before a gesture");
  await page.mouse.click(5, 5);
  const home = await until(page, async () => {
    const m = await import("./js/music.js");
    const p = m.position();
    return m.state().playing && p && p.t > 1.5 ? { title: m.state().title, t: p.t } : null;
  }, { timeout: 15000 });
  r.expect(!!home, "a tap on the home page starts the menu track", JSON.stringify(await st(page)));
  r.note(`home: ${home?.title} at ${home?.t?.toFixed(1)}s`);
  await open(page, "deck.html");
  await page.mouse.click(5, 5);
  const deck = await until(page, async () => {
    const m = await import("./js/music.js");
    const p = m.position();
    return m.state().playing && p ? { title: m.state().title, t: p.t } : null;
  }, { timeout: 15000 });
  r.eq(deck?.title, home?.title, "the deck page plays the same menu track");
  r.expect(deck && home && deck.t >= home.t - 0.5, "picked up where home left it, not from the start", `home ${home?.t?.toFixed(2)}s -> deck ${deck?.t?.toFixed(2)}s`);
  return r;
}
