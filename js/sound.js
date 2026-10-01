/**
 * DAGLINGS — synthesized sound.
 *
 * Everything here is made from filtered noise and a couple of oscillators.
 * Nothing is loaded, so the opening sequence has no audio assets to ship and
 * no network to wait on.
 *
 * TWO RULES THIS MODULE EXISTS TO KEEP:
 *
 * 1. NEVER BEFORE FIRST INTERACTION. The AudioContext is not constructed until
 *    something asks to play a sound, and by then a click has happened. Browsers
 *    block autoplay anyway, but a blocked context stays "suspended" and every
 *    later sound is silent — so this waits rather than being refused.
 * 2. SWAPPABLE. Each export is one sound with a shape, not a synth recipe the
 *    caller drives. Replacing these with recorded samples means rewriting this
 *    file only, keeping the signatures: rip(progress), thump(), bloom(finish).
 *
 * The audio-off preference persists, and is read before anything is built —
 * muted means no context is ever created.
 */

const PREF_KEY = "daglings.sound.v1";

/* ------------------------------------------------------------- samples ----
   ANY SYNTHESIZED SOUND HERE CAN BE OVERRIDDEN BY A RECORDING.
   Drop a file at assets/sfx/<name>.mp3 (or .wav, .ogg), run `npm run assets`,
   call preload(name) somewhere ahead of time, and have the exported function
   try playSample(name) before falling back to its synth. Nothing else
   changes: the toggle, the levels and the never-before-first-interaction rule
   all still apply, and a missing or broken file silently uses the synth.

   Lowercase the extension. Windows does not care and a real web server does. */
const SFX_DIR = "assets/sfx/";

/* WHAT EXISTS IS READ, NEVER GUESSED. assets/sfx/manifest.json, written by
   scripts/make-sfx-manifest.mjs, maps each recorded name to its file (with a
   content ?v=). It is fetched ONCE, and a name it does not list goes straight
   to its synth with no request. This used to try .mp3, .wav and .ogg in turn:
   three 404s for every sample nobody had recorded — twelve on every page that
   opened a cutscene. A manifest that cannot be read means "no recordings",
   which is the synth for everything, never an error. */
let sfxManifest = null;
function sfxFiles() {
  sfxManifest ??= fetch(`${SFX_DIR}manifest.json`)
    .then((r) => (r.ok ? r.json() : {}))
    .then((m) => (m && typeof m.files === "object" && m.files) || {})
    .catch(() => ({}));
  return sfxManifest;
}

/** name -> { bytes?, buffer?, window?, decoding?, failed? } */
const samples = new Map();

let ctx = null;
let master = null;
let enabled = read();

function read() {
  try {
    return localStorage.getItem(PREF_KEY) !== "off";
  } catch {
    return true;
  }
}

/** Built on demand, which is what keeps rule 1. */
function audio() {
  if (!enabled) return null;
  if (ctx) {
    // A context can be suspended by the browser between interactions.
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }
  const Ctor = window.AudioContext ?? window.webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
    return ctx;
  } catch {
    return null;
  }
}

/**
 * Fetch a sample ahead of the moment it is needed.
 *
 * The bytes are fetched without an AudioContext — that needs no gesture — and
 * decoded as soon as one exists, which is the first sound the page plays. By
 * the time a lazily-preloaded sample is actually wanted it is ready, and if it
 * is not, the caller falls back to its synth for that one play.
 */
export function preload(...names) {
  return Promise.all(
    names.map((name) => {
      const existing = samples.get(name);
      if (existing) return existing.ready;
      const entry = {};
      samples.set(name, entry);
      // Resolves when the sample is usable OR has definitively failed —
      // never rejects, because a missing sample is not an error, it is the
      // synth's cue. Returned so callers (and tests) can await readiness
      // instead of polling for it.
      entry.ready = fetchSample(name)
        .then((bytes) => {
          entry.bytes = bytes;
          return decodeOne(entry);
        })
        .catch(() => {
          entry.failed = true; // the synth covers it
        })
        .then(() => !!entry.buffer);
      return entry.ready;
    })
  );
}

