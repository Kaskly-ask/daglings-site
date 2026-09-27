# DAGLINGS — Campaign Dialogue (v3.2)

The one rule v3.1 adds, and it beats every other rule in this file:

**After every box, a brand-new player must be able to say who is talking, where they are, and what this person wants from them.** No pronoun before its noun. No reference to a thing the campaign hasn't shown. Names, jobs and places are said out loud. Style comes after clarity, never instead of it.

Carried over from v3: each duelist has a want, a tell and a contradiction (voice sheet under their name, not shown to players); reveals stay observations, never explanations; buttons are actions; Marrow's "sat till morning" is paid off by Wren's last line.

Structure for `data/campaign.json`. Each duelist: `{ id, name, title, portrait, tier, deck, unlocks, scenes }`. Scenes: `intro` (before the duel), `during` (barks, keyed by trigger), `win` (player beat them: the reveal), `loss` (player lost: no reveal), `rematch` (a pool of three, keyed by how the player's record against them stands). Lines are `{ who, text }`; `who` is the duelist id — or `ash` / `ember` for the twins — or `"you"` for the player's silent prompt lines (rendered as a choice button, not speech).

Voice rule: observations, never answers. Nobody says what DAGnight is, and nobody says where the Daglings come from. The species named here are early canon; nothing any duelist says implies the catalogue is complete. More are still coming up, and the world already knows it.

Vocabulary rule: in-world, miners pull Daglings from the tangle — third person, always. Nothing here tells the player to mine anything, and no win is framed as buying or earning value.

### The box rule

**A box is one quoted string**: one `who: "text"` speech, one cutscene caption, or one player button. The speaker's name is on the nameplate and is not counted. A duet bullet (the twins, `ash: "…" / ember: "…"`) is two boxes, one per speaker, shown in turn.

**A box is at most three lines of 38 characters**, measured exactly like this — the build lint implements this definition and nothing looser:

1. Count characters as Unicode code points. `…` is one character; `—` is one character.
2. Split the text on spaces. A word is everything between spaces, punctuation and attached dashes included (`Together—` is one word). There is no hyphenation and no break inside a word.
3. Wrap greedily: each line takes the next word while the line, with one space between words, stays at or under 38 characters; otherwise the word starts a new line.
4. The box passes if and only if it wraps into **at most 3 lines**. A single word over 38 characters fails.
5. **A box never ends on a comma.** A box whose trimmed text ends in `,` fails, however short it is: a box is a whole thought, and a comma says the thought goes on in the next one.

So 116 characters (38 + space + 38 + space + 38) is the ceiling, but not the test: a 110-character box whose words fall badly can wrap to four lines and fails. A player button is also held to **six words or fewer**.

Where a win-scene line broke this rule, it was split across boxes at a sentence boundary without changing a word, with one exception: Odile's lead, where one comma moved so that no box ends on one.

The limit was two lines until v3.1. It became three when the rewrite put 29 boxes on a third line, because splitting or trimming them cost the writing more than the third line cost the screen. The cutscene box and the bark bubble are sized to show three lines at 390px.

The box rule is the hard rule, and the build enforces it. The playbook's scene lengths (a loss scene of 2–3 boxes, an intro of 4–6) are guidelines; a scene may run longer where the writing needs it, and the build does not count boxes per scene.

### Doc syntax (what the build parses)

- `intro`, `win`, `loss`: one bullet per box, `- who: "text"`. `- you: "text"` is the button. A loss scene ends in the button `Again.` or `One more.`
- `during`: one bullet per bark, `- <trigger> → who: "text"`. A duet bark carries two speeches on one bullet, separated by ` / `. An optional flag goes between the trigger and the arrow, in square brackets: `- low-life [first-ever] → …`.
- `rematch`: one bullet per line, `- <state> → who: "text"`, where the state is `lost-1`, `lost-3` or `beaten`.
- All bullets that share a trigger (or a rematch state) are that trigger's **pool**, in doc order.
- Text never contains a straight double quote or an arrow; the parser splits on both.

### Triggers

Every trigger reads **game state, never the log** — before-and-after comparisons in `js/campaign-triggers.js`, or campaign progress for the flags. A reword of the engine's log must never cost a line.

| trigger | status | the state it reads |
|---|---|---|
| `start` | **NEW** | The duel has opened: turn 1, both boards empty, no action accepted yet. Fired by the page once the intro closes. |
| `signature` | existing | They put their deck's marked signature card face-up on the board (species, and finish where one is named). |
| `play:<species>` | existing | They put a card of that species face-up on the board. |
| `player-wide` | **NEW** | A card of yours becomes face-up on the board (played face-up or revealed) at level 10 or higher. |
| `lost:<species>` | existing | A card of theirs of that species moves from board to grave. |
| `lost` | **NEW** | Any card of theirs moves from board to grave. The general fallback for `lost:<species>`. |
| `kill` | **NEW** | Any card of yours moves from board to grave, on any action. |
| `attacked-direct` | existing | Their attack lowers your life. |
| `double-team` | existing | They attack with two or more cards at once. |
| `rush` | existing | They play a card with Rush. |
| `reveal` | existing | A face-down card of theirs on the board turns face-up. |
| `freeze` `drain` `guard` `burn` `flip` `shift` | existing | Their card's ability actually fires (on play, static face-up, or on reveal). |
| `low-life` | existing | Their life crosses from above 12 to 12 or below (of 50: a quarter). |
| `player-low-life` | existing | Your life crosses from above 12 to 12 or below. |
| `red-enters` | **NEW** | Any card, **either side**, becomes face-up on the board with finish red, gold or purple. Each duelist reacts differently, so the reds read against each other. |
| `finishing-blow` | **NEW** | Their action sets the duel's winner to them. Shown before the loss scene. |
| `idle` | **NEW** | It is your turn and 45 seconds pass with no accepted action from you. A page timer, and the only clock anywhere in this system: a bark never enters the match log and never informs a decision, so it sits outside the no-wall-clock rule. |

**Flag `[first-ever]`** — the line belongs to the first time that trigger is heard in *any* duel between this wallet and this duelist: until it has been said once, it pre-empts the rest of the pool; once said, it never fires again. (Consumed when it is said, not when the moment happens, so a moment that loses its turn to another bark does not burn the line.) It reads a per-duelist flag in campaign progress (a new field), not the log.

**Change to two existing triggers.** `play:<species>` and `signature` fire when the card is **face-up** — played face-up, or revealed later — and never for a face-down play. A bark that names a face-down card says which card it is, which is the one thing a face-down card may never say. (Today's code fires both on a face-down play.)

### Firing rules

1. **At most one bark per turn.** A turn is the engine's `turn` counter, so each player's turn counts as one. The only exception is `finishing-blow`, because the duel ends with it.
2. **Each line fires at most once per duel.**
3. **Specific wins over general.** When one action fires several triggers, the highest tier with an eligible unsaid line speaks; within a tier, whichever trigger happened first.
   - Tier 1 — `finishing-blow`, `signature`, `red-enters`, `low-life`, `player-low-life`
   - Tier 2 — `play:<species>`, `lost:<species>`
   - Tier 3 — `reveal`, `freeze`, `drain`, `guard`, `burn`, `flip`, `shift`, `rush`, `double-team`, `attacked-direct`
   - Tier 4 — `player-wide`, `kill`, `lost`
   - Tier 5 — `start`, `idle`
4. **Fall-through.** If a specific pool is spent this duel, the moment falls to the general trigger it also matches: a Pinchill lost after `lost:pinchill` has spoken is heard as `lost`.
5. **Caps and spacing:**

   | trigger | per duel | spacing |
   |---|---|---|
   | `start`, `idle`, `player-wide`, `red-enters`, `finishing-blow`, `low-life`, `player-low-life` | 1 | — |
   | `signature` | up to 2 | — |
   | `lost` and `lost:<species>`, combined | up to 3 | 2 turns apart |
   | `kill` | up to 2 | 2 turns apart |
   | everything else | 1 per line | — |

6. **Which line in a pool.** The first eligible unsaid line, counting from a start point that rotates across duels: `(duels this wallet has played against this duelist) mod (pool size, not counting [first-ever] lines)`. A pool of two alternates. This reads campaign progress, which needs a duel count per duelist (a new field).
7. **A bark that cannot speak is dropped, not queued.** A line held back for a later turn describes a moment that has passed.

### Rematch

Shown on the duelist's card before any duel after the first. Reads campaign progress (a loss count per duelist is a new field):

| state | when |
|---|---|
| `lost-1` | not yet beaten, one or two losses |
| `lost-3` | not yet beaten, three or more losses — warmer; they want you to win |
| `beaten` | beaten at least once — a replay; it looks ahead to the next rung |

---

## OPENING CUTSCENE
`id: opening` · plays once, before the ladder is first shown · captions only

1. [DAG canvas, one block wide, slow] Caption: *November 2021. The Kaspa chain starts. One block a second.*
2. [DAG canvas; one block pulses wrong] Caption: *A miner named Wren is working a block. It's heavier than it should be.*
3. [The block cracks; a small silhouette lifts out] Caption: *He cracks it open. Inside, packed in the tangle of data, something is breathing.*
4. [Carapip, lit as itself] Caption: *A crab the size of his fist, armoured in three blue plates.*
5. [Carapip, glaring] Caption: *With a tail spike and two angry little eyes glaring up from under the shell.*
6. [Carapip climbs onto the desk] Caption: *It climbs out onto his desk. Turns to face him. Doesn't blink.*
7. [Carapip, still, facing out] Caption: *He waits for it to do something. It doesn't. It's waiting for him.*
8. [Carapip, still] Caption: *He sits with it all night.*
9. [Carapip, still, morning light] Caption: *In the morning it's still staring at him, and he writes one line in his notebook: "Still here."*
10. [Stage clears; DAG canvas widens to 10, 16; silhouettes flicker in the tangle] Caption: *As the chain grows, more creatures come up out of the blocks. Miners call them Daglings.*
11. [DAG canvas, blocks stream] Caption: *Nobody knows what they are or where they come from.*
12. [Daglabs interior] Caption: *Daglabs is where they're kept and studied. You're the new duelist there.*
13. [The nine portraits fade in] Caption: *Nine people at Daglabs have each seen something they can't explain. Beat them at cards and they'll tell you.*
14. [Wren's silhouette, dark, apart] Caption: *Wren freed the first one. He hasn't talked about that night since. Find out why.*

---

## 1. Pell — Intake
`id: pell` · portrait: `assets/NpcDuelests/LabTech_Pell.png` · tier: easy · unlocks: 012, 013, 023

Voice sheet. Want: to be taken seriously as the one who notices first. Tell: the jar; every Pinchill in it has a name. Contradiction: the cheeriest person at Daglabs is the one frightened by silence. Rules: short bright sentences; names things; notices sound.

**intro**
- pell: "Oh! You're the new duelist. Hi. I'm Pell."
- pell: "This is intake. Every Dagling a miner frees comes through here first."
- pell: "The small Daglings live in this jar. Mostly Pinchills. Mind your fingers, they pinch."
- pell: "Those are my Pinchills, pinching each other. Dennis, Nettle, and the loud one, Mrs. Ferrow."
- pell: "Nobody ever wants to duel intake. So. Show me what you've got."
- you: "Show Pell your deck."

**during**
- start → pell: "Right! Pinchills first, claws up and already arguing. My whole deck is basically Pinchills."
- signature → pell: "My Barrelice is a fish in a glass barrel. It's stopped swimming to stare at you."
- signature → pell: "My Barrelice's eyes are turning inside its frozen dome. Nobody's ever seen one blink. I've checked."
- play:pinchill → pell: "Careful, that Pinchill snapping its claws is Dennis."
- player-wide → pell: "Oh, that's a big one. Where did you get— never mind."
- player-wide → pell: "Wow. That came from a wide block. Can I hold it after?"
- lost:pinchill → pell: "Nettle! No— my Pinchill's fine, still pinching. They always end up back in the jar."
- lost → pell: "Oh no. Oh, that's fine. That goes in the paperwork."
- lost → pell: "Okay, that card's going in the report. Gently."
- kill → pell: "Sorry! My Pinchills pinch everything they can reach. Nothing personal."
- kill → pell: "Cold, right? Pinchill claws are freezing. You get used to the cold. I didn't."
- low-life [first-ever] → pell: "Okay, okay. You're good at this. That's fine. That's fine."
- low-life → pell: "Oh, I'm losing. I'm actually losing. At intake!"
- player-low-life → pell: "Are you all right? You can stop. You don't have to stop."
- red-enters → pell: "A red one. My Pinchills just went quiet in the jar. No— no, they're arguing again."
- finishing-blow → pell: "Pinchills win! Look at them waving their claws. They make me say that."
- idle → pell: "Take your time. I'll just… talk to Mrs. Ferrow. She's the Pinchill pinching the lid."

**win**
- pell: "You beat intake. Okay. You get one thing I don't write down."
- pell: "My jar of Pinchills argues all day, clicking and pinching. It's never quiet in here."
- pell: "Except sometimes every Pinchill in the jar stops pinching, all at once."
- pell: "Dennis, Nettle, even Mrs. Ferrow. Claws still. The jar goes dead quiet."
- pell: "Every time the jar goes quiet, the chain runs wide right after."
- pell: "The Pinchills go quiet before the wide run, not after it. They know first."
- pell: "I don't know what the Pinchills hear. I just stopped liking the silence."
- pell: "Go find Marrow Vey. He's a miner. He works the narrow stretch."
- pell: "Marrow won't want to talk to you. Go anyway."
- you: "Go find Marrow Vey."

**loss**
- pell: "Aw. My Pinchills pinched you to bits. Don't feel bad, they're mean."
- pell: "Tip: my face-down cards bite. And my Pinchills hate anything that sparks."
- pell: "Come back anytime. I'm always here. Literally, they don't let me leave."
- you: "Again."

**rematch**
- lost-1 → pell: "Back for another go at the jar? Dennis the Pinchill has been pinching the lid for you."
- lost-3 → pell: "You again! I'm rooting for you. Don't tell the jar."
- beaten → pell: "Marrow says you're all right. From him, that's a speech."

---

## 2. Marrow Vey — the Narrow-Stretch Miner
`id: marrow-vey` · portrait: `assets/NpcDuelests/Miner_MarrowVey.png` · tier: easy · unlocks: field-notes¶1, 033, 014, 011

Voice sheet. Want: to keep everyone, the player included, out of the deep blocks. Tell: "Small's honest." Contradiction: the gruffest man on the rigs is the only one who watched the person that night instead of the creature. Rules: fragments; never says Wren's name; notices hands.

**intro**
- marrow-vey: "You're the new duelist. Pell sent you. Course he did."
- marrow-vey: "Marrow Vey. I'm a miner. I work the narrow stretch. Small blocks only."
- marrow-vey: "Small's honest. You see the bottom. You know what you pulled up."
- marrow-vey: "Work a deep block and you pull up whatever's in there."
- marrow-vey: "I owe the miner who freed the first Dagling a pick. He won't take it back. Says he's finished."
- marrow-vey: "You want a duel. Fine. Keep the duel shallow."
- you: "Deal. Keep it shallow."

**during**
- start → marrow-vey: "Walls first. Always walls first."
- signature → marrow-vey: "That's a Thumper, both pistons firing. Breaks things on the way in. Honest about the mess."
- signature → marrow-vey: "Another Thumper, pistons pounding. Mind the rubble."
- play:rublet → marrow-vey: "Rublet. Chewing a pebble right now. Keeps the ones it likes. Sensible."
- guard → marrow-vey: "Sit tight."
- attacked-direct → marrow-vey: "Hnh. You'd have lost that against a wide-block deck."
- player-wide → marrow-vey: "Wide-block card. Hope you know what it's thinking."
- player-wide → marrow-vey: "That card came up from a deep block. Look at it. It knows."
- lost → marrow-vey: "Hnh. Plenty more rock."
- lost → marrow-vey: "Walls come down. You build another."
- kill → marrow-vey: "That's a wall doing its job."
- kill → marrow-vey: "Your card should've stayed small."
- low-life [first-ever] → marrow-vey: "…Huh. Been a while since anyone got through my walls."
- low-life → marrow-vey: "Still standing. Barely counts."
- player-low-life → marrow-vey: "See? Nothing fancy. Just walls."
- red-enters → marrow-vey: "A red one. Should've been left where it was."
- finishing-blow → marrow-vey: "That's the narrow stretch for you. Steady."
- idle → marrow-vey: "No rush. Rock's patient. So am I."

**win**
- marrow-vey: "Hm. Fair. You beat me. Sit down a minute."
- marrow-vey: "The first Dagling anyone ever freed was a Carapip. Crab the size of your fist. Three plates. Stares."
- marrow-vey: "I was there the night that first Carapip came up. Two stations over."
- marrow-vey: "Everyone heard the rig ping. Everyone ran over to stare at the little crab."
- marrow-vey: "I didn't look at the crab. I watched the miner."
- marrow-vey: "The miner just stopped typing. Took his hands off the keys."
- marrow-vey: "The miner didn't cheer. Didn't call anyone. Wrote one line in his notebook."
- marrow-vey: "That miner sat at his desk till morning, and the crab stared right back."
- marrow-vey: "I don't remember the crab. I remember the man at the desk."
- marrow-vey: "Go find Odile Rask. She runs the fast rigs. She'll talk your ear off."
- you: "Go find Odile Rask."

**loss**
- marrow-vey: "Told you. Walls."
- marrow-vey: "My Guard walls don't care how many you send. Bring Root cards. Root beats Ground."
- marrow-vey: "Come back when you've learned to wait."
- you: "Again."

**rematch**
- lost-1 → marrow-vey: "Again? Fine. Same walls."
- lost-3 → marrow-vey: "You keep coming back. I'll allow it. Same walls, mind."
- beaten → marrow-vey: "Rask still talking? Figured. Sit, if you want. Walls are quiet."

---

## 3. Odile Rask — Rig Operator
`id: odile-rask` · portrait: `assets/NpcDuelests/RigOperator_OdileRask.png` · tier: medium · unlocks: 019, 021, 029, 028

Voice sheet. Want: to be first, always. Tell: a stopwatch; "Clock it." Contradiction: the fastest talker on the ladder goes silent for one thing, her bird. Rules: run-on sentences with commas; numbers and time words; never says "I don't know."

**intro**
- odile-rask: "Hi, hey, you're the new duelist, great, sit, don't touch the rig."
- odile-rask: "Odile Rask. I run the fast rigs. Ten blocks a second, all day."
- odile-rask: "You know what ten a second does to a person? Makes them fast."
- odile-rask: "That's Sprocket, my Kiwatt, sparks jumping off her crest. She does that before a wide block."
- odile-rask: "Clock says you're already late. Deal."
- you: "Deal. Fast."

**during**
- start → odile-rask: "Clock's running. Figuratively. Go."
- signature → odile-rask: "That's my Kiwatt, sparks crackling off her crest. Something's coming."
- signature → odile-rask: "Two Kiwatts, both crests sparking. Twice the warning. Half the patience."
- rush → odile-rask: "No waiting."
- play:coaxolotl → odile-rask: "My Coaxolotl's gill connectors are reaching for the rig. Smiling the whole time. Keep it off."
- play:staticling → odile-rask: "Hm. That Staticling's fizzing in and out like bad signal. I didn't put it in the deck. Anyway."
- player-wide → odile-rask: "Big card. Slow card. I'll be done before it wakes up."
- player-wide → odile-rask: "Wide-block card! And Sprocket's crest didn't spark once. Rude."
- lost → odile-rask: "Next."
- lost → odile-rask: "Gone. Fine. Faster than replacing a fan."
- kill → odile-rask: "Too slow."
- kill → odile-rask: "Clocked you. Blink and your card's gone. You blinked."
- low-life [first-ever] → odile-rask: "Okay. You're faster than you look."
- low-life → odile-rask: "Wait. Wait. Don't— fine. Go."
- player-low-life → odile-rask: "Almost done. Try to keep up."
- red-enters → odile-rask: "A red one. The rig just dropped a frame. Reds always make it do that."
- finishing-blow → odile-rask: "Throughput. That's the whole secret."
- idle → odile-rask: "Any day now. Sprocket's preening her crest out of boredom."

**win**
- odile-rask: "Okay, okay, you beat me, fine. Want to see something quicker?"
- odile-rask: "Sprocket, my Kiwatt, sparks off her crest right before the chain runs wide."
- odile-rask: "Little blue sparks on her crest feathers, then the wide run hits."
- odile-rask: "I timed Sprocket's sparks against every wide run for a whole season. Stopwatch."
- odile-rask: "Sprocket sparks four point two seconds before the run. Every time."
- odile-rask: "Not four seconds, not four and a half. Four point two, to the tenth."
- odile-rask: "The chain doesn't know it's about to go wide. My bird does."
- odile-rask: "Sprocket's crest is the one thing I shut up for."
- odile-rask: "Next is Dr. Ilse Varga. She maps the tunnels the big Daglings dig."
- odile-rask: "Dr. Varga is slow on purpose, which is worse than slow by accident."
- you: "Go find Dr. Varga."

**loss**
- odile-rask: "Too slow. Not your fault. Everyone is."
- odile-rask: "Guard walls ruin my whole day. Ground types especially. You didn't hear that."
- you: "One more."

**rematch**
- lost-1 → odile-rask: "Again. Faster this time. Go."
- lost-3 → odile-rask: "You're getting quicker. Don't tell Sprocket, she'll puff up her crest."
- beaten → odile-rask: "Varga still measuring things? Tell her Sprocket's crest says hurry."

---

## 4. Dr. Ilse Varga — Tunnel Cartographer
`id: ilse-varga` · portrait: `assets/NpcDuelests/Cartographer_IlseVarga.png` · tier: medium · unlocks: 034, 035, open-questions¶5

Voice sheet. Want: a complete, correct map. Tell: blue ink for last week, red ink for today. Contradiction: the most precise person on the ladder refuses to draw the one point her data demands. Rules: full sentences, no contractions; directions, distances, times; never says "maybe."

**intro**
- ilse-varga: "You are the new duelist. You are four minutes early. I will allow it."
- ilse-varga: "Dr. Ilse Varga. Daglabs research. I make maps."
- ilse-varga: "Dredgmaws are the big Ground Daglings. They chew straight tunnels through the tangle and never stop."
- ilse-varga: "This is my map of every tunnel. Blue ink is last week. Red ink is today."
- ilse-varga: "One line on this map is not mine. The initials are W.A. Wren Achterberg. In pencil."
- ilse-varga: "You are going to attack my walls. Everyone does. Take your time."
- you: "Begin."

**during**
- start → ilse-varga: "Begin. I will note the time."
- signature → ilse-varga: "That is a Dredgmaw, still chewing. It digs straight lines. Always straight. I have measured."
- signature → ilse-varga: "Another Dredgmaw, jaws grinding, facing the same way as the first. They always are."
- guard → ilse-varga: "Not that one."
- play:rublet → ilse-varga: "A Rublet. It is chewing a pebble and choosing which to keep. It has not started digging yet."
- shift → ilse-varga: "That card was harder than it looked. They usually are."
- double-team → ilse-varga: "Two attackers on one. Sensible. Two will not be enough."
- player-wide → ilse-varga: "A wide-block card. I would like to measure it afterwards."
- player-wide → ilse-varga: "Your card is large. Large is not the same as deep."
- lost → ilse-varga: "Noted."
- lost → ilse-varga: "One wall. I have others."
- kill → ilse-varga: "Correction: you left your card facing the wrong way."
- low-life [first-ever] → ilse-varga: "Interesting. Note the time."
- low-life → ilse-varga: "Recalculating."
- player-low-life → ilse-varga: "The arithmetic is not in your favour."
- red-enters → ilse-varga: "A red one. My compass drifted a degree. It does that near reds."
- finishing-blow → ilse-varga: "The end of the line. Straight, as usual."
- idle → ilse-varga: "Take your time. I am used to it."

**win**
- ilse-varga: "Acceptable. Better than acceptable. You beat me. Come to the table."
- ilse-varga: "This is my map of every tunnel the Dredgmaws have chewed, since the first."
- ilse-varga: "The Daglabs catalogue says the tunnels all point the same way."
- ilse-varga: "The catalogue took that fact from my map. Here is what I did not give Daglabs."
- ilse-varga: "At first the tunnels wandered. Random headings. Good."
- ilse-varga: "Now look at the red ink. Every new tunnel bends toward one spot."
- ilse-varga: "Two seasons ago the newest tunnels were four degrees apart. Last season, one and a half."
- ilse-varga: "The Dredgmaw tunnels are converging on one point. I have not drawn the point."
- ilse-varga: "I would prefer not to draw that point."
- ilse-varga: "Next is Halloran. He is the miner who works the red blocks."
- ilse-varga: "Halloran is tired. Do not mistake tired for slow."
- you: "Point at the empty spot."

**loss**
- ilse-varga: "Walls. As predicted."
- ilse-varga: "Leave my face-down Rublets alone to chew their pebbles. Flipping one only makes your duel harder."
- ilse-varga: "Come back when you have read the rules page."
- you: "Again."

**rematch**
- lost-1 → ilse-varga: "Again. The map has not changed. Neither have my walls."
- lost-3 → ilse-varga: "You are closer each time. I have been measuring. Sit."
- beaten → ilse-varga: "Halloran asked after you. He does not ask after anyone."

---

## 5. Halloran — Red-Block Miner
`id: halloran` · portrait: `assets/NpcDuelests/RedMiner_Halloran.png` · tier: hard · unlocks: named-rejected, field-notes¶4, 007, 008, 009 · red variant background

Voice sheet. Want: rest, and proof the red blocks were worth it. Tell: cold coffee he never drinks. Contradiction: the man who never stops learned the one thing that mattered by stopping. Rules: slow, dry, deadpan; counts in nights and hours; never says "I gave up."

**intro**
- halloran: "You're the new duelist. Varga sent you. Don't mind the coffee. It's cold."
- halloran: "Halloran. I'm a miner. I work red blocks."
- halloran: "A red block is one the chain nearly threw away. It keeps them, but only just."
- halloran: "A Dagling out of a red block comes up backwards. Same creature. Wrong way round."
- halloran: "Nobody wants to work reds. Too tangled. I do. Don't ask me why."
- halloran: "I've got a red in this deck. One duel. Then I sleep. I've said that before."
- you: "Pour him fresh coffee."

**during**
- start → halloran: "Fine. Let's get it over with."
- signature → halloran: "That's my red Terrorbyte, furnace roaring under its armour. The chain didn't want this one either."
- signature → halloran: "My red Terrorbyte's pacing, armour glowing. It won't settle. Never has."
- play:megabyte → halloran: "Megabyte. Smoke pouring out of the grate on its jaw. Hot enough to regret carrying."
- burn → halloran: "Burn goes straight past your walls. Heat does that."
- reveal → halloran: "Thought so."
- player-wide → halloran: "Wide-block card. Somebody lost a night's sleep for that."
- player-wide → halloran: "That's heavy. Hope it's on your side."
- lost:terrorbyte → halloran: "My Terrorbyte went down glowing. It'll turn up. Things like that turn up."
- lost → halloran: "Yeah. They go."
- kill → halloran: "Sorry. No, I'm not."
- kill → halloran: "Hot, wasn't it."
- low-life [first-ever] → halloran: "Yeah. Yeah, all right."
- low-life → halloran: "Not done. Tired's not done."
- player-low-life → halloran: "Almost there. For one of us."
- red-enters → halloran: "Another red. The chain's having a bad day."
- finishing-blow → halloran: "That's it. Go get some sleep. I won't."
- idle → halloran: "Take your time. I'm not going anywhere. Evidently."

**win**
- halloran: "Good. You beat me. Now I can sit."
- halloran: "There's a red Terrorbyte at Daglabs, armoured and still smouldering. They call it the Rejected. I freed it."
- halloran: "The Rejected took me four tries to free. Everyone knows that part."
- halloran: "Three nights I worked that red block. Three nights the tangle held."
- halloran: "Nobody asks about what happened between try three and try four."
- halloran: "After try three I walked out. Stood in the corridor for an hour. Did nothing."
- halloran: "When I came back, the tangle round the Rejected had loosened. By itself."
- halloran: "Nobody touched that red block. I checked. Three nights of work. One hour of not."
- halloran: "I didn't free the Rejected. The Rejected let go."
- halloran: "Next is Brother Tam. He thinks we should stop mining Daglings."
- halloran: "Tam'll ask you to stop. Beat him anyway."
- you: "Stand with him a while."

**loss**
- halloran: "Reds don't lose clean. Neither do I."
- halloran: "My Burn goes round your walls. Bring Coolant cards and keep your life up."
- halloran: "Come back. I'll still be here. That's the problem."
- you: "One more."

**rematch**
- lost-1 → halloran: "Still here. So's my red Terrorbyte, still smoking."
- lost-3 → halloran: "You keep coming back. I know how that goes. Sit."
- beaten → halloran: "Tam'll try to talk you out of all this. Let him try."

---

## 6. Brother Tam — the Leave-It Faction
`id: brother-tam` · portrait: `assets/NpcDuelests/Monk_BrotherTam.png` · tier: hard · unlocks: field-notes¶2, 022, 015, 020

Voice sheet. Want: for the mining of Daglings to stop. Tell: a string of beads, one per Dagling freed. Contradiction: the man who wants mining to end keeps the most exact count of it, and duels to be heard. Rules: slow, even, second person; no exclamation marks; notices breath, weight, counts.

**intro**
- brother-tam: "You're the new duelist. Sit. You carry your deck like it's heavier than it is."
- brother-tam: "I'm Brother Tam. My order thinks Daglabs should stop mining Daglings."
- brother-tam: "I don't hate Daglings. I want to be clear about that. I think we should stop."
- brother-tam: "We keep count. One bead on this string for every Dagling ever freed."
- brother-tam: "Wren freed the very first Dagling. I blame him, and I pray for him."
- brother-tam: "Nobody here listens unless you duel them. So. Duel me."
- you: "Sit across from him."

**during**
- start → brother-tam: "Sit comfortably. This takes a while."
- signature → brother-tam: "That's a Huskrit. Legs folded in, it's just an acorn nobody picks up twice."
- signature → brother-tam: "Another Huskrit, eight legs unfolding from its acorn cap. It means no harm. Mostly."
- drain → brother-tam: "Slower, now."
- play:sapsik → brother-tam: "A Sapsik, its spigot mouth tapping at your cards. Whatever it taps runs slower."
- play:gravern → brother-tam: "A Gravern, lid on its back. It grew the lid first, then dug the hole to fit. Think about that order."
- player-wide → brother-tam: "That came from a very deep block. Did anyone ask if it wanted to come up?"
- player-wide → brother-tam: "The cards come wider every season. You see what I mean."
- lost → brother-tam: "Let my card go. Letting go is rather the point."
- lost → brother-tam: "Rest, then."
- kill → brother-tam: "I'm sorry. I did warn you every duel costs something."
- kill → brother-tam: "Put your card down gently. It's done enough."
- low-life [first-ever] → brother-tam: "Hm. Perhaps I'm the one being taught."
- low-life → brother-tam: "Patience. Mine, this time."
- player-low-life → brother-tam: "You can't spend blocks you don't have. That's the whole lesson."
- red-enters → brother-tam: "A red one. Even the chain didn't want that one. Listen to the chain."
- finishing-blow → brother-tam: "Enough. Enough now. Rest."
- idle → brother-tam: "Take the time. Time is the only thing here that's free."

**win**
- brother-tam: "Well played. You beat me. Here. Hold these."
- brother-tam: "One bead for every Dagling freed. One string for every wide run."
- brother-tam: "The strings get heavier each season. That's expected. The chain is growing."
- brother-tam: "But we measure the chain too. How wide it runs, how often."
- brother-tam: "The strings are getting heavier faster than the chain is growing."
- brother-tam: "Same width of block, more Daglings inside it. Every season, more."
- brother-tam: "So either the chain is digging deeper into the tangle than it used to."
- brother-tam: "Or the Daglings are climbing up to meet it."
- brother-tam: "I'd like it to be the first one. I think it's the second."
- brother-tam: "Next are the Colt twins, Ash and Ember. They duel as a pair."
- brother-tam: "Be patient with both twins."
- you: "Hold the heavy string."

**loss**
- brother-tam: "Don't be sorry. Most people want more than they can hold."
- brother-tam: "Whatever blocks you save up, my Sapsiks tap and drain. Spend them while they're yours."
- you: "One more."

**rematch**
- lost-1 → brother-tam: "Again? Sit. I'll be as patient as before."
- lost-3 → brother-tam: "You keep returning. I'd hoped you would. Don't tell anyone."
- beaten → brother-tam: "The Colts wrote to ask about you. Be gentle with them. They won't be."

---

## 7. Ash and Ember Colt — the Twins
`id: colt-twins` · portrait: `assets/NpcDuelests/Twins_AshEmberColt.png` · tier: hard · unlocks: field-notes¶5, 025, 026, 017

Voice sheet. Want: Ash wants to be seen as a pair. Ember wants to be seen as a person. Tell: they finish each other's plays; Ash speaks first. Contradiction: the flat twin is the sentimental one; Ember checked the clocks. Rules: Ash exclaims and says "we"; Ember corrects in short flat sentences.

**intro**
- ash: "Oh good. The new duelist!"
- ember: "Brother Tam wrote ahead. He's worried about you."
- ash: "I'm Ash. That's Ember. We're twins. We duel together, one deck."
- ember: "Two duelists on one deck is allowed. Ash asks everyone."
- ash: "Tam says nobody's allowed to duel Wren. He's the miner who freed the first one."
- ember: "We'd duel Wren."
- ash: "We don't take turns."
- ember: "We take your turns."
- you: "Shake both their hands."

**during**
- start → ash: "Ready?" / ember: "Always."
- signature → ember: "That's our Forgeling, hammering away. It's building something. It won't say what."
- signature → ash: "Look how fast our Forgeling's hammering!"
- double-team → ash: "Together—" / ember: "—now."
- double-team → ember: "Two attackers again." / ash: "Two's our favourite number."
- play:kindling → ash: "A Kindling! Curled up glowing like it's still in its lantern. Sweet, isn't it?"
- play:forgeling → ember: "Forgeling. Hammering out parts. For what, it hasn't said."
- player-wide → ash: "Ooh. Can we pet it?" / ember: "No."
- player-wide → ember: "Deep-block card. Things that deep come up busy."
- lost:kindling → ember: "…Our other Kindling just woke up in its lantern back home. Did you feel that?"
- lost → ash: "Aw."
- lost → ember: "Don't. We'll mourn later."
- kill → ash: "Sorry! Not sorry." / ember: "Ash."
- kill → ember: "One down."
- low-life [first-ever] → ash: "Ember." / ember: "I know."
- low-life → ember: "Ash. Focus." / ash: "I am focused!"
- player-low-life → ash: "Nearly!" / ember: "Don't say nearly."
- red-enters → ember: "A red one. Both our Kindlings just turned to look at it." / ash: "Rude of them."
- finishing-blow → ash: "Ta-da!" / ember: "We don't say ta-da."
- idle → ember: "Take your time." / ash: "Don't take your time!"

**win**
- ash: "Aw. Okay. You beat us. That's fine. Ember?"
- ember: "Ash, tell them about our Kindlings' lantern."
- ash: "We have two Kindlings. Freed from the same block, the same day."
- ash: "Our two Kindlings sleep curled up in one lantern. It stays warm for days."
- ember: "Both Kindlings wake up at the same instant. Every single morning."
- ember: "I tested the Kindlings. Put them in different rooms. Different floors of the building."
- ember: "Two clocks by two lanterns. Both Kindlings woke the same second. Every time."
- ash: "Two Kindlings waking up together! So sweet."
- ember: "The Kindlings waking together is a signal. Something is calling roll, and they answer."
- ember: "We slept in different rooms as kids. We woke up together too."
- ash: "Next is Seraphine Okoro. She freed the gold Overvolt, every gauge past the red line."
- ash: "Okoro has the only gold Dagling there is. She'll tell you about it whether you win or not."
- you: "Look at Ember."

**loss**
- ash: "Told you." / ember: "You did."
- ash: "Whatever you do, don't bring any cards with Guard."
- ember: "Ash."
- you: "One more."

**rematch**
- lost-1 → ash: "Again!" / ember: "Together."
- lost-3 → ember: "We're rooting for you." / ash: "Quietly."
- beaten → ash: "Is Okoro still loud?" / ember: "Louder."

---

## 8. Seraphine Okoro — the Crescendo Miner
`id: seraphine-okoro` · portrait: `assets/NpcDuelests/CrescendoMiner_SeraphineOkoro.png` · tier: ultra · unlocks: named-gauge, 030, 031, 016 · gold frame

Voice sheet. Want: to be remembered as the star of Crescendo. Tell: "Picture it:" and stage directions aimed at the player. Contradiction: the most theatrical person on the ladder goes plain and quiet for the one thing that's true. Rules: grand sentences, audience address; plain short lines in the reveal; never admits she can't control something, until she does.

**intro**
- seraphine-okoro: "Ah. The new duelist. An audience. Finally."
- seraphine-okoro: "Seraphine Okoro. Miner. Picture it: May the fifth, 2025. The Crescendo."
- seraphine-okoro: "The day the chain went from one block a second to ten. I was on the rigs."
- seraphine-okoro: "Everything I own came up that afternoon. Including the only gold Dagling there is."
- seraphine-okoro: "People ask who the best miner alive is. Wrong question. Ask who quit."
- seraphine-okoro: "This deck has no defence. None. I've never needed defence. Try me."
- you: "Applaud. Once."

**during**
- start → seraphine-okoro: "Lights up. Let's give them a show."
- signature → seraphine-okoro: "That's my gold Overvolt. Every gauge past the line. That's how I like them."
- signature → seraphine-okoro: "My gold Overvolt, gilded, gauges pinned, and furious. My favourite."
- attacked-direct → seraphine-okoro: "That's the Crescendo afternoon, right there."
- play:prismek → seraphine-okoro: "Prismek. Every scale's a screen. Every screen's lying. Watch it, not me."
- play:galvin → seraphine-okoro: "Galvin. Checking its gauges, running hotter than it needs to. On purpose. I raised it that way."
- player-wide → seraphine-okoro: "Ooh. Now that's an entrance."
- player-wide → seraphine-okoro: "Big! Good. I hate hitting small things."
- lost → seraphine-okoro: "Glorious. Next!"
- lost → seraphine-okoro: "Worth it."
- kill → seraphine-okoro: "Encore?"
- low-life [first-ever] → seraphine-okoro: "Oh, you're good. Fine. Fine!"
- low-life → seraphine-okoro: "Now it's a show."
- player-low-life → seraphine-okoro: "Hold still. This is the good part."
- red-enters → seraphine-okoro: "A red one! Look at that. The whole room just leaned toward it."
- finishing-blow → seraphine-okoro: "Curtain."
- idle → seraphine-okoro: "Take your time. I'll hold the pose."

**win**
- seraphine-okoro: "Bravo. Truly. You beat me. Come closer. This part isn't for the balcony."
- seraphine-okoro: "My gold Overvolt, every gauge past the red line. Daglabs calls it the Gauge. It lives on my dressing table."
- seraphine-okoro: "Before the chain runs wide, the Gauge leans. The whole creature. One direction."
- seraphine-okoro: "The Gauge leans toward the wide run that's coming. The catalogue says that much."
- seraphine-okoro: "Here's what I checked twice and then stopped checking."
- seraphine-okoro: "The Gauge leans before the run. Before those blocks even exist."
- seraphine-okoro: "I matched the Gauge to the chain logs. It turns toward blocks nobody has mined yet."
- seraphine-okoro: "The Gauge won't lean on cue. I tested that. I can't make it lean."
- seraphine-okoro: "Everyone thinks I'm the show. The Gauge is the show. I just watch it."
- seraphine-okoro: "Next is Kestrel Duane. She keeps the archive. Every log since day one."
- seraphine-okoro: "Nobody goes in Duane's archive. Go in there."
- you: "Lean in closer."

**loss**
- seraphine-okoro: "Glass cannons. You knew."
- seraphine-okoro: "Everything I own hits like a truck and folds like paper. Block, then hit back."
- seraphine-okoro: "Come back when you can take a hit."
- you: "Again."

**rematch**
- lost-1 → seraphine-okoro: "Again? Good. I hate winning quietly."
- lost-3 → seraphine-okoro: "Keep coming. I want to be there the day you do it."
- beaten → seraphine-okoro: "Duane still hiding in the archive? Go and knock."

---

## 9. Kestrel Duane — the Archivist
`id: kestrel-duane` · portrait: `assets/NpcDuelests/Archivist_KestrelDuane.png` · tier: ultra · unlocks: named-first (part), field-notes¶7, 001, 002, 003, 024, open-questions¶2

Voice sheet. Want: a complete, untouched record. Tell: white cotton gloves; "Logged." Contradiction: the keeper of every log is hiding one page. Rules: clipped, quiet, imperative; dates; never gives an opinion.

**intro**
- kestrel-duane: "Quiet, please. You're the new duelist. I'm Kestrel Duane. This is the archive."
- kestrel-duane: "Every chain log since the first day. Every tape. Shelved by the hour."
- kestrel-duane: "You'll want to attack my face-down cards. Everyone does. Don't."
- kestrel-duane: "There's a tape in here of Wren, sitting up all night, staring at a crab on his desk."
- kestrel-duane: "I keep Wren's tape. Gloves on. Begin."
- you: "Put on the gloves."

**during**
- start → kestrel-duane: "Logged. Begin."
- signature → kestrel-duane: "My Clatter, rattling in its shell. It's never opened. That's how everyone knows what's inside."
- signature → kestrel-duane: "Listen. That rattle is my Clatter laughing inside its shell."
- reveal → kestrel-duane: "There it is."
- freeze → kestrel-duane: "Hold still."
- play:staticling → kestrel-duane: "Staticling, hissing like a bad tape. It was in the chain logs before any of this."
- player-wide → kestrel-duane: "Face-up. Brave."
- player-wide → kestrel-duane: "You showed me that card. Thank you."
- lost → kestrel-duane: "Filed."
- kill → kestrel-duane: "That card was waiting for you."
- kill → kestrel-duane: "Cold, isn't it."
- low-life [first-ever] → kestrel-duane: "…That hasn't happened in a while."
- low-life → kestrel-duane: "Timestamp that."
- player-low-life → kestrel-duane: "You attacked the cards you couldn't see."
- red-enters → kestrel-duane: "A red one. The tapes hiss when a red is in the room. Listen."
- finishing-blow → kestrel-duane: "Down. Like the rest. Logged."
- idle → kestrel-duane: "Take your time. The tapes do."

**win**
- kestrel-duane: "Logged. You beat me. Come here."
- kestrel-duane: "Staticling. The Dagling that shows up as static on a screen before you see it."
- kestrel-duane: "The catalogue says Staticling was in the chain logs months before the First crawled out."
- kestrel-duane: "I wrote that catalogue line. It's true. It isn't the whole truth."
- kestrel-duane: "This is the log from genesis day. November 2021. The chain's first day."
- kestrel-duane: "On genesis day the chain was one block wide. No miners freeing anything."
- kestrel-duane: "Read the interference line on the genesis log. Same shape as a Staticling. Exactly the same."
- kestrel-duane: "Something was already in the chain. On day one. Before any of us."
- kestrel-duane: "I haven't filed this genesis page. You are the second person to read it."
- kestrel-duane: "Wren freed the First. He lives alone now and talks to nobody."
- kestrel-duane: "I'll tell you where Wren lives. That's the last thing I'll tell you."
- you: "Read the line twice."

**loss**
- kestrel-duane: "Quiet, wasn't it. It usually is."
- kestrel-duane: "My face-down cards aren't traps. They're doors. Wait for them to open."
- kestrel-duane: "Come back when you've learned not to knock."
- you: "Again."

**rematch**
- lost-1 → kestrel-duane: "Again. The cards are face-down. They've been face-down."
- lost-3 → kestrel-duane: "You're learning. I can tell by what you don't touch."
- beaten → kestrel-duane: "You went to see Wren. I can tell."

---

## 10. Wren Achterberg — the One Who Freed the First
`id: wren-achterberg` · portrait: `assets/NpcDuelests/TheFirst_WrenAchterberg.png` · tier: ultra · unlocks: named-first (full), named-work, open-questions (all), opening · hidden until 1–9 are beaten

Voice sheet. Want: not to be asked. Tell: never touches a keyboard; hands in his pockets until he deals. Contradiction: the man who never talks about it has been waiting years for someone to ask. Rules: fewest words on the ladder; "…" boxes; present tense; never says "I freed."

**intro**
- wren-achterberg: "You've come a long way down. You're the new duelist."
- wren-achterberg: "Wren Achterberg. Duane told you where I live. Duane keeps too much."
- wren-achterberg: "I know what you want. You want the night I freed the First."
- wren-achterberg: "I don't tell that night to anyone. Duane sends someone every few seasons. They don't get past the door."
- wren-achterberg: "I'll tell you now: you're not going to like how the story ends."
- wren-achterberg: "The duel, you might like. The end of the story, you won't."
- you: "Sit. Say nothing."

**during**
- start [first-ever] → wren-achterberg: "…You came all this way. All right."
- start → wren-achterberg: "Go on. You first. I'm used to waiting."
- signature → wren-achterberg: "That's my Forgekin, hammering, never looking up. Nearly finished, I wrote once. Still true."
- signature → wren-achterberg: "Hear the Forgekin's hammer? It doesn't look up from its work. It never has."
- play:carapip → wren-achterberg: "That's not the First. Just another little three-plated Carapip. The First is at home, staring."
- play:carapace → wren-achterberg: "Carapace. Claws out, not moving an inch. It waited to grow. You should have."
- play:carapex → wren-achterberg: "Carapex, crystal shell planted. Never once stepped back. I've watched."
- freeze → wren-achterberg: "Stay."
- reveal → wren-achterberg: "It was there the whole time. They usually are."
- player-wide → wren-achterberg: "That's a deep-block card. Be kind to it."
- player-wide → wren-achterberg: "You carry that like it's light. It isn't."
- lost:carapip → wren-achterberg: "Easy. That Carapip's tucked into its shell. It's done waiting before."
- lost → wren-achterberg: "Rest."
- lost → wren-achterberg: "My Daglings don't mind. I've asked."
- kill → wren-achterberg: "Sorry. Walls don't move."
- kill → wren-achterberg: "You pushed. My wall didn't."
- low-life [first-ever] → wren-achterberg: "…Well. There it is."
- low-life → wren-achterberg: "Close. Closer than most."
- player-low-life → wren-achterberg: "Patience is the whole game. Always was."
- red-enters → wren-achterberg: "A red one. Don't hold it too close. It isn't sure yet."
- finishing-blow → wren-achterberg: "There. Now you've waited too."
- idle → wren-achterberg: "Take all the time you like. I have."

**win**
- wren-achterberg: "…"
- wren-achterberg: "All right. You beat me. You got past the door. Here."
- wren-achterberg: "The First is in the back room. A Carapip, fist-sized, three blue plates. It still lives with me."
- wren-achterberg: "The First doesn't eat. Doesn't move. For years it faced the wall, staring."
- wren-achterberg: "Then the First started turning. Slowly. A few degrees at a time."
- wren-achterberg: "The First has turned about a dozen times in all these years. I marked every one on the floor."
- wren-achterberg: "There's a Forgekin at Daglabs, hammering, never looking up. Nobody knows what it's building."
- wren-achterberg: "The First is turning toward whatever that Forgekin is building."
- wren-achterberg: "Every turn, the First faces the Forgekin's work a little more squarely. The First is patient."
- wren-achterberg: "The First isn't afraid of what's being built. It's waiting for the work to be finished."
- wren-achterberg: "That's the end of the story. I told you you wouldn't like the end."
- wren-achterberg: "Marrow told you I sat up till morning that first night. I've started again."
- you: "Stay till morning."

**loss**
- wren-achterberg: "Not yet. Come back when you can wait."
- wren-achterberg: "Make a Carapex open, don't attack its shell. And mind my Forgekin's hammer."
- you: "One more."

**rematch**
- lost-1 → wren-achterberg: "Sit. Same as before."
- lost-3 → wren-achterberg: "You keep coming back. Good. I'd started to hope you would."
- beaten → wren-achterberg: "Back again. Did you check on your Carapip? Is it staring yet?"

---

## LADDER COMPLETE
`id: complete` · plays after Wren is beaten, once

- [The First's card, face up, alone on black] Caption: *The First, three blue plates in Wren's back room, turned again last night.*
- [Slow push in] Caption: *The First is a little closer to facing the Forgekin's work.*
- [Cut to black] Caption: *Season One.*
