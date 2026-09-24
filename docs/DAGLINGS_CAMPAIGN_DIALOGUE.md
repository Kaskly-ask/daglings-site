# DAGLINGS — Campaign Dialogue (v1)

Structure for `data/campaign.json`. Each duelist: `{ id, name, title, portrait, tier, deck, unlocks, scenes }`. Scenes: `intro` (before the duel, an array of lines), `during` (keyed by trigger), `win` (player beat them: the reveal), `loss` (player lost: no reveal), `rematch` (intro on a later attempt). Lines are `{ who, text }`; `who` is the duelist id or `"you"` for the player's silent prompt lines (rendered as a choice button, not speech).

During-triggers the engine should expose (map to whatever the log/events layer emits): `play:<species>` (they play that species), `signature` (they play their deck's marked signature card), `lost:<species>` (that card of theirs is destroyed), `attacked-direct` (their life takes a direct hit), `low-life` (their life ≤ 15, fires once), `player-low-life` (yours ≤ 15, fires once), `double-team` (they double-team), `rush` (they Rush), `reveal` (their face-down card is revealed), `freeze` / `drain` / `guard` (they use that primitive). Each during line fires at most once per duel.

Voice rule: observations, never answers. Nobody says what DAGnight is.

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
- pell: "Oh! You're the new one. Don't mind the noise, that's just the jar. They're always like this."
- pell: "Well. Almost always."
- pell: "Nobody ever wants to duel intake. Come on, I've got a deck. It's mostly Pinchills."
- you: "Let's go."

**during**
- play:pinchill → pell: "Careful, that one's Dennis."
- lost:pinchill → pell: "He'll be back. They always come back. Into the jar, I mean."
- play:barrelice → pell: "It's watching you. It watches everyone. I've stopped minding."
- low-life → pell: "Okay, okay. You're good at this. That's fine. That's fine."

**win**
- pell: "Ha! Fine. You earned something. Not a card. Something better."
- pell: "You know the jar noise? All the little arguments? Right before the chain runs wide, they stop. All of them. At once."
- pell: "Before the Kiwatts crackle. Before the rigs know. Just… quiet. Like they heard it first."
- pell: "Anyway. Marrow's on the narrow stretch. He won't want to talk to you. Go anyway."

**loss**
- pell: "Aw. The Pinchills got you. Don't feel bad, they're mean. Come back, I'm always here. Literally, they don't let me leave."

**rematch**
- pell: "Back for the jar? Dennis missed you."

---

## 2. Marrow Vey — Width-Two Miner
`id: marrow-vey` · portrait: `assets/NpcDuelests/Miner_MarrowVey.png` · tier: easy · unlocks: field-notes¶1, 033, 014, 011

**intro**
- marrow-vey: "Pell sent you. Course he did."
- marrow-vey: "Small blocks, small catches. You know where you stand with a width-two. Nobody's ever been surprised by a Rublet."
- marrow-vey: "You people keep reaching deeper. One day something's going to reach back. Deal."
- you: "Deal."

**during**
- play:rublet → marrow-vey: "Eats a pebble a day. Keeps the ones it likes. Sensible."
- guard → marrow-vey: "Sit tight."
- attacked-direct → marrow-vey: "Hnh. You'd have lost that at width ten."
- player-low-life → marrow-vey: "See? Nothing fancy. Just walls."

**win**
- marrow-vey: "…All right. All right. You're not stupid, at least."
- marrow-vey: "I was there. The night it came up. Two stations down from him."
- marrow-vey: "Didn't see it come free. Heard him stop typing, is all. Just stopped. Then one line, and he sat there till morning."
- marrow-vey: "Nobody who was there talks about it. Now you know why I work the narrow stretch."
- marrow-vey: "Rask runs the fast rigs. She'll talk your ear off. Go."

**loss**
- marrow-vey: "Told you. Walls. Come back when you've learned to wait."

**rematch**
- marrow-vey: "Again? Fine. Same walls."

---

## 3. Odile Rask — Rig Operator
`id: odile-rask` · portrait: `assets/NpcDuelests/RigOperator_OdileRask.png` · tier: medium · unlocks: 019, 021, 029, 028

**intro**
- odile-rask: "Ten a second. You know what that does to a person?"
- odile-rask: "Makes them fast. Everything I own runs hot and none of it waits. Neither do I."
- odile-rask: "Hear that? That's the bird. It knows something's coming. Let's go."
- you: "Go."

**during**
- play:kiwatt → odile-rask: "Hear that crackle? Something's coming."
- rush → odile-rask: "No waiting."
- play:coaxolotl → odile-rask: "It'll plug into anything. Smiles the whole time. Don't let it near the rig."
- play:staticling → odile-rask: "Hm. Didn't put that one in the deck. Anyway."
- low-life → odile-rask: "Okay. You're faster than you look."

**win**
- odile-rask: "Fine, fine, fine. You want the thing? Here's the thing."
- odile-rask: "Four point two seconds."
- odile-rask: "That's the bird's lead. It crackles, and four point two seconds later the width starts to climb. Every time. To the second."
- odile-rask: "The chain doesn't know it's about to run wide. The bird does. Tell me how."
- odile-rask: "Tam's next. He's calm. It's worse than it sounds."

**loss**
- odile-rask: "Too slow. Not your fault. Everyone is."

**rematch**
- odile-rask: "Again. Faster this time. Go."

---

## 4. Brother Tam — Leave-It Faction
`id: brother-tam` · portrait: `assets/NpcDuelests/Monk_BrotherTam.png` · tier: medium · unlocks: field-notes¶2, 022, 015, 020

**intro**
- brother-tam: "I don't hate them. I want to be clear about that first."
- brother-tam: "I think we should stop. Those aren't the same thing."
- brother-tam: "You've beaten three people who think reaching deeper is fine. I'd like to show you what it costs. Slowly."
- you: "Show me."

**during**
- drain → brother-tam: "Slower, now."
- play:sapsik → brother-tam: "It taps. Whatever it taps runs slower afterward. Nobody's found where it goes."
- play:gravern → brother-tam: "It grew the lid first. Then dug the tunnel to fit. Think about that order."
- player-low-life → brother-tam: "You can't spend what you don't have. That's the whole lesson."
- low-life → brother-tam: "…Hm. Perhaps I'm the one being taught."

**win**
- brother-tam: "Well. You've made your point, and made it politely. So I'll make mine."
- brother-tam: "We keep count. Per run, per width, every season."
- brother-tam: "The ratio is climbing. Same width, more Daglings, season over season. Faster than the chain's own growth explains."
- brother-tam: "Either the chain is reaching further at the same width. Or they're coming to meet it."
- brother-tam: "I'd prefer the first. I don't believe it. Halloran's on the red rigs. Be careful what you ask him."

**loss**
- brother-tam: "You spent everything early. Most do. Come back when you've learned to hold something back."

**rematch**
- brother-tam: "Again? Sit. I'll be as patient as before."

---

## 5. Halloran — Width-Thirteen Miner
`id: halloran` · portrait: `assets/NpcDuelests/RedMiner_Halloran.png` · tier: hard · unlocks: named-rejected, field-notes¶4, 007, 008, 009 · red variant background

**intro**
- halloran: "Reds. Everyone wants one. Nobody wants to work one."
- halloran: "You know what a red block is? It's the one the chain almost didn't keep. Almost. It's still there, at the edge, and the ledger's still not sure about it."
- halloran: "I've got one in this deck. Watch what it does."
- you: "Watch."

**during**
- signature → halloran: "Ledger didn't want this one either."
- lost:terrorbyte → halloran: "It'll turn up. Things like that turn up."
- play:megabyte → halloran: "Small enough to carry. Hot enough to regret it."
- reveal → halloran: "Thought so."
- low-life → halloran: "Yeah. Yeah, all right."

**win**
- halloran: "…Fourth try. That's the part everyone knows. The ledger refused it three times."
- halloran: "Nobody asks about the gap."
- halloran: "Between the third and the fourth, I walked away. An hour. Came back and the tangle had loosened by itself."
- halloran: "I didn't free it. I was in the corridor. It decided."
- halloran: "Varga's got the maps. She won't show you. Beat her anyway."

**loss**
- halloran: "Reds don't lose clean. Neither do I. Come back."

**rematch**
- halloran: "Still here. So's it."

---

## 6. Dr. Ilse Varga — Tunnel Cartographer
`id: ilse-varga` · portrait: `assets/NpcDuelests/Cartographer_IlseVarga.png` · tier: hard · unlocks: 034, 035, open-questions¶5

**intro**
- ilse-varga: "Halloran sent you. He tells everyone I have a map. I do."
- ilse-varga: "You're going to attack my walls. Everyone does."
- ilse-varga: "Take your time. I have a great deal of it."
- you: "Begin."

**during**
- guard → ilse-varga: "Not that one."
- play:dredgmaw → ilse-varga: "Straight lines. Always straight. I've measured."
- play:rublet → ilse-varga: "It's choosing rocks. It hasn't started digging yet. It will."
- double-team → ilse-varga: "Two on one. Sensible. It won't be enough."
- low-life → ilse-varga: "Interesting. Note the time."

**win**
- ilse-varga: "Adequate. Better than adequate. Very well."
- ilse-varga: "The tunnels all point the same way. You've read that; I wrote it. What I didn't write is the angle."
- ilse-varga: "They're converging. Two seasons ago, four degrees between the outermost pair. Last season, one and a half."
- ilse-varga: "Do the arithmetic. Then don't."
- ilse-varga: "The Colts are next. There are two of them. That's the difficulty."

**loss**
- ilse-varga: "Walls. As predicted. Come back when you've read the rules page."

**rematch**
- ilse-varga: "Again. The map hasn't changed. Neither have my walls."

---

## 7. Ash and Ember Colt — the Twins
`id: colt-twins` · portrait: `assets/NpcDuelests/Twins_AshEmberColt.png` · tier: hard · unlocks: field-notes¶5, 025, 026, 017

**intro**
- ash: "Oh good. A new one."
- ember: "Varga's letters said you were coming."
- ash: "We don't take turns."
- ember: "We take yours."
- you: "Both of you, then."

**during**
- double-team → ash: "Together—" / ember: "—now."
- play:kindling → ash: "Sleeps in a lantern. Warm for days. Sweet, isn't it?"
- lost:kindling → ember: "…The other one just woke up. Did you feel that?"
- play:forgeling → ember: "It's making parts. For what, it hasn't said."
- low-life → ash: "Ember." / ember: "I know."

**win**
- ash: "That's… fine. That's fine. Ember?"
- ember: "Tell them."
- ash: "We've got two Kindlings, from the same block. Same knot. They sleep in the same lantern."
- ember: "And they wake at the same instant. Every time. Different rooms, different floors. We tested it across the whole building."
- ash: "It's sweet."
- ember: "It's a signal. Something's calling roll."
- ash: "Okoro's next. She freed the gold one. She'll tell you about it whether you win or not."

**loss**
- ash: "Told you." / ember: "You did. Come back."

**rematch**
- ash: "Again!" / ember: "Together."

---

## 8. Seraphine Okoro — Crescendo Miner
`id: seraphine-okoro` · portrait: `assets/NpcDuelests/CrescendoMiner_SeraphineOkoro.png` · tier: ultra · unlocks: named-gauge, 030, 031, 016 · gold frame

**intro**
- seraphine-okoro: "May the fifth. Two thousand twenty-five. One block a second to ten. You weren't there."
- seraphine-okoro: "I was. Everything I own came up that afternoon, and it all came up angry."
- seraphine-okoro: "This deck has no defence. None. I've never needed it. Try me."
- you: "Try."

**during**
- signature → seraphine-okoro: "Every gauge past the line. That's how I like them."
- attacked-direct → seraphine-okoro: "That's the afternoon, right there."
- play:prismek → seraphine-okoro: "Every scale's a screen. Every screen's lying. Watch it, not me."
- play:galvin → seraphine-okoro: "Running hotter than it needs to. On purpose. I raised it that way."
- low-life → seraphine-okoro: "Oh, you're good. Fine. Fine!"

**win**
- seraphine-okoro: "Ha! Nobody does that. Nobody. Sit down, you've earned it."
- seraphine-okoro: "The Gauge leans. Toward the wide runs. You've read it."
- seraphine-okoro: "Here's what I checked twice and then stopped checking. It leans before the run."
- seraphine-okoro: "Before the blocks exist. I matched it to the logs. It turns toward blocks that haven't been mined yet."
- seraphine-okoro: "It's not feeling the chain. It's feeling what the chain's about to do."
- seraphine-okoro: "Duane's in the archive. Nobody goes in there. Go in there."

**loss**
- seraphine-okoro: "Glass cannons. You knew. Come back when you can take a hit."

**rematch**
- seraphine-okoro: "Again? Good. I hate winning quietly."

---

## 9. Kestrel Duane — the Archivist
`id: kestrel-duane` · portrait: `assets/NpcDuelests/Archivist_KestrelDuane.png` · tier: ultra · unlocks: named-first (part), field-notes¶7, 001, 002, 003, 024, open-questions¶2

**intro**
- kestrel-duane: "You'll want to attack the ones you can't see."
- kestrel-duane: "Everyone does."
- kestrel-duane: "Go on."
- you: "…Go on."

**during**
- reveal → kestrel-duane: "There it is."
- freeze → kestrel-duane: "Hold still."
- play:staticling → kestrel-duane: "It was in the logs before any of this. I've watched the tapes. It was already here."
- play:clatter → kestrel-duane: "It's never opened. That's how everyone knows what's inside."
- player-low-life → kestrel-duane: "You attacked the ones you couldn't see."
- low-life → kestrel-duane: "Hm."

**win**
- kestrel-duane: "…You didn't attack the ones you couldn't see. That's new."
- kestrel-duane: "The page says Staticling was in the logs months before the First. I wrote that line. It's true. It isn't the whole of it."
- kestrel-duane: "I have interference in the genesis logs. November 2021. Day one. Width one. There was nothing to catch anything."
- kestrel-duane: "It was already here. Waiting for us to build the window."
- kestrel-duane: "The one who freed the First doesn't come here. Doesn't talk. I'll tell you where. That's the last thing I'll tell you."

**loss**
- kestrel-duane: "You attacked what you couldn't see. Come back when you've learned not to."

**rematch**
- kestrel-duane: "Again. The cards are down. They've been down."

---

## 10. Wren Achterberg — the One Who Freed the First
`id: wren-achterberg` · portrait: `assets/NpcDuelests/TheFirst_WrenAchterberg.png` · tier: ultra · unlocks: named-first (full), named-work, open-questions (all), opening · hidden until 1–9 are beaten

**intro**
- wren-achterberg: "Sit."
- wren-achterberg: "I don't do this often. Duane sends one every few seasons and most of them don't get past the door."
- wren-achterberg: "I'll tell you now: you're not going to like the end of it."
- wren-achterberg: "Not the duel. The end of it."
- you: "Tell me anyway."

**during**
- play:carapip → wren-achterberg: "That's not it. That's one of them. It's at home."
- play:carapace → wren-achterberg: "It waited. You should have."
- play:carapex → wren-achterberg: "Never once stepped back. I've watched thirty years."
- signature → wren-achterberg: "Nearly finished. That's what I wrote. Still true."
- player-low-life → wren-achterberg: "Patience. It's the whole game. Always was."
- low-life → wren-achterberg: "…Well. There it is."

**win**
- wren-achterberg: "All right. You got past the door. Here."
- wren-achterberg: "It turns. A dozen times in all these years. I plotted every one, long before Daglabs thought to."
- wren-achterberg: "It's not pointing at nothing. It's pointing at the corner. At the work."
- wren-achterberg: "It's been watching that thing get built since before the thing existed. Every turn, a little closer to facing it square."
- wren-achterberg: "And it's patient about it. That's the part that keeps me up. It's not afraid of what's being built."
- wren-achterberg: "It's waiting for it to be finished."
- wren-achterberg: "That's the end of it. I told you you wouldn't like it. Go on. Go home. Check on yours."

**loss**
- wren-achterberg: "Not yet. Come back when you can wait."

**rematch**
- wren-achterberg: "Sit. Same as before."

---

## LADDER COMPLETE
`id: complete` · plays after Wren is beaten, once

- [The First's card, face up, alone on black] Caption: *It turned again last night.*
- [Slow push in] Caption: *A little closer to square.*
- [Cut to black] Caption: *Season One.*
