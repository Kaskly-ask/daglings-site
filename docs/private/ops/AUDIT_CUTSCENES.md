# Story Mode cutscenes — audit and upgrade

Branch `campaign-cutscenes`. Every scene was played at **390×844** and **1440×900**
with puppeteer, a screenshot taken at every beat, and the contact sheets looked at —
before and after. This document is the record: what there is to build scenes from,
what was weak, what was built, the cue vocabulary the dialogue can use, and the new
art that would matter most (with prompts ready to paste).

The code is `js/cutscene.js` (draws), `js/scene-cues.js` (decides) and
`scripts/cut-scene-cutouts.mjs` (the art pipeline). HANDOFF §33 is the maintainer's
summary.

**What is kept current here:** §1's inventory, §3's staging, the cue vocabulary
(§4), the asset slots (§5) and the art asks (§6) — `js/scene-cues.js` and
`js/story.js` point at them. §2 is the record of the "before" and does not change.

---

## 1. Inventory — what a scene can be built from

| asset | where | what it is | used in scenes |
| --- | --- | --- | --- |
| **Duelist portraits** | `assets/NpcDuelests/*.png` → `-360.webp`, `-720.webp` | ten cut-out figures, 1086×1448, real alpha (Marrow Vey and Odile Rask had a baked checkerboard; `cut-portraits.mjs` cuts it) | the speaker, every duelist scene; the 360w as a *mention* of another duelist |
| **Creature cutouts** | `assets/Daglings_NoBackground/<species>_<blue\|red>.png` → `assets/scene/creatures/*-{400,800}.webp` | full-colour creatures on real alpha, ~1087×1447, 1.4–2.8MB each. **Trimmed to the silhouette** by the pipeline so they stand on the floor | a creature standing in the scene *as itself* |
| **Master voids** | `assets/masterbackgroundimage/*` → `assets/scene/voids/*-1080.webp` | the card background renders: `card_background_4x4_blue` (square), `cardbackground_3x4_blue`, `cardbackground_3x4_red` | behind every duelist — blue for most, red for Halloran |
| **Card backs** | `assets/brand/cardback-*.png`, listed in `data/cardbacks.json` | three rendered backs, 880×1232 delivered | not in scenes (battle board only — a back must never say which card it is, and nothing here needs one) |
| **Deck render** | `assets/brand/deck-stack.webp` | 380×496 pictured deck | not used — nothing in the current dialogue deals on screen |
| **Kaspa mark** | `assets/brand/Kaspa-logo.svg` | icon mark only | not used — the scenes are in-world, and the credit belongs to the chrome |
| **DAG canvas** | `js/dag-flow.js` | the home page's live blockDAG. Now takes two opt-in dials, `maxWidth` and `speedScale` (both inert on the home page) | the caption scenes' background: one block wide in the opening, sixteen when the chain runs wide |
| **Card component** | `js/card.js` `createCard(…, { animate: false })` | the full card | the **fallback** for a creature with no cutout yet, and the reward (unchanged) |
| **Sound** | `assets/sfx/` | `blue-holo-reveal.wav`, `crinkle.mp3`, `gold-reveal.wav`, `purple-pull.wav`, `red-reveal.mp3` — all pack-reveal stingers | none suit a scene. Four new **synth** hooks were added (§3), each overridable by a file |

### Which species have cutouts (34 of 35)

| species | blue | red | | species | blue | red |
| --- | --- | --- | --- | --- | --- | --- |
| Carapip | ✓ | ✓ | | Ruckus | ✓ |  |
| Carapace | ✓ |  | | Kiwatt | ✓ |  |
| Carapex | ✓ |  | | Coaxolotl | ✓ | ✓ |
| Scalder | ✓ |  | | Sapsik | ✓ | ✓ |
| Scaldra | ✓ |  | | Brontle | ✓ | ✓ |
| Eruptide | ✓ |  | | Clatter | ✓ | ✓ |
| Megabyte | ✓ |  | | Kindling | ✓ |  |
| Gigabyte | ✓ |  | | Forgeling | ✓ |  |
| Terrorbyte | ✓ |  | | Forgekin | ✓ |  |
| Gloamaw | ✓ |  | | Staticling | ✓ | ✓ |
| Thumper | ✓ |  | | Wattson | ✓ | ✓ |
| Pinchill | ✓ |  | | Galvin | ✓ | ✓ |
| Barrelice | ✓ |  | | Overvolt | ✓ | ✓ |
| Huskrit | ✓ |  | | Pitchling | ✓ | ✓ |
| Bramblet | ✓ |  | | Rublet | ✓ |  |
| Prismek | ✓ |  | | Dredgill | ✓ |  |
| Weldpeck | ✓ | ✓ | | Dredgmaw | ✓ |  |