/**
 * Decoding happens on an OfflineAudioContext, never on the live one.
 *
 * An AudioBuffer is just PCM and is not tied to the context that produced it,
 * so this is legitimate — and it decouples decoding from audio output
 * entirely. A live AudioContext needs a gesture and an output device; where
 * there is no device (a headless render, a machine with audio disabled) its
 * decodeAudioData can sit pending forever, which quietly meant the recording
 * never loaded and the synth fallback ran every time. Offline decoding has
 * neither requirement, so samples are ready before the first gesture.
 */
let decoderCtx = null;

function decoder() {
  /* One decoder, module-scoped and reused. Cheaper than building one per
     batch, and it cannot be collected while a decode is still pending. */
  if (decoderCtx) return decoderCtx;
  const Ctor = window.OfflineAudioContext ?? window.webkitOfflineAudioContext;
  if (!Ctor) return null;
  try {
    decoderCtx = new Ctor(1, 1, 44100);
  } catch {
    return null;
  }
  return decoderCtx;
}

/** The recording the manifest lists for this name, or a throw (= the synth). */
async function fetchSample(name) {
  const file = (await sfxFiles())[name];
  if (!file) throw new Error(`no recording for ${name}`);
  const res = await fetch(`${SFX_DIR}${file}`);
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  return res.arrayBuffer();
}

function decodeOne(entry) {
  const dec = decoder();
  if (!dec || !entry.bytes) {
    entry.failed = true;
    return Promise.resolve();
  }
  entry.decoding = true;
  // decodeAudioData detaches the buffer it is given, so hand it a copy and
  // keep the original in case it has to be decoded again.
  return dec
    .decodeAudioData(entry.bytes.slice(0))
    .then((buffer) => {
      entry.buffer = buffer;
    })
    .catch((err) => {
      entry.failed = true;
      // Kept rather than swallowed: a sample that fetches fine and then fails
      // to decode looks exactly like one that was never wanted, because the
      // fallback hides it perfectly.
      entry.error = String(err && err.message ? err.message : err);
    })
    .finally(() => {
      entry.decoding = false;
    });
}

/**
 * The loudest `seconds` of a buffer, and the gain that normalises it.
 *
 * A recording has silence, a run-up and a tail, and the interesting part is
 * rarely at the start. Rather than hard-coding an offset that breaks the day
 * the file is replaced, this finds the highest-energy window by scanning
 * summed squares, and reports the gain that puts that window's peak at 1 — so
 * a sample sits on the same level ladder as the synths however hot it was
 * recorded.
 */
function strongestWindow(buffer, seconds) {
  const data = buffer.getChannelData(0);
  const n = data.length;
  const win = Math.min(n, Math.round(seconds * buffer.sampleRate));
  const step = Math.max(1, Math.round(buffer.sampleRate * 0.02));

  const pre = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + data[i] * data[i];

  let best = 0;
  let bestEnergy = -1;
  for (let s = 0; s + win <= n; s += step) {
    const energy = pre[s + win] - pre[s];
    if (energy > bestEnergy) {
      bestEnergy = energy;
      best = s;
    }
  }

  let peak = 0;
  for (let i = best; i < best + win; i++) {
    const v = Math.abs(data[i]);
    if (v > peak) peak = v;
  }
  return {
    offset: best / buffer.sampleRate,
    length: win / buffer.sampleRate,
    gain: peak > 0 ? 1 / peak : 1,
  };
}

/**
 * What happened to a sample: whether it is ready to play, and which slice of
 * it was chosen.
 *
 * Exported because "the recording is being used" is otherwise indistinguishable
 * from "the synth fallback fired silently" — which is the whole point of the
 * fallback and also makes it impossible to test. Callers may branch on
 * `ready`; nothing in the site currently needs to.
 */
