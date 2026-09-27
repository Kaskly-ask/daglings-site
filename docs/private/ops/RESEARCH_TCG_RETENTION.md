# Daglings: What Successful Digital TCGs, Gacha and NFT Card Games Teach About Retention, Onboarding and Monetisation

Daglings should build its game around cheap, free daily rituals such as collection, lore and quick AI duels. Paid packs should be an honest, fully disclosed and provably fair extra on top of that. The evidence below shows that three things break the genre: tying retention to token prices, making rewards feel stingy, and gambling-like presentation. Blockchain games have mostly failed on retention, not on technology. Regulators in Brazil, the EU, the UK and the US are now going after exactly the mechanics a paid, random, tradable pack is built on.

## TL;DR

- **The winning daily loop is "free ritual + collection display + short match."** Pokémon TCG Pocket's two free packs a day, its shareable showcases and its quick battles made it a record earner in its first year (around $1.25 billion per AppMagic via PokéBeach, about $245 million more than Pokémon GO's first year; 150M+ downloads by October 2025). Even Pocket then lost players and revenue in year two. Content cadence and rewards that feel generous matter as much as the hook. Hearthstone and Clash Royale each had player revolts when rewards felt stingier.
- **NFT card games did not die of bad gameplay.** They died from token collapses, "earn more if you own more NFTs" pay-to-win perception, thin audiences and developer pivots. The GODS token fell from a high of about $8.83 (Dec 2021) to about $0.03 (Feb 2026). Might & Magic: Fates (Ubisoft/Immutable, 2026) made trading optional and power-neutral and still sits at "Mixed" on Steam. Daglings' "scarcity never equals power" rule is its biggest strategic asset.
- **Paid random packs of tradable NFTs are the highest-risk configuration in today's rules.** Brazil has banned loot boxes in games minors are likely to play since March 2026. On 9 June 2026 a Federal District court ruled against the defendants in 13 class actions, fining Apple, Microsoft and Tencent BRL 50M each and Google and Sony BRL 40M each (reported totals range from BRL 298M to BRL 333M). The EU Digital Fairness Act is expected in Q4 2026. The FTC fined HoYoverse $20M in January 2025, and the UK Gambling Commission is prosecuting Sorare. Priorities for Daglings: age-gate paid packs, show fiat prices, publish exact odds on the purchase screen, offer a non-random way to buy, make the RNG verifiable on Kaspa, and never market the KAS burn as price support.

## Key Findings

### 1. Retention and daily-loop mechanics

**Pokémon TCG Pocket (DeNA/Creatures, launched 30 Oct 2024)**
- **The hook.** A booster pack opens every 12 hours, and hourglasses shorten the wait. Wonder Pick, binders and display boards, and trading sit on top. Matches are short and deck rules simplified.
- **Launch scale.** PocketGamer.biz (2025) reported $208M in the first month and $1B gross by late May 2025. The best month (November 2024) averaged $7.9M a day. The Pokémon Company announced 150M+ downloads on 23 October 2025, with over 2 billion battles and more than 490 million showcase galleries shared. That last figure is the clearest published sign that display and social proof drive engagement.
- **First year.** PokéBeach (30 Oct 2025, citing AppMagic) put year one at around $1.25 billion, about $245 million more than Pokémon GO's first year. GamesRadar+ (citing AppMagic via Pocket Gamer) reported the best month as November 2024, at $229.3M.
- **Daily-play estimate.** Udonis, citing AppMagic in 2025, claimed roughly 10M DAU on 33M MAU, i.e. about 30% of monthly players logging in daily. This is an unverified third-party estimate.
- **The decline is the important lesson.** DeNA's own Q3 report acknowledged that existing users were dropping off and MAU had fallen even though acquisition stayed strong (AppSpy, 2025). GameRant estimated September 2025 revenue at about $27M, one of the worst months since launch. In 2026, DeNA said it would bring in new engagement measures during the fiscal year ending March 2027. International players' share of virtual-currency consumption rose to nearly 70% in April–June 2026. GameRant, 2026.
- **Takeaway.** A free daily pack gets people to open the app; it does not keep them for years. Pocket's retention problems line up with complaints about expansion cadence and trading friction. This is an inference from the timing, not a finding DeNA has published.

