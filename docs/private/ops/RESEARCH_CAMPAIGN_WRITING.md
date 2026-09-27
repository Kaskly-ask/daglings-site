# Writing a Ladder Campaign That Keeps Its Mystery: A Research Report and Playbook for Daglings Story Mode

Daglings' ten-rung ladder is a proven shape: Pokémon TCG (Game Boy Color), Inscryption, Hearthstone's adventures and Monster Train all use it. It will work if you do three things. First, keep every scene short: the best-documented house style caps choice text at 20 words and result text at 100. Second, treat defeat as a small story beat rather than a dead end. Third, build the hidden tenth duelist as a witness, not an explainer: the person who was closest to the origin and still can't account for it.

## TL;DR

- **Structure:** Successful card-game campaigns use a small named ladder. Pokémon TCG GBC has 8 Club Masters, then 4 Grand Masters, then a rival finale. Naxxramas has 15 bosses across 5 wings, and Dungeon Run has 8 encounters. They make the last opponent a figure who has been present all along, like Kel'Thuzad "hosting" Naxxramas or Ronald holding the Legendary cards. Daglings' hidden retired miner fits this pattern, but only if rungs 1–9 keep pointing at them.
- **Craft:** Write in fragments, cap every text box at about 38–40 characters per line and two lines, and give each duelist about 12–18 barks on strict cooldowns. Hades avoided repetition with sheer volume: 21,020 voice lines and 305,433 words, by Supergiant's own count. You can't, so use rarity and once-per-duel rules instead. Loss scenes should give the player a reason to come back, never a lecture.
- **Mystery:** The lore designers who kept a mystery alive (Miyazaki, Team Cherry, Mullins) gave players hints that are "vague" on purpose, trusted the community to connect them, and accepted that some answers are "better when they are left unknown." The recurring failure is putting lore outside the game, as Destiny's web-only Grimoire did. Keep the lore page one tap from the duel and make its fragments point at each other.

## Key Findings

1. **Ten named opponents is the sweet spot for a handcrafted ladder.** The genre's most story-driven single-player modes land between 8 and 15 bosses. Longer ladders, like Eternal Duelist Soul's repeated tiers, trade personality for grind.
2. **Most games raise difficulty and narrative stakes together.** Tier gates, wing-by-wing releases and a hidden last opponent make the final win a reveal in itself.
3. **Short text is a craft discipline, not a budget compromise.** Failbetter's published limits (30/20/100 words) and the accessibility limits on line length (38–40 characters) point to the same place: a scene of about 4–7 taps.
4. **The best-documented way to make losing feel good is Hades.** "Dying is how you advance much of the story," per Greg Kasavin. Daglings' "no reveal on loss" rule is right for the lore, but the loss scene still needs to give the player something: character, a hint, or warmth.
5. **Mystery is sustained by hints that point at each other.** Hollow Knight's developers learned "never to underestimate the internet's capacity to collectively work things out." Mullins left some Inscryption mysteries resolvable only through the ARG, and said the experience "may be better when they are left unknown."
6. **Unlockable lore drives play only when it sits inside the loop.** Destiny's Grimoire could be read "only outside the game proper," which Forbes' Erik Kain called "something I really loathed about the game," and Bungie's Steve Cotton said of Destiny 2, "we want to put the lore in the game."

## Details

### 1. How card-game campaigns structure their ladders

