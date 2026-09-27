# DAGLINGS — Full Project Brief (paste this to prime a new image-generation chat)

You are helping generate creature art for **Daglings**, a creature-collecting trading card game built on the Kaspa blockchain. This brief contains everything locked so far. Follow it exactly — the style, the rules, and the failure-mode fixes were all validated the hard way.

---

## 1. The world in one breath

The Kaspa chain blazes through an unknown digital realm called **DAGnight** and *tangles* random creatures into its blocks. Miners **mine them out** (never "dig," never "buy" — the verb is always *mined*, *pulled from the tangle*, *freed*). A Dagling's **level = the block width it was mined from** (1–16; 16 is Kaspa's real max block parents). Each species only surfaces from its own **width band** (e.g. Carapip: widths 1–5). Kaspa's GHOSTDAG consensus colors blocks **blue** (canonical) and **red** (nearly rejected) — so blue Daglings are normal, **red Daglings** are rare inverted variants that print the OPPOSITE type, **gold** is a red at level 10–15 with a true extreme stat roll, and **purple** — the same gate at exactly level 16, reachable only by a species whose band reaches 16 — is the rarest thing in the game. Tone: cute-adjacent but fierce on the surface, cypherpunk underneath. Original designs only — nothing that could sit in another franchise's dex.

## 2. The five types (battle axis — how it fights)

Wheel: **Heat → Root → Ground → Surge → Coolant → Heat** (each beats the next; Coolant beats Heat).
- **Heat** — overheating, burn, raw energy (signature ability: Burn)
- **Root** — growth + takeover; plant root AND root access (signature: block drain)
- **Ground** — bedrock, the wall type (signature: Guard)
- **Surge** — power surge, shock, speed (signature: Flip)
- **Coolant** — liquid cooling, stasis, lockdown (signature: Freeze)

Type shows as temperament in art/flavor, never named in text — a Heat Dagling *runs hot*, it isn't "made of fire." Red/gold cards display the type their species normally beats (Coolant→Heat, Heat→Root, Root→Ground, Ground→Surge, Surge→Coolant).

## 3. The twelve classes (body axis — what it is) + Titan

**Beast** (all animals incl. birds — Avian was deleted), **Mythic** (dragons, cryptids, folklore), **Aquatic**, **Insect** (all arthropods: bugs, spiders, crabs, trilobites), **Flora**, **Dinosaur**, **Humanoid**, **Ooze**, **Undead**, **Tech**, **Construct**, **Corrupt**. The Cyborg class is RETIRED: tangle-tech is the universal theme, not a class — former Cyborgs keep their machine parts and reclass to their organic base.

Boundaries: **Tech** = fully machine, nothing bleeds (would spark, not bleed). **Construct** = assembled inanimate material, neither alive nor mechanical. **Corrupt** = data ghosts, no body at all. **Undead** = a dead body walking. Hardware on any creature is always grown or tangle-scavenged, never carried/holstered manufactured gear. **Construct** = assembled from inanimate material (stone, blocks, wicker) — animate but neither alive nor mechanical. **Corrupt** = data ghosts (the GHOSTDAG class): pixel-static phantoms, no body at all. **Undead** = a dead body walking (bone, rot, corpses).

**Class level gates are dropped:** every class gets L1–4 rookies under the evolution model (DAGLINGS_TYPES_AND_CLASSES.md). **Titan** is not a class but a prefix on any class — "Titan Construct" — reserved for width-band-16 species.

## 4. Game rules snapshot (for context)

- Level = summon cost. Stat budget = **2 × level**, split randomly between Attack and Defense (L7 → 14 points → 7/7, 10/4, 14/0...). True extremes (x/0, 0/x) are the rarest rolls. No HP — a Dagling is alive or dead.
- Hearthstone turns (no interrupts), Yu-Gi-Oh battle positions (Attack/Defense mode, face-down allowed). 2 blocks income/turn, banked freely. 50 life, 50-card deck, 5-card hand.
- **Evolution lines:** playing an evolution costs **half its level, rounded up**, if you sacrifice its immediately-prior stage from your field; otherwise full cost. Deeper width bands = evolved forms of shallow lineages.
- Rarity is emergent: level roll × stat-split roll × finish roll. Blue holo ~1/20, red ~1/100 (all reds are holo), gold = red + L10–15 + true extreme, purple = red + L16 + true extreme.
- Finishes: one universal rainbow foil on blue holos and reds; gold wears an exclusive gold foil. Reds/golds print the opposite type + a HOLOGRAPHIC badge.
- Cards are **full-art**: the generated image fills the whole card; UI floats over it as translucent chips. Keep the creature's focal point in the **upper two-thirds** — the bottom ~30% is card-UI territory.

## 5. THE LOCKED ART STYLE HEADER (v6) — paste verbatim before every creature block

Backgrounds are composited by the pipeline now, so new generations come on a **flat solid colour, no blocks, no void** (DAGLINGS_ART_PROMPT.md v6 has the reasoning).

> Create a creature illustration in the following locked style. Bold 2D cel-shaded illustration in a hybrid of 1990s Japanese monster-taming anime and dark video-game monster card art: thick confident ink outlines with sharp angular linework, hard cel shadow shapes, a subtle grainy speckle shading inside the flat color masses, vibrant colors with dark edge, rich dramatic glow accents, monsters that look fierce and dangerous but keep instantly readable toyetic silhouettes. Large simple color masses with detail concentrated in one focal area; the rest of the body stays as big clean shapes, designed to read clearly at small size on a phone screen. Strictly 2D, no 3D rendering, no photorealism. Vertical portrait orientation, 3:4 aspect ratio, composed like trading card artwork, full creature filling the frame and dominating the composition; the creature is the only subject — at most one small environment accent touching the creature, such as a splash, a few embers, or kicked-up debris, never a landscape, never a ground plane, never a full scene behind it. Plain flat solid-colour background, one even neutral mid-grey from edge to edge (if the creature itself is mostly grey, one even colour it does not use): no blocks, no squares, no void, no gradient, no glow in the background, no shadow streak, no floor, nothing behind the creature at all — the background is cut away and replaced later. No text, no lettering, no numbers, no logos anywhere in the image. Official 2D monster trading card illustration. The creature to illustrate:

## 6. Creature block recipe (what follows the header, one paragraph)

Order: **1)** tone word + "digital monster called [Name]" + animal/object hybrid concept → **2)** silhouette/stance (posture carries fierceness) → **3)** 2–3 key features max, with counting words ("a few plates," "two coils") → **4)** eyes (small/floor creatures: "sharp determined anime eyes"; hard creatures: "sharp glowing visor-like eyes") → **5)** palette, max 3 zones (body / accent / glow) → **6)** "Focal detail in the [ONE area]."

Tone scale by level: scrappy small (1–3) → quick fierce / fierce (4–7) → heavy imposing (8–11) → sinister (12–15) → colossal (Titans, 16).

**Tangle-Tech Doctrine (THE THEME):** nearly every Dagling carries a visible tangle-tech trace, native never issued — a grown gadget fused into the body (Coaxolotl's coax-cable gills, Ventfin's vent plumes, Bombeetle's booster nozzles, Voltail's capacitor tail), or for Humanoids a wielded tool of self-made or tangle-scavenged scrap. One clear accent per creature, usually carrying the focal glow. A fully pure organic is the deliberate exception, used only when the concept demands purity.

**Red variant modifier** (append to any block): "Red variant: the creature's palette is inverted. It looks subtly wrong, like something that escaped deletion — same silhouette, same design, the other side of itself. Same plain flat solid background as the header, no red void, no blocks."

## 7. The approved aesthetic (keeper reference bar)

Validated keepers define the look: heavy armor plates with **glowing seams** (lava-crack stone beasts), **industrial machine fusion** on animals (dozer-blade bison, jackhammer kangaroo, furnace-chest antelope — machinery grown into the body, chunky and readable), **pixel-static hooded phantoms** for Corrupt (dissolving hems, claw hands, glowing eyes — the Staticling silhouette is the class template), **element-corpse Undead** (charred/frozen/mossy corpses with glowing cracks or embedded ice), fierce plant-knots for Flora, mushroom-cap hybrids, fortress-architecture giants for Constructs/Titans, battery/bulb machines for Tech. Rich saturated single-color identity per creature. Dramatic poses and close crops are welcome. Speckle-grain shading and strong glow are IN (the style is richer than flat cel).

## 8. Known failure modes and the exact fixes

- **Copyright flags on prompt text** → never use trademarked names (Digimon, Yu-Gi-Oh, Pokémon). The header already avoids them.
- **Copyright flags on the IMAGE** → the design is too close to a famous monster (e.g. a cream mammal with a single flame-tipped tail). Fix the DESIGN: move the signature feature (flame on tail → row of wicks on spine). Avoid: single tail flames, electric rodents/kittens, famous silhouettes. Retry once before editing — filters are noisy.
- **Over-detailed / 3D / painterly drift** → append: "even simpler, chunky shapes, thick outlines" and for machines: "the machine parts as a few chunky simple shapes, cartoon machinery, thick outlines."
- **Background not flat** (blocks, void, glow or a floor crept in) → "plain flat solid background only, nothing behind the creature." The pipeline supplies the void and the blocks; the generator must not.
- **Text/titles rendered on the art** → you pasted the metadata line. Paste ONLY the header+block. Header also bans text as insurance.
- **Environment takes over** → the header caps it at one accent; if it creeps back: "plain flat solid background only, nothing behind the creature."
- **Amorphous creatures (Corrupt/Ooze) turn to painterly smoke** → "the whole body as a few big flat shapes with clean hard edges, no fine wisps."
- **Eyes go insectoid/creepy on cute creatures** → "two large round eyes, fierce but charming, rookie monster energy."

## 9. Canon so far

The roster is **35 species, every one with card art**, and `data/daglings.json` is the authority on every name, type, class and band (it overrides this brief and the prompt files). **Carapip** (Coolant Insect, band 1–5) is the mascot — one of the first Daglings ever mined. The roster in collection order: Carapip → Carapace → Carapex, Scalder → Scaldra → Eruptide, Megabyte → Gigabyte → Terrorbyte, Gloamaw, Thumper, Pinchill, Barrelice, Huskrit, Bramblet, Prismek, Weldpeck, Ruckus, Kiwatt, Gravern, Coaxolotl (Surge Aquatic, band 2–6), Sapsik, Brontle, Clatter, Kindling → Forgeling → Forgekin, Staticling (Surge Corrupt, band 1–5 — the Corrupt poster child), Wattson → Galvin → Overvolt, Pitchling, Rublet → Dredgill → Dredgmaw.

Two prompt files exist with ~200 ready-to-paste prompts (Roster 2.0 + Batch 2) — a design pool, not the roster. When designing NEW creatures: follow the recipe, mine the keeper veins, and never duplicate existing names.

## 10. Operating rules for the generation chat

1. Every prompt = the full v6 header + one creature block, as a single paragraph. Nothing else.
2. Generate 2–3 runs per creature; expect ~1 in 3 keepers.
3. One fix-it phrase at a time when a run misses; don't stack corrections.
4. The keeper images are the bar — when in doubt, match them, not the header's literal words.