**Marvel Snap (Second Dinner)**
- **Ben Brode's GDC 2023 talk "Designing MARVEL SNAP"** is the key primary source on design philosophy. The core was prototyped on paper in two days, then took four years of iteration on meta and progression.
- **Positive fun.** Brode argues "zero-sum games = zero fun" and designs "little victories" so the losing player still gets joy.
- **Randomness.** He separates input randomness (which players can act on, e.g. locations) from output randomness, and endorses Richard Garfield's "Luck in Games" framing of high-luck/high-skill games.
- **Collection without packs.** Snap uses a battle-pass-like progression track rather than packs. A UX analysis in This Week in LiveOps (2023) credits its small deck size and progression track as core retention levers.

**Hearthstone (Blizzard)**
- **2020 Rewards Track.** The November 2020 revamp moved daily and weekly quests from gold to XP on a Rewards Track. It was "reviled," per PC Gamer (Nov 2020), and Blizzard quickly cut 37,000 XP off the track and raised quest XP.
- **2024 repeat.** In Patch 29.2, per Hearthstone Top Decks, "You get 500 XP more from each Weekly Quest, but their requirements have been tripled or worse," with ranked needing "15 wins instead of the five." Blizzard's "Update on Weekly Quests" post admitted "it's clear that we pushed too far" and hotfixed requirements "to a number between what they were before and what they are now." Patch 31.0 later reverted the quests fully, acknowledging "some players gave up on those harder quests and played less."
- **Lesson.** Players audit reward rates closely. A quiet cut is read as betrayal and costs more goodwill than it earns in revenue.

**Clash Royale (Supercell)**
- **Chest timers were the signature mobile gate for years.** In March 2024 Supercell added Lucky Drops, a randomised daily reward. On 31 March 2025 it removed chest queues, timers and keys entirely. Supercell's official notes said it wanted "to eliminate every barrier that's stopped you from collecting rewards at your own pace." Rewards now drop right after each win, with the first 3 daily wins paying most.
- **Players still resisted.** In October 2025 Lucky Drops were replaced by "Lucky Chests" with guaranteed rewards. Community reaction was split, and many players said low odds of good rewards were the real problem.
- **Lesson.** Time-gating is being abandoned even by its inventor, and randomised free rewards still produce complaints unless the odds feel fair.

**Magic Arena, Balatro, Slay the Spire.** This research found no published DAU or retention data for these titles. Their shared design lesson is a well-understood pattern, not a sourced finding here. Run-based games unlock content on a steady, earned schedule (new cards, relics, difficulty tiers), so every session moves progress forward even when you lose. That maps directly onto Daglings' Easy→Ultra AI tiers and Story Mode.

### 2. Pack-opening and reveal design

- **Loot box spending correlates with problem gambling.**
  - Zendle & Cairns (PLOS ONE, Nov 2018), n = 7,422: a link between loot box spending and problem-gambling severity (η² = 0.054).
  - Their 2019 replication (PLOS ONE) found η² = 0.051. Non-problem gamblers spent a mean $11.14 a month versus $38.24 for problem gamblers.
  - Zendle et al. (Computers in Human Behavior, 2019) found the link held *regardless* of features like cash-out and pay-to-win. Removing tradability does not remove the risk; being tradable adds to it.
