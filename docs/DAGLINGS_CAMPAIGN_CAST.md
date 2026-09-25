# DAGLINGS — Campaign Cast (v2)

Ten ladder duelists in order, plus three reserves for later seasons. Each entry: who they are, what they hold (the lore piece they reveal when beaten), deck, AI tier, their voice, what a win unlocks on the lore page, and a portrait prompt. The spoken lines themselves live in `DAGLINGS_CAMPAIGN_DIALOGUE.md`; the quotes below are summaries.

Rule for every reveal: an observation, never an answer. The lore doc's mystery stays permanent.

**Why this order.** The energy runs bright, gruff, fast, precise, exhausted, calm, playful, theatrical, quiet, weathered: a mid-ladder low point, a lift at 7–8, then a descent into hush. The cartographer is at 4 so she maps what is known before the monk, at 6, argues for leaving the unknown alone — rungs 4–6 are the anomaly band and it peaks on dissent. Rungs 1–9 each point, somewhere, at the old miner at 10: Pell's jar goes quiet for him, Marrow owes him a pick, Varga's map carries his initials, Halloran used to think he was soft, Tam blames him, the twins have never met him, Okoro says to ask who quit, and Duane keeps a tape of him.

**Four miners, four relationships to the work** — so they never blur: Marrow's is **pride** (short, flat sentences; says the least), Halloran's is **cost** (tired, trailing, dry), Seraphine's is **spectacle** (exclamations, stage words), Wren's is **memory** (very short lines, long silences, never explains).

---

## PORTRAIT STYLE HEADER (paste verbatim before every character block)

> Create a character portrait in the following locked style. Flat 2D illustration in a hybrid of 90s Digimon anime style and classic Yu-Gi-Oh trading card art: bold confident outlines with sharp angular ink linework, flat cel shading with hard dramatic shadow shapes, vibrant colors with a dark edge. Bust portrait, head and shoulders, three-quarter view, facing slightly left, eyes on the viewer. Large simple color shapes, minimal interior detail, shadow shapes kept large and simple, designed to read clearly at small size on a phone screen. Detail concentrated in the face; clothing and gear stay as big clean shapes. Strictly 2D, no 3D rendering, no realistic lighting, flat color fills only. Square 1:1 aspect ratio, subject filling the frame. Dark void background with a few glowing blue blocks, background kept simple and uncluttered. Official 2D trading card game character portrait. The character to illustrate:

Fix-it phrases (same as the creature prompt): too detailed → "even simpler, chunky shapes, thick outlines"; background busy → "nearly empty background, two or three faint blocks only"; loses grit → "slightly rough hand-inked outline texture".

For duelists tied to red blocks, append: > Red variant background: dark red void with glowing red blocks; a thin red glitch edge on the figure's silhouette.

---

## THE LADDER

### 1. Pell — the Jar Keeper
`id: pell` · tier: Easy · deck: Coolant swarm (Pinchill ×8, Barrelice, Carapip, Brontle)

**Who.** Intake floor at Daglabs. Keeps the jar of Pinchills and has named every one. Cheerful, distracted, forgets which pocket the Kiwatt is in.
**Holds.** The jar is cold, and the sound it makes is a great many small arguments. Pell has noticed the arguments stop, all at once, a few seconds before a wide run hits the rigs. Before the Kiwatts crackle.
**Voice.** Bright, run-on, self-interrupting ("Okay, okay."). Notices the creatures as individuals and names them. Never unkind, even winning. Loss hint: the face-down ones bite; Surge ("anything that crackles") beats his Coolant.
**Before:** "Don't mind the noise. They're always like this. Well. Almost always."
**During:** on playing Pinchill: "Careful, that one's Dennis." · on losing a card: "He'll be back. They always come back."
**After (win):** "You want to know something odd? Right before the chain runs wide, they all go quiet. Every one. Like they heard it first." **Unlocks:** catalogue 012, 013, 023.
**Portrait prompt:** > A scrappy young lab tech called Pell, round face, freckles, wide delighted eyes, a knit cap pushed back, an oversized intake-floor apron with too many pockets, holding a glass jar close to the chest with small cold shapes stirring inside it. Palette: warm brown apron, pale cream skin, cyan glow from the jar lighting the face from below. Focal detail in the face and the jar.

### 2. Marrow Vey — the Width-Two Miner
`id: marrow-vey` · tier: Easy · deck: Ground low curve (Rublet, Huskrit, Thumper, Bedrock-type walls)