export function sampleInfo(name) {
  const entry = samples.get(name);
  if (!entry) return { known: false, ready: false };
  return {
    known: true,
    ready: !!entry.buffer,
    failed: !!entry.failed,
    decoding: !!entry.decoding,
    bytes: entry.bytes ? entry.bytes.byteLength : 0,
    error: entry.error ?? null,
    duration: entry.buffer ? entry.buffer.duration : 0,
    ...(entry.window ?? {}),
  };
}

/**
 * Play the strongest slice of a preloaded sample, trimmed and faded in code.
 * @returns {boolean} false when there is nothing to play, so the caller can
 *   fall back to its synthesized version.
 */
function playSample(
  name,
  { seconds = 1, peak = 0.4, fade = 0.28, strongest = false } = {}
) {
  const entry = samples.get(name);
  if (!entry || !entry.buffer || entry.failed) return false;
  const ac = audio(); // null when the toggle is off, so the toggle is honoured
  if (!ac) return false;

  /* `strongest` picks the loudest window, which is what a texture like a
     crumple wants — its interesting part is somewhere in the middle. A reveal
     stinger is the opposite: it is composed to be heard from its attack, and
     hunting for its loudest second would chop the front off it. */
  if (!entry.window) {
    entry.window = strongest
      ? strongestWindow(entry.buffer, seconds)
      : { offset: 0, length: entry.buffer.duration, gain: 1 };
  }
  const { offset, length, gain: norm } = entry.window;
  const dur = Math.min(seconds, length);

  const src = ac.createBufferSource();
  src.buffer = entry.buffer;

  const gain = ac.createGain();
  const t = ac.currentTime;
  const level = norm * peak;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(level, t + 0.008); // no click on entry
  /* The fade is capped to a fraction of what is actually playing. A 0.45s
     tail on a 0.34s sample starts fading before the sound has begun, turning
     a sting into a swell away from the listener — and short stingers are
     exactly the ones that cannot afford it. */
  const tail = Math.min(fade, dur * 0.45);
  gain.gain.setValueAtTime(level, t + Math.max(0.01, dur - tail));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  src.connect(gain);
  gain.connect(master);
  src.start(t, offset, dur + 0.05);
  src.stop(t + dur);
  return true;
}

/**
 * Create or resume the context INSIDE a user gesture, and play one silent
 * sample through it.
 *
 * iOS keeps a context that was created or resumed outside a touch handler
 * suspended — and on the battle page the first sound is asked for after an
 * `await`, a timer or an animation frame, never inside the tap itself, so on
 * an iPhone every effect was silent. Call this SYNCHRONOUSLY from the handler
 * (js/music.js wires it to the first tap on a page, together with the music
 * element). The silent sample is what actually opens output on older iOS.
 */
export function unlock() {
  const ac = audio();
  if (!ac) return;
  try {
    const b = ac.createBuffer(1, 1, 22050);
    const s = ac.createBufferSource();
    s.buffer = b;
    s.connect(ac.destination);
    s.start(0);
  } catch {
    /* nothing to unlock with; the effects fall silent, the page still works */
  }
}

export function isEnabled() {
  return enabled;
}

export function setEnabled(on) {
  enabled = !!on;
  try {
    localStorage.setItem(PREF_KEY, enabled ? "on" : "off");
  } catch {
    /* preference simply will not persist */
  }
  if (!enabled && ctx) {
    ctx.close().catch(() => {});
    ctx = null;
    master = null;
    // Decoded buffers survive: they came from an offline decoder, not from
    // the context that just closed, so there is nothing to throw away.
  }
}