- **Rarity drives arousal and the urge to keep opening.** Larche, Chini, Lee, Dixon & Fernandes (Journal of Gambling Studies, 2021) found boxes with rarer items were rated more valuable, more arousing and more urge-inducing. Post-reinforcement pauses were longer after rare items, mirroring big wins in slot machines. Their stimulus used a colour-coded "coin reveal" that telegraphed rarity before the full item was shown, which is exactly the flash-before-the-card pattern common in pack openings.
- **Openings come in streaks, and streaks follow monetisation cues.** A 2026 sequential observational study of 490 livestreamed loot box openings (PMC) found 93.1% happened within multi-opening streaks. Streaks formed more in response to visible monetisation cues (temporary offers, virtual currency) than to rarity or near-misses. Once started, they continued with a "momentum-like" pattern.
- **Near-misses.** Slot-machine research (Dixon et al., 2013; 2018) shows near-misses trigger large skin-conductance responses and higher urges to play. In pack design, a near-miss is showing a "just missed gold" moment or a teaser of the chase card.
- **Where the line sits (synthesis).**
  - Acceptable: sequential tap-to-flip reveals, satisfying sound and haptics that are the *same* for every card, a clear rarity reveal on the card itself, and a "skip/reveal all" option.
  - Manipulative: pre-reveal rarity teasers that spike anticipation, fake near-misses, escalating "open another" prompts right after a reveal, limited-time offers inside the opening flow, and hiding the fiat cost behind currency layers.

### 3. Onboarding funnels

- **Get to fun before friction.** Brode's GDC talk and Snap's design treat speed to a meaningful decision as central: roughly 3-minute matches, 12-card decks. Clash Royale's 2025 removal of timers followed the same instinct.
- **NFT titles have moved to "play first, own later."** Might & Magic: Fates launched globally on 4 February 2026 on iOS, Android and later Steam Early Access (16 February 2026). Trading goes through an *external* Immutable-powered marketplace, only in eligible regions. Ubisoft calls it "entirely optional," with "no competitive advantage."
- **A vendor's conversion claim.** Immutable's own case study (updated July 2026) says its "Immutable Audience" tooling drove 2.8x higher Day-1 player conversion and 3.0x by Day 14. This is a vendor claim without disclosed methodology.
- **Parallel as the counter-example.** Parallel requires players to "save your wallet" to use NFTs in the client, and PRIME earnings scale with the share of NFTs in a deck (Echelon docs; Medium guide, Dec 2025). The wallet sits in the core earning loop.
- **Benchmarks.** No reliable published time-to-first-match benchmark was found. The practical target implied by the successful titles is a first real game decision within the first minute and a first completed match within about 5 minutes, with no account required.

### 4. NFT/blockchain card games: what retained players and what killed retention

- **Gods Unchained (Immutable).**
  - Tokens: IMX fell from about $11 (Nov 2021) to about $1 (Jul 2022). GODS peaked at about $8.83 (10 Dec 2021) and hit about $0.032 (24 Feb 2026) (MEXC data).
  - The ESRB rated Gods Unchained "Adults Only 18+" in December 2023 because cryptocurrency was used to facilitate gambling.
  - Reviewers widely describe the game as good; its failure was distribution and retention against Hearthstone and Arena after the earning incentive collapsed. This comes from a lower-quality review site, Play2Moon (2026), but it matches the token data.
- **Parallel (Echelon Prime).** PRIME is earned from ranked wins, scaled by ladder rank, "Keyframe" multipliers, avatar ownership and NFT share of the deck. Echelon burned 10% of original PRIME supply on 2 July 2025. When ownership multiplies earnings, reward systems become pay-to-earn, which is the perception Daglings must avoid.
- **Splinterlands.** SPS has a 3B-token supply with emission pools that decrease monthly over 65 months (official SPS docs). A 2025–26 community proposal wants every SPS spend to burn half. The recurring community theme is "we need more ways for players to consume SPS and not sell it." When the audience's main motive is extraction, the economy becomes a treadmill.
- **Skyweaver (Horizon/Sequence).** In April 2025 Horizon Blockchain Games was folded into Sequence, which "finalizes Sequence's pivot away from game development" (Blockworks, 8 Apr 2025). The game remains playable but is no longer the company's focus. Infrastructure pivots kill live ops.
- **Sorare.** The UK Gambling Commission opened enquiries in 2021 and charged Sorare in September 2024 with three counts of providing unlicensed gambling facilities. Sorare pleaded not guilty. The trial has been rescheduled to June 2027, and an unrelated NCA investigation froze £10m held by the Premier League (Global Gaming Insider, 2026).
- **Might & Magic: Fates (Ubisoft/Immutable, 2026).** Steam lists it as "Mixed": 51% positive across 1,798 reviews and 42% in the last 30 days. So even a best-practice "optional, power-neutral trading" design does not rescue a game players find unconvincing.
- **Lesson.** On-chain ownership retains collectors when it attaches to *identity* (provenance, finish, display). It destroys retention when it attaches to *yield* (tokens, earnings multipliers). Cosmetic, lore and progress rewards are the durable layer.