**Who.** Runs a small rig on the narrow stretches and likes it that way. Thinks the deep catches are a mistake, that anything from width ten up should be put back. Gruff, not unkind.
**Holds.** He was on the rigs the night the First was freed, two stations down. He heard the miner go quiet. Nobody who was there talks about it, and he won't either, until you beat him.
**Voice.** Pride in small work. Short, flat sentences; grunts ("Hnh."); says the least of anyone on the ladder. Distrusts anything wide or red. Owes the old miner a pick. Loss hint: Guard walls cannot be double-teamed, and Root cracks Ground.
**Before:** "Small blocks, small catches. You know where you stand. You people keep reaching deeper and one day something's going to reach back."
**During:** on playing a wall: "Sit tight." · on being attacked directly: "Hnh. You'd have lost that at width ten."
**After (win):** "I was there. Two stations down. Didn't see it come free. Heard the fella stop typing, is all. Just stopped. Then he wrote one line and sat there till morning." **Unlocks:** field-notes (block 1), catalogue 033, 014, 011.
**Portrait prompt:** > A heavy, weathered miner called Marrow Vey, broad jaw, close-cropped grey hair, a deep scar across one eyebrow, thick insulated rig jacket with the collar up, a pair of dark goggles pushed up on the forehead, arms crossed. Palette: slate-grey jacket, ruddy skin, a single cyan reflection in the goggles. Focal detail in the face.

### 3. Odile Rask — the Rig Operator
`id: odile-rask` · tier: Medium · deck: Surge tempo (Kiwatt ×3, Wattson line, Coaxolotl, Staticling)

**Who.** Keeps a Kiwatt on the rig for the warning. Fast talker, faster player, treats every duel like a throughput test.
**Holds.** The Kiwatt's warning is reliable, and she's timed it. It crackles a fixed interval before the width climbs, every time, to the second. The chain doesn't know it's about to run wide. The Kiwatt does.
**Voice.** Clipped and hurried; numbers and timings; impatient but never mean. Everything is throughput. Loss hint: Ground grounds her Surge — walls ruin her day.
**Before:** "Ten a second. You know what that does to a person? Makes them fast. Let's go."
**During:** on playing Kiwatt: "Hear that? Something's coming." · on Rush: "No waiting."
**After (win):** "Four point two seconds. That's the lead. Every time, four point two, before the width even starts to move. Tell me how a bird knows that." **Unlocks:** catalogue 019, 021, 029, 028.
**Portrait prompt:** > A wiry, sharp-featured rig operator called Odile Rask, dark hair shaved on one side and swept over, a headset around her neck, a fitted mesh jacket with lit seams, a small furious flightless bird perched on her shoulder with static crackling in its down. Palette: black jacket, yellow-white static accents, cool skin tone. Focal detail in the face and the bird.

### 4. Dr. Ilse Varga — the Tunnel Cartographer
`id: ilse-varga` · tier: Medium · deck: Ground control (Rublet line to Dredgmaw, Gravern, Guard walls, Bedrock types)

**Who.** Daglabs research. Has mapped every Dredgmaw tunnel and keeps the map in a drawer. Precise, patient, plays the long game and wins on walls.
**Holds.** The tunnels all point the same way. That's public. What isn't: they're converging. The angle between them narrows season over season. Whatever they point at, it's not far.
**Voice.** Precise, complete sentences, dry; records rather than reacts ("Noted." "Note the time."). The only one who admits a mistake in her own work, and only to herself. Her map carries a pencilled line initialled W.A. Loss hint: her face-down Rublets harden when revealed (Shift), so leave them.
**Before:** "You're going to attack my walls. Everyone does. Take your time."
**During:** on playing Dredgmaw: "Straight lines. Always straight." · on Guard: "Not that one."
**After (win):** "They all point the same way. You've read that. What I haven't published is the angle. They're converging. Two seasons ago, four degrees between the outermost pair. Last season, one and a half. Do the arithmetic. Then don't." **Unlocks:** catalogue 034, 035, open-questions (block 5).
**Portrait prompt:** > A precise, composed researcher called Dr. Ilse Varga, silver hair in a tight knot, thin wire spectacles, a fitted charcoal lab coat over a high collar, holding a rolled map under one arm, expression closed and patient. Palette: charcoal coat, silver hair, cyan light on the spectacle lenses. Focal detail in the face.