| Game | Opponents / structure | Where reveals sit | Finale / payoff | Replay handling |
|---|---|---|---|---|
| Pokémon TCG (GBC, JP 1998 / US 2000) | 8 Club Masters (one per type club, each with 3 members), then 4 Grand Masters (Courtney, Steve, Jack, Rod), then rival Ronald. A GameFAQs walkthrough counts at least 30 and at most 42 duelists. | Club medals unlock deck recipes; Grand Masters award Legendary cards | Ronald, the recurring rival, has taken the Legendary cards and must be beaten | Challenge Hall runs random gauntlets of three opponents |
| Yu-Gi-Oh! Eternal Duelist Soul (GBA) | Tiers of 4–5 duelists. Each tier opens only after you beat every duelist in the one before it a set number of times (2×, 3×, 4×, 5×). | An in-game calendar triggers events | Hidden duelists (Pegasus, Simon, Grandpa) unlocked by conditions; beating Simon gives a copy of every card you lack | Repeat wins are the progression mechanic, which makes it heavy on grind |
| Yu-Gi-Oh! World Championship 2008 (DS) | Most duelists unlock by beating each world's duel spirits five times | Unlocks from play records | Isis unlocks after 100 hours and Malik after 200 (per user-submitted cheat guides) | Tournament Mode opens once every duelist is unlocked |
| Yu-Gi-Oh! GX Tag Force (PSP) | Three parts: build affection with a partner, win tag duels to reach the finals, then face the Shadow Riders | Partner affection unlocks scenes; in Tag Force 3, filling a partner's "heart" unlocks the next scene of their story | Shadow Riders have brainwashed the characters you know | Stories differ by partner (Tag Force 2) |
| Inscryption (Oct 2021) | Act 1 is a roguelike run against Leshy. Mullins says the Scrybes were conceived as "kinda like Pokemon Gym Leaders" | "A slowly unraveled mystery that culminates in…?" (GDC 2022 slides) | Structural twist: "You thought the game might be over, but you've only JUST begun" | Kaycee's Mod (Mar 2022) is an endless Act 1 |
| Hearthstone: Curse of Naxxramas (Jul 22, 2014) | 5 wings, 15 bosses, 9 Class Challenges, Heroic mode. Wings opened one per week at 700 gold or $6.99 each | Kel'Thuzad comments between wings | Kel'Thuzad, the final boss, has "hosted" throughout, "alternately threatening, genial, and comical" | Heroic mode unlocks after each wing |
| Hearthstone: One Night in Karazhan (Aug 2016) | Free Prologue plus 4 wings × 3 bosses | Framed as a party ("music, magic, and just a bit of mayhem"), with Moroes as guide | "Free Medivh!" pays off the Prologue's cliffhanger | Class Challenges |
| Hearthstone: Dungeon Run (Kobolds & Catacombs, Dec 2017) | 8 encounters drawn from a pool of 48; 10-card starting deck | Some rare-spawn bosses are "a little bit weirder" | End bosses are "really, really tricky," per Dave Kosak | Permadeath; each run is new |
| Legends of Runeterra: Path of Champions | Roguelite node maps with 65+ playable champions | Story adventures by region | Campaign bosses (e.g., Aurelion Sol, Lissandra) | Star Powers carry over between runs |
| Gwent: Thronebreaker (Oct 2018) | A "30-hour Witcher world tale" (Steam store page) across five regions with a narrator (the Storyteller) | Choices; companions leave your deck if the character leaves | Players report a sharp difficulty spike in the final battle | "20 possible world end-states" (Steam store page) |
| Monster Train (May 2020) | 8 battles per run, each ending in a boss wave; final boss Seraph | Intro and card lore | Seraph's lines ("I can't lose her again") recast the villain. The Last Divinity DLC adds a true final boss for players who collect 100+ Pact Shards | 25 Covenant difficulty ranks |
| Yu-Gi-Oh! Master Duel (2022) | Solo "Gates," one per archetype, each with a lore intro and loaner decks | Archetype lore told in cutscenes | Each gate's own climax | Using your own deck earns extra rewards; orbs unlock side chapters |
| Pokémon TCG Pocket | Step-up solo battles in four difficulties, with themed decks per set | None: "the game does not have a story mode" (Game8) | None | Random Battles added January 2026 |
| Marvel Snap | No solo campaign. Ben Brode: "I don't know about single-player" (NME, Nov 2022) | n/a | n/a | n/a |

