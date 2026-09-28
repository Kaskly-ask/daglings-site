/**
 * Cutscenes: ANY species can be put on stage by its roster id — including a
 * provisional one from the 2026-09 intake, whose name is still a placeholder.
 *
 * A caption scene is played through `playSceneFor` (js/story.js), the entry
 * the ladder uses, with lines written for the test:
 *
 *   1. a stage direction naming the species BY ID ("angelmk1 lifts out") puts
 *      it on stage as a silhouette,
 *   2. naming it again lights it as ITSELF — its cutout from data/scene.json,
 *      not a card,
 *   3. an explicit cue `{ species: <id>, as: "card" }` stands a second
 *      provisional species as its card — and that card carries the
 *      PROVISIONAL tag, so a scene cannot pass a placeholder off as final.
 *
 *   4. the real opening's flicker beat draws its silhouettes from the whole
 *      roster's silhouette files, new species among them.
 *
 * The species are chosen from the data, not by name: the first provisional
 * species with a scene cutout, and the next one after it. So the check keeps
 * working as entries are promoted — until none is provisional, when it says
 * so and checks the same staging on whatever species it can find.
 */
import { open, resetState, until, wait, report } from "./harness.mjs";

export const name = "scenes: any species by id, a provisional one included";
export const reducedMotion = true;

const readActor = () => {
  const cut = document.querySelector(".dg-cut:not(.is-leaving)");
  const actor = cut && [...cut.querySelectorAll(".dg-cut__actor")].find((a) => !a.classList.contains("is-out"));
  if (!actor) return null;
  return {
    species: actor.dataset.species,
    as: actor.dataset.as,
    cutoutSrc: actor.querySelector("img.dg-cut__creature")?.getAttribute("src") ?? null,
    card: !!actor.querySelector(".dc-card"),
    tag: actor.querySelector(".dc-prov")?.textContent ?? null,
    visible: actor.getBoundingClientRect().height > 20,
  };
};

const beatReady = (page) =>
  until(page, () => {
    const cut = document.querySelector(".dg-cut:not(.is-leaving)");
    const more = cut?.querySelector(".dg-cut__more");
    return cut && (cut.querySelector(".dg-cut__choice:not([hidden])") || (more && !more.hidden)) ? true : null;
  }, { timeout: 8000 });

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
  // The first-visit opening: skip it, then play ours.
  await page.evaluate(() => document.querySelector(".dg-cut__skip")?.click());
  await until(page, () => !document.querySelector(".dg-cut") || null, { timeout: 4000 });

  const pick = await page.evaluate(async () => {
    const roster = await (await fetch("data/daglings.json")).json();
    const man = await (await import("./js/cutscene.js")).sceneManifest();
    const hasCut = (id) => !!man.creatures?.[id];
    const prov = roster.filter((s) => s.provisional);
    const pool = prov.length ? prov : roster;
    const a = pool.find((s) => hasCut(s.id));
    const b = pool.find((s) => s !== a);
    return { a: a?.id ?? null, b: b?.id ?? null, provisional: prov.length };
  });
  r.expect(!!pick.a && !!pick.b, "two species to stage", JSON.stringify(pick));
  if (!pick.a || !pick.b) return r;
  if (!pick.provisional) r.note("no provisional species left — checked the same staging on final ones");
  r.note(`staging ${pick.a} (by id in a direction) and ${pick.b} (by id in a cue)`);

  await page.evaluate(async (a, b) => {
    const S = await import("./js/story.js");
    window.__scene = S.playSceneFor("opening", null, {
      lines: [
        { stage: `The chain, quiet. ${a} lifts out of the block.`, caption: "Something is coming up." },
        { stage: `${a} in full light.`, caption: "Seen whole, it is new." },
        { stage: "A second one, beside it.", caption: "And another.", cue: { species: b, as: "card" } },
      ],
    });
  }, pick.a, pick.b);

  const beats = [];
  for (let n = 0; n < 3; n++) {
    if (!(await beatReady(page))) break;
    await wait(250); // let the figure's entrance land (reduced motion: no transition)
    beats.push(await page.evaluate(readActor));
    await page.evaluate(() => document.querySelector(".dg-cut")?.click());
  }
  r.eq(beats.length, 3, "the test scene plays three beats");

  const [one, two, three] = beats;
  r.eq(one?.species, pick.a, "a direction naming the id puts that species on stage");
  r.eq(one?.as, "silhouette", "“lifts out” stands it as a silhouette");
  r.expect(!!one?.visible, "and it is visible", JSON.stringify(one));
  r.eq(two?.species, pick.a, "naming it again keeps the same creature");
  r.eq(two?.as, "cutout", "lit as itself");
  r.expect(
    new RegExp(`assets/scene/creatures/${pick.a}[_.-]`).test(two?.cutoutSrc ?? ""),
    "from its own scene cutout",
    two?.cutoutSrc
  );
  r.eq(three?.species, pick.b, "an explicit cue by id stages the second species");
  r.expect(!!three?.card, "as its card, as the cue asked", JSON.stringify(three));
  if (pick.provisional) r.eq(three?.tag, "Provisional", "and a provisional card says so on stage");

  await page.evaluate(() => document.querySelector(".dg-cut__skip")?.click());
  await until(page, () => !document.querySelector(".dg-cut") || null, { timeout: 4000 });

  /* 4. The real opening's "more come up as the chain grows" beat: the
     silhouettes flickering in the tangle are drawn from the WHOLE roster's
     silhouette files, so species added since Season 1 are among them. */
  const provIds = await page.evaluate(async () =>
    (await (await fetch("data/daglings.json")).json()).filter((s) => s.provisional).map((s) => s.id)
  );
  await page.evaluate(async () => {
    const S = await import("./js/story.js");
    window.__scene = S.playSceneFor("opening");
  });
  let ghosts = null;
  for (let n = 0; n < 20 && !ghosts; n++) {
    if (!(await beatReady(page))) break;
    ghosts = await page.evaluate(() => {
      const f = document.querySelector(".dg-cut:not(.is-leaving) .dg-cut__flicker.is-on");
      return f ? [...f.querySelectorAll(".dg-cut__ghost")].map((g) => ({ id: g.dataset.species, src: g.getAttribute("src") })) : null;
    });
    if (!ghosts) await page.evaluate(() => document.querySelector(".dg-cut")?.click());
  }
  r.expect(!!ghosts?.length, "the opening reaches the flicker beat, with silhouettes in it", JSON.stringify(ghosts));
  if (ghosts?.length) {
    r.expect(ghosts.every((g) => /^assets\/daglings\/silhouettes\/[a-z0-9-]+\.png\?v=/.test(g.src)), "drawn from the silhouette files", ghosts.map((g) => g.src).join(" "));
    const fresh = ghosts.filter((g) => provIds.includes(g.id)).map((g) => g.id);
    if (provIds.length) r.expect(fresh.length > 0, "and new species are among them", ghosts.map((g) => g.id).join(", "));
    r.note(`flicker: ${ghosts.map((g) => g.id).join(", ")}`);
  }
  await page.evaluate(() => document.querySelector(".dg-cut__skip")?.click());
  await until(page, () => !document.querySelector(".dg-cut") || null, { timeout: 4000 });
  return r;
}