### 5. Halloran — the Width-Thirteen Miner
`id: halloran` · tier: Hard · deck: Heat aggro with a red signature (Megabyte line, Scalder line, RED Terrorbyte)

**Who.** Works red blocks on purpose. The one who freed the Rejected, on the fourth try. Tired, dry, doesn't like being asked about it.
**Holds.** The ledger's three refusals weren't the strange part. Between the third and the fourth attempt, he stopped for an hour, and when he came back the tangle had loosened by itself. Nothing he did freed it. It let go.
**Voice.** Cost. Tired, trailing, dry; short admissions; never boasts about the red. Used to think the old miner was soft. Loss hint: Burn goes round walls — bring Coolant and keep your life up.
**Before:** "Reds. Everyone wants one, nobody wants to work one. Fine. Watch."
**During:** on playing the red Terrorbyte: "Ledger didn't want this one either." · on it dying: "It'll turn up. Things like that turn up."
**After (win):** "Fourth try's the one everyone knows about. Nobody asks about the gap. I walked away for an hour. Came back, and the block had loosened on its own. I didn't free it. It decided." **Unlocks:** named-rejected, field-notes (block 4), catalogue 007, 008, 009. *Red background variant.*
**Portrait prompt:** > A gaunt, exhausted miner called Halloran, hollow cheeks, three days of stubble, deep-set eyes with a red reflection in them, a scorched heavy coat with the sleeves rolled, one forearm wrapped in bandage, a lit cigarette he isn't smoking. Palette: charcoal coat, ash-pale skin, red glow accents. Focal detail in the face. Red variant background.

### 6. Brother Tam — the Leave-It Faction
`id: brother-tam` · tier: Hard · deck: Root drain (Sapsik, Huskrit, Bramblet, Wispire-type; Blocks primitives)

**Who.** Belongs to a group that thinks the aperture should be closed. Calm, courteous, and entirely serious. Plays to starve you of blocks.
**Holds.** His group has counted. The number of Daglings freed per wide run has been going up, season over season, faster than the chain's width explains. Something over there is getting closer to the surface.
**Voice.** Calm, courteous, measured; speaks in lessons without lecturing; apologises for the damage he does. Blames the man who freed the First, and prays for him. Loss hint: whatever you bank, his Sapsiks drain — spend it while it is yours.
**Before:** "I don't hate them. I think we should stop. Those aren't the same thing."
**During:** on Drain: "Slower, now." · on your life running low: "You can't spend what you don't have. That's the whole lesson."
**After (win):** "We keep count. Per run, per width. The ratio's climbing. Same width, more of them, every season. Either the chain's reaching further, or they're coming to meet it. I'd prefer the first. I don't believe it." **Unlocks:** field-notes (block 2), catalogue 022, 015, 020.
**Portrait prompt:** > A calm middle-aged man called Brother Tam, shaved head, gentle heavy-lidded eyes, plain high-collared grey robe with a single embroidered green root pattern at the collar, hands folded. Palette: grey robe, green accent, warm brown skin. Focal detail in the face.

### 7. The Twins — Ash and Ember Colt
`id: colt-twins` · tier: Hard · deck: Heat/Humanoid (Kindling line ×2, Forgeling, Weldpeck; double-team heavy)

**Who.** Two duelists who share a deck and finish each other's plays. Freed from the same knot, in a manner of speaking: they were born the day the chain first ran wide. Play double-teams constantly.
**Holds.** They keep two Kindlings freed from the same block. The Kindlings sleep in the same lantern and wake at the same instant, always, even in different rooms. Ash thinks it's sweet. Ember thinks it's a signal.
**Voice — two, one pool.** **Ash** is the grinning one: short, bright, delighted, thinks everything is sweet, blurts. **Ember** is the one who does not smile: flat, watchful, finishes Ash’s sentences and corrects them. Most barks are a duet, Ash first. They are the only duelists who have never met the old miner. Loss hint: Guard stops a double-team (Ash lets it slip).
**Before:** Ash: "We don't take turns." Ember: "We take yours."
**During:** on double-team: Ash: "Together—" Ember: "—now." · on losing a Kindling: Ember: "The other one just woke up. Did you feel that?"
**After (win):** Ember: "Same knot, same block. They wake together. Doesn't matter how far apart. We tested it across the building." Ash: "It's sweet." Ember: "It's a signal. Something's calling roll." **Unlocks:** field-notes (block 5), catalogue 025, 026, 017.
**Portrait prompt:** > Two near-identical young duelists called Ash and Ember Colt, side by side, sharp chins, short copper hair, one grinning and one not, matching high-collared jackets in mirrored colours (one warm orange with a dark trim, one dark with a warm orange trim), a small lantern held between them with a faint warm glow inside. Palette: orange and near-black, pale skin. Focal detail in the two faces.