### 5. Collection psychology

- **Public display is a huge engagement surface.** Pocket's 490M+ showcase galleries shared by October 2025 is the strongest data point here.
- **Rarity and completion.** The Larche et al. findings show rare items carry outsized emotional value. The research on completionism and the Zeigarnik effect in games was not directly sourced in this round. The design principle is well established in practice: a visible, *finite* checklist with named gaps (Pokédex blackouts) pulls players toward the last missing entries.
- **The ethical boundary is Japan's kompu gacha.** On 18 May 2012 Japan's Consumer Affairs Agency ruled that "complete gacha" is prohibited "card matching" under the Act against Unjustifiable Premiums and Misleading Representations, effective 1 July 2012. Kompu gacha awarded a prize for completing a set of random items. GREE and DeNA shares fell more than 20% around the reports. Lexology notes it was an interpretation of an existing premiums law, not a gambling ban.
- **Implication for Daglings.** Blacked-out Daglabs entries are fine as a catalogue. Granting a *bonus item for completing a set of random paid pulls* recreates the banned mechanic.
- **Endowment.** Naming or personalising owned items is a widely used ownership lever (Pokémon nicknames). No new primary data was found in this round.

### 6. Honest scarcity and transparency

- **Platform rules.**
  - Apple App Store Review Guideline 3.1.1 (added December 2017): "Apps offering 'loot boxes' or other mechanisms that provide randomized virtual items for purchase must disclose the odds of receiving each type of item to customers prior to purchase."
  - Google Play (policy since May 2019, current wording): odds must be disclosed "in advance of, and in close and timely proximity to, that purchase."
- **Law beats self-regulation.**
  - Xiao, Henderson & Newall (PLOS ONE, 27 Sep 2023): only 64.0% of the top-grossing UK iPhone games with loot boxes disclosed odds, versus 95.6% under China's legal requirement. Only 1 of 75 showed odds automatically on the purchase page.
  - Chinese games: only 5.5% used the most prominent format (Xiao et al., Behavioural Public Policy).
  - South Korea's law, enforced from March 2024, reached 84.4% disclosure (Xiao & Park, Acta Psychologica, Oct 2025). Enforcement has teeth: in January 2024 the Korea Fair Trade Commission fined Nexon ₩11.6B (about US$8.9M) "for intentionally disclosing incorrect loot box probabilities… in Maple Story," and GRAC found 266 games in violation after March 2024 (Game World Observer, Jul 2024).
- **Does transparency change behaviour?**
  - Of Chinese players who saw disclosures, only 19.3% said they spent less. This is self-reported, from a convenience sample of N = 879. The same survey found 86.9% consider pity-timers appropriate (Xiao, Fraser & Newall, Journal of Gambling Studies, Aug 2022).
  - The strongest causal evidence runs the other way. In an incentivised lab experiment, *censoring* odds raised willingness to pay by about 45%, showing only top results raised it by about 45%, and both together roughly doubled it (Cordes, Dertwinkel-Kalt & Werner, Journal of Economic Behavior & Organization, Nov 2024).
  - Hiding odds or showcasing only big pulls inflates spending by distorting beliefs. Full, prominent disclosure removes that inflation.
