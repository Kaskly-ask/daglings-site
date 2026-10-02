/**
 * DAGLINGS — music. A layer separate from the sound effects (js/sound.js).
 *
 * WHAT PLAYS WHERE (assets/music/manifest.json, written by
 * scripts/make-music.mjs from assets/BattleMusic/playlists.json):
 *   - the MENU track on EVERY page but the battle page — js/chrome.js starts it
 *     from mountChrome — carried across them without restarting (its position
 *     is kept in sessionStorage);
 *   - the BATTLE playlist on the battle page: one track per duel, the first
 *     picked at random and then alternating, never the same twice running;
 *   - a DUELIST's own track in a campaign duel against them (Wren's), which
 *     starts during their intro scene at half volume and rises to full at the
 *     deal, so the scene and the fight share one piece.
 *
 * THE RULES IT KEEPS
 *   - IT STARTS AS EARLY AS THE BROWSER ALLOWS, and never asks. On load it
 *     PROBES: one play() of a silent clip. If the browser lets that through —
 *     Chrome does on a page reached by a click from another of ours, which is
 *     what the session's "has interacted" flag is about — the music starts
 *     there and then. If it refuses, nothing is fetched and nothing is said:
 *     the first interaction ANYWHERE on the page (tap, click, key, and a
 *     scroll gets one more probe) starts it. There is never a prompt or an
 *     overlay asking for a tap. Safari does not carry a gesture across pages,
 *     so there it is always the first interaction.
 *   - NOTHING IS REQUESTED until the browser has said yes, and nothing at all
 *     with music off: not the manifest, not a track. scripts/clicks/music.mjs
 *     asserts both.
 *   - One tap UNLOCKS EVERYTHING, synchronously inside the handler: the effects'
 *     AudioContext (sound.unlock()), this module's context, and the <audio>
 *     element (played once from the gesture, so iOS lets it play later from
 *     async code). On iOS a context resumed outside a touch stays suspended.
 *   - Volume goes through a GainNode: iOS ignores HTMLMediaElement.volume.
 *     Fades are gain ramps (2 s in, out on game over).
 *   - THE SILENT SWITCH is honoured where the platform says how
 *     (navigator.audioSession.type = "ambient", Safari 16.4+): on silent, no
 *     music. Elsewhere the switch is not something a page can read.
 *   - Paused while the tab is hidden; resumed on return.
 *   - Never under a cutscene's typewriter: a scene that opens while music
 *     plays fades it out and brings it back when it closes. The one exception
 *     is a duelist's own track during their intro (above), by design.
 *
 * Preferences: on/off and volume, default on at 25%, in localStorage, shared by
 * every page. The battle page's Sound box and the menu pages' footer toggle
 * both write them.
 */

import * as sound from "./sound.js";
import { el as h } from "./dom.js";

const PREF_KEY = "daglings.music.v1";
const POS_KEY = "daglings.music.menu.v1"; // sessionStorage: the menu track's place
const LAST_KEY = "daglings.music.lastBattle.v1"; // localStorage: alternate, don't repeat
const TOUCHED_KEY = "daglings.music.touched.v1"; // sessionStorage: this session has interacted
const DEFAULT = { on: true, volume: 0.25 };
const FADE_IN = 2;
const FADE_OUT = 1.6;
/** A tiny silent WAV, to bless the element from inside the gesture. */
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

let prefs = readPrefs();
let manifestP = null;
let el = null, actx = null, gain = null;
let unlocked = false;
/** What this page wants: { kind: "menu" } | { kind: "battle", id } | null. */
let want = null;
/** The track currently loaded into the element, and its role. */
let current = null;
/** 0..1 multiplier on the user's volume — 0.5 under a duelist's intro. */
let level = 1;
let ducked = false;
const listeners = new Set();

function readPrefs() {
  try {
    const v = JSON.parse(localStorage.getItem(PREF_KEY) ?? "null");
    return { on: v?.on ?? DEFAULT.on, volume: Number.isFinite(v?.volume) ? v.volume : DEFAULT.volume };
  } catch {
    return { ...DEFAULT };
  }
}
function writePrefs() {
  try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch { /* not remembered */ }
}
function emit() { for (const fn of listeners) fn(state()); }

/** What the UI shows. */
export function state() {
  return { on: prefs.on, volume: prefs.volume, playing: !!(el && !el.paused && current), title: current?.title ?? null };
}
/** Where the element is, for the menu's continuity and the click check. */
export function position() {
  return el ? { id: current?.id ?? null, t: el.currentTime, paused: el.paused, file: current?.file ?? null } : null;
}
export function subscribe(fn) {
  listeners.add(fn);
  fn(state());
  return () => listeners.delete(fn);
}