**No cutout yet (1): Gravern.** No duelist's signature is Gravern, so every intro
stands its creature on stage as a cutout; the card fallback fires only for a line
that names Gravern. Checked against `assets/Daglings_NoBackground/` and
`data/scene.json` (34 creatures).

**The set is treated as growing.** Nothing lists species. `scripts/cut-scene-cutouts.mjs`
globs the folder and writes `data/scene.json`; the player reads that. A cutout that
lands for species 60 is on stage the next time it is named, with no code change. The
scenes currently use the **blue** cutout (a red is used only if no blue exists).

---

## 2. What was weak — scene by scene (the "before" record)

Captured on `main`'s player before any change. Contact sheets were read beat by beat.

**Every duelist scene**
- **At 1440, 70% of the frame was empty.** The portrait was capped at 340px and pinned
  to the bottom-left corner over a flat gradient; the right two-thirds of the screen
  held nothing for the whole scene.
- **The portrait never moved and never changed.** Same image, same pose, intro, win
  and loss alike. The only change in a whole scene was a brightness dim on the
  player's line.
- **The dialogue box was the full width of the screen** — about 170 characters to a
  line at 1440, which is not a line anybody reads.
- **A named creature arrived as a 170px card in the top-right corner**, far from
  whoever was talking about it — read as a UI tooltip, not a presence. And plurals
  missed: Pell's "It's mostly Pinchills" named nothing, so her intro had no creature
  at all.
- **The Colt twins** are two voices on one portrait: the only sign of a change of
  speaker was the name chip.
- **No sound.** Not on advance, not on a reveal, not anywhere.
- **Pacing was flat.** Every line typed at the same rate with no pause, so the lore
  line a win scene exists to deliver landed exactly like the "anyway, go see Marrow"
  that followed it.
- **Loss scenes** (one or two lines) were a portrait and a sentence — a toast, not a
  scene.

**The opening** — seven stage directions, one of them realised.
- The DAG canvas drew a **229px strip across the top** and the rest of the screen was
  black. The same chain ran unchanged under all seven beats.
- "One block wide", "a block pulses, wrong", "block cracks open; teal light; a
  silhouette lifts out and settles", "canvas widens to 10, 16; silhouettes flicker",
  "cut to black; the word DAGNIGHT resolves", "ladder fades in behind" — **none was
  drawn.** The first thing on screen other than the chain was the Carapip *card* in
  the corner on beat 4.

**Ladder complete** — the payoff for beating all ten was the emptiest scene in the game:
three captions over the same chain. "The First's card, face up, alone on black" named
no species, so nothing appeared; "slow push in" did nothing.

---

## 3. What was built

All of it keys off data. Nothing in `js/cutscene.js` reads the words of a line.

**The stage.** Two planes: a stage (background, block, creatures, duelist) that a
slow push can move, and the box, which nothing moves. The box is a **measure, not
the screen** — capped at 860px and centred. Captions lose the box and sit on the
picture.

**Backgrounds per scene.** A duelist stands in front of the **master void** of their
frame colour (blue, or red for Halloran) under a scrim and vignette. Caption scenes
run the **DAG canvas full-height**, with its width and speed driven per beat (one
block, slow → sixteen, fast). `black` and `through` (the page shows behind) come from
the stage directions.

**Creatures as themselves.** A named species walks on as its **cutout**, beside the
duelist on the side away from them; with no cutout, its **card** (the card is
otherwise only the reward). In every duelist scene their **signature** is on stage from
the first line. Its height comes from its **band**: a 1–5 Carapip stands small beside
a 10–16 Forgekin. Names match plurals and possessives now.

**Portrait motion.** Slide in; a slow breathe; **lean in** on a short or exclaimed
line; a one-shot **shake** (with a hit sound) on a rattled line; three nested boxes
so position, pose and breath compose instead of overwriting each other.