**What this means for Daglings:**
- The two games Daglings most resembles, Pokémon TCG GBC and Inscryption, both use gym-leader logic: one opponent, one theme, one signature mechanic. The finale is always someone the player has been hearing about. Ronald keeps turning up, and Kel'Thuzad talks to you before every wing.
- Grind-based ladders (Eternal Duelist Soul, World Championship 2008) show the opposite risk: hidden opponents gated behind 100 or 200 hours become trivia, not story.
- Daglings' "beat the other nine" gate is the right size.

I could not find reliable, primary word counts per scene for these card games. Where this report gives word budgets, they come from Failbetter's published limits and the accessibility guidelines below, not from measured card-game scripts.

**How difficulty and narrative escalate together.**
- Mullins' GDC 2022 postmortem notes that Inscryption's seven-month beta used "Analytics for balancing difficulty". Pacing the mystery and tuning the difficulty were handled as one problem.
- Kasavin names the failure mode: "There's nothing more frustrating in games where you're really engaged with the story, but then you just hit a difficulty wall, and you just want to see how the story ends" (GDC Podcast ep. 16).
- Thronebreaker's final-battle spike, a common player complaint on Steam, is the cautionary case.

### 2. Writing craft for short-form dialogue

**Characterising a person in a few lines.** Failbetter's internal guidelines, published by Olivia Wood on May 5, 2015, are the most directly usable rules:
- "Root descriptions should not go longer than 30 words. Branch descriptions should not go longer than 20 words. Result descriptions should not go longer than 100 words."
- On exposition: "try putting the NPC in a state of distress, desperation, or vulnerability. It'll encourage them to get to the point and make the dialogue more characterful."
- On player choices: "A branch should almost always be a clear in-character action."
- On style: "Be wary of putting words in the player's mouth, thoughts in their head, or feelings in their heart."
- On pacing tricks: "Don't make a single sentence a separate paragraph if the only reason is trying to control the reader's pace. It comes across as precious."

For Daglings, this means each duelist's first line should put them *mid-action and slightly under pressure*: the exhausted red-block miner is on a double shift, and the cartographer has just found an error in her own map. It should not open with a biography.

**Voice differentiation.** Give each voice a distinct pattern rather than a vocabulary gimmick: sentence length, what the character notices, and what they refuse to say. Chris Bourassa of Darkest Dungeon describes writing for one performer so long that "I could anticipate his delivery, and would write with his voice in my head" (PC Gamer, 2025). Planned audio narration benefits from the same habit. Cast the narrator early and write to their cadence.

**Barks that stay fresh.**
- Hades' answer was volume. Supergiant's own infographic (Dec 2020) counts 21,020 voice lines and 305,433 words across 30 voiced characters, and the GDC 2021 talk abstract ("Breathing Life into Greek Myth") cites "more than 22,000 lines of dialogue." Kasavin says small lines repeat only after the player has "looped through the game like 20 or 30 times" (GeekDad, 2019) because "I felt it was important for players to not quickly run into that moment of characters having repeating dialogue, as I find that moment disappointing in other games."
- Hades II is larger still: Kasavin cites "a script of more than 400,000 words, and more than 30,000 voice lines."
- Daglings can't match that, so the craft lessons that transfer are selection logic, not volume.
- Emily Short lists "avoid verbatim repetition… (the 'arrow in the knee' problem)" as a core job of any narrative system (emshort.blog, Apr 2022). Her salience-based model picks the most specific line that fits the current state (Apr 2016).
- In practice: write general lines as fallbacks, specific lines for rare triggers, and let the rare ones win.

**The silent protagonist and choice buttons.**
- Failbetter's rule applies directly: the button is an *action or stance*, not a feeling the writer assigns to the player.
- The single-button format is actually an advantage. With no branching to deliver, each button only has to feel like *a person*: terse, curious and consistent across the ladder.

**Memorable boss lines** tend to reframe the fight rather than threaten. Seraph's "I can't lose her again" in Monster Train turns a boss into a grieving person in six words.

### 3. Fragmentary and environmental storytelling on a budget