function manifest() {
  manifestP ??= fetch("assets/music/manifest.json")
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  return manifestP;
}

// ---------------------------------------------------------------- unlock --

/** The element and its context, once. Inside a gesture, or after a probe said yes. */
function wire() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = "ambient";
  } catch { /* not settable here */ }
  if (!el) {
    el = new Audio();
    el.setAttribute("playsinline", "");
    el.playsInline = true;
    el.preload = "none";
    el.loop = true;
    el.addEventListener("error", onError);
  }
  if (!actx) {
    const Ctor = window.AudioContext ?? window.webkitAudioContext;
    if (Ctor) {
      try {
        actx = new Ctor();
        gain = actx.createGain();
        gain.gain.value = 0;
        actx.createMediaElementSource(el).connect(gain);
        gain.connect(actx.destination);
      } catch {
        actx = null; gain = null; // element volume will have to do
      }
    }
  }
}

/** Synchronous, inside a gesture: everything that needs one. */
function unlockNow() {
  sound.unlock();
  markTouched();
  if (!prefs.on) return;
  wire();
  if (actx && actx.state !== "running") actx.resume().catch(() => {});
  if (!unlocked) {
    unlocked = true;
    // Blessing: one play() from inside the gesture lets every later play()
    // from async code through on iOS.
    if (!el.src) {
      el.src = SILENCE;
      el.play().then(() => { if (el.src === SILENCE) el.pause(); }).catch(() => {});
    }
  }
}

function touched() {
  try { return sessionStorage.getItem(TOUCHED_KEY) === "1"; } catch { return false; }
}
function markTouched() {
  try { sessionStorage.setItem(TOUCHED_KEY, "1"); } catch { /* not kept */ }
}
const playing = () => !!(el && !el.paused && current);

/**
 * Start without a gesture, if the browser will allow it.
 *
 * A PROBE FIRST: one play() of a silent clip on a throwaway element. A refusal
 * is a rejected promise, caught here — no error, no console noise, no request.
 * Only once that has played is the real context made, so a context is never
 * created suspended (which would silence the element routed through it while
 * its play() still claimed success).
 */
let probing = false;
async function tryAutoplay() {
  if (!prefs.on || !want || unlocked || probing) return false;
  probing = true;
  try {
    const probe = new Audio(SILENCE);
    probe.setAttribute("playsinline", "");
    try { await probe.play(); } catch { return false; }
    probe.pause();
    wire();
    if (actx && actx.state !== "running") {
      await Promise.race([actx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 300))]);
      if (actx.state !== "running") return false;
    }
    unlocked = true;
    await apply();
    return playing();
  } finally {
    probing = false;
  }
}

let armed = false;
/**
 * Start on the first interaction ANYWHERE on the page, and keep listening until
 * something is actually playing: on iOS only some events unlock audio, so the
 * first one heard may not be the one that works. Idempotent.
 */
const GESTURES = ["pointerdown", "mousedown", "touchend", "click", "keydown"];
function arm() {
  if (armed) return;
  armed = true;
  const done = () => {
    for (const t of GESTURES) document.removeEventListener(t, go, true);
    removeEventListener("scroll", probe, true);
    armed = false;
  };
  function go() {
    unlockNow();
    if (!prefs.on) return;
    apply().then(() => { if (playing()) done(); });
  }
  // A scroll is not a gesture, so it cannot unlock — but it can ask again.
  function probe() { tryAutoplay().then((ok) => { if (ok) done(); }); }
  for (const t of GESTURES) document.addEventListener(t, go, { capture: true, passive: true });
  addEventListener("scroll", probe, { capture: true, passive: true });
}

/** A page that wants music: probe now, and listen for the first interaction. */
function begin() {
  arm();
  tryAutoplay();
}

// ------------------------------------------------------------------ play --

/* A TRACK IS FETCHED WHOLE AND PLAYED FROM A BLOB URL, never streamed from its
   own URL. Cloudflare Pages ignores Range and answers every media request 200
   with the whole file. Safari probes media with a Range request and will not
   reliably play a source that does not answer 206, and Chromium treats such a
   source as unseekable, so the menu's resume was silently dropped. A blob is in
   memory: seekable everywhere, no Range involved. The tracks are 2-5 MB, and the
   fade-in covers the wait. */
const blobs = new Map();
function fetchBlob(url) {
  if (!blobs.has(url)) {
    blobs.set(url, fetch(url)
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => (b ? URL.createObjectURL(b) : null))
      .catch(() => null));
  }
  return blobs.get(url);
}