/** White noise, generated once per call — cheap enough at these lengths. */
function noiseBuffer(ac, seconds) {
  const frames = Math.max(1, Math.floor(ac.sampleRate * seconds));
  const buf = ac.createBuffer(1, frames, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

/**
 * A foil rip.
 *
 * Tearing plastic film is broadband noise with a fast, uneven envelope — not a
 * smooth swell. So the gain is stepped through a handful of random values
 * rather than ramped, which is what gives it the crackle; a clean ramp sounds
 * like a cymbal.
 *
 * @param {number} progress 0..1 — how far through the tear this rip is.
 *   Longer, louder and lower as it goes, because more film is giving way.
 */
export function rip(progress = 0) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  // Short, medium, long: each beat tears further than the last and the sound
  // has to last as long as the tear does, or it reads as a click over motion.
  const dur = 0.18 + progress * 0.45;

  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac, dur);

  /* Foil, not wind. Two things separate a tear from a whoosh:
     the spectrum BENDS DOWN as the tear runs (the sheet gets shorter and
     stiffer), and the amplitude FLUTTERS rather than swelling — a tear is
     hundreds of tiny fibre breaks, so the envelope is stepped and ragged with
     real dropouts in it. Ramping the gain smoothly is exactly what makes
     synthesised tears sound like a cymbal. */
  const band = ac.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.setValueAtTime(3600, t);
  band.frequency.exponentialRampToValueAtTime(700, t + dur);
  band.Q.value = 0.7;

  // A second, lower sweep under it gives the tear some body as it drops.
  const lp = ac.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(6500, t);
  lp.frequency.exponentialRampToValueAtTime(1400, t + dur);

  const hp = ac.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 300;

  const gain = ac.createGain();
  const peak = 0.3 + progress * 0.42;
  gain.gain.setValueAtTime(0.0001, t);

  // ~90 steps a second, so the flutter is heard as roughness rather than as
  // separate hits. Every fourth-ish step drops near silence — those gaps are
  // what the ear reads as fibrous.
  const steps = Math.max(14, Math.round(dur * 90));
  for (let i = 0; i < steps; i++) {
    const at = t + (dur * i) / steps;
    const decay = (1 - i / steps) ** 0.45;
    const drop = Math.random() < 0.22 ? 0.06 : 1;
    const v = peak * decay * drop * (0.28 + Math.random() * 0.72);
    gain.gain.setValueAtTime(Math.max(0.0001, v), at);
  }
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  src.connect(band);
  band.connect(lp);
  lp.connect(hp);
  hp.connect(gain);
  gain.connect(master);
  src.start(t);
  src.stop(t + dur);
}

/**
 * The spent wrapper being swept away: crumpling foil.
 *
 * Deliberately NOT the tear. A tear is one continuous event with a falling
 * pitch; a crumple is a CLUSTER of short, separate crackles that get quieter
 * and duller as the foil collapses. So this is a handful of tiny bursts at
 * uneven spacing, each itself broken into grains, with the energy falling
 * across the whole cluster rather than within one sound.
 */
export function crinkle() {
  // A real recording beats anything synthesized here. If it is loaded, use
  // its strongest second; if not, the synth below is indistinguishable from
  // what shipped before and nobody sees an error.
  if (playSample("crinkle", { seconds: 1, peak: 0.42, fade: 0.3, strongest: true })) {
    return;
  }

  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime;

  /* A soft low thump under the first crush — the pack meeting the sweep.
     Without it the cluster has no weight and reads as something small. */
  const osc = ac.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(96, t0);
  osc.frequency.exponentialRampToValueAtTime(42, t0 + 0.22);
  const thumpGain = ac.createGain();
  thumpGain.gain.setValueAtTime(0.0001, t0);
  thumpGain.gain.linearRampToValueAtTime(0.32, t0 + 0.014);
  thumpGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
  osc.connect(thumpGain);
  thumpGain.connect(master);
  osc.start(t0);
  osc.stop(t0 + 0.32);

  /* crush … crush-crush … crush.
     Four fat bursts, not a run of little ones — many short bursts close
     together read as footsteps, which is exactly what this sounded like
     before. The gaps are deliberately uneven and slow. */
  const GAPS = [0, 0.2, 0.29, 0.53];
  const LEVELS = [0.32, 0.26, 0.21, 0.11];

  GAPS.forEach((gap, i) => {
    const at = t0 + gap;
    const dur = 0.1 + Math.random() * 0.07;

    const src = ac.createBufferSource();
    src.buffer = noiseBuffer(ac, dur);

    /* Crumples live mid-LOW. The body is 500-1400Hz sliding down as the foil
       collapses, with a wide Q so it is a mass rather than a whistle. */
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1400 - i * 190, at);
    bp.frequency.exponentialRampToValueAtTime(480, at + dur);
    bp.Q.value = 0.5;

    // Only a little sparkle on top; above this it starts to hiss and skitter.
    const lp = ac.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(3000, at);
    lp.frequency.exponentialRampToValueAtTime(1200, at + dur);

    const gain = ac.createGain();
    // Three fat grains per burst — enough to crackle, few enough to crush.
    const grains = 3;
    for (let k = 0; k < grains; k++) {
      gain.gain.setValueAtTime(
        Math.max(0.0001, LEVELS[i] * (0.55 + Math.random() * 0.45)),
        at + (dur * k) / grains
      );
    }
    // Damped hard: the energy dying is the foil settling.
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);

    src.connect(bp);
    bp.connect(lp);
    lp.connect(gain);
    gain.connect(master);
    src.start(at);
    src.stop(at + dur + 0.01);
  });
}

