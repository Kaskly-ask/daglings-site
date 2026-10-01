# DAGLINGS — Master Art Prompt (v6 — LOCKED)

Validated header-first format. Paste the STYLE HEADER verbatim, then the creature block immediately after it. The header never changes; the creature block is the only variable.

**Backgrounds are not generated any more.** The compositing pipeline (`scripts/composite-cards.mjs`) cuts each creature out and stands it on the site's own master backgrounds — the teal-block void, the red void, the window. So a new generation comes on a **flat solid colour, no blocks and no void**, which is what the header now asks for: a clean edge to cut along, and nothing baked in that the master would have to fight.

---

## STYLE HEADER (paste first, every time, verbatim)

> Create a creature illustration in the following locked style. Bold 2D cel-shaded illustration in a hybrid of 1990s Japanese monster-taming anime and dark video-game monster card art: thick confident ink outlines with sharp angular linework, hard cel shadow shapes, a subtle grainy speckle shading inside the flat color masses, vibrant colors with dark edge, rich dramatic glow accents, monsters that look fierce and dangerous but keep instantly readable toyetic silhouettes. Large simple color masses with detail concentrated in one focal area; the rest of the body stays as big clean shapes, designed to read clearly at small size on a phone screen. Strictly 2D, no 3D rendering, no photorealism. Vertical portrait orientation, 3:4 aspect ratio, composed like trading card artwork, full creature filling the frame and dominating the composition; the creature is the only subject — at most one small environment accent touching the creature, such as a splash, a few embers, or kicked-up debris, never a landscape, never a ground plane, never a full scene behind it. Plain flat solid-colour background, one even neutral mid-grey from edge to edge (if the creature itself is mostly grey, one even colour it does not use): no blocks, no squares, no void, no gradient, no glow in the background, no shadow streak, no floor, nothing behind the creature at all — the background is cut away and replaced later. No text, no lettering, no numbers, no logos anywhere in the image. Official 2D monster trading card illustration. The creature to illustrate:

---

## CREATURE BLOCK — how to write it

One paragraph, immediately after the header, in this order:

1. **Tone + name + concept** — "A [tone word] digital monster called [Name], a [animal/object hybrid] ..."
2. **Silhouette / stance** — overall body shape and posture in one phrase (posture carries fierceness)
3. **2–3 key features max** — the parts that define it (shell, coils, barrels, etc.)
4. **Eyes** — floor creatures: "sharp determined anime eyes"; hard creatures: "sharp glowing visor-like eyes"
5. **Palette** — max 3 color zones: body / accent / glow
6. **Focal line** — "Focal detail in the [area]."

### Rules
- ONE focal area (face, or one signature feature) — the header mutes everything else
- Counting words always: "a few plates," "one or two lightning arcs," "four tendril legs" — never open-ended
- Banned words (detail multipliers): crosshatch, intricate, detailed, ornate, "covered in," "arcs between"
- Tone word is the cute/edge dial: scrappy small → fierce → heavy imposing → sinister
- Hardware is always grown, not carried — cannons are limbs, armor is shell, nothing holstered

## Examples (validated)

**Carapip — Coolant, level 1 (floor):**
> A scrappy small digital monster called Carapip, a horseshoe crab / trilobite hybrid with a domed armored shell in three broad segments, a pointed tail spike, small clawed legs visible under the shell rim, and sharp determined anime eyes glaring from under the shell. Deep teal-blue shell, pale cream underside, a cyan glow along the shell edge. Focal detail in the face.

**Overvolt — Surge, level 16 (ceiling of its 10–16 band):**
> A fierce heavy digital monster called Overvolt, a hulking hunched battle-machine with a glass bulb grown where its head should be, two huge crusher-jaw forearms, and a row of chest gauges with every needle pinned past the red line, sharp glowing visor-like eyes behind the bulb. Deep navy armor, brass-gold trim, hot yellow-white glow in the bulb with one or two short lightning arcs. Focal detail in the bulb head.

## Red variant modifier

Append to any creature block:
> Red variant: the same creature, freed from a red block, and it came up different — give it a palette of its own (not an inversion of its usual colours, and not necessarily red) and, where it suits the creature, slightly different markings. Same silhouette, same design. Same plain flat solid background as the header, no red void, no blocks.