**Sides.** A portrait crosses the stage only when a **different duelist** speaks,
never for a different voice from the same portrait — and a duelist scene has one
duelist, so every spoken line stands on the left. The Colt twins share one
portrait: it stays put, the nameplate changes, and the `voice` cue dims the half
that is not speaking (Ash left, Ember right, by the duelist's `speakers` order,
whoever opens the scene). The box's accent and the name follow the speaker; the
player's line moves to the right and the duelist yields. (The first build swung
the twins' portrait across the stage on every change of voice; campaign v3.3
replaced that.)

**Faked expressions.** `pleased`, `rattled`, `defeated` are a brightness/saturation
and tilt on the portrait's pose box — used only while no expression file exists for
that mood (`has-variant` turns the fake off).

**Beats, flashes, pushes.** A win scene's line after the concession is the **reveal**:
a held beat (650ms) with the box empty, a soft flash, a 7-second push-in and a reveal
sound. Lines opening on "…" are held too. **A tap during any hold shows the whole line
at once** — the staging never makes a reader wait.

**Mentions.** A line that names another (non-hidden) duelist shows them small and dim
at the far side — the next rung, glimpsed. A concealed duelist is never shown.

**The opening, rebuilt.** Chain one block wide and slow → a column of three appears
and the middle block **pulses wrong** (held beat) → it **cracks** (flash, crack
sound), light comes out of the seam, and the **Carapip cutout rises as a silhouette**
→ it is **lit as itself** and settles, breathing, waiting → the chain **runs wide and
fast** and silhouettes of other cutouts **flicker in the tangle** → **cut to black,
DAGNIGHT resolves** → the overlay thins and the **ladder shows through**. The
v3.2 opening (fourteen beats) is staged by the same reader plus four more
stage-direction cues — the stage clearing, the nine ladder portraits, Wren's
silhouette and the Daglabs interior (§4).

**Ladder complete.** "The First" resolves to the opening's subject (derived: the first
species the opening names), so the Carapip stands alone on black and the push lands
on it.

**Sound hooks** (`js/sound.js`, synth by default, override by dropping a file):

| hook | sample name (`assets/sfx/<name>.mp3\|wav\|ogg`) | plays |
| --- | --- | --- |
| `sceneAdvance()` | `scene-advance` | every advance after the first beat — a very soft tick |
| `sceneReveal()` | `scene-reveal` | a creature arriving, a silhouette lighting, a reveal line |
| `blockCrack()` | `block-crack` | the opening's block cracking |
| `sceneHit()` | `scene-hit` | a rattled line's shake |

`SCENE_SAMPLE_NAMES` is preloaded when a scene opens. The audio toggle and the
no-sound-before-a-gesture rule apply as everywhere else.

**Reduced motion.** No slide, breathe, lean, shake, rise, flicker, flash, push or
held beat — and every creature, silhouette, portrait and title is still on screen.
Checked by `scripts/clicks/story-staging.mjs`.

---

## 4. The cue vocabulary

Any line in `data/campaign.json` may carry `cue: { … }` (flat keys on the line are
read too, except `species`). **An explicit cue wins key by key; anything absent is
derived.** `scripts/scene-cues.test.mjs` fails on a key or value that is not in this
table, so a typo in the doc is loud.

