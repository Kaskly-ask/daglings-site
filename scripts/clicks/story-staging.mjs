/**
 * Story Mode: the scenes are STAGED, not just read.
 *
 * The other story flows check that a scene plays and can be read to its end.
 * This one checks what the player sees while it does — the staging that
 * js/scene-cues.js decides and js/cutscene.js draws:
 *
 *   1. The opening: the wrong block shows on the chain, it cracks, a creature
 *      rises out of it as a silhouette and is lit as ITSELF (a cutout, not a
 *      card), and a title word resolves on black.
 *   2. A duelist's intro puts a creature beside them — its cutout when
 *      data/scene.json has one, its CARD when it does not. Both halves are
 *      checked, choosing the duelists from the manifest rather than by name,
 *      so the check survives the roster and the cutout set both growing.
 *   3. When the speaker changes, the stage changes: the Colt twins stand on
 *      opposite sides, and the player's own line moves the box to theirs.
 *   4. A face reacts: a win scene opens on a face that is not the neutral one,
 *      and the portrait's rendering actually differs (a filter a player can
 *      see, not a class nobody styled).
 *   5. A held beat before a reveal never holds the reader: a tap during it
 *      shows the whole line at once.
 *   6. Under prefers-reduced-motion nothing is held and everything is still on
 *      stage — motion off, content intact.
 *
 * Scenes are started through `playSceneFor` (js/story.js), the same entry the
 * ladder and the end of a duel use, so what is checked is what is shipped —
 * without fighting ten duels to reach the scenes.
 */
import { open, resetState, until, wait, report } from "./harness.mjs";

export const name = "story: scenes are staged — creatures, sides, faces, the opening";

/** Everything about the current beat a player could see. */
const readBeat = () => {
  const cut = document.querySelector(".dg-cut:not(.is-leaving)");
  if (!cut) return null;
  const actor = [...cut.querySelectorAll(".dg-cut__actor")].find((a) => !a.classList.contains("is-out"));
  const portrait = cut.querySelector(".dg-cut__portrait");
  const pose = cut.querySelector(".dg-cut__pose");
  const more = cut.querySelector(".dg-cut__more");
  const choice = cut.querySelector(".dg-cut__choice:not([hidden])");
  return {
    ready: !!choice || (!!more && !more.hidden),
    text: cut.querySelector(".dg-cut__text")?.textContent ?? "",
    who: cut.querySelector(".dg-cut__who")?.textContent ?? "",
    choice: choice?.textContent ?? null,
    side: cut.dataset.side ?? null,
    bg: cut.dataset.bg ?? null,
    block: cut.querySelector(".dg-cut__block")?.className ?? "",
    title: cut.querySelector(".dg-cut__title.is-on")?.textContent ?? "",
    dag: !!cut.querySelector("canvas.dg-cut__dag"),
    cast: [...cut.querySelectorAll(".dg-cut__cast.is-on .dg-cut__cast-face")].filter((i) => i.getBoundingClientRect().width > 8).length,
    solo: (() => {
      const s = cut.querySelector(".dg-cut__solo.is-on");
      const img = s?.querySelector("img");
      return s && img ? { duelist: s.dataset.duelist, filter: getComputedStyle(img).filter, h: img.getBoundingClientRect().height } : null;
    })(),
    actor: actor
      ? {
          species: actor.dataset.species,
          as: actor.dataset.as,
          cutoutSrc: actor.querySelector("img.dg-cut__creature")?.getAttribute("src") ?? null,
          card: !!actor.querySelector(".dc-card"),
          silhouetteFilter: getComputedStyle(actor.querySelector("img.dg-cut__creature") ?? actor).filter,
          visible: actor.getBoundingClientRect().height > 20,
        }
      : null,
    portrait: portrait
      ? {
          left: portrait.classList.contains("is-left"),
          right: portrait.classList.contains("is-right"),
          x: Math.round(portrait.getBoundingClientRect().left),
          expression: portrait.dataset.expression,
          yielding: portrait.classList.contains("is-yielding"),
          voice: portrait.dataset.voice ?? "",
          filter: pose ? getComputedStyle(pose).filter : "",
        }
      : null,
  };
};