(The red void is what marks a red card, not the creature's colour. A delivered `_red` render is used in whatever palette it arrives in; nothing recolours it.)

(The red void is the compositor's master, applied after the cut. It used to be asked of the generator, which baked it into the art.)

## Fix-it phrases (append only if a run misses)

- Too detailed → "even simpler, chunky shapes, thick outlines"
- Eyes go insectoid/creepy → "two large round eyes, fierce but charming"
- Overshoots into mean/creepy at low level → "sharp but charming anime eyes, rookie monster energy"
- Background not flat (blocks, void, glow or a floor crept in) → "plain flat solid background only, nothing behind the creature"
- Loses the grit → "slightly rough hand-inked outline texture"
- Feature fragments into clutter (e.g. gun barrels) → "as one chunky simple cluster"
- Tendrils/vines multiply → "only four or five thick tendrils, no fine detail"

## Full-art composition rule (v2.1)
Cards are full-art: the image fills the whole card and the bottom ~30% carries the card UI. Keep the creature's focal point in the upper two-thirds of the frame. Most gens comply naturally ("full creature filling the frame" leaves dark void at the corners); watch long-bodied creatures (serpents, eels). Fix-it if needed: "creature positioned in the upper two thirds of the frame, lower portion of the background kept empty."

## Version history
- v1 — Digimon + Borderlands ink hybrid, creature-block-first format
- v2 — Digimon + Yu-Gi-Oh hybrid, header-first format. Validated on a five-creature batch led by Carapip (the other four are not on the roster). LOCKED.
- v2.1 — added full-art composition rule (no header change; header stays LOCKED).
- v3 — removed trademarked names (Digimon, Yu-Gi-Oh) from the header after generator copyright flags; replaced with "1990s Japanese monster-taming anime style" + "classic dark fantasy trading card game art". All other header wording unchanged.
- v4 — fixed over-detailed / non-2D drift caused by v3's "dark fantasy trading card game art" (a painterly-realism magnet once the Yu-Gi-Oh anchor was gone). Opens with "Simple flat 2D cartoon illustration, hand-inked animation cel style", swaps "dark fantasy" for "retro 1990s anime trading card art", adds negatives: no gradients, no textures, no painterly rendering, no photorealism. Machine-heavy creatures (Tech/Cyborg/Construct) that still over-detail: append "the machine parts as a few chunky simple shapes, cartoon machinery, thick outlines."
- v4.1 — background blocks were rendering with circular halo rings (v4's no-gradients rule made the model literalize "glowing" as a drawn ring). Background line now describes flat squares with a bright edge and explicitly bans halos/rings/circles. Note: the red-variant modifier's "glowing red blocks" inherits the same risk — if rings appear on red runs, mirror the wording there.
- v4.2 — two fixes from the Coaxolotl run: (1) blocks were rendering as joined tetromino clusters — background line now demands single lone squares, never clusters; (2) added "No text, no lettering, no numbers, no logos anywhere in the image" after a roster metadata line got pasted with a prompt and rendered as a gold title on the art. Paste rule: ONLY the blockquote goes into the generator — never the bold Name — Level — Class line above it.
- v5 — RECALIBRATED TO THE KEEPER SET (eight keeper images from the design pool; one of them became Scaldra's art). The approved look is richer than v4's strict flatness: subtle grainy speckle shading inside color masses, rich dramatic glow, and bold graphic environment shapes (waves, smoke) when the pose demands them are all IN. Still strictly 2D, no 3D, no photorealism. v4's "no textures / no gradients / flat fills only" is retired — the keepers overruled it. The keeper images are the visual reference bar for every future batch.
- v5.1 — environment was overtaking the creature in Batch 2 gens. Header now demands the creature dominate the composition: at most ONE small accent touching the creature (splash, embers, kicked debris); landscapes, ground planes, and full scenes are banned. Scene-setting phrases scrubbed from the worst offending creature blocks in both prompt files.
- v5.2 — background squares recolored from generic blue to KASPA TEAL (seafoam mint-teal), locked by keeper reference. Intentional brand decision: the void carries the chain's color. Red variants keep red blocks (chain status unchanged).
- v6 — BACKGROUNDS ARE COMPOSITED NOW. The pipeline cuts every creature out and supplies the void, the blocks and the red; the generator's job is the creature alone. The header's background line is replaced: a plain flat solid colour (neutral mid-grey by default), no blocks, no void, no glow, no floor. The red modifier drops its red-void clause for the same reason, and the "background too busy" fix-it is rewritten. The second example, a creature not on the roster, is replaced by Overvolt at the ceiling of its band, level 16. v5.3's block-floor line below is retired by this.
- v5.3 — block-floor composition, from the teal Carapip keeper: squares gather slightly denser toward the bottom of the frame, loosely suggesting a floor of scattered blocks, plus at most one faint dark teal shadow streak under the creature. Explicitly NOT a ground plane — no drawn floor surface; the blocks do the grounding. If a run draws an actual floor: "no floor surface, only scattered squares below it." 