- **Framing matters.** In gambling experiments, 66.5% of people understood "house edge" statements correctly versus 45.6% for "return-to-player" framing (Newall, Walasek & Ludvig, Addiction, 2020). Simple, concrete statements beat technical percentages.
- **Pity and duplicate protection.** A theory paper (Chen et al., Management Science, 2021) finds a no-duplicate box is close to revenue-optimal. It also finds sellers can gain by misstating odds, which is why verifiability matters.
- **No study found in this round shows that transparency *increases* trust or spend.** Transparency should be treated as a trust, compliance and brand asset, not a growth hack.

### 7. Regulatory and ethical lines

- **Brazil.**
  - ECA Digital (Law 15,211/2025) was signed on 17 September 2025 and took effect on 17 March 2026. It bans paid loot boxes in games aimed at, or likely to be accessed by, minors. It requires verifiable age checks (self-declaration is not enough) and parental-linked accounts for under-16s. Fines reach BRL 50M or 10% of Brazilian revenue.
  - On 9 June 2026, Judge Rejane Zenir Jungbluth Teixeira Suxberger of the 1st Court for Children and Youth of the Federal District ruled for ANCED in all 13 class actions filed in 2021 (Licks Attorneys / Lexology). Apple, Microsoft and Tencent were fined BRL 50M each and Google and Sony BRL 40M each (Esports Radar); Riot was fined BRL 15M (Sheep Esports). Reported collective totals conflict: Licks gives BRL 333M (about USD 65M), while several outlets report BRL 298M. The court ordered warnings about randomness, odds disclosure, robust age verification and refunds for underage purchases, with daily fines of BRL 500,000 for non-compliance.
- **European Union.**
  - The Digital Fairness Act proposal is expected in Q4 2026. Options under discussion include mandatory real-money price display next to virtual currency, restrictions on bundling and possible loot box bans or parental consent for minors (Freshfields). The earliest application is realistically 2028–29.
  - In late 2025 the Parliament's IMCO committee backed banning loot boxes, in-app currencies and pay-to-win in games likely accessed by minors (32–5–9 vote).
  - The Commission adopted an "EU KIDS Act" proposal on 17 September 2026 (per Freshfields); its details should be monitored.
- **United Kingdom.**
  - Industry self-regulation: Ukie's 11 principles on paid loot boxes (18 July 2023) cover parental controls, odds disclosure, "fair play" presentation and age assurance. DCMS has commissioned an independent evaluation, and researcher Leon Xiao argues compliance is failing (mobilegamer.biz).
  - Separately, the Gambling Commission's Sorare prosecution shows that tradable NFT prizes with real value can bring a product within reach of gambling law.
- **United States.** The FTC's January 2025 settlement with HoYoverse (Genshin Impact) imposed a $20M penalty. It bans selling loot boxes to under-16s without parental consent and requires odds and exchange-rate disclosure. It also bans selling loot boxes for virtual currency unless players can buy them directly with real money. The FTC explicitly called confusing currency layers, limited-time banners and influencer promotion "dark patterns."
- **Ratings.** The ESRB gave Gods Unchained an AO 18+ rating (Dec 2023) over crypto-facilitated gambling. That is a direct precedent for Daglings.
- **What draws regulator attention** (from the FTC complaint, Brazil ruling and DFA drafts): currency layers that hide cost, limited-time pressure, influencer promotion, access by minors, misstated odds and prizes convertible to money.
- **The core legal test.** Most gambling tests look for consideration + chance + prize of money's worth. A paid, random pack of freely tradable NFTs priced in a liquid cryptocurrency meets all three more plausibly than any conventional loot box.

### 8. Lore-driven engagement

This round found no primary sources on Dark Souls, Destiny, Hollow Knight or Magic's Vorthos community. What follows is design analysis, not sourced findings.

The pattern these franchises share is lore delivered in fragments attached to things players already collect: item descriptions, Grimoire cards, Pokédex entries. The core mystery is never fully resolved, so the community does the synthesis in discussion. Daglings already has the right ingredients:
- a permanent mystery;
- lore unlocked by beating duelists;
- a real-world substrate (Kaspa facts read as story);
- narrated audio.