/** The strip hitting the floor: a short low thud, no pitch to speak of. */
export function thump() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;

  const osc = ac.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(120, t);
  osc.frequency.exponentialRampToValueAtTime(38, t + 0.26);

  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(0.7, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);

  osc.connect(gain);
  gain.connect(master);
  osc.start(t);
  osc.stop(t + 0.34);
}

/**
 * The glow beat, and it tells the truth about what is inside.
 *
 * There is no pack guarantee, so a foilless pack is a normal outcome and gets
 * the plain two-note swell — the sound must not promise something the pack
 * does not contain. Each step up adds a note and lifts the level.
 *
 * @param {"plain"|"holo"|"red"|"gold"} best
 */
export function bloom(best = "plain") {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  const set = {
    plain: { notes: [261.63, 392], level: 0.13 },
    holo: { notes: [329.63, 493.88, 659.25], level: 0.17 },
    red: { notes: [392, 587.33, 784], level: 0.22 },
    gold: { notes: [392, 587.33, 784, 1046.5], level: 0.24 },
    purple: { notes: [392, 587.33, 784, 1046.5, 1318.5], level: 0.26 },
  }[best] ?? { notes: [261.63, 392], level: 0.13 };

  set.notes.forEach((hz, i) => {
    const osc = ac.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = hz;
    const gain = ac.createGain();
    const at = t + i * 0.06;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(set.level, at + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.75);
    osc.connect(gain);
    gain.connect(master);
    osc.start(at);
    osc.stop(at + 0.8);
  });
}

/** A card landing in the grid. Tiny — this fires twenty times. */
export function tick() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac, 0.05);
  const bp = ac.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1800;
  bp.Q.value = 1.4;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.16, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  src.connect(bp);
  bp.connect(gain);
  gain.connect(master);
  src.start(t);
  src.stop(t + 0.06);
}

/**
 * The reveal ladder, now fully sampled: every rare finish has a recording.
 *
 * Length and level climb with the tier, so the ladder is audible as well as
 * visible — a purple should not sound like a holo that went on a bit longer.
 * The synth below still covers all four if a file is missing.
 */
const REVEAL_SAMPLE = {
  holo: { name: "blue-holo-reveal", seconds: 1.4, peak: 0.34 },
  red: { name: "red-reveal", seconds: 1.8, peak: 0.4 },
  gold: { name: "gold-reveal", seconds: 2.2, peak: 0.46 },
  purple: { name: "purple-pull", seconds: 2.4, peak: 0.5 },
};

/** Every sample the reveal can call for, for preloading in one go. */
export const REVEAL_SAMPLE_NAMES = Object.values(REVEAL_SAMPLE).map((s) => s.name);