### 8. Seraphine Okoro — the Crescendo Miner
`id: seraphine-okoro` · tier: Ultra · deck: Surge extremes (Wattson line to GOLD Overvolt, Prismek, Galvin; all-attack rolls)

**Who.** Was on the rigs the afternoon of the Crescendo, when the chain first ran past ten wide. Freed the Gauge. Confident, theatrical, plays glass cannons and knows exactly when to swing.
**Holds.** The Gauge leans toward incoming wide runs. What she hasn't said: it leans before they're incoming. She's checked against the logs. It turns toward blocks that haven't been mined yet.
**Voice.** Spectacle. Exclamations, stage words ("Curtain." "Encore?"), delights in being hit. Says the question is not who the best miner is but who quit. Loss hint: every card she owns is all attack and no defence — block, and hit back.
**Before:** "May the fifth. One second to ten. You weren't there. I was. Everything I own came up that afternoon."
**During:** on playing the gold Overvolt: "Every gauge past the line. That's how I like them." · on a direct hit: "That's the afternoon, right there."
**After (win):** "It leans. You've read that. Toward the wide runs. Here's what I checked twice and then stopped checking: it leans before the run. Before the blocks exist. It's not feeling the chain. It's feeling what the chain's about to do." **Unlocks:** named-gauge, catalogue 030, 031, 016. *Gold foil on her portrait frame.*
**Portrait prompt:** > A striking, confident duelist called Seraphine Okoro, dark skin, close-cropped hair dyed a pale gold, bold winged eyeliner, a long structured coat with gold piping and a high collar, one hand raised mid-gesture with a gold-and-red card between two fingers. Palette: near-black coat, gold accents, warm dark skin. Focal detail in the face and the card.

### 9. Kestrel Duane — the Archivist
`id: kestrel-duane` · tier: Ultra · deck: Coolant/Surge lockdown (Staticling ×3, Carapip line, Clatter, Barrelice; Freeze and Reveal)

**Who.** A woman who keeps the old mining logs (she/her). She found Staticling in recordings months before the First. Quiet, unsettling, plays face-down and lets you walk into it.
**Holds.** Staticling wasn't just in the logs before the First. It was in the genesis-era logs. November 2021. Before there was a chain wide enough to catch anything at all.
**Voice.** Quiet, few words, unsettling calm; lets silences do the work ("Mm." "Hm."). Keeps a tape of a man sitting all night. Loss hint: leave the face-down cards; they freeze what hits them.
**Before:** "You'll want to attack the ones you can't see. Everyone does. Go on."
**During:** on reveal: "There it is." · on Freeze: "Hold still."
**After (win):** "Months before the First, that's what the page says. I wrote that line. It's true and it's not the whole of it. I've got interference in the genesis logs. Day one. Width one. Nothing to catch anything. It was already here, waiting for us to build the window." **Unlocks:** named-first (partial), field-notes (block 7), catalogue 001, 002, 003, 024, open-questions (block 2).
**Portrait prompt:** > A pale, quiet woman archivist called Kestrel Duane, long straight black hair with a white streak, heavy dark circles under calm eyes, a high-necked black coat with cyan thread at the seams, one hand resting on a stack of old data cartridges, a faint flicker of static interference crossing one edge of the portrait. Palette: black coat, cyan accents, very pale skin. Focal detail in the face.

### 10. Wren Achterberg — the One Who Freed the First
`id: wren-achterberg` · tier: Ultra · deck: the First's line at full depth (Carapip, Carapace, Carapex ×2, Forgekin, Clatter, Brontle; walls that never move, one hammer)