- **Henry Jenkins** ("Game Design as Narrative Architecture," 2004) argues designers are "less as storytellers than as narrative architects." He describes *embedded narratives* in which "the game world becomes a kind of information space, a memory palace," and *micronarratives*: brief sequences of preprogrammed actions, such as an opponent's reaction to your touchdown. In a card game, barks and win reveals are micronarratives, and the lore page is the memory palace.
- **Dark Souls.** Miyazaki: "I don't want to tell the story: I prefer the players to unravel it by using their imagination and our hints… the hints were made vague in order to make the player 'become one with the story'" (Game no Shokutaku interview, fan translation). He has said he holds a fuller storyline in his head but won't impose one interpretation. A long-time FromSoftware collaborator jokes the lore "probably only exists in Miyazaki's imagination" (GamesRadar+). The lesson: **keep a private lore bible, publish only observations.**
- **Hollow Knight.** Team Cherry's co-directors are "fine with players missing things" and learned "never to underestimate the internet's capacity to collectively work things out" (Kotaku Splitscreen, 2018). Mystery becomes a community activity when fragments are missable and scattered, and when they only come together after players compare notes.
- **Inscryption.** Mullins' GDC 2022 slide on the ARG reads: "Mysteries that are ONLY resolved via the ARG / The experience may be better when they are left unknown." He also notes: "The more disparate the pieces, the greater the necessity for elements that tie them together."
- **Outer Wilds, Return of the Obra Dinn, Pokédex entries and MTG flavor text.** My searches didn't reach primary sources for these, so treat these as well-known design patterns, not researched findings. Outer Wilds' ship log links rumours to locations. Obra Dinn confirms deductions only in batches. Pokédex entries vary by game version and sometimes contradict each other. MTG flavor text leaves a card's world to be inferred from one or two lines. All four reward reading one fragment against another.
- **Slay the Spire.** Anthony Giovannetti prioritised more "transformative" events: events that change how you play, not just what you read. Lore that changes play gets remembered.

**When a mystery feels unfinished rather than open.** It feels unfinished when fragments don't agree on the *facts they do state*, or when the scattering serves the developer's schedule rather than the player's curiosity. The Destiny Grimoire case in section 7 is the clearest example.

### 4. Losing as narrative

- **Hades** is the standard reference. Kasavin on the old pattern: "every time you die, you go back to the previous checkpoint… It kind of kills the pacing." His aim was that death is "more of a nuisance than this final mistake… We can come back from it" (Inlander, Nov 2021). "Dying is how you advance much of the story in Hades, so we didn't want a traditional 'easy mode'" (GameSpot). The house greeting captures the tone: "Pretty much everybody dies sometime."
- **Darkest Dungeon's** narrator turns failure into grim spectacle. The co-founders called the narrator "part of Darkest Dungeon's identity" (PC Gamer interview, 2020).
- **Inscryption** has Leshy photograph your deck and turn your loss into a "death card" you can meet in later runs. The loss itself becomes material for the next run.

**The principle for Daglings:** a loss scene can't reveal lore, but it can reveal *the duelist*. Show them being gracious, wry or kind. It can also offer a concrete invitation back, such as a hint about their deck, delivered in character. What pulls a player back after a loss is the relationship, not the reward.

### 5. Presentation on a budget

- **Line length.** The IGDA Game Accessibility SIG's Top Ten asks for "no more than 38 characters per line" with contrast behind the text. Xbox Accessibility Guideline 104 says to avoid lines "more than 40 characters" and to make text scalable to "a minimum of 200 percent."
- **Reading speed.** A widely cited accessibility practitioner guideline (GDC-derived) gives "160 to 180 words per minute" as comfortable reading speed, "15 to 17 characters per second."
- **Pacing and recaps.** The Game Accessibility Guidelines add: don't make precise timing essential, offer skip mechanisms, and "if using a long overarching narrative, provide summaries of progress."
- **Visual-novel conventions** (Ace Attorney, Persona, Fire Emblem supports). I didn't get primary sources on these. The common conventions are tap to complete the current line instantly, tap again to advance, a backlog/log, auto-advance, and skip-read-text. Treat these as baseline expectations, not features.
- **Audio narration.** Darkest Dungeon shows one distinctive narrator can become a franchise's identity. After Wayne June's death in January 2025, Bourassa said he would never "teach a machine to sound like him". It is a reminder to lock in voice rights and backups early.