/** A rare card holding centre stage. */
export function shine(finish) {
  const sample = REVEAL_SAMPLE[finish];
  if (sample) {
    // Played from its attack, not from its loudest point: these are composed
    // stingers. Long enough to breathe under the card's hold, faded so it
    // does not run into the card landing.
    const played = playSample(sample.name, {
      seconds: sample.seconds,
      peak: sample.peak,
      fade: 0.45,
    });
    if (played) return;
  }

  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  const grand = finish === "red" || finish === "gold" || finish === "purple";
  const osc = ac.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(grand ? 880 : 660, t);
  osc.frequency.exponentialRampToValueAtTime(grand ? 1760 : 990, t + 0.5);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(grand ? 0.2 : 0.11, t + 0.1);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t);
  osc.stop(t + 0.72);
}

/* ------------------------------------------------------------ cutscenes ----
   Four sounds for Story Mode's scene player (js/cutscene.js). Each is a synth
   by default and a recording the moment one is dropped at assets/sfx/<name>
   — the same override as every sound above. They are kept QUIET on purpose:
   a scene is read, and a sound that competes with the reading is a sound
   somebody turns off, taking the pack reveals with it. */

/** Every sample the cutscene player can call for, preloaded as a scene opens. */
export const SCENE_SAMPLE_NAMES = ["scene-advance", "scene-reveal", "block-crack", "scene-hit"];

/** A beat advancing. Softer than tick(): it fires on every line. */
export function sceneAdvance() {
  if (playSample("scene-advance", { seconds: 0.4, peak: 0.16, fade: 0.2 })) return;
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(1180, t);
  osc.frequency.exponentialRampToValueAtTime(880, t + 0.08);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(0.045, t + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t);
  osc.stop(t + 0.12);
}

/** Something arriving on stage: a creature, a card, a lore line landing. */
export function sceneReveal() {
  if (playSample("scene-reveal", { seconds: 1.4, peak: 0.3, fade: 0.5 })) return;
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  // A rising fifth under a soft air of noise — a shimmer, not a fanfare.
  [523.25, 783.99].forEach((hz, i) => {
    const osc = ac.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = hz;
    const gain = ac.createGain();
    const at = t + i * 0.09;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(0.09, at + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.1);
    osc.connect(gain);
    gain.connect(master);
    osc.start(at);
    osc.stop(at + 1.15);
  });
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac, 0.9);
  const hp = ac.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 5200;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.035, t + 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
  src.connect(hp);
  hp.connect(g);
  g.connect(master);
  src.start(t);
  src.stop(t + 0.9);
}

/**
 * The opening's block giving way. A dry crack on top — broadband and very
 * short, like a seam splitting — over a low knock, then a single cold ring
 * where the light comes out.
 */
export function blockCrack() {
  if (playSample("block-crack", { seconds: 1.6, peak: 0.44, fade: 0.6 })) return;
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;

  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac, 0.09);
  const hp = ac.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 1500;
  const cg = ac.createGain();
  cg.gain.setValueAtTime(0.42, t);
  cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  src.connect(hp);
  hp.connect(cg);
  cg.connect(master);
  src.start(t);
  src.stop(t + 0.1);

  const knock = ac.createOscillator();
  knock.type = "sine";
  knock.frequency.setValueAtTime(140, t);
  knock.frequency.exponentialRampToValueAtTime(46, t + 0.3);
  const kg = ac.createGain();
  kg.gain.setValueAtTime(0.0001, t);
  kg.gain.linearRampToValueAtTime(0.5, t + 0.01);
  kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
  knock.connect(kg);
  kg.connect(master);
  knock.start(t);
  knock.stop(t + 0.38);

  const ring = ac.createOscillator();
  ring.type = "sine";
  ring.frequency.value = 1318.5;
  const rg = ac.createGain();
  rg.gain.setValueAtTime(0.0001, t + 0.08);
  rg.gain.linearRampToValueAtTime(0.07, t + 0.16);
  rg.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
  ring.connect(rg);
  rg.connect(master);
  ring.start(t + 0.08);
  ring.stop(t + 1.55);
}

/** A line that lands like a blow — the portrait shakes with it. */
export function sceneHit() {
  if (playSample("scene-hit", { seconds: 0.5, peak: 0.34, fade: 0.25 })) return;
  thump();
}