| key | values | default when absent |
| --- | --- | --- |
| `side` | `left` \| `right` | every spoken line of a duelist scene left (one duelist, one portrait); the player's line right |
| `voice` | `left` \| `right` | which half of a **shared** portrait is speaking — set only when the duelist has more than one `speakers` entry (the Colts): the first `speakers` entry lights the left half, any other the right, whoever speaks first |
| `expression` | `neutral` `pleased` `rattled` `defeated` `ready`, or any name a file exists for | loss → `pleased`; a win's first line → `rattled` (`defeated` if it opens on "…"); "Ha!/Oh good" → `pleased`; an intro's last spoken line → `ready`; else `neutral` |
| `motion` | `breathe` `lean` `shake` `still` | `shake` when rattled; `lean` on "!" or ≤4 words; else `breathe` |
| `beat` | ms before the line types, 0–4000 | 500 on a line opening "…"; 650 on a reveal; 350 on the opening's wrong block |
| `reveal` | true/false | a win scene's second spoken line (if it has ≥3) |
| `flash` / `push` | true/false | on with `reveal`; a stage direction saying "cracks" flashes, "push" pushes |
| `species` | roster id or name; `none` clears | the first species the line (or stage direction) names; every duelist scene opens on the duelist's signature |
| `as` | `cutout` `card` `silhouette` | cutout if one exists, else card; "silhouette lifts out" → silhouette |
| `pose` | a pose slot name | a pose whose name's words appear in the line (`shell-down` ← "shell down") |
| `mention` | a duelist id | the first other, non-hidden duelist the line names |
| `bg` | `dag` `void` `black` `through` | captions: from the direction ("cut to black", "ladder … behind"); duelists: `void` |
| `still` | a still slot name | `<scene>-rig` on the quiet opening beats, `<scene>-notebook` on a title beat, `daglabs-interior` on a "Daglabs interior" direction |
| `dag` | 1–16, the chain's width | "one block wide"/"narrow" → 1; "widens to 10, 16" → 16 |
| `block` | `wrong` `crack` | "pulses, wrong" → wrong; "cracks" → crack |
| `flicker` | true/false | "silhouettes flicker" |
| `title` | a word | "the word DAGNIGHT" → `DAGNIGHT` |
| `sound` | `advance` `reveal` `crack` `hit` `none` | from the above |
| `cast` | `ladder` | "portraits" in a caption's direction → the nine ladder duelists in a row (the stage clears for them) |
| `figure` | a duelist id | "<Name>'s silhouette" in a caption's direction → that duelist stood alone, blacked out (the stage clears for them) |

**The caption scenes' stage directions** are read for a handful of plain-English
cues and nothing else (`stageCaptions` in `js/scene-cues.js`): "one block wide" /
"narrow", "widens to 10, 16", "pulses, wrong", "cracks" / "breaks open",
"silhouette lifts out" (or rises, climbs), "silhouettes flicker", "cut to black",
"fades in behind" / "ladder", "push", "the word DAGNIGHT", "the First", and the
four added for the v3.2 opening — **"stage clears"** (the creature leaves),
**"portraits"** (`cast`), **"<Name>'s silhouette"** (`figure`) and **"Daglabs
interior"** (that still). A direction that matches nothing plays with less
staging, never the wrong staging.

Scene types handled: `opening`, `complete` (captions) and `intro`, `rematch`, `win`,
`loss` (speech). A rematch or loss pool is staged the same way — `playSceneFor(kind,
id, { lines })` lets the caller choose the lines and still get the staging.

---

## 5. Asset slots — drop in by filename

Put the PNG in the folder, run `npm run assets`, bump `VERSION` in `sw.js` (the
manifest is shell). Absent, everything falls back as listed. Names are lowercase.

| slot | file | delivered | falls back to |
| --- | --- | --- | --- |
| creature cutout | `assets/Daglings_NoBackground/<species>_blue.png` (and `_red`) | trimmed, 400/800 tall | the species' card |
| creature pose | `assets/scene-src/poses/<species>_<pose>.png` | trimmed, 400/800 tall | the plain cutout |
| expression | `assets/scene-src/expressions/<duelist-id>_<expression>.png` | 720w, same frame as the portrait | the brightness/tilt fake (none for `ready`) |
| still | `assets/scene-src/stills/<name>.png` | 1600w WebP | the chain / black / the void |
| void | `assets/masterbackgroundimage/*_<blue\|red>.png` | 1080w | the CSS gradient |

Named still slots wired today: **`opening-rig`**, **`opening-notebook`**,
**`daglabs-interior`** (the ladder's backdrop, and the opening's "Daglabs interior" beat). Duelist ids: `pell`, `marrow-vey`,
`odile-rask`, `brother-tam`, `halloran`, `ilse-varga`, `colt-twins`,
`seraphine-okoro`, `kestrel-duane`, `wren-achterberg`.

The expression and pose slots were verified end to end by dropping test files in:
the manifest picked them up, the portrait switched to the file (`has-variant`, fake
off), and the opening's "shell down" beat swapped to the pose and back.

---

## 6. New art — ranked by impact