The retention lever is *cadence*: new fragments on a schedule, and fragments that reference each other so players compare notes. Brode's "positive fun" principle applies too, because lore is a reward that costs nothing on-chain and never makes anyone lose.

### 9. Marketing and growth

- **Display drives social spread.** Pocket's 490M+ shared galleries show the value of one-tap shareable displays.
- **Creator and influencer marketing is now under scrutiny.**
  - The FTC cited influencer promotion of Genshin's gacha as part of the unfair practices.
  - Brazil's TIC Kids Online 2025 survey found 53% of 11–17-year-olds had seen influencer content promoting gambling, and 63% of 15–17-year-olds (Agência Brasil, Mar 2026).
  - Xiao's 2024–25 studies of Meta and TikTok ad repositories found widespread UK and South Korean game ads that failed to disclose loot box presence, and illegal loot box ads in Belgium.
  - Pack-opening videos work, but they must disclose randomness and paid promotion and must not target minors.
- **Owned channels.** Immutable reports that capturing consented contacts across email, Telegram and Discord improved Fates' conversion (vendor claim, 2026).
- **What didn't work.** Earnings-led acquisition (Gods Unchained's 2021 promotion of "$20 in ETH" for linking Coinbase and playing) brought players whose motive disappeared when token prices fell.

### 10. Outside the box: streaks, casino UX, social apps

- **Duolingo streaks.** Duolingo's retention PM Jackson Shuttleworth (Lenny's Podcast):
  - Two streak freezes beat one, and three were no better than two.
  - Giving *new* users two freezes when they start a streak raised retention.
  - Streaks tend to "lock in" around 7 days, so be generous early and stricter later.
  - Duolingo also replaced some purchasable protection with "Earn Back," where users win a lost streak back with extra lessons, which preserved the streak's value.
  - Duolingo's own blog ("How Streaks keep Duolingo learners committed") reports that streak wagers produced "statistically significant increases in Day-1, Day-7 and Day-14 user retention, with Day-7 retention showing the greatest improvement at +14%."
- **Casino and betting UX.** The livestream streak study shows that in-flow temporary offers and currency cues are what drive repeated openings. These are the elements to *remove*, not import.
- **The ethical import from gambling is harm-reduction tooling:** spending caps, cooling-off periods, activity statements and clear odds. Brazil's ECA Digital, the FTC order and the DFA options all point to it.

## Recommendations for Daglings

Prioritised by impact on retention and on regulatory risk. Effort: S = days, M = 1–3 weeks, L = 1+ month.

