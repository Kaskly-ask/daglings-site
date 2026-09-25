# DAGLINGS — Campaign Dialogue (v2)

Structure for `data/campaign.json`. Each duelist: `{ id, name, title, portrait, tier, deck, unlocks, scenes }`. Scenes: `intro` (before the duel), `during` (barks, keyed by trigger), `win` (player beat them: the reveal), `loss` (player lost: no reveal), `rematch` (a pool of three, keyed by how the player's record against them stands). Lines are `{ who, text }`; `who` is the duelist id — or `ash` / `ember` for the twins — or `"you"` for the player's silent prompt lines (rendered as a choice button, not speech).

Voice rule: observations, never answers. Nobody says what DAGnight is, and nobody says where the Daglings come from. The species named here are early canon; nothing any duelist says implies the catalogue is complete. More are still coming up, and the world already knows it.

Vocabulary rule: in-world, miners pull Daglings from the tangle — third person, always. Nothing here tells the player to mine anything, and no win is framed as buying or earning value.

### The box rule

**A box is one quoted string**: one `who: "text"` speech, one cutscene caption, or one player button. The speaker's name is on the nameplate and is not counted. A duet bullet (the twins, `ash: "…" / ember: "…"`) is two boxes, one per speaker, shown in turn.

**A box is at most two lines of 38 characters**, measured exactly like this — the build lint implements this definition and nothing looser:

1. Count characters as Unicode code points. `…` is one character; `—` is one character.
2. Split the text on spaces. A word is everything between spaces, punctuation and attached dashes included (`Together—` is one word). There is no hyphenation and no break inside a word.
3. Wrap greedily: each line takes the next word while the line, with one space between words, stays at or under 38 characters; otherwise the word starts a new line.
4. The box passes if and only if it wraps into **at most 2 lines**. A single word over 38 characters fails.
5. **A box never ends on a comma.** A box whose trimmed text ends in `,` fails, however short it is: a box is a whole thought, and a comma says the thought goes on in the next one.

So 77 characters (38 + space + 38) is the ceiling, but not the test: a 70-character box whose words fall badly can wrap to three lines and fails. A player button is also held to **six words or fewer**.

Where a win-scene line broke this rule, it was split across boxes at a sentence boundary without changing a word, with one exception: Odile's lead, where one comma moved so that no box ends on one.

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
`id: opening` · plays once, before the ladder is first shown · no dialogue, captions only

1. [DAG canvas running, narrow, one block wide, slow] Caption: *November, 2021. One block a second. Most of them alone.*
2. [A column resolves; one block in it pulses, wrong] Caption: *A width-three block. It weighed wrong.*
3. [Block cracks open; teal light; a small plated silhouette lifts out and settles] Caption: *Something in it moved.*
4. [The Carapip card front slides in, face up, glowing] Caption: *It set its shell down. And waited.*
5. [Canvas widens to 10, 16; blocks stream; silhouettes flicker in the tangle] Caption: *The chain ran wide. More came up.*
6. [Cut to black; the word DAGNIGHT resolves in teal] Caption: *We had to call it something.*
7. [Ladder screen fades in behind] Caption: *Nine people were there. One of them freed the First. Find them.*

---

## 1. Pell — Jar Keeper
`id: pell` · portrait: `assets/NpcDuelests/LabTech_Pell.png` · tier: easy · unlocks: 012, 013, 023

**intro**
- pell: "Oh! You're the new one."
- pell: "Don't mind the noise, that's just the jar. They're always like this."
- pell: "Well. Almost always."
- pell: "An old miner visits the jar sometimes. Never says a word. Neither do they."
- pell: "Nobody ever wants to duel intake."
- pell: "Come on, I've got a deck. It's mostly Pinchills."
- you: "Let's go."

**during**
- start → pell: "Right! Pinchills first. Pinchills are always first."
- signature → pell: "It's watching you. It watches everyone. I've stopped minding."
- signature → pell: "Nobody's ever seen one blink. I've checked. A lot."
- play:pinchill → pell: "Careful, that one's Dennis."
- player-wide → pell: "Oh, that's a big one. Where did you— never mind."
- player-wide → pell: "Wow. That came from somewhere wide. Can I hold it after?"
- lost:pinchill → pell: "He'll be back. They always come back. Into the jar, I mean."
- lost → pell: "Oh no. Oh, that's fine. That's in the paperwork."
- lost → pell: "Okay, that one's going in the report. Gently."
- kill → pell: "Sorry! Sorry. They pinch. It's not personal."
- kill → pell: "Cold, right? You get used to it. I didn't, but you might."
- low-life [first-ever] → pell: "Okay, okay. You're good at this. That's fine. That's fine."
- low-life → pell: "Oh, I'm losing. I'm actually losing. At intake!"
- player-low-life → pell: "Are you all right? You can stop. You don't have to stop."
- red-enters → pell: "A red one. The jar just went all quiet. No— no, it's back."
- finishing-blow → pell: "Pinchills win! Sorry. They always want me to say that."
- idle → pell: "Take your time. I'll just… talk to the jar."

**win**
- pell: "Ha! Fine. You found something. It isn't the card. Something better."
- pell: "You know the jar noise? All the little arguments?"
- pell: "Right before the chain runs wide, they stop. All of them. At once."
- pell: "Before the Kiwatts crackle. Before the rigs know."
- pell: "Just… quiet. Like they heard it first."
- pell: "Anyway. Marrow's on the narrow stretch."
- pell: "He won't want to talk to you. Go anyway."

**loss**
- pell: "Aw. The Pinchills got you. Don't feel bad, they're mean."
- pell: "Tip: the face-down ones bite. And they hate anything that crackles."
- pell: "Come back, I'm always here. Literally, they don't let me leave."
- you: "Again."

**rematch**
- lost-1 → pell: "Back for the jar? Dennis missed you."
- lost-3 → pell: "You again! I'm rooting for you. Don't tell the jar."
- beaten → pell: "Back at intake! Marrow says you're all right. From him, that's a lot."

---

## 2. Marrow Vey — Width-Two Miner
`id: marrow-vey` · portrait: `assets/NpcDuelests/Miner_MarrowVey.png` · tier: easy · unlocks: field-notes¶1, 033, 014, 011

**intro**
- marrow-vey: "Pell sent you. Course he did."
- marrow-vey: "Small blocks, small catches. You know where you stand with a width-two."
- marrow-vey: "Nobody's ever been surprised by a Rublet."
- marrow-vey: "I owe an old hand a pick. He won't take it back. Says he's finished."
- marrow-vey: "You people keep reaching deeper. One day something's going to reach back."
- marrow-vey: "Deal."
- you: "Deal."

**during**
- start → marrow-vey: "Walls first. Always walls first."
- signature → marrow-vey: "Thumper. Breaks things on the way in. Honest about it."
- signature → marrow-vey: "Another Thumper. Mind the rubble."
- play:rublet → marrow-vey: "Eats a pebble a day. Keeps the ones it likes. Sensible."
- guard → marrow-vey: "Sit tight."
- attacked-direct → marrow-vey: "Hnh. You'd have lost that at width ten."
- player-wide → marrow-vey: "Wide one. Hope you know what it's thinking."
- player-wide → marrow-vey: "That came from deep. It knows it, too."
- lost → marrow-vey: "Hnh. Plenty more rock."
- lost → marrow-vey: "Walls come down. You build another."
- kill → marrow-vey: "That's a wall doing its job."
- kill → marrow-vey: "Should've stayed narrow."
- low-life [first-ever] → marrow-vey: "…Huh. Been a while since anyone got through."
- low-life → marrow-vey: "Still standing. Barely counts."
- player-low-life → marrow-vey: "See? Nothing fancy. Just walls."
- red-enters → marrow-vey: "Red. Should've been left where it was."
- finishing-blow → marrow-vey: "That's the narrow stretch for you. Steady."
- idle → marrow-vey: "No rush. Rock's patient. So am I."

**win**
- marrow-vey: "…All right. All right. You're not stupid, at least."
- marrow-vey: "I was there. The night it came up. Two stations down from him."
- marrow-vey: "Didn't see it come free. Heard him stop typing, is all."
- marrow-vey: "Just stopped. Then one line, and he sat there till morning."
- marrow-vey: "Nobody who was there talks about it."
- marrow-vey: "Now you know why I work the narrow stretch."
- marrow-vey: "Rask runs the fast rigs. She'll talk your ear off. Go."

**loss**
- marrow-vey: "Told you. Walls."
- marrow-vey: "Guard walls don't care how many you send. Bring something with roots."
- marrow-vey: "Come back when you've learned to wait."
- you: "Again."

**rematch**
- lost-1 → marrow-vey: "Again? Fine. Same walls."
- lost-3 → marrow-vey: "You keep coming back. I'll allow it. Same walls, mind."
- beaten → marrow-vey: "Rask still talking? Figured. Sit, if you want. Walls are quiet."

---

## 3. Odile Rask — Rig Operator
`id: odile-rask` · portrait: `assets/NpcDuelests/RigOperator_OdileRask.png` · tier: medium · unlocks: 019, 021, 029, 028

**intro**
- odile-rask: "Ten a second. You know what that does to a person?"
- odile-rask: "Makes them fast."
- odile-rask: "Everything I own runs hot and none of it waits. Neither do I."
- odile-rask: "Hear that? That's the bird. It knows something's coming. Let's go."
- you: "Go."

**during**
- start → odile-rask: "Clock's running. Figuratively. Go."
- signature → odile-rask: "Hear that crackle? Something's coming."
- signature → odile-rask: "Two birds. Twice the warning. Half the patience."
- rush → odile-rask: "No waiting."
- play:coaxolotl → odile-rask: "It'll plug into anything. Smiles the whole time. Don't let it near the rig."
- play:staticling → odile-rask: "Hm. Didn't put that one in the deck. Anyway."
- player-wide → odile-rask: "Big. Slow. I'll be done before it wakes up."
- player-wide → odile-rask: "Wide one! Bird didn't warn me. Rude."
- lost → odile-rask: "Next."
- lost → odile-rask: "Gone. Fine. Faster than replacing a fan."
- kill → odile-rask: "Too slow."
- kill → odile-rask: "Blink and it's gone. You blinked."
- low-life [first-ever] → odile-rask: "Okay. You're faster than you look."
- low-life → odile-rask: "Wait. Wait. Don't— fine. Go."
- player-low-life → odile-rask: "Almost done. Try to keep up."
- red-enters → odile-rask: "Red. The rig just dropped a frame. They always do that."
- finishing-blow → odile-rask: "Throughput. That's the whole secret."
- idle → odile-rask: "Any day now. The bird's ageing."

**win**
- odile-rask: "Fine, fine, fine. You want the thing? Here's the thing."
- odile-rask: "Four point two seconds."
- odile-rask: "That's the bird's lead. It crackles."
- odile-rask: "Four point two seconds later, the width starts to climb."
- odile-rask: "Every time. To the second."
- odile-rask: "The chain doesn't know it's about to run wide. The bird does. Tell me how."
- odile-rask: "Varga's next. She's slow. On purpose. It's worse than it sounds."

**loss**
- odile-rask: "Too slow. Not your fault. Everyone is."
- odile-rask: "Walls ruin my whole day. Ground ones worst. You didn't hear that."
- you: "One more."

**rematch**
- lost-1 → odile-rask: "Again. Faster this time. Go."
- lost-3 → odile-rask: "You're getting quicker. Don't tell the bird I said so."
- beaten → odile-rask: "Varga still measuring things? Tell her the bird says hurry."

---

## 4. Dr. Ilse Varga — Tunnel Cartographer
`id: ilse-varga` · portrait: `assets/NpcDuelests/Cartographer_IlseVarga.png` · tier: medium · unlocks: 034, 035, open-questions¶5

**intro**
- ilse-varga: "Rask sent you. She tells everyone I have a map. I do."
- ilse-varga: "One line on this map isn't mine. Initials W.A. In pencil."
- ilse-varga: "You're going to attack my walls. Everyone does."
- ilse-varga: "Take your time. I have a great deal of it."
- you: "Begin."

**during**
- start → ilse-varga: "Begin. I'll note the time."
- signature → ilse-varga: "Straight lines. Always straight. I've measured."
- signature → ilse-varga: "Another. Facing the same way. They always are."
- guard → ilse-varga: "Not that one."
- play:rublet → ilse-varga: "It's choosing rocks. It hasn't started digging yet. It will."
- shift → ilse-varga: "Harder than it looked. They usually are."
- double-team → ilse-varga: "Two on one. Sensible. It won't be enough."
- player-wide → ilse-varga: "A wide one. I'd like to measure it afterwards."
- player-wide → ilse-varga: "Large. Large isn't the same as deep."
- lost → ilse-varga: "Noted."
- lost → ilse-varga: "One wall. I have others."
- kill → ilse-varga: "You left it facing the wrong way."
- low-life [first-ever] → ilse-varga: "Interesting. Note the time."
- low-life → ilse-varga: "Recalculating."
- player-low-life → ilse-varga: "The arithmetic isn't in your favour."
- red-enters → ilse-varga: "Red. The compass drifted a degree. It does that."
- finishing-blow → ilse-varga: "The end of the line. Straight, as usual."
- idle → ilse-varga: "Take your time. I'm used to it."

**win**
- ilse-varga: "Adequate. Better than adequate. Very well."
- ilse-varga: "The tunnels all point the same way."
- ilse-varga: "You've read that. They read it off my map. What I didn't write is the angle."
- ilse-varga: "They're converging."
- ilse-varga: "Two seasons ago, four degrees between the outermost pair."
- ilse-varga: "Last season, one and a half."
- ilse-varga: "Do the arithmetic. Then don't."
- ilse-varga: "Halloran is next. He's tired. Don't mistake that for slow."

**loss**
- ilse-varga: "Walls. As predicted."
- ilse-varga: "Leave my face-down pebbles. Turning one over only hardens it."
- ilse-varga: "Come back when you've read the rules page."
- you: "Again."

**rematch**
- lost-1 → ilse-varga: "Again. The map hasn't changed. Neither have my walls."
- lost-3 → ilse-varga: "You're closer each time. I've been measuring. Sit."
- beaten → ilse-varga: "Halloran asked after you. He doesn't ask after anyone."

---

## 5. Halloran — Width-Thirteen Miner
`id: halloran` · portrait: `assets/NpcDuelests/RedMiner_Halloran.png` · tier: hard · unlocks: named-rejected, field-notes¶4, 007, 008, 009 · red variant background

**intro**
- halloran: "Reds. Everyone wants one. Nobody wants to work one."
- halloran: "You know what a red block is?"
- halloran: "It's the one the chain almost didn't keep. Almost."
- halloran: "It's still there, at the edge, and the ledger's still not sure about it."
- halloran: "One old hand walked off the rigs for good. I used to think he was soft."
- halloran: "I've got one in this deck. Watch what it does."
- you: "Watch."

**during**
- start → halloran: "Fine. Let's get it over with."
- signature → halloran: "Ledger didn't want this one either."
- signature → halloran: "There it is. It won't settle. Never has."
- play:megabyte → halloran: "Small enough to carry. Hot enough to regret it."
- burn → halloran: "Straight past your walls. Heat does that."
- reveal → halloran: "Thought so."
- player-wide → halloran: "Wide one. Somebody lost a night's sleep for that."
- player-wide → halloran: "That's heavy. Hope it's on your side."
- lost:terrorbyte → halloran: "It'll turn up. Things like that turn up."
- lost → halloran: "Yeah. They go."
- kill → halloran: "Sorry. No, I'm not."
- kill → halloran: "Hot, wasn't it."
- low-life [first-ever] → halloran: "Yeah. Yeah, all right."
- low-life → halloran: "Not done. Tired's not done."
- player-low-life → halloran: "Almost there. For one of us."
- red-enters → halloran: "Another red. The ledger's having a bad day."
- finishing-blow → halloran: "That's it. Go get some sleep. I won't."
- idle → halloran: "Take your time. I'm not going anywhere. Evidently."

**win**
- halloran: "…Fourth try. That's the part everyone knows."
- halloran: "The ledger refused it three times."
- halloran: "Nobody asks about the gap."
- halloran: "Between the third and the fourth, I walked away. An hour."
- halloran: "Came back and the tangle had loosened by itself."
- halloran: "I didn't free it. I was in the corridor. It decided."
- halloran: "Tam's next. He'll ask you to stop. Beat him anyway."

**loss**
- halloran: "Reds don't lose clean. Neither do I. Come back."
- halloran: "Burn goes round your walls. Bring something cold and keep your life up."
- you: "One more."

**rematch**
- lost-1 → halloran: "Still here. So's it."
- lost-3 → halloran: "You keep coming back. I know how that goes. Sit."
- beaten → halloran: "Tam'll try to talk you out of it. Let him try."

---

## 6. Brother Tam — Leave-It Faction
`id: brother-tam` · portrait: `assets/NpcDuelests/Monk_BrotherTam.png` · tier: hard · unlocks: field-notes¶2, 022, 015, 020

**intro**
- brother-tam: "I don't hate them. I want to be clear about that first."
- brother-tam: "I think we should stop. Those aren't the same thing."
- brother-tam: "The man who freed the First. I blame him, and I pray for him. Both."
- brother-tam: "You've beaten five people. Most of them think reaching deeper is fine."
- brother-tam: "I'd like to show you what it costs. Slowly."
- you: "Show me."

**during**
- start → brother-tam: "Sit comfortably. This takes a while."
- signature → brother-tam: "It can't tell which quills are its own. Neither can you."
- signature → brother-tam: "Mind the quills. It doesn't mean it. Mostly."
- drain → brother-tam: "Slower, now."
- play:sapsik → brother-tam: "It taps. Whatever it taps runs slower. Nobody's found where it goes."
- play:gravern → brother-tam: "It grew the lid first. Then dug the tunnel to fit. Think about that order."
- player-wide → brother-tam: "That came from very deep. Did anyone ask if it wanted to?"
- player-wide → brother-tam: "Wider every season. You see what I mean."
- lost → brother-tam: "Let it go. That's rather the point."
- lost → brother-tam: "Rest, then."
- kill → brother-tam: "I'm sorry. I did warn you it costs."
- kill → brother-tam: "Put it down gently. It's done enough."
- low-life [first-ever] → brother-tam: "…Hm. Perhaps I'm the one being taught."
- low-life → brother-tam: "Patience. Mine, this time."
- player-low-life → brother-tam: "You can't spend what you don't have. That's the whole lesson."
- red-enters → brother-tam: "Red. Even the ledger didn't want that one. Listen to it."
- finishing-blow → brother-tam: "Enough. Enough now. Rest."
- idle → brother-tam: "Take the time. It's the only thing here that's free."

**win**
- brother-tam: "Well. You've made your point, and made it politely. So I'll make mine."
- brother-tam: "We keep count. Per run, per width, every season."
- brother-tam: "The ratio is climbing. Same width, more Daglings, season over season."
- brother-tam: "Faster than the chain's own growth explains."
- brother-tam: "Either the chain is reaching further at the same width."
- brother-tam: "Or they're coming to meet it."
- brother-tam: "I'd prefer the first. I don't believe it."
- brother-tam: "The Colts are next. There are two of them. Be patient with both."

**loss**
- brother-tam: "Don't be sorry. Most people want more than they can hold."
- brother-tam: "Whatever you save, my Sapsiks take. Spend it while it's yours."
- you: "One more."

**rematch**
- lost-1 → brother-tam: "Again? Sit. I'll be as patient as before."
- lost-3 → brother-tam: "You keep returning. I'd hoped you would. Don't tell anyone."
- beaten → brother-tam: "The Colts wrote to ask about you. Be gentle with them. They won't."

---

## 7. Ash and Ember Colt — the Twins
`id: colt-twins` · portrait: `assets/NpcDuelests/Twins_AshEmberColt.png` · tier: hard · unlocks: field-notes¶5, 025, 026, 017

Two voices, one pool. **Ash** grins: short, bright, delighted by everything, thinks it's all sweet. **Ember** doesn't: flat, watchful, finishes Ash's sentences and corrects them. Every speech names its speaker.

**intro**
- ash: "Oh good. A new one."
- ember: "Tam wrote ahead. He's worried about you."
- ash: "Tam says there's an old miner nobody duels."
- ember: "We'd duel him."
- ember: "We're working on it."
- ash: "We don't take turns."
- ember: "We take yours."
- you: "Both of you, then."

**during**
- start → ash: "Ready?" / ember: "Always."
- signature → ember: "It's still building. It won't say what."
- signature → ash: "Look how busy it is!"
- double-team → ash: "Together—" / ember: "—now."
- double-team → ember: "Two again." / ash: "Two's our favourite number."
- play:kindling → ash: "Sleeps in a lantern. Warm for days. Sweet, isn't it?"
- play:forgeling → ember: "It's making parts. For what, it hasn't said."
- player-wide → ash: "Ooh. Can we pet it?" / ember: "No."
- player-wide → ember: "Deep one. Things that deep come up busy."
- lost:kindling → ember: "…The other one just woke up. Did you feel that?"
- lost → ash: "Aw."
- lost → ember: "Don't. We'll mourn later."
- kill → ash: "Sorry! Not sorry." / ember: "Ash."
- kill → ember: "One down."
- low-life [first-ever] → ash: "Ember." / ember: "I know."
- low-life → ember: "Ash. Focus." / ash: "I am focused!"
- player-low-life → ash: "Nearly!" / ember: "Don't say nearly."
- red-enters → ember: "Red. Both Kindlings just turned to look." / ash: "Rude of them."
- finishing-blow → ash: "Ta-da!" / ember: "We don't say ta-da."
- idle → ember: "Take your time." / ash: "Don't take your time!"

**win**
- ash: "That's… fine. That's fine. Ember?"
- ember: "Tell them."
- ash: "We've got two Kindlings, from the same block. Same knot."
- ash: "They sleep in the same lantern."
- ember: "And they wake at the same instant. Every time."
- ember: "Different rooms, different floors. We tested it across the whole building."
- ash: "It's sweet."
- ember: "It's a signal. Something's calling roll."
- ash: "Okoro's next. She freed the gold one."
- ash: "She'll tell you about it whether you win or not."

**loss**
- ash: "Told you." / ember: "You did."
- ash: "Whatever you do, don't bring anything with Guard."
- ember: "Ash."
- you: "One more."

**rematch**
- lost-1 → ash: "Again!" / ember: "Together."
- lost-3 → ember: "We're rooting for you." / ash: "Quietly."
- beaten → ash: "Is Okoro still loud?" / ember: "Louder."

---

## 8. Seraphine Okoro — Crescendo Miner
`id: seraphine-okoro` · portrait: `assets/NpcDuelests/CrescendoMiner_SeraphineOkoro.png` · tier: ultra · unlocks: named-gauge, 030, 031, 016 · gold frame

**intro**
- seraphine-okoro: "May the fifth. Two thousand twenty-five."
- seraphine-okoro: "One block a second to ten. You weren't there."
- seraphine-okoro: "I was. Everything I own came up that afternoon, and it all came up angry."
- seraphine-okoro: "People ask who the best miner alive is. Wrong question. Ask who quit."
- seraphine-okoro: "This deck has no defence. None. I've never needed it. Try me."
- you: "Try."

**during**
- start → seraphine-okoro: "Lights up. Let's give them a show."
- signature → seraphine-okoro: "Every gauge past the line. That's how I like them."
- signature → seraphine-okoro: "Gilded, pinned, and furious. My favourite."
- attacked-direct → seraphine-okoro: "That's the afternoon, right there."
- play:prismek → seraphine-okoro: "Every scale's a screen. Every screen's lying. Watch it, not me."
- play:galvin → seraphine-okoro: "Running hotter than it needs to. On purpose. I raised it that way."
- player-wide → seraphine-okoro: "Ooh. Now that's an entrance."
- player-wide → seraphine-okoro: "Big! Good. I hate hitting small things."
- lost → seraphine-okoro: "Glorious. Next!"
- lost → seraphine-okoro: "Worth it."
- kill → seraphine-okoro: "Encore?"
- low-life [first-ever] → seraphine-okoro: "Oh, you're good. Fine. Fine!"
- low-life → seraphine-okoro: "Now it's a show."
- player-low-life → seraphine-okoro: "Hold still. This is the good part."
- red-enters → seraphine-okoro: "A red! Look at that. The whole room just leaned."
- finishing-blow → seraphine-okoro: "Curtain."
- idle → seraphine-okoro: "Take your time. I'll hold the pose."

**win**
- seraphine-okoro: "Ha! Nobody does that. Nobody. Sit down. You did that."
- seraphine-okoro: "The Gauge leans. Toward the wide runs. You've read it."
- seraphine-okoro: "Here's what I checked twice and then stopped checking."
- seraphine-okoro: "It leans before the run."
- seraphine-okoro: "Before the blocks exist. I matched it to the logs."
- seraphine-okoro: "It turns toward blocks that haven't been mined yet."
- seraphine-okoro: "It's not feeling the chain. It's feeling what the chain's about to do."
- seraphine-okoro: "Duane's in the archive. Nobody goes in there. Go in there."

**loss**
- seraphine-okoro: "Glass cannons. You knew."
- seraphine-okoro: "Everything I own hits like a truck and folds like paper. Block, and hit back."
- seraphine-okoro: "Come back when you can take a hit."
- you: "Again."

**rematch**
- lost-1 → seraphine-okoro: "Again? Good. I hate winning quietly."
- lost-3 → seraphine-okoro: "Keep coming. I want to be there the day you do it."
- beaten → seraphine-okoro: "Duane still hiding in the archive? Go and knock."

---

## 9. Kestrel Duane — the Archivist
`id: kestrel-duane` · portrait: `assets/NpcDuelests/Archivist_KestrelDuane.png` · tier: ultra · unlocks: named-first (part), field-notes¶7, 001, 002, 003, 024, open-questions¶2

**intro**
- kestrel-duane: "You'll want to attack the ones you can't see."
- kestrel-duane: "Everyone does."
- kestrel-duane: "There's a tape in the archive of a man sitting. All night. I keep it."
- kestrel-duane: "Go on."
- you: "…Go on."

**during**
- start → kestrel-duane: "Mm."
- signature → kestrel-duane: "It's never opened. That's how everyone knows what's inside."
- signature → kestrel-duane: "Listen. That's it laughing."
- reveal → kestrel-duane: "There it is."
- freeze → kestrel-duane: "Hold still."
- play:staticling → kestrel-duane: "It was in the logs before any of this. I've watched the tapes."
- player-wide → kestrel-duane: "Face-up. Brave."
- player-wide → kestrel-duane: "You showed me that one. Thank you."
- lost → kestrel-duane: "Filed."
- kill → kestrel-duane: "That one was waiting."
- kill → kestrel-duane: "Cold, isn't it."
- low-life [first-ever] → kestrel-duane: "…That hasn't happened in a while."
- low-life → kestrel-duane: "Hm."
- player-low-life → kestrel-duane: "You attacked the ones you couldn't see."
- red-enters → kestrel-duane: "Red. The tapes hiss when one's in the room. Listen."
- finishing-blow → kestrel-duane: "Down. Like the rest."
- idle → kestrel-duane: "Take your time. The tapes do."

**win**
- kestrel-duane: "…You didn't attack the ones you couldn't see. That's new."
- kestrel-duane: "The page says Staticling was in the logs months before the First."
- kestrel-duane: "I wrote that line. It's true. It isn't the whole of it."
- kestrel-duane: "I have interference in the genesis logs. November 2021."
- kestrel-duane: "Day one. Width one. There was nothing to catch anything."
- kestrel-duane: "It was already here. Waiting for us to build the window."
- kestrel-duane: "The one who freed the First doesn't come here. Doesn't talk."
- kestrel-duane: "I'll tell you where. That's the last thing I'll tell you."

**loss**
- kestrel-duane: "Quiet, wasn't it. It usually is."
- kestrel-duane: "The face-down ones aren't traps. They're doors. Wait for them to open."
- kestrel-duane: "You attacked what you couldn't see. Come back when you've learned not to."
- you: "Again."

**rematch**
- lost-1 → kestrel-duane: "Again. The cards are down. They've been down."
- lost-3 → kestrel-duane: "You're learning. I can tell by what you don't touch."
- beaten → kestrel-duane: "You went to see him. I can tell."

---

## 10. Wren Achterberg — the One Who Freed the First
`id: wren-achterberg` · portrait: `assets/NpcDuelests/TheFirst_WrenAchterberg.png` · tier: ultra · unlocks: named-first (full), named-work, open-questions (all), opening · hidden until 1–9 are beaten

**intro**
- wren-achterberg: "Sit."
- wren-achterberg: "I don't do this often."
- wren-achterberg: "Duane sends one every few seasons and most of them don't get past the door."
- wren-achterberg: "I'll tell you now: you're not going to like the end of it."
- wren-achterberg: "Not the duel. The end of it."
- you: "I've met all nine."

**during**
- start [first-ever] → wren-achterberg: "…You came all this way. All right."
- start → wren-achterberg: "Go on. You first. I'm used to waiting."
- signature → wren-achterberg: "Nearly finished. That's what I wrote. Still true."
- signature → wren-achterberg: "The hammer. It doesn't look up. It never has."
- play:carapip → wren-achterberg: "That's not it. That's one of them. It's at home."
- play:carapace → wren-achterberg: "It waited. You should have."
- play:carapex → wren-achterberg: "Never once stepped back. Not one of them. I've watched."
- freeze → wren-achterberg: "Stay."
- reveal → wren-achterberg: "It was there the whole time. They usually are."
- player-wide → wren-achterberg: "That's a deep one. Be kind to it."
- player-wide → wren-achterberg: "You carry that like it's light. It isn't."
- lost:carapip → wren-achterberg: "Easy. It's done waiting before."
- lost → wren-achterberg: "Rest."
- lost → wren-achterberg: "They don't mind. I've asked."
- kill → wren-achterberg: "Sorry. Walls don't move."
- kill → wren-achterberg: "You pushed. It didn't."
- low-life [first-ever] → wren-achterberg: "…Well. There it is."
- low-life → wren-achterberg: "Close. Closer than most."
- player-low-life → wren-achterberg: "Patience. It's the whole game. Always was."
- red-enters → wren-achterberg: "A red. Don't hold it too close. It isn't sure yet."
- finishing-blow → wren-achterberg: "There. Now you've waited too."
- idle → wren-achterberg: "Take all the time you like. I have."

**win**
- wren-achterberg: "All right. You got past the door. Here."
- wren-achterberg: "It turns. A dozen times in all these years."
- wren-achterberg: "I plotted every one, long before Daglabs thought to."
- wren-achterberg: "It's not pointing at nothing. It's pointing at the corner. At the work."
- wren-achterberg: "It's been watching that thing get built since before the thing existed."
- wren-achterberg: "Every turn, a little closer to facing it square."
- wren-achterberg: "And it's patient about it. That's the part that keeps me up."
- wren-achterberg: "It's not afraid of what's being built."
- wren-achterberg: "It's waiting for it to be finished."
- wren-achterberg: "That's the end of it. I told you you wouldn't like it."
- wren-achterberg: "Go on. Go home. Check on yours."

**loss**
- wren-achterberg: "Not yet. Come back when you can wait."
- wren-achterberg: "You won't break a shell. Make it open instead. And mind the hammer."
- you: "One more."

**rematch**
- lost-1 → wren-achterberg: "Sit. Same as before."
- lost-3 → wren-achterberg: "You keep coming back. Good. I'd started to hope you would."
- beaten → wren-achterberg: "Back again. Did you check on yours?"

---

## LADDER COMPLETE
`id: complete` · plays after Wren is beaten, once

- [The First's card, face up, alone on black] Caption: *It turned again last night.*
- [Slow push in] Caption: *A little closer to square.*
- [Cut to black] Caption: *Season One.*