/** Seek once the element knows its duration. */
function seekWhenReady(t) {
  if (el.readyState >= 1) el.currentTime = t;
  else el.addEventListener("loadedmetadata", () => { el.currentTime = t; }, { once: true });
}

function pickSource(t) {
  const mp4 = el.canPlayType('audio/mp4; codecs="mp4a.40.2"');
  return mp4 ? t.m4a ?? t.ogg : t.ogg ?? t.m4a;
}

function onError() {
  // The chosen format would not play: try the other one once.
  if (!current || current.triedOther) return;
  current.triedOther = true;
  const mine = current;
  const other = mine.file === mine.track.m4a ? mine.track.ogg : mine.track.m4a;
  if (!other) return;
  mine.file = other;
  fetchBlob(other).then((src) => {
    if (!src || current !== mine) return;
    el.src = src;
    if (prefs.on && !ducked) el.play().then(() => ramp(target(), FADE_IN)).catch(() => {});
  });
}

function target() { return prefs.on && !ducked && !document.hidden ? prefs.volume * level : 0; }

function ramp(to, seconds) {
  if (gain && actx) {
    const t = actx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(to, t + seconds);
  } else if (el) {
    const from = el.volume, start = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - start) / (seconds * 1000));
      el.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k < 1) requestAnimationFrame(step);
    };
    step();
  }
}

/** Make the element play what `want` says, at the right level. */
async function apply() {
  if (!want || !prefs.on || !unlocked) return;
  await resolveBattle();
  const m = await manifest();
  if (!m) return;
  const id = want.kind === "menu" ? m.menu : want.id;
  const track = m.tracks?.[id];
  if (!track) return;
  if (!current || current.id !== id) {
    if (current?.kind === "menu") saveMenuPos();
    const t = want.kind === "menu" ? menuResumeAt(id, track.loop?.seconds) : 0;
    const mine = { id, kind: want.kind, title: track.title, track, file: pickSource(track) };
    current = mine;
    const src = await fetchBlob(mine.file);
    if (current !== mine) return; // something else was asked for meanwhile
    if (!src) { onError(); return; }
    el.src = src;
    if (gain) gain.gain.value = 0; else el.volume = 0;
    if (t > 0.05) seekWhenReady(t);
    mine.ready = true;
  }
  try { await el.play(); } catch { return; }
  if (actx && actx.state !== "running") actx.resume().catch(() => {});
  ramp(target(), FADE_IN);
  emit();
}

function stopNow() {
  if (el) el.pause();
  emit();
}

// -------------------------------------------------- the menu's continuity --

function saveMenuPos() {
  // Not while its blob is still on the way: the element would report 0.
  if (!el || current?.kind !== "menu" || !current.ready || el.readyState < 1) return;
  try {
    sessionStorage.setItem(POS_KEY, JSON.stringify({ id: current.id, t: el.currentTime, at: Date.now() }));
  } catch { /* not kept */ }
}
/** Where to resume: the kept position, plus the seconds since, if that was a page change (<= 10 s). */
function menuResumeAt(id, loopSeconds) {
  try {
    const v = JSON.parse(sessionStorage.getItem(POS_KEY) ?? "null");
    if (!v || v.id !== id || !Number.isFinite(v.t)) return 0;
    const gap = (Date.now() - v.at) / 1000;
    const t = v.t + (gap >= 0 && gap <= 10 ? gap : 0);
    return loopSeconds ? t % loopSeconds : t;
  } catch {
    return 0;
  }
}

// ------------------------------------------------------------- the pages --

/** Every page but the battle page (js/chrome.js): the menu track, as early as allowed. */
let menuStarted = false;
export function menu() {
  if (menuStarted) return;
  menuStarted = true;
  want = { kind: "menu" };
  setInterval(saveMenuPos, 2000);
  addEventListener("pagehide", saveMenuPos);
  mountFooterToggle();
  begin();
}

/** The menu pages' control: one toggle in the footer, the same preference the
    battle page's Sound box writes. Volume is set there.

    It goes in the footer mountChrome has ALREADY built — it used to look for
    `#footer-mount`, which mountChrome replaces, so it never appeared. */
function mountFooterToggle() {
  const host = document.querySelector("footer.foot .wrap") ?? document.querySelector("footer.foot");
  if (!host) return;
  const b = h("button", "musictoggle", "");
  b.type = "button";
  b.addEventListener("click", () => setOn(!prefs.on));
  subscribe((st) => {
    b.textContent = st.on ? (st.title ? `Music on · ${st.title}` : "Music on") : "Music off";
    b.setAttribute("aria-pressed", String(st.on));
  });
  host.append(b);
}

