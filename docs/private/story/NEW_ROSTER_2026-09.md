# The 2026-09 roster intake — 87 new species

Generated at intake from `data/daglings.json`, the cut report and the asset run, 2026-09-28. **Every entry is PROVISIONAL**: placeholder name from the filename, band by stage, type guessed from the animal's name, flavor “Catalogue entry pending.”, no classes. Fill each in and promote it at `/dev/intake.html` (dev server only). Once promoted, the roster and the lore doc are the truth, and this list is history.

**2026-09-28, later:** names, types, classes, flavor and lore applied from `docs/private/story/NEW_ROSTER_NAMES.md` (final for this pass) through the intake's save path. All 87 are **still provisional**; each line's heading shows what was applied. The lore is on the lore page, one catalogue entry per species in collection order, tagged provisional (`DAGLINGS_LORE_PAGE.md`, `` `id: NNN · provisional` ``).

Species carry no stats (CLAUDE.md, “Species vs. individuals”): a card's level, ATK and DEF are rolled per card inside the band, as for Season 1. So “stats from the band” is the band alone: **MK1 1–4, MK2 5–9, MK3 10–16**.

## Paths

For `<id>`:

| | path |
|---|---|
| cutout (source of truth) | `assets/Daglings_NoBackground/<id>_blue.png`, `<id>_red.png` |
| full-art blue | `assets/daglings/<id>_blue.png` |
| full-art red | `assets/daglings/<id>_red.png` (from the `_red` cutout; none is auto-red) |
| windowed | `assets/daglings/square/<id>_blue.png` |
| silhouette | `assets/daglings/silhouettes/<id>.png` (black ink, the cutout's alpha, trimmed; sheet at `/dev/silhouettes.html`) |
| scene cutout | `assets/scene/creatures/<id>_*.webp` via `data/scene.json` |
| share image | `assets/og/<id>.png` |

Every file above exists for all 87 (checked when this doc was written).

## Types and classes

Applied from `NEW_ROSTER_NAMES.md` (the full art pass) through the intake's save path. Types as that doc checks them against the art — among them **angel → Coolant, sabertooth → Surge, gnome → Root, dragonfly → Heat, seaslug → Heat, triceratops → Root, kelpip → Root**; giraffe and therizino are Root.

Classes: toughtile is **Construct**, balrog and angel are **Mythic** (your call, 2026-09-28, over the doc's Golem/Demon fallbacks); mushroom is **Beast**; shrub and thistling's **"Plant"**, which is not one of the twelve, is **Flora**.

Every name is unique across the whole roster (122 species, checked case-insensitively).

## The list

Numbers are collection numbers (position in `data/daglings.json`). “Cut” says which of the two cutout files arrived without transparency and had its backdrop cut out (`scripts/intake-cut.mjs`); ⚠ marks the ones on the re-export list below.

### angel — Oculet (`angelmk1`) → Ophanix (`angelmk2`) → Seraphyre (`angelmk3`)

Type: **Coolant** · class: **Mythic**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 036 | `angelmk1` | MK1 | 1–4 | real alpha / black | — |
| 037 | `angelmk2` | MK2 | 5–9 | real alpha / real alpha | — |
| 038 | `angelmk3` | MK3 | 10–16 | real alpha / black | — |

### balrog — Emberog (`balrogmk1`) → Pyrorog (`balrogmk2`) → Balrogue (`balrogmk3`)

Type: **Heat** · class: **Mythic**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 039 | `balrogmk1` | MK1 | 1–4 | real alpha / black | window: right |
| 040 | `balrogmk2` | MK2 | 5–9 | real alpha / black | — |
| 041 | `balrogmk3` | MK3 | 10–16 | real alpha / black | — |

### bamboon — Kendling (`bamboonmk1`) → Bamboon (`bamboonmk2`) → Bamboshi (`bamboonmk3`)

Type: **Root** · class: **Beast**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 042 | `bamboonmk1` | MK1 | 1–4 | real alpha / checker | — |
| 043 | `bamboonmk2` | MK2 | 5–9 | real alpha / checker | — |
| 044 | `bamboonmk3` | MK3 | 10–16 | real alpha / checker | — |

### codebra — Bytecoil (`codebramk1`) → Codebra (`codebramk2`) → Cryptobra (`codebramk3`)

Type: **Surge** · class: **Beast**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 045 | `codebramk1` | MK1 | 1–4 | real alpha / checker | window: right |
| 046 | `codebramk2` | MK2 | 5–9 | real alpha / checker | — |
| 047 | `codebramk3` | MK3 | 10–16 | real alpha / checker | — |

### diamondback — Rattlebit (`diamondbackmk1`) → Gatlesnake (`diamondbackmk2`) → Diamondback (`diamondbackmk3`)

Type: **Ground** · class: **Beast**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 048 | `diamondbackmk1` | MK1 | 1–4 | real alpha / checker | — |
| 049 | `diamondbackmk2` | MK2 | 5–9 | real alpha / checker | — |
| 050 | `diamondbackmk3` | MK3 | 10–16 | real alpha / checker | — |

### dragonfly — Searwing (`dragonflymk1`) → Dragonflare (`dragonflymk2`) → Dragonpyre (`dragonflymk3`)

Type: **Heat** · class: **Insect**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 051 | `dragonflymk1` | MK1 | 1–4 | real alpha / checker | red: top |
| 052 | `dragonflymk2` | MK2 | 5–9 | real alpha / checker | full: top; red: top |
| 053 | `dragonflymk3` | MK3 | 10–16 | real alpha / checker | window: right; red: bottom |

### giraffe — Saplaffe (`giraffemk1`) → Boughraffe (`giraffemk2`) → Canopraffe (`giraffemk3`)

Type: **Root** · class: **Beast**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 054 | `giraffemk1` | MK1 | 1–4 | real alpha / real alpha | — |
| 055 | `giraffemk2` | MK2 | 5–9 | real alpha / checker | — |
| 056 | `giraffemk3` | MK3 | 10–16 | checker / checker | — |

### gnome — Gnomoss (`gnomemk1`) → Gnarlome (`gnomemk2`) → Gnomarch (`gnomemk3`)

Type: **Root** · class: **Flora**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 057 | `gnomemk1` | MK1 | 1–4 | real alpha / checker | window: right |
| 058 | `gnomemk2` | MK2 | 5–9 | real alpha / checker | — |
| 059 | `gnomemk3` | MK3 | 10–16 | real alpha / checker | red: top |

### heatsheep — Lambent (`heatsheepmk1`) → Smoulderam (`heatsheepmk2`) → Magmutton (`heatsheepmk3`)

Type: **Heat** · class: **Beast**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 060 | `heatsheepmk1` | MK1 | 1–4 | real alpha / checker | red: bottom |
| 061 | `heatsheepmk2` | MK2 | 5–9 | real alpha / black | full: bottom; red: top, bottom |
| 062 | `heatsheepmk3` | MK3 | 10–16 | real alpha / black | red: top |

### kelpip — Kelpip (`kelpipmk1`) → Kelpanchor (`kelpipmk2`) → Kelpnought (`kelpipmk3`)

Type: **Root** · class: **Aquatic**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 063 | `kelpipmk1` | MK1 | 1–4 | real alpha / black | window: right; red: top |
| 064 | `kelpipmk2` | MK2 | 5–9 | real alpha / black | red: top |
| 065 | `kelpipmk3` | MK3 | 10–16 | checker / checker | full: top, bottom; window: right; red: top |

### magmoth — Cindermoth (`magmothmk1`) → Magmoth (`magmothmk2`) → Calderwing (`magmothmk3`)

Type: **Heat** · class: **Insect**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 066 | `magmothmk1` | MK1 | 1–4 | real alpha / checker | — |
| 067 | `magmothmk2` | MK2 | 5–9 | checker ⚠ / checker | — |
| 068 | `magmothmk3` | MK3 | 10–16 | real alpha / checker | — |

### meerseek — Meerseek (`meerseekmk1`) → Meerscan (`meerseekmk2`) → Meersentry (`meerseekmk3`)

Type: **Ground** · class: **Beast**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 069 | `meerseekmk1` | MK1 | 1–4 | real alpha / black | — |
| 070 | `meerseekmk2` | MK2 | 5–9 | checker / checker | full: bottom; window: left; red: top, bottom |
| 071 | `meerseekmk3` | MK3 | 10–16 | real alpha / black | window: left |

### mushroom — Sporelet (`mushroommk1`) → Fungrizzly (`mushroommk2`) → Myceliarch (`mushroommk3`)

Type: **Root** · class: **Beast**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 072 | `mushroommk1` | MK1 | 1–4 | real alpha / checker | red: top |
| 073 | `mushroommk2` | MK2 | 5–9 | checker / checker | — |
| 074 | `mushroommk3` | MK3 | 10–16 | checker / checker | full: top, bottom; red: top, bottom |

### opossum — Possbit (`opossummk1`) → Mossum (`opossummk2`) → Rotossum (`opossummk3`)

Type: **Root** · class: **Beast**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 075 | `opossummk1` | MK1 | 1–4 | real alpha / black | red: top |
| 076 | `opossummk2` | MK2 | 5–9 | real alpha / black | red: top |
| 077 | `opossummk3` | MK3 | 10–16 | checker / checker | — |

### platypulse — Platypip (`platypulsemk1`) → Platypulse (`platypulsemk2`) → Voltypus (`platypulsemk3`)

Type: **Surge** · class: **Beast**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 078 | `platypulsemk1` | MK1 | 1–4 | checker / checker ⚠ | — |
| 079 | `platypulsemk2` | MK2 | 5–9 | checker ⚠ / checker | full: top; red: top |
| 080 | `platypulsemk3` | MK3 | 10–16 | checker ⚠ / checker ⚠ | — |

### roadrunner — Dashlet (`roadrunnermk1`) → Roadrunner (`roadrunnermk2`) → Terahertz (`roadrunnermk3`)

Type: **Surge** · class: **Beast**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 081 | `roadrunnermk1` | MK1 | 1–4 | real alpha / checker | — |
| 082 | `roadrunnermk2` | MK2 | 5–9 | checker / checker | — |
| 083 | `roadrunnermk3` | MK3 | 10–16 | real alpha / checker | — |

### sabertooth — Bitfang (`sabertoothmk1`) → Drilltusk (`sabertoothmk2`) → Sabertorque (`sabertoothmk3`)

Type: **Surge** · class: **Beast**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 084 | `sabertoothmk1` | MK1 | 1–4 | real alpha / checker | — |
| 085 | `sabertoothmk2` | MK2 | 5–9 | real alpha / checker | — |
| 086 | `sabertoothmk3` | MK3 | 10–16 | real alpha / checker | window: left, right |

### seaslug — Slugbit (`seaslugmk1`) → Nudibyte (`seaslugmk2`) → Magmabranch (`seaslugmk3`)

Type: **Heat** · class: **Aquatic**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 087 | `seaslugmk1` | MK1 | 1–4 | real alpha / checker | red: top, bottom |
| 088 | `seaslugmk2` | MK2 | 5–9 | real alpha / checker | — |
| 089 | `seaslugmk3` | MK3 | 10–16 | real alpha / black | red: top |

### shrub — Sprigling (`shrubmk1`) → Shearhedge (`shrubmk2`) → Thicketon (`shrubmk3`)

Type: **Root** · class: **Flora**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 090 | `shrubmk1` | MK1 | 1–4 | real alpha / checker | — |
| 091 | `shrubmk2` | MK2 | 5–9 | checker / checker | — |
| 092 | `shrubmk3` | MK3 | 10–16 | real alpha / checker | — |

### sprinkler — Drizzlet (`sprinklermk1`) → Sprinkler (`sprinklermk2`) → Deluger (`sprinklermk3`)

Type: **Coolant** · class: **Tech**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 093 | `sprinklermk1` | MK1 | 1–4 | real alpha / black | — |
| 094 | `sprinklermk2` | MK2 | 5–9 | checker / checker | window: left, right |
| 095 | `sprinklermk3` | MK3 | 10–16 | real alpha / checker | window: left, right |

### sturgeon — Roelet (`sturgeonmk1`) → Sturgill (`sturgeonmk2`) → Sturgeonaut (`sturgeonmk3`)

Type: **Coolant** · class: **Aquatic**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 096 | `sturgeonmk1` | MK1 | 1–4 | real alpha / black | — |
| 097 | `sturgeonmk2` | MK2 | 5–9 | real alpha / black | red: top |
| 098 | `sturgeonmk3` | MK3 | 10–16 | checker / checker | — |

### surgeram — Rambit (`surgerammk1`) → Surgeram (`surgerammk2`) → Ramperage (`surgerammk3`)

Type: **Surge** · class: **Beast**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 099 | `surgerammk1` | MK1 | 1–4 | real alpha / checker | — |
| 100 | `surgerammk2` | MK2 | 5–9 | real alpha / checker | — |
| 101 | `surgerammk3` | MK3 | 10–16 | real alpha / checker ⚠ | — |

### tesla — Coilet (`teslamk1`) → Teslet (`teslamk2`) → Teslarc (`teslamk3`)

Type: **Surge** · class: **Tech**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 102 | `teslamk1` | MK1 | 1–4 | checker / checker ⚠ | full: top; window: right; red: top |
| 103 | `teslamk2` | MK2 | 5–9 | real alpha / checker | — |
| 104 | `teslamk3` | MK3 | 10–16 | real alpha / checker | red: top |

### therizino — Scythling (`therizinomk1`) → Reapraptor (`therizinomk2`) → Therizinaur (`therizinomk3`)

Type: **Root** · class: **Dinosaur**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 105 | `therizinomk1` | MK1 | 1–4 | real alpha / checker | — |
| 106 | `therizinomk2` | MK2 | 5–9 | real alpha / black | red: top |
| 107 | `therizinomk3` | MK3 | 10–16 | real alpha / black | window: right; red: top |

### thistling — Thistling (`thistlingmk1`) → Bristleburr (`thistlingmk2`) → Thornhulk (`thistlingmk3`)

Type: **Root** · class: **Flora**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 108 | `thistlingmk1` | MK1 | 1–4 | real alpha / black | red: bottom |
| 109 | `thistlingmk2` | MK2 | 5–9 | real alpha / black | red: top |
| 110 | `thistlingmk3` | MK3 | 10–16 | real alpha / black | window: right; red: top |

### toughtile — Cobblet (`toughtilemk1`) → Toughtile (`toughtilemk2`) → Slabbard (`toughtilemk3`)

Type: **Ground** · class: **Construct**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 111 | `toughtilemk1` | MK1 | 1–4 | real alpha / black | — |
| 112 | `toughtilemk2` | MK2 | 5–9 | real alpha / black | — |
| 113 | `toughtilemk3` | MK3 | 10–16 | real alpha / black | full: bottom; red: top |

### tremboar — Tremblet (`tremboarmk1`) → Tremboar (`tremboarmk2`) → Seismoar (`tremboarmk3`)

Type: **Ground** · class: **Beast**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 114 | `tremboarmk1` | MK1 | 1–4 | real alpha / black | — |
| 115 | `tremboarmk2` | MK2 | 5–9 | real alpha / black | red: top, bottom |
| 116 | `tremboarmk3` | MK3 | 10–16 | black / black | — |

### triceratops — Hornlet (`triceratopsmk1`) → Tricerafern (`triceratopsmk2`) → Triceratank (`triceratopsmk3`)

Type: **Root** · class: **Dinosaur**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 117 | `triceratopsmk1` | MK1 | 1–4 | real alpha / black | — |
| 118 | `triceratopsmk2` | MK2 | 5–9 | real alpha / black | full: bottom |
| 119 | `triceratopsmk3` | MK3 | 10–16 | real alpha / black | — |

### volcamel — Camelt (`volcamelmk1`) → Volcamel (`volcamelmk2`) → Calderamel (`volcamelmk3`)

Type: **Heat** · class: **Beast**

| # | id | stage | band | cut (blue / red) | placement notes |
|---|---|---|---|---|---|
| 120 | `volcamelmk1` | MK1 | 1–4 | real alpha / black | — |
| 121 | `volcamelmk2` | MK2 | 5–9 | checker / checker | — |
| 122 | `volcamelmk3` | MK3 | 10–16 | checker / checker | — |

## Send back with true transparency

These renders had their backdrop painted UNDER something semi-transparent (a glow, an aura, a splash), so the checker is baked into the art itself and no cut can take it out. Review crops (original | cut on magenta | cut on the card void | 2× zoom) are in `docs/private/ops/intake-2026-09/cut-review/`.

| file | why |
|---|---|
| `teslamk1_red.png` | checker trapped inside the lightning web — pale patches between the legs |
| `magmothmk2_blue.png` | claw and flame glints were painted over the checker; its grey steps show along every edge |
| `platypulsemk1_red.png` | the electric aura is semi-transparent over the checker, so the aura carries the checker pattern |
| `platypulsemk2_blue.png` | the same: the aura carries the checker |
| `platypulsemk3_blue.png` | the same: the aura carries the checker |
| `platypulsemk3_red.png` | the same: the aura carries the checker |
| `surgerammk3_red.png` | the water splash is translucent over the checker and keeps its grey squares |

## Cut, and worth a look

The black-backed reds had enclosed pockets of pure black (0–2) cut as backdrop — gaps between legs, under wings. Pure black is the backdrop's own value and the creatures' shading starts above it, so these are very likely right, but a painted pure-black shadow would have been cut too: `angelmk3_red.png`, `balrogmk1_red.png`, `balrogmk2_red.png`, `balrogmk3_red.png`, `heatsheepmk3_red.png`, `kelpipmk1_red.png`, `kelpipmk2_red.png`, `meerseekmk1_red.png`, `meerseekmk3_red.png`, `opossummk1_red.png`, `opossummk2_red.png`, `seaslugmk3_red.png`, `sprinklermk1_red.png`, `sturgeonmk1_red.png`, `sturgeonmk2_red.png`, `therizinomk2_red.png`, `therizinomk3_red.png`, `thistlingmk1_red.png`, `thistlingmk2_red.png`, `thistlingmk3_red.png`, `toughtilemk1_red.png`, `toughtilemk2_red.png`, `toughtilemk3_red.png`, `tremboarmk1_red.png`, `tremboarmk2_red.png`, `triceratopsmk1_red.png`, `volcamelmk1_red.png`. The grey-edge files not on the re-export list (kelpipmk3_blue, magmothmk1_red, meerseekmk2_red) looked clean at review size.

## The “red variants” are not all red

Many are alternate palettes rather than red recolours (toughtile's is green clover, sprinkler's green, sturgeon's and tremboar's black and gold, seaslug's gold, surgeram's white, volcamel's MK1–2 blue ice, codebra's white). They are used as delivered — the red finish stands them on the red void — so if a red card is meant to read as red, those are the ones to redo.

## Placement

- **Windowed** (the check on `/dev/composites-sheet.html?view=window`): **PASS for all 121 composited species** — every body touches the window's top and bottom, nothing under the text box, sides even.
- **Cut sides**: the compositor reported 51 places where a figure runs off its render's own edge and shows as a straight line inside the frame (the per-species column above). A nudge cannot fix a line the render drew; `"art_feather": true` hides it (as Season 1 does for its cut renders), and a regeneration with air around the figure removes it.
- **By eye**: `therizinomk1` stands small in its full-art frame — an `art_scale` of about 1.25 at `/dev/composites.html`. Nothing else stood out.