| # | Change | Principle | Surface | Effort | Regulatory caution |
|---|---|---|---|---|---|
| 1 | **Play-before-connect loaner decks.** Give three off-chain, unminted "Field Guide" decks, clearly labelled as loaners, so anyone can play the tutorial, Easy AI and the first two Story duelists with no wallet. | Time-to-fun; "stand for people who don't care about crypto"; Fates' optional-web3 model | Battle, Story Mode, PWA | M | None. Label loaners clearly so they aren't mistaken for owned assets. |
| 2 | **Odds panel on the purchase screen.** Show exact per-slot probabilities for every finish (blue/holo/red/gold/purple) and each rarity tier *before* the buy button, in plain language (e.g. "about 1 in 50 packs contains a gold"), with a link to full tables. | Apple 3.1.1 / Google Play wording; Cordes et al. (2024) on hidden odds; Newall framing | Shop | S | Required by app stores and increasingly by law (China, Korea, Brazil ruling, FTC order). |
| 3 | **Fiat price as the primary display.** Show "$4.00 (≈ X KAS at the live rate)" and lock the quoted KAS for the checkout window. | FTC Genshin settlement; DFA real-money price display | Shop | S | Directly addresses the "currency obscures cost" allegation. |
| 4 | **18+ age gate on paid packs and trading,** with the free game open to everyone. Geo-restrict paid random packs where they are banned or legally unclear (Belgium; Brazil unless age verification is robust). | ECA Digital; FTC under-16 consent; ESRB AO precedent | Shop, Trading, PWA | M | Self-declaration alone is not accepted in Brazil. Take legal advice per market. |
| 5 | **A non-random purchase path.** Make the $10 starter deck a fully *known* list (published contents, only the finish randomised or also fixed). Consider direct-buy single species at a fixed price. | FTC order requiring a direct alternative; "restriction model" logic; weakens the gambling "chance" element | Shop | M | Reduces loot box classification risk. |
| 6 | **Provably fair packs on Kaspa.** Commit to a hashed server seed before the purchase, combine it with a future Kaspa block hash, reveal afterwards, and give users a "verify this pack" page. | Honest scarcity; Chen et al. show misstated odds pay, so make them unfakeable | Pack opening, Shop | M | Strong trust signal. Does not by itself change gambling classification. |
| 7 | **Rework the burn counter's framing.** Present "KAS burned" as provenance and cost ("every card's mint cost is public; half is destroyed forever to honour the chain"). Never pair it with price, "deflation," "supply shock" or holder-benefit language. | Sorare/UKGC and ESRB AO precedents; avoid securities-like promotion | Home, Shop | S | "Pumping" language could turn a cosmetic stat into an investment promise. |
| 8 | **Honest reveal choreography.** Keep tap-to-flip, add "reveal all," and use the *same* anticipation animation for every card. The finish shows only when that card flips, with no pre-reveal colour flash and no near-miss "almost gold" effects. Haptics and sound escalate only *after* the reveal. | Larche et al. (2021) on rarity telegraphing and arousal; near-miss literature | Pack opening | S | Removes the most-cited manipulative patterns. |
| 9 | **No sell prompts in the opening flow.** After a pack, show "Add to deck / Show off / View in Daglabs," never "Open another" or a timed offer. Enforce a short cool-down screen summarising session spend after, e.g., 3 packs in 10 minutes. | Livestream study: 93.1% of openings in streaks driven by offers/currency cues | Pack opening, Shop | S | Harm-reduction evidence for regulators. |
| 10 | **Duplicate protection plus a published pity rule.** For example, "a gold or better is guaranteed within N packs; no duplicate of a species' finish until the set tier is complete," with the counter visible. | Chen et al. (2021); 86.9% of Chinese players approve of pity | Shop, Pack opening | M | Must be included in the odds disclosures. |
| 11 | **Daily "Sighting" ritual (free, off-chain).** Once a day, reveal a silhouette, a lore line or an audio fragment for one blacked-out Daglabs species. Players can "track" it; tracking is cosmetic progress, not a card. | Pocket's daily ritual without on-chain cost; Zeigarnik "one missing" | Daglabs, Home, PWA | M | None. Avoid countdown pressure; use a gentle "new sighting available." |
| 12 | **Forgiving streak ("Field Journal").** Log daily activity (one AI duel, sighting or deck edit). Start new players with 2 freezes, allow "earn back" by playing an extra duel, and reward milestones with cosmetics (card backs, playmats, titles). | Duolingo freeze/earn-back experiments | Battle, Home, PWA push | M | Keep notifications opt-in and non-guilt-tripping, especially for minors. |
| 13 | **Shareable pull and showcase cards.** One-tap images of a pull or binder page with lore caption, finish and Kaspa mint transaction as a "provenance stamp," plus public profile binders. | Pocket's 490M+ shared galleries; social proof | Pack opening, Daglabs, Trading | M | Share images must not show prices or "worth." |
| 14 | **Daglabs completion without a paid-set bonus.** Track completion per species line and finish with cosmetic *titles* and lore unlocks. Never grant a minted or valuable prize for completing a set of random paid items. | Kompu gacha prohibition (CAA 2012) | Daglabs | S | Avoids the one collection mechanic regulators have explicitly outlawed. |
| 15 | **Naming and "field notes" on owned cards.** Let owners nickname a Dagling and add a short note shown on their binder and trade listings. Store it off-chain or as cheap metadata. | Endowment effect; identity over yield | Deck builder, Daglabs, Trading | S–M | Moderate names (abuse filters). |
| 16 | **A lore cadence calendar.** Release a new narrated fragment or duelist epilogue every 2–4 weeks, drawn from real Kaspa events (blocks, network milestones) read as story. Keep the origin mystery permanent. Add a community "theory board" where official fragments are cross-referenced. | Fragmented lore plus a permanent mystery; free, zero-loss reward | Lore page, Story Mode, Home | M (ongoing) | None. |
| 17 | **Post-campaign progression.** After the ten duelists, add replayable "Ultra" gauntlets, handicap and mutator runs (Slay-the-Spire-style ascension), and cosmetic badges per tier. | Run-based unlock cadence; "little victories" | Battle, Story Mode | L | None. |
| 18 | **Community and starter decklists.** Publish curated decks that can be built from the starter deck, plus player-submitted lists with "you own X/50" overlays. | Pocket community decks; lowers the deck-builder barrier | Deck builder | M | None. |
| 19 | **Trading board trust features.** Add wishlist matching ("who has what I need"), trade offers in card-for-card mode by default, and clear fees. | Thin-marketplace lessons; collector identity | Trading | M–L | Card-for-card defaults reduce "cash-out" framing. Keep KAS price listings secondary and adults-only. |
| 20 | **Onboarding copy test.** Use one sentence per system, e.g. "Duel to unlock lore. Packs are optional. Every card is a real on-chain mint." Measure time to first match (target under 5 minutes) and D1/D7 retention. | Duolingo's copy-clarity wins; Snap's text-minimalism | Home, Battle, PWA | S | None. |
| 21 | **Responsible-play panel.** Add optional monthly spend caps, a purchase history in fiat, and self-exclusion from the shop. | Ukie principles; DFA/FTC direction | Shop, PWA settings | M | Strong evidence of good faith for regulators. |
| 22 | **Creator programme rules.** Require on-video odds disclosure and #ad labelling, and forbid "investment" talk and targeting of minors. Supply creators with loaner-deck content, not only pack-opening content. | FTC influencer findings; Brazil youth exposure data; Xiao's ad studies | Marketing | S | Advertising rules (UK CAP code, FTC endorsement guides). |