### 6. What players remember, and whether lore drives play

- **Inscryption's word of mouth is measurable.** Devolver announced on January 5, 2022 that it had "crossed one million copies sold," under three months after its October 19, 2021 launch, and Game World Observer reported (Sep 29, 2022, from Devolver's investor report) that it "has reached 1.46 million units sold." Mullins' own framing was that the slow mystery and the late surprise were the product.
- **Path of Champions** is reportedly Runeterra's most popular mode. A reported 500,000+ took part in its April beta challenge, but that figure comes via a Reddit post relayed by Mastering Runeterra and should be treated as unverified. Riot CEO Dylan Jadeja's January 22, 2024 announcement, which cut 530 jobs (about 11% of staff, per AP/NBC), said Riot would "move it to sustainability" with a smaller LoR team and a focus on Path of Champions.
- **Hearthstone** has no public engagement data for its solo modes that I could find. In early 2017 Blizzard announced that paid, card-gated adventures would end with the Year of the Mammoth, replaced by "free, optional, single-player Missions" (Galakrond's Awakening in January 2020 was a one-off return). The reason was that gating cards behind single-player slowed their entry into play, while players still "enjoy the single-player narrative events." Brode described Dungeon Run as a way for lapsed players to "experience the fun of Hearthstone without a burden."
- **The lesson for Daglings' minted-card reward:** the card should be a keepsake of the story, not a competitive necessity gated behind the ladder.
- **Unlockable lore:** the evidence is mostly negative-by-counterexample. Destiny's Grimoire was readable only on Bungie's website or app, and was widely mocked for it. It drove *community* lore reading but not play. Bungie's fix was in-game lore.

### 7. From fragments to franchise, and the cost of answering

- **Destiny** is the cautionary tale for *delivery*, not for mystery. Its lore was praised ("far and away, they're more interesting than any story element in the game itself," Forbes, 2015) but was exiled outside the game. Cotton: "we want to put the lore in the game. We want people to be able to find the lore."
- **FromSoftware and Team Cherry** extended mysteries across sequels and DLC by adding *new places and witnesses* rather than answers.
- **Lost and Kingdom Hearts** are the familiar counterexamples. I didn't research them for this report, so I'm offering them as consensus observations, not sourced findings. In both, late explanations were judged less satisfying than the questions, or grew more complicated than the audience would follow.
- **The rule for Daglings:** new seasons should add *vantage points*, not *explanations*. Daglings' own rule already encodes this: "every scene adds an observation, never an explanation."

## Recommendations: The Daglings Writing Playbook

### A. Global text rules
- **Text box limits:** at most 2 lines of 38 characters, about 12–15 words per box.
- **Typewriter behaviour:**
  - Default 40 characters per second. This is my recommendation: it is faster than the 15–17 cps comfortable reading rate, so readers never wait.
  - First tap completes the line; second tap advances.
  - Offer a speed setting (slow, normal, instant), auto-advance, a scene log, and a "replay scene" button on the lore page.
  - Offer a dyslexia-friendly font option and 200% text scaling.
- **Voice rules:**
  - The cataloguer narrator never uses "perhaps" to hint at an answer. They record.
  - Every lore fragment should read as a note that could appear in a catalogue: dated, located, observed.

### B. Scene templates (copy these)

**INTRO SCENE:** 4–6 boxes, 45–80 words total
```
[BOX 1 – Arrival in action] Duelist is mid-task, under mild pressure. (≤15 words)
[BOX 2 – Tell] One concrete detail only this person would notice. (≤15 words)
[BOX 3 – Stance on the creatures] How they feel about daglings, in their own idiom. (≤15 words)
[BOX 4 – Thread] A passing reference to another duelist or to "the old miner." (≤15 words)
[PLAYER BUTTON] One verb-led line, ≤6 words. e.g., "Show me your deck."
[BOX 5 – Challenge] Their signature challenge phrase. (≤12 words)
```

**DURING (barks):** see section C.

**WIN SCENE (player wins):** 4–6 boxes, 50–90 words, exactly one reveal
```
[BOX 1 – Reaction] Honest, in character (not "you win!"). (≤12 words)
[BOX 2 – Soften] They lower their guard. (≤15 words)
[BOX 3 – The observation] ONE new, specific, sensory fact. Past tense, first-hand. (≤25 words)
[BOX 4 – The unanswered edge] What they still can't account for. (≤15 words)
[PLAYER BUTTON] ≤6 words; acknowledgment, never a question that demands an answer.
[BOX 5 – Hand-off] Card gift + pointer to the next rung. (≤15 words)
→ Unlock: audio clip on the lore page (60–120 words narrated ≈ 25–50 seconds) + minted card
```

**LOSS SCENE (player loses):** 2–3 boxes, 15–35 words, no reveal
```
[BOX 1 – Grace note] Character-revealing, not gloating (or gloating that's charming). (≤15 words)
[BOX 2 – Hint in character] A tactical nudge disguised as opinion. (≤15 words)
[PLAYER BUTTON] "Again." / "One more." (≤3 words)
```

**REMATCH LINE** (shown on the opponent card before a re-duel): a pool of 3.
- Line 1: after your first loss to them ("Back already? Good.").
- Line 2: after your third or later loss (warmer; admits they want you to win).
- Line 3: after you've beaten them (post-clear replay: nostalgic, references a later rung).
- Each line is 12 words or fewer.

### C. Bark trigger list and line budgets

| Trigger | Lines per standard duelist | Rule |
|---|---|---|
| Duel start (after intro) | 1 | Once per duel |
| Plays own signature card | 2 | Once per duel each; alternate |
| Player plays a high-level (wide-block) creature | 2 | First time only |
| Duelist loses a creature | 3 | Max once per 2 turns |
| Duelist destroys player creature | 2 | Max once per 2 turns |
| Duelist at low life (≤25%) | 2 | Once per duel; the more vulnerable line fires on the first-ever occurrence |
| Player at low life | 1 | Once per duel |
| Red creature enters play (lore trigger) | 1 | Once per duel; each duelist reacts differently, which builds cross-reading |
| Finishing blow (duelist about to win) | 1 | Once |
| Idle/long player turn | 1 | Max once per duel; gentle |
| **Total** | **16 (range 12–18)** | Never more than 1 bark per turn; never repeat a line within a duel |

The final duelist gets 20–24 lines, including two unique lines that fire only on the first-ever occurrence of a trigger. The twins get a shared pool of about 20, split between two voices finishing each other's sentences.

### D. Reveal-pacing model across ten rungs

| Rungs | Kind of observation | Example shape (not final copy) |
|---|---|---|
| 1–3 | **Behaviour and rules-as-story:** what daglings do, and how blockchain facts show in them | "Red ones arrive when two blocks land at once. Always in pairs of seconds." |
| 4–6 | **Anomaly and dissent:** evidence that doesn't fit, plus an argument about the aperture | "The map says the tunnel ends. The creatures keep coming from past the end." |
| 7–9 | **The record's gaps:** history, missing entries, first-hand accounts that disagree | "Entry one in the archive is blank. Not erased. Never written." |
| 10 | **The witness:** the most intimate observation. It reframes 1–9 without explaining them | "It didn't come out. It looked back first. Like it was checking something was still there." |

Each win reveal should reference at least one earlier fragment through a shared noun, date or place. On the lore page, reading them in order should feel like a catalogue being assembled.

### E. Silent-protagonist choice rules
1. Six words or fewer. Start with a verb or a short stance ("Deal." "Show me." "Not yet.").
2. Never state an emotion ("I'm scared"). Show a stance.
3. Never ask the origin question directly. The player is a collector, not an interrogator.
4. Keep one recurring phrase across the ladder (e.g., "Noted.") so the protagonist has a voice by rung 10.
5. At rung 10, let the button say something only this player could say, e.g., "I've met all nine." Their progress is their character.

### F. Critique of the current ladder

**What works:**
- The tone spread is wide: cheerful, gruff, fast-talking, calm, exhausted, precise, playful, theatrical, quiet, weathered.
- The theatrical gold-card miner at 8 gives a welcome burst of energy before the two quiet closers.
- The lab tech at 1 is a natural tutorial voice.
- A hidden witness as the finale follows the Kel'Thuzad/Ronald pattern.

**Problems and fixes:**
1. **Three to four miners risk blurring together** (narrow-chain, red-block, gold-card, retired). Give each a different relationship to the work: pride (narrow-chain), cost (red-block), spectacle (gold-card), memory (retired). Also give each a distinct sentence rhythm.
2. **The monk is too early at rung 4.** "Close the aperture" is the ladder's only ideological counter-thesis. Positioned at 4, it lands before the player cares. **Move the monk to 6 and the cartographer to 4.** The cartographer then maps what is known, and the monk argues for leaving the unknown alone. The anomaly band (4–6) then peaks on dissent.
3. **The energy curve dips twice.** The sequence runs high-high-high, then calm-exhausted (4–5). With the monk moved, the order becomes lab tech (bright), narrow-chain (gruff), rig operator (fast), cartographer (precise), red-block (exhausted), monk (calm), twins (playful), gold-card (theatrical), archivist (quiet), retired miner (weathered). That gives a mid-ladder low point, a lift at 7–8, then a descent into hush. This is the classic shape.
4. **The archivist overlaps the narrator's cataloguer voice.** Make that overlap the point. The archivist is the one who shows the player that *the catalogue itself has a blank first entry*. That sets up rung 10 without explaining it.
5. **The final reveal risks becoming an answer.** "Freed the very first creature" invites an origin story.
   - The retired miner should describe *only what they saw*, and admit the part they've never understood.
   - Seed them in at least five earlier scenes (e.g., the narrow-chain miner owes them a pick, the cartographer's map has their initials, the monk blames them).
   - That way the unlock feels inevitable, not arbitrary.
6. **The twins are a budget problem** under a one-portrait rule. Use one shared portrait of the pair, and switch speaker name tags per line.

### G. Season 2: deepen, don't answer
- **Add vantage points, not causes.** Examples: a new ladder in a different place (a second aperture, a different mining pool), a different era (the archivist's predecessors), or different witnesses (people who *lost* creatures).
- **Carry one thread forward per season.** Take one Season 1 observation and show it from a new angle: the "looked back first" line, observed by someone else.
- **Deliberately contradict one small fact, in character.** Two witnesses disagreeing is how Pokédex-style lore sustains debate. Never contradict the factual chain rules (block colours, widths).
- **Keep all lore in-game and one tap away.** Destiny's lesson.
- **Reserve one mystery for the community.** Plant cross-season fragments, such as matching dates or recurring catalogue numbers, that only line up when players compare notes. This follows Hollow Knight and Inscryption's ARG. Never confirm the solution in-game.

## Caveats

- **Uneven sources.** Hearthstone, Inscryption and Hades facts come from primary or official sources. Yu-Gi-Oh unlock conditions come mostly from fan wikis and user-submitted cheat pages. Path of Champions player figures are secondhand.
- **No player data on solo modes.** I found no public Blizzard or Riot data on solo-mode play rates, so the retention claims here are inferences.
- **Not independently researched.** Visual-novel conventions, Outer Wilds, Obra Dinn, MTG flavor text, Lost and Kingdom Hearts are described from general design knowledge, not from sources gathered for this report.
- **My own recommendations.** The word budgets, typewriter speed and bark counts are recommendations drawn from Failbetter's limits and the accessibility guidelines, not measured industry averages. Playtest them, especially reading time on mobile.