/** Start a scene without waiting for it (it resolves only when read). */
const play = (page, kind, id) =>
  page.evaluate(
    async (kind, id) => {
      const S = await import("./js/story.js");
      window.__scene = S.playSceneFor(kind, id);
    },
    kind,
    id
  );

/** Wait for the beat to be readable, then return it. */
const beatReady = (page, timeout = 8000) =>
  until(page, () => {
    const cut = document.querySelector(".dg-cut:not(.is-leaving)");
    if (!cut) return null;
    const more = cut.querySelector(".dg-cut__more");
    return cut.querySelector(".dg-cut__choice:not([hidden])") || (more && !more.hidden) ? true : null;
  }, { timeout });

/**
 * Wait for the stage to stop moving: no FINITE animation or transition still
 * running inside the scene (idle loops run forever and are ignored). This is
 * what the old fixed 700ms per beat stood in for — the portrait sliding to its
 * side, a creature rising, a filter easing in — and it reads positions and
 * filters only once they have landed, however long that took on this machine.
 * `floor` keeps a small minimum for cues started by a timer rather than by CSS.
 */
async function stageSettled(page, { floor = 120 } = {}) {
  await wait(floor);
  return until(
    page,
    () => {
      const cut = document.querySelector(".dg-cut:not(.is-leaving)");
      if (!cut) return true;
      const moving = document.getAnimations().filter((a) => {
        if (a.playState !== "running") return false;
        const target = a.effect?.target;
        if (target && !cut.contains(target)) return false;
        const end = a.effect?.getComputedTiming?.().endTime;
        return Number.isFinite(end);
      });
      return moving.length === 0 ? true : null;
    },
    { timeout: 4000, step: 50 }
  );
}

/** Read every beat of the scene now playing, tapping through it. */
async function readAll(page, { settle = true, max = 20 } = {}) {
  const beats = [];
  for (let n = 0; n < max; n++) {
    if (!(await beatReady(page))) break;
    if (settle) await stageSettled(page); // let the stage transitions land
    beats.push(await page.evaluate(readBeat));
    await page.evaluate(() => {
      const c = document.querySelector(".dg-cut__choice:not([hidden])");
      (c ?? document.querySelector(".dg-cut"))?.click();
    });
    await wait(120);
    if (!(await page.evaluate(() => !!document.querySelector(".dg-cut:not(.is-leaving)")))) break;
  }
  await until(page, () => !document.querySelector(".dg-cut") || null, { timeout: 4000 });
  return beats;
}

const skipScene = async (page) => {
  await page.evaluate(() => document.querySelector(".dg-cut__skip")?.click());
  await until(page, () => !document.querySelector(".dg-cut") || null, { timeout: 4000 });
};