### Things NOT to do

- **Don't put the token or KAS price anywhere in the game loop.** Never show "your collection is worth X," never link rewards to holdings, and never use "earn" language.
- **Don't give ownership any gameplay or earnings multiplier.** Parallel's pay-to-earn deck-share rule is the anti-pattern.
- **Don't use countdown timers,** "last chance" banners or limited-time pack offers inside the opening flow.
- **Don't telegraph rarity before a card flips,** and don't fake near-misses.
- **Don't reward completing sets of random paid pulls** with minted or valuable prizes (kompu gacha).
- **Don't add intermediate currencies** (gems, shards) between fiat/KAS and packs.
- **Don't quietly cut reward rates.** Hearthstone's 2020 and 2024 backlashes show the cost. Announce changes and err generous.
- **Don't market the burn as deflationary** or as holder value.
- **Don't gate the first match behind a wallet.**

## Caveats

- **Third-party revenue and DAU figures** (AppMagic, Udonis) are estimates, not company disclosures. DeNA's own statements confirm the direction of Pocket's decline but not exact figures.
- **No published DAU or retention data** was found for Marvel Snap, Magic Arena, Balatro or Slay the Spire. Sections 1 (partially), 5 (partially) and 8 rely on design analysis rather than sourced findings.
- **Evidence that transparency increases trust or spend is weak.** What exists shows that *hiding* odds inflates spending. Recommendations 2 and 6 rest on compliance and ethics, not a proven revenue lift.
- **Several regulatory items are proposals, not law:** the EU DFA (expected Q4 2026, application likely 2028+) and the EU KIDS Act (proposed September 2026). Sorare's prosecution is unresolved (trial June 2027).
- **Nothing here is legal advice.** Paid random packs of tradable NFTs sit in unsettled territory in most jurisdictions, and Daglings should obtain per-market counsel before launching paid packs, especially in the UK, Belgium, Brazil and the US.