Only what the player above would actually use. Portraits and poses are **1086×1448
(3:4)** on a transparent background — the same frame as the existing portraits, so
a variant registers on the neutral one; a baked checkerboard is fine, the pipeline
cuts it. Stills are **2400×1350 (16:9)** with everything important in the **middle
third**, because a phone crops a landscape still to a tall slice.

For portraits, paste the **PORTRAIT STYLE HEADER** from `docs/private/story/DAGLINGS_CAMPAIGN_CAST.md`
first, then the block below — and attach the duelist's existing portrait from
`assets/NpcDuelests/` as the reference image. For creature poses, paste the
**STYLE HEADER** from `docs/private/story/DAGLINGS_ART_PROMPT.md` first. The still header is given
here in the same format.

### 1. `opening-rig.png` — still, 2400×1350 → `assets/scene-src/stills/`
**Used:** behind the opening's first beat ("November, 2021…"), under the chain. **Why
first:** it is the first frame of Story Mode for every player, and today it is black
with a dotted line across it. One image turns "a diagram" into "a place, at night,
where this happened".

**STILL STYLE HEADER (paste verbatim before every still block)**
> Create a background illustration in the following locked style. Flat 2D illustration in a hybrid of 1990s Japanese monster-taming anime and dark video-game monster card art: thick confident ink outlines with sharp angular linework, hard cel shadow shapes, vibrant colors with dark edge. Large simple color shapes, minimal interior detail, designed to read clearly behind text on a phone screen. Strictly 2D, no 3D rendering, no realistic lighting, flat color fills only. Wide 16:9 landscape, the important content kept in the middle third so it survives a tall crop. Mostly dark, low contrast, no characters, no text, no lettering, no numbers, no logos. Official 2D trading card game scene background. The scene to illustrate:

> A lone mining rig at night in a cramped server shed, one tall dark cabinet in the centre with a single column of small teal status lights, a folding chair and a desk lamp switched off, a window behind showing a black sky, cables coiled on the floor. Palette: near-black blue, deep slate, one teal glow from the status lights. Focal detail in the column of lights.

### 2. `<duelist-id>_rattled.png` ×10 — expression, 1086×1448 → `assets/scene-src/expressions/`
**Used:** the first line of every **win** scene (they have just lost), with the shake.
**Why:** win scenes are the most-read lines in the campaign — the lore payoff — and
they open on a face that has not noticed it lost. The fake is a 2° tilt.
> [PORTRAIT STYLE HEADER] Use the attached portrait of this character as the reference: identical outfit, framing, scale and pose from the chest down, same position in the frame, transparent background. Change only the face, head and shoulders to: caught off guard, having just lost a duel they expected to win — eyebrows up, mouth tight, head pulled back slightly, shoulders tense. Focal detail in the face.

(One per duelist; the character block needs no change — the reference carries it. For
Halloran, append the red variant line from the cast doc.)

### 3. `<duelist-id>_pleased.png` ×10 — expression, 1086×1448
**Used:** every **loss** scene (they just beat you) and any "Ha!" line. **Why:** the
loss is the scene most players see most often, and the rewrite is adding loss scenes
and rematch pools — so this face is on screen a lot.
> [PORTRAIT STYLE HEADER] Use the attached portrait of this character as the reference: identical outfit, framing, scale and pose from the chest down, same position in the frame, transparent background. Change only the face, head and shoulders to: quietly pleased with themselves after winning a duel — a small, knowing smile in character, chin slightly raised, shoulders relaxed. Focal detail in the face.

### 4. `carapip_shell-down.png` — pose, 1086×1448 → `assets/scene-src/poses/`
**Used:** the opening's "It set its shell down. And waited." (matched by the words
"shell down", so it also appears in any later line that says so). **Why:** the card
art Carapip is glaring up mid-scuttle — the opposite of waiting. This is the beat the
whole game's premise rests on, and it is the only one where the card art says the
wrong thing.
> [CREATURE STYLE HEADER] A scrappy small digital monster called Carapip, a horseshoe crab / trilobite hybrid, settled flat and low with its domed three-segment shell lowered right down to the ground so the rim touches it, legs tucked away out of sight, the pointed tail spike laid flat behind, two large round eyes just visible peering out from under the shell rim, calm and watchful. Deep teal-blue shell, pale cream underside barely showing, a soft cyan glow along the shell edge. Transparent background, no blocks, no floor. Focal detail in the eyes under the rim.