export async function run(page) {
  const r = report(name);
  await resetState(page);
  await open(page, "battle.html?mode=story");
  const ready = await until(
    page,
    () => (document.querySelector(".dg-cut") || document.querySelector(".dg-duelist") ? true : null),
    { timeout: 15000 }
  );
  r.expect(!!ready, "Story Mode loads");
  if (!ready) return r;
  await skipScene(page); // the first-visit opening; it is replayed below on purpose

  const data = await page.evaluate(async () => {
    const C = await import("./js/campaign.js");
    await C.loadCampaign();
    const man = await (await import("./js/cutscene.js")).sceneManifest();
    return {
      duelists: C.duelists().map((d) => ({
        id: d.id,
        signature: d.deck?.signature?.species ?? null,
        speakers: Object.keys(d.speakers ?? {}).length,
      })),
      cutouts: Object.keys(man.creatures ?? {}),
    };
  });
  const hasCut = new Set(data.cutouts);
  r.note(`${data.cutouts.length} species have cutouts`);

  // --- 1. the opening ------------------------------------------------------
  await play(page, "opening");
  const opening = await readAll(page);
  r.expect(opening.length >= 3, "the opening plays through", `read ${opening.length} beat(s)`);
  r.expect(opening.every((b) => b.dag), "over the DAG canvas");
  const wrongAt = opening.findIndex((b) => /is-wrong/.test(b.block));
  const crackAt = opening.findIndex((b) => /is-crack/.test(b.block));
  r.expect(wrongAt >= 0, "a block on the chain pulses wrong");
  r.expect(crackAt > wrongAt, "and then cracks", `wrong at ${wrongAt}, crack at ${crackAt}`);
  const risen = opening[crackAt]?.actor;
  r.expect(!!risen?.visible, "something rises out of the crack", JSON.stringify(risen));
  r.eq(risen?.as, "silhouette", "as a silhouette first");
  r.expect(/brightness\(0\)/.test(risen?.silhouetteFilter ?? ""), "drawn black with a lit rim", risen?.silhouetteFilter);
  const lit = opening.slice(crackAt + 1).find((b) => b.actor?.species === risen?.species);
  r.eq(lit?.actor?.as, "cutout", "then it is lit as itself, not as a card");
  r.expect(/assets\/scene\/creatures\//.test(lit?.actor?.cutoutSrc ?? ""), "from the scene cutouts", lit?.actor?.cutoutSrc);
  /* v3.2: the opening no longer resolves a title. It ends on people — the nine
     duelists to go and beat, then Wren alone as a silhouette. */
  const castAt = opening.findIndex((b) => b.cast === 9);
  r.expect(castAt > crackAt, "the nine duelists appear, after the creature", `at beat ${castAt}`);
  r.expect(opening[castAt] && !opening[castAt].actor?.visible, "with no creature on stage beside them");
  const wren = opening.find((b) => b.solo);
  r.eq(wren?.solo?.duelist, "wren-achterberg", "then Wren stands alone");
  r.expect(/brightness\(0\)/.test(wren?.solo?.filter ?? "") && wren?.solo?.h > 40, "as a silhouette with a lit rim", JSON.stringify(wren?.solo));
  r.note(`opening creature: ${risen?.species}`);

  // --- 2. a creature beside the duelist: cutout, and the card fallback ----
  const withCut = data.duelists.find((d) => d.signature && hasCut.has(d.signature));
  const withoutCut = data.duelists.find((d) => d.signature && !hasCut.has(d.signature));
  if (withCut) {
    await play(page, "intro", withCut.id);
    await beatReady(page);
    await stageSettled(page);
    const b = await page.evaluate(readBeat);
    r.expect(!!b?.portrait, `${withCut.id}'s intro has their portrait`);
    r.eq(b?.actor?.species, withCut.signature, `and their signature creature beside them`);
    r.eq(b?.actor?.as, "cutout", "standing as a cutout");
    r.expect(b?.actor?.visible && !b?.actor?.card, "and not as a card");
    await skipScene(page);
  } else {
    r.note("no duelist's signature has a cutout yet — cutout half not checked");
  }
  if (withoutCut) {
    await play(page, "intro", withoutCut.id);
    await beatReady(page);
    await stageSettled(page);
    const b = await page.evaluate(readBeat);
    r.eq(b?.actor?.species, withoutCut.signature, `${withoutCut.id}'s signature has no cutout yet`);
    r.eq(b?.actor?.as, "card", "so it stands as its card");
    r.expect(b?.actor?.card && b?.actor?.visible, "and the card is on screen");
    await skipScene(page);
  } else {
    r.note("every signature has a cutout — card fallback not reachable from the ladder");
  }

  // --- 3. two voices, one portrait: the nameplate changes, the portrait stays
  /* A portrait crosses the stage only when a different DUELIST speaks. The
     Colts share one portrait, so Ash handing to Ember changes the nameplate and
     which half of the portrait is lit — never where the portrait stands. */
  const pair = data.duelists.find((d) => d.speakers >= 2);
  /* ASSERTED, not assumed. This block used to be `if (pair)` alone, so a
     campaign that lost its `speakers` data silently skipped every Colt check
     below and still passed. */
  r.expect(!!pair, "a duelist with two voices (the Colts) is there to stage", "no duelist has 2+ speakers");
  if (pair) {
    await play(page, "intro", pair.id);
    const beats = await readAll(page);
    const spoken = beats.filter((b) => b.who);
    const names = new Set(spoken.map((b) => b.who));
    r.expect(names.size >= 2, `${pair.id}: the nameplate changes with the voice`, [...names].join(", "));
    const xs = new Set(spoken.map((b) => b.portrait?.x));
    r.eq(xs.size, 1, "and the portrait does not move between them", `x positions ${[...xs].join(", ")}`);
    const voices = new Set(spoken.map((b) => b.portrait?.voice).filter(Boolean));
    r.expect(voices.has("left") && voices.has("right"), "the speaking half of the portrait is lit", [...voices].join(", "));
    const ch = beats.find((b) => b.choice);
    r.eq(ch?.side, "right", "the player's line is on the player's side");
    r.expect(ch?.portrait?.yielding, "and the duelist yields the stage to it");
  }

  // --- 4. a face reacts --------------------------------------------------------
  const pell = data.duelists[0];
  await play(page, "intro", pell.id);
  await beatReady(page);
  await stageSettled(page);
  const neutral = await page.evaluate(readBeat);
  await skipScene(page);
  await play(page, "win", pell.id);
  await beatReady(page);
  await stageSettled(page);
  const hit = await page.evaluate(readBeat);
  r.expect(
    hit?.portrait && hit.portrait.expression !== "neutral",
    "a win scene opens on a face that has just lost",
    `expression ${hit?.portrait?.expression}`
  );
  r.expect(
    hit?.portrait?.filter && hit.portrait.filter !== neutral?.portrait?.filter,
    "and it is drawn differently from the neutral face",
    `neutral ${neutral?.portrait?.filter} vs ${hit?.portrait?.filter}`
  );

  // --- 5. a held beat never holds the reader --------------------------------
  /* Tap through to a beat that is held (its line arrives after a pause), and
     tap during the pause: the whole line must be there at once. */
  let heldOk = null;
  for (let n = 0; n < 12 && heldOk === null; n++) {
    if (!(await beatReady(page, 6000))) break; // the current line is whole
    await page.evaluate(() => document.querySelector(".dg-cut")?.click()); // advance
    await wait(40);
    const s = await page.evaluate(() => {
      const cut = document.querySelector(".dg-cut:not(.is-leaving)");
      if (!cut) return "gone";
      return cut.querySelector(".dg-cut__text").textContent === "" && cut.querySelector(".dg-cut__more").hidden
        ? "held"
        : "no";
    });
    if (s === "gone") break;
    if (s !== "held") continue;
    await page.evaluate(() => document.querySelector(".dg-cut")?.click());
    await wait(60);
    heldOk = await page.evaluate(() => {
      const cut = document.querySelector(".dg-cut");
      return !!cut && cut.querySelector(".dg-cut__text").textContent.length > 0 && !cut.querySelector(".dg-cut__more").hidden;
    });
  }
  r.expect(heldOk !== null, "a win scene holds a beat before its reveal");
  r.expect(heldOk === true, "and a tap during the hold shows the whole line at once");
  await skipScene(page);

  // --- 6. reduced motion: nothing held, everything present -------------------
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await play(page, "opening");
  const still = await readAll(page);
  r.expect(still.length >= 3, "under reduced motion the opening still plays", `read ${still.length}`);
  r.expect(still.some((b) => b.actor?.visible), "and its creature is still on stage");
  r.expect(still.some((b) => b.cast === 9), "and the nine duelists still appear");
  r.expect(still.some((b) => b.solo), "and Wren still stands alone");
  if (withCut) {
    await play(page, "intro", withCut.id);
    await beatReady(page, 3000);
    const b = await page.evaluate(readBeat);
    r.expect(b?.actor?.visible, "a duelist's creature is on stage with motion off");
    await skipScene(page);
  }
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "no-preference" }]);

  return r;
}