**Who.** Retired from the rigs. Doesn't come to Daglabs. Doesn't talk about it. The final duelist, and the only one who has to be found rather than fought: the ladder shows an empty slot until the other nine are done.
**Holds.** The First's directions. Wren plotted them long before Daglabs did, and knows what they track: the Forgekin's corner. Every time it turns, it turns toward the work. It's been watching something get built for as long as it's been here.
**Voice.** Memory. Very short lines, long pauses, never explains; kind in a tired way. Canon uses *he* (Marrow’s reveal). Two lines fire only on the first-ever occurrence of their trigger (the first duel, and the first time he is pushed low). Loss hint: a shell will not break — make it open (Surge Flip) — and the Forgekin hammer comes late.
**Before:** "Sit. I don't do this often. I'll tell you now, you're not going to like the end of it."
**During:** on playing Carapip: "That's not it. That's just one of them." · on Carapex: "It waited. You should have." · when the last Forgekin lands: "Nearly finished. That's what I wrote. Still true."
**After (win):** "It turns. A dozen times in all these years. I plotted every one. It's not pointing at nothing. It's pointing at the corner. At the work. It's been watching that thing get built since before the thing existed. And it's patient about it, which is the part that keeps me up. It's waiting for it to be done." **Unlocks:** named-first (full), named-work, open-questions (all), discovery.
**Portrait prompt:** > An old, still miner called Wren Achterberg, deeply lined face, white hair cropped short, calm grey eyes that look tired but not defeated, a faded rig jacket with the patches worn smooth, sitting with a small plated creature the size of a fist resting motionless on one open palm. Palette: faded blue-grey jacket, pale weathered skin, a soft teal glow from the creature's shell edge. Focal detail in the face and the creature.

---

## RESERVES (later seasons)

### R1. Corin Blaise — the Collector
`id: corin-blaise` · tier: Hard · deck: one of everything, all holo
**Who.** Trades. Wants one of every finish and won't say why. Ties in when the trading tab gets its own story.
**Holds.** Owns two Daglings from the same knot. Keeps them apart on purpose. Won't say what happened when they were together.
**Portrait prompt:** > A sleek, smiling trader called Corin Blaise, slicked-back dark hair, a thin moustache, a tailored jacket with an iridescent sheen, a card case open on the chest showing a row of foil-edged cards, a knowing half-smile. Palette: iridescent violet-teal jacket, olive skin. Focal detail in the face and the card case.

### R2. Nkechi Sōma — the Cataloguer
`id: nkechi-soma` · tier: Medium · deck: balanced, every type
**Who.** The narrator's voice on the lore page, if the page ever gets a face. Writes the entries. Ties in when the Daglabs page gets a guide character.
**Holds.** The note on where the tunnels point is hers. She hasn't published it because of what else is on that map.
**Portrait prompt:** > A thoughtful cataloguer called Nkechi Sōma, natural hair in a high crown, round glasses, a soft grey cardigan over a Daglabs lanyard, a stylus tucked behind one ear, a small notebook held to the chest. Palette: grey cardigan, warm dark skin, cyan lanyard. Focal detail in the face.

### R3. The Straggler
`id: the-straggler` · tier: Ultra · deck: all red
**Who.** Nobody knows. Turns up at the rigs after wide runs, never gives a name, only plays reds. Ties in when the red/purple story deepens; possibly not a person.
**Holds.** Nothing said. Beating them unlocks one line on the lore page that wasn't there before, in a different voice.
**Portrait prompt:** > A figure called the Straggler, face half-hidden by a deep hood, one visible eye with a red glitch reflection, a coat that seems slightly out of register with itself as if it escaped deletion, the silhouette's edge fringed with thin red glitch lines. Palette: near-black, red accents, no visible skin except the eye. Focal detail in the visible eye. Red variant background.

---

## UNLOCK MAP (lore page audio)

| Beat | Unlocks |
|---|---|
| Pell | 012, 013, 023 |
| Marrow Vey | field-notes ¶1, 033, 014, 011 |
| Odile Rask | 019, 021, 029, 028 |
| Ilse Varga | 034, 035, open-questions ¶5 |
| Halloran | named-rejected, field-notes ¶4, 007, 008, 009 |
| Brother Tam | field-notes ¶2, 022, 015, 020 |
| Colt Twins | field-notes ¶5, 025, 026, 017 |
| Seraphine Okoro | named-gauge, 030, 031, 016 |
| Kestrel Duane | named-first (part), field-notes ¶7, 001, 002, 003, 024, open-questions ¶2 |
| Wren Achterberg | named-first (full), named-work, open-questions (all), discovery |

Not covered by the ladder (unlock by owning the card, or in a later season): 004, 005, 006, 010, 018, 027, 032. Named-gauge and named-rejected also unlock by holding a gold Overvolt or a red Terrorbyte.