/**
 * The battle page, at every deal. The track starts as early as the browser
 * allows (see tryAutoplay), else on the first interaction anywhere: a
 * duelist's own track if the manifest gives them one, otherwise the battle
 * playlist — random the first time, then the other one, never the same twice
 * running.
 */
export async function battle({ duelist = null } = {}) {
  level = 1;
  const keep = want?.kind === "battle" && want.duelist && want.duelist === duelist && current?.id && el && !el.paused;
  if (keep) {
    // Already playing this duelist's track from their intro: up to full now.
    ramp(target(), FADE_IN);
    return;
  }
  if (!prefs.on) {
    if (el && !el.paused) { ramp(0, 0.3); setTimeout(stopNow, 320); }
    current = null;
    want = { kind: "battle", id: null, duelist };
    return;
  }
  // Choosing needs the manifest, and the manifest waits for the browser's yes:
  // the pick is made in apply(), by resolveBattle.
  want = { kind: "battle", id: null, duelist, pending: true };
  current = null;
  /* Already unlocked (a new duel on the same page): swap straight to the next
     track — apply() replaces the source and fades it in. No delayed stop: a
     stop timed for the old track would land on the new one. */
  if (unlocked) { apply(); return; }
  if (el && !el.paused) { ramp(0, 0.3); setTimeout(() => { if (!current) stopNow(); }, 320); }
  begin();
}

/** A campaign duelist's intro scene: their track, at half volume, if they have one. */
export async function duelistIntro(duelist) {
  if (!prefs.on) return false;
  // Called from the click that opens the scene: unlock inside it.
  unlockNow();
  const m = await manifest();
  const id = m?.duelists?.[duelist];
  if (!id) return false;
  want = { kind: "battle", id, duelist };
  level = 0.5;
  await apply();
  return true;
}

/** Game over: fade out and stop. */
export function gameOver() {
  if (!el || el.paused) return;
  ramp(0, FADE_OUT);
  setTimeout(stopNow, FADE_OUT * 1000 + 50);
}

/** Resolve the battle pick once the manifest is in (apply() calls it). */
async function resolveBattle() {
  if (!(want?.kind === "battle" && want.pending)) return;
  const m = await manifest();
  if (!m) return;
  const own = want.duelist ? m.duelists?.[want.duelist] : null;
  let id = own;
  if (!id) {
    const list = m.battle ?? [];
    let last = null;
    try { last = localStorage.getItem(LAST_KEY); } catch { /* none */ }
    const options = list.filter((x) => x !== last);
    id = (options.length ? options : list)[Math.floor(Math.random() * (options.length || list.length))];
    try { localStorage.setItem(LAST_KEY, id); } catch { /* not kept */ }
  }
  want = { kind: "battle", id, duelist: want.duelist };
}

// -------------------------------------------------- controls and hiding --

export function setOn(on) {
  prefs.on = !!on;
  writePrefs();
  if (!prefs.on) {
    if (el && !el.paused) { ramp(0, 0.4); setTimeout(stopNow, 450); }
  } else if (want) {
    // Turning music ON is itself a gesture (a click on the toggle).
    unlockNow();
    apply();
  }
  emit();
}

export function setVolume(v) {
  prefs.volume = Math.max(0, Math.min(1, Number(v) || 0));
  writePrefs();
  if (el && !el.paused) ramp(target(), 0.15);
  emit();
}

/** A cutscene opened or closed (js/cutscene.js dispatches "dg:scene"). */
function onScene(e) {
  const open = !!e.detail?.open;
  // A duelist's own track under their intro is the one scene music stays for.
  const keep = open && want?.kind === "battle" && want.duelist && e.detail?.duelist === want.duelist && level < 1;
  if (keep) return;
  ducked = open;
  if (!el || !current) return;
  if (open) { ramp(0, 0.4); setTimeout(() => { if (ducked) el.pause(); }, 450); }
  else if (prefs.on && want) { el.play().then(() => ramp(target(), 0.8)).catch(() => {}); }
}
addEventListener("dg:scene", onScene);

document.addEventListener("visibilitychange", () => {
  if (!el || !current) return;
  if (document.hidden) {
    ramp(0, 0.2);
    setTimeout(() => { if (document.hidden) el.pause(); }, 250);
    saveMenuPos();
  } else if (prefs.on && !ducked && want) {
    el.play().then(() => ramp(target(), 0.8)).catch(() => {});
  }
});