### 5. `opening-notebook.png` — still, 2400×1350
**Used:** behind the title beat — "We had to call it something." with DAGNIGHT
resolving over it. **Why:** the naming is the one moment the opening is about people
rather than the chain; a notebook is where a name gets written first.
> [STILL STYLE HEADER] An open paper notebook lying on a dark desk under a single low lamp, two short lines of handwriting near the top of the right-hand page drawn as illegible dark scrawl, the rest of the page blank, a pen resting across the gutter, faint teal light from off-frame falling across the paper. Palette: warm off-white paper, near-black desk, one teal edge light. Focal detail in the two lines of scrawl.

### 6. `<duelist-id>_ready.png` ×10 — the hands-on-cards pose, 1086×1448
**Used:** the last line of every **intro** — the challenge, right before the player
answers. **Why:** it is the only pose that says "deal"; without it the challenge
line looks like any other. No fake exists for it, so until it lands the face simply
stays neutral.
> [PORTRAIT STYLE HEADER] Use the attached portrait of this character as the reference: identical outfit, framing and scale, same position in the frame, transparent background. Change the pose to: holding a fanned hand of five face-down trading cards up in front of the chest with both hands, ready to play, eyes on the viewer, expression set and focused in character. Focal detail in the face and the cards.

### 7. `daglabs-interior.png` — still, 2400×1350
**Used:** the ladder's backdrop, under a heavy scrim. **Why:** the ladder is where
Story Mode *lives*, and it is a list on a plain page; a room makes the ten duelists
people somewhere rather than tiles.
> [STILL STYLE HEADER] The inside of a cramped research lab at night called Daglabs: long metal benches, rows of glass specimen jars with faint cold teal shapes inside, a wall of small monitors showing columns of blocks, a pinned-up map, overhead strip lights mostly off. Palette: near-black blue, steel grey, teal glow from the jars and screens. Focal detail in the row of jars.

### 8. `forgekin_hammer.png` — pose, 1086×1448 → `assets/scene-src/poses/`
**Used:** any line with Forgekin on stage that says "hammer" — it is the Colts' and
Wren's signature. **Why:** the card Forgekin stands holding the hammer at rest; the
lines about it are about the hammer *coming down*.
> [CREATURE STYLE HEADER] A heavy imposing digital monster called Forgekin, a hulking basalt-and-magma smith, caught mid-swing with a huge forge hammer raised overhead in both fists at the top of its arc, body twisted into the blow, cracks of molten orange glowing brighter across the shoulders, a few embers flying off the hammer head. Near-black stone body, molten orange cracks, rust-brown leather apron. Transparent background, no blocks, no floor. Focal detail in the hammer head and the face.

### 9. `<duelist-id>_defeated.png` — only for win scenes that open on a pause
**Used:** a win scene whose first line opens on "…" (today: Marrow Vey, Halloran,
Kestrel Duane). **Why last:** the fake (dimmed, lowered, slightly smaller) already
reads as "the fight went out of them"; a real one is better, not transformative.
> [PORTRAIT STYLE HEADER] Use the attached portrait of this character as the reference: identical outfit, framing, scale and pose from the chest down, same position in the frame, transparent background. Change only the face, head and shoulders to: beaten and conceding, eyes lowered and to one side, shoulders dropped, a long exhale. Focal detail in the face.

**Deliberately not asked for:** per-twin portraits (the shared portrait's `voice` cue already reads, and
two new figures is a lot of art for one rung), a deck-dealing animation (nothing in
the dialogue deals on screen), and new card backs in scenes (a back is a battle-board
object with its own rule).

---

## 7. After

Contact sheets were re-read at both widths after the build. What still wants an eye
on the preview:

- **The twins' side swap** is gone: since v3.3 their shared portrait stays on the
  left and the `voice` cue lights the speaking half (§3).
- **Pell's and Brother Tam's creatures** stand close to the portrait's feet at 1440;
  the creature is placed from the portrait's width, so a different portrait framing
  would want the 0.84 factor in `css/story.css` revisited.
- **The chain widening** is gradual — new columns arrive at the new width, the old
  ones scroll off. Read it live, not from a still.
- **Sound** is synth until `assets/sfx/scene-*.{mp3,wav}` and `block-crack` exist.
