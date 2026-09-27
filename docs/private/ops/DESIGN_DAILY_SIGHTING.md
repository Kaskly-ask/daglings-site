# Design — The Daily Sighting

**Status: DESIGN ONLY. Not built, and deliberately not built yet.** Every part of
it that matters is server-enforced, and there is no server. A client-side version
would be a client-side version of a thing whose whole integrity is "one per
wallet per day", which localStorage cannot promise.

Written 2026-09-25 against `docs/private/ops/RESEARCH_TCG_RETENTION.md` rec 11.

---

## 1. What it is

Once a day, **one species surfaces**. It is named and pictured on the home page
and in Daglabs, free, with no wallet and no purchase. A wallet that holds a
starter deck may **mine exactly one of that species that day, at mint cost**,
while the day's supply lasts. The species is always a **base form**, rolled
plain or holo, never red — the three supply bounds are in §5.

The whole shape in one line: **you know what you are buying before you pay, and
the only thing left to chance is the individual.**

That is the opposite of a pack, and the difference is the entire point of the
feature. A pack is ten unknown species at unknown finishes. A Sighting is one
known species whose level and finish roll at published, exact, species-specific
rates.

### What it is not

- **Not a loot box.** §7 is the reasoning, at length, because it is the reason
  this feature is worth building at all.
- **Not a login reward.** Nothing is given away. The mint costs what a mint
  costs.
- **Not recoverable.** A missed day is missed. §6.
- **Not a streak.** It does not count consecutive days and nothing accumulates.
  The Field Journal (rec 12) is the streak feature and is separate on purpose —
  a ritual that also punishes you for missing it is two mechanics wearing one
  coat.

---

## 2. Why one species a day

Pokémon TCG Pocket's free pack every twelve hours is the clearest evidence in the
research that a **free daily ritual** is what gets an app opened: 150M+ downloads
by October 2025, and 490M+ shared showcase galleries. It is also the clearest
evidence that a free daily pack **does not keep people for years** — DeNA's own
Q3 report acknowledged existing users dropping off with acquisition still strong.

So the Sighting copies the ritual and not the pack. What is free is **seeing**:
the species, its art, its band, its flavour, its place in the catalogue. What
costs money is the mint, and the mint is optional. A reader who never spends
anything still has a reason to open the site every day, and gets the part of
Pocket's loop that actually retained people — the collection surface and the
thing to look at — without the part that is a paid random pull.

It also answers the Zeigarnik pull the research names in §5: a catalogue with 32
of 35 lit is a catalogue with three named gaps, and a Sighting is the one
mechanic that can close a *named* gap. A pack cannot. That is the difference
between "spend until the last three appear" and "the last three will each come
round".

---

## 3. Data shape

### The schedule

The day's species is **decided by the server and published in advance for the
current day only**. It is not derived client-side from the date, because a
client-derived schedule is a schedule anybody can read a year ahead, and a
readable schedule turns "today's Sighting" into "wait for the day Kiwatt comes
up", which is a different and worse feature. The server's scheduler also
enforces the rotation bound (§5): an even rotation through the base forms, never
the same species two days running.

```
GET /api/sighting/today
```

```jsonc
{
  "day": "2026-09-25",          // UTC. See §6 on why UTC and not local.
  "speciesId": "carapip",
  "closesAt": "2026-09-26T00:00:00Z",

  // The published odds for THIS species, computed server-side from the same
  // constants js/roll.js holds. Sent rather than computed in the page so the
  // server is on record as having stated them — see §7.
  "odds": {
    "holoRate": 0.1,            // the Sighting rate, not the pack rate
    "redRate": 0,               // no red roll on a Sighting. See §5, supply bounds.
    "extremeRate": 0.005,
    "band": { "min": 1, "max": 5 },
    "levelBias": 2.4,
    "perCard": {
      "plain":  0.90,
      "holo":   0.10,
      "red":    0,              // no red roll, so no gold or purple either
      "gold":   0,
      "purple": 0
    }
  },

  // The global cap (§5): today's total, for the panel's "while supply lasts".
  "supply": { "cap": 1840, "remaining": 1212 },

  "mint": {
    "usd": 0.60,                // one card, priced like one card
    "requiresStarterDeck": true
  }
}
```

### What the wallet's state looks like

```
GET /api/sighting/me            // authenticated to an address
```

```jsonc
{
  "day": "2026-09-25",
  "eligible": true,             // holds a starter deck
  "mined": false,               // this wallet, this day
  "reason": null                // or "no-starter-deck" | "already-mined" | "closed"
}
```

**`mined` is a server fact and the client only ever displays it.** This is the
one field the whole feature's integrity rests on, and §4 is about nothing else.

### Local state

Almost none, and that is deliberate. The client may cache today's species and
odds for the page to render offline. It must **not** cache `mined`, because a
cached `false` is an invitation to a second mint and a cached `true` is a
Sighting somebody paid for and cannot see.

---

## 4. The server contract

This is the half that does not exist, and it is why the feature does not either.

### One per wallet per day, enforced server-side

```
POST /api/sighting/mint
  { address, day, signature }
```

The server, in one transaction:

1. **Checks the day.** `day` must equal the server's current UTC day. A client
   that asks for yesterday is refused, not accommodated.
2. **Checks eligibility.** The address holds a starter deck. Read from the chain,
   not from the request.
3. **Checks and claims the slot atomically.** A unique constraint on
   `(address, day)` — not a read-then-write, which is a race two tabs can win
   together. The insert is what reserves the mint; if it conflicts, the answer is
   `already-mined` and nothing is charged.
4. **Takes payment**, then rolls, then mints — in that order, the same order
   `js/open.js` already keeps for a pack (take, mint, then show). A roll that is
   shown before it is paid for is a roll somebody can decline.
5. **Rolls with `rollFor` from `js/roll.js`**, seeded from the purchase
   transaction hash, exactly as the pack mint path is specified to. The holo rate
   is the only parameter that differs (§5).

> **Why a unique constraint and not a check.** "One per wallet per day" is the
> single claim this feature makes that a player could profit from breaking. Two
> requests half a millisecond apart both pass a `SELECT` and both proceed. The
> constraint is the only version of this rule that is true under concurrency, and
> it is cheap.

### What the client is never trusted for

The same rule `js/campaign.js` already carries for campaign rewards, for the same
reason: the client's copy is a cache of what the server will say.

- Whether this wallet has mined today.
- Whether it holds a starter deck.
- What day it is.
- What the roll was.

### Verifiability

The Sighting inherits rec 6's commit–reveal when that lands, and is a *better*
surface for it than a pack: there is only one card, the species is already known,
and the only unknown is a roll whose inputs are two public numbers. A buyer can
recompute their own card from the transaction hash and check it, which is what
`js/roll.js`'s purity contract exists for.

---

## 5. Rarity accounting

### The daily holo rate is 1/10, not 1/20, and it is on screen

A pack holo is 1/20 per card. A Sighting holo is **1/10**, stated in the panel
next to the mint button, as a number and not as "improved odds".

**Why it is different at all.** A Sighting is one card against a pack's ten. At
the pack rate a single card is a 5% chance of a foil, which is a coin nobody
feels; the ritual would be a daily 95% disappointment. Doubling it makes one card
a reason to come back without making it a reason to buy ten.

**Why it is stated rather than quietly better.** Hearthstone's 2020 and 2024
reward-track backlashes are the research's evidence that players audit rates
closely and read a quiet change as betrayal. A rate that is better than the pack
rate and not said out loud is a rate that looks like a bug when somebody works it
out, and a rate that can be quietly lowered later. Both directions are worse than
printing it.

### Red, gold and purple are impossible, and the panel says so

Gold and purple have no rates of their own — they are what a red is called when
the individual underneath it clears a level gate (`RULES` §3b, §3c). A Sighting
has **no red roll at all** (supply bound 1, below), so none of the three can
come out of one, on any day:

| Species (band) | holo | red | gold | purple |
| --- | --- | --- | --- | --- |
| Kindling (1–4) | 10.0% | **impossible** | **impossible** | **impossible** |
| Carapip (1–5) | 10.0% | **impossible** | **impossible** | **impossible** |
| Gravern (5–9) | 10.0% | **impossible** | **impossible** | **impossible** |

That is not a caveat to bury — it is the strongest single thing this feature has
to say about itself, and it goes in the panel: *"No red, gold or purple is
possible from a Sighting."* The chase finishes stay where they are earned: packs.

**A pack can never say that.** A pack rolls species uniformly, so its gold rate
is an average over the roster and the honest statement is a small number. A
Sighting's odds are exact, specific, and sometimes zero.

### The figures are derived, never typed

Every number above comes from `js/odds.js`, which derives them from
`js/roll.js`'s constants and the species' own band. The Sighting needs one
addition to that module — a per-species variant of `packOdds` taking a holo rate
override — and `scripts/odds.test.mjs`'s drift checks extend to it unchanged.
**No rate may be written into a page**; that check already exists and already
fails on one.

### Supply bounds

A Sighting sells a species by name, every day, at mint cost. Unbounded, that is a
tap on the supply of every species in the catalogue, and it would undercut the
two things packs exist for: the chase finishes and the high end of each line.
Three bounds keep it a ritual rather than a faucet, and the server enforces all
three — the client is never trusted for any of them (§4).

1. **Base forms only, and no red roll.** The day's species is always a base form
   (a species with no `evolves_from`), and its finish rolls **plain or holo
   only**. No red, so no gold and no purple. Evolved forms and every red-born
   finish come from packs and nowhere else, which is what keeps a Sighting from
   diluting either.
2. **A global daily cap.** The total number of Sighting mints across all wallets
   in a day is capped at a fixed fraction of the **previous seven days' booster
   volume** (cards minted from boosters): `cap = SIGHTING_CAP_FRACTION × that
   week's booster cards`, computed at the day's open and published with the day
   (`supply` in §3). When it is reached the Sighting closes for the day and the
   panel says **"Today's Sighting has all been mined"** — sold out in plain words,
   never a countdown and never a "hurry". The cap tracks demand for packs rather
   than being a number somebody typed, so the Sighting can never outgrow the
   thing it sits beside. `SIGHTING_CAP_FRACTION` is a server constant, set at
   launch and changed only with a note in this doc.
3. **Species rotation.** The scheduler **rotates evenly through the base forms,
   and never picks the same species two days running.** No species is a daily
   staple, and no species' supply is set by the calendar. There is no per-year
   number: coverage is trivial once the roster grows, and it is about to grow by
   more than a hundred species.

### Supply

A Sighting mint is a mint. It is one more instance of that species on-chain, on
the same terms as a pulled one, and it carries no marker saying where it came
from beyond the transaction. Nothing about the card is different — not its art,
not its frame, not its footer — because "how you acquired it" is not a property
of a Dagling and making it one would create a two-tier catalogue.

---

## 6. Skipped days are gone

A missed Sighting is not recoverable: no catch-up, no backlog, no "mine
yesterday's for double", no token that buys a past day.

**Why, given that the research is full of warnings about punishing absence.** The
warnings are about *streaks* — Duolingo's freezes and earn-back exist because a
streak's whole value is its length, so losing one to a bad Tuesday costs a player
something they built. A Sighting is not built. Missing Wednesday costs a player
one optional purchase of a species that will come round again.

Making it recoverable would do real damage:

- **A backlog is a countdown.** "3 sightings expiring in 2 days" is a limited-time
  offer with a timer on it, which is on the never-build list and is the exact cue
  the livestream streak study (PMC, 2026) found openings forming around — 93.1%
  of openings happened inside streaks, driven by monetisation cues rather than
  rarity.
- **A recoverable day is a stockpile.** Ten saved days mined at once is a
  ten-card random purchase, which is a pack with extra steps.
- **Irrecoverable is what makes it gentle.** Nothing is lost by missing it, so
  there is no reason to feel pursued by it. That is only true while there is
  nothing to lose.

**The day is UTC**, one boundary for everybody. A local-midnight boundary gives a
player in one timezone a different species from a player in another on the same
calendar day, which breaks the one thing that makes a daily species worth talking
about: that it is the same one for everyone. The panel says "today, UTC" and
prints the local time it closes, so nobody has to do the arithmetic.

**And there is no countdown.** The panel says "Today's sighting" and, once mined,
"Mined. The next one surfaces after 00:00 UTC." A ticking clock on a purchase
screen is pressure; a stated boundary is information. Rec 11's own caution is to
avoid countdown pressure and use a gentle "new sighting available".

---

## 7. Why this is not a loot box

The reasoning matters more than the conclusion, because the conclusion is the
thing a regulator would test.

### The legal test

Most gambling tests look for **consideration + chance + a prize of money's
worth**. The research's own assessment of a paid random pack of freely tradable
NFTs priced in a liquid cryptocurrency is that it "meets all three more plausibly
than any conventional loot box". The Sighting is designed to fail the middle one.

### Where the chance goes

| | A pack | A Sighting |
| --- | --- | --- |
| **What** you get | 10 unknown species | 1 **known** species, named before payment |
| **Which** species | random, uniform over 35 | **not random** |
| What is random | species, level, split, finish | level, split, finish |
| Odds stated | per-card averages over the roster | **exact, for this species, sometimes zero** |
| Can it produce a red, gold or purple | always, at some rate | **never**, and it says so |

**The species is not chance, and the species is the thing of value.** A buyer who
pays for today's Carapip receives a Carapip. What varies is which individual —
its level inside a published band, and its finish at published rates. That is
much closer to buying a named card in a known condition than to buying a sealed
random pack.

It is also the shape the research recommends outright: rec 5 asks for "a
non-random purchase path… published contents, only the finish randomised or also
fixed", citing the FTC's Genshin order requiring a direct alternative. A Sighting
is that path, at one-card scale, available every day.

### What the disclosures do

Every mechanism the research names as *reducing* risk is present, and every one
it names as *creating* risk is absent.

Present:

- **Odds on the purchase screen, before the button** (Apple 3.1.1, Google Play),
  and exact rather than averaged.
- **Fiat price primary**, the same as the shop (rec 3, FTC).
- **No currency layer.** The mint costs dollars, paid in KAS, like everything
  else. No gems, no tickets, no "sighting tokens" — an intermediate currency is
  on the never-build list and is the specific thing the FTC's order bans selling
  loot boxes for.
- **A hard per-day cap of one**, server-enforced. This is a spending limit built
  into the mechanic rather than bolted on, and it is the strongest harm-reduction
  property the feature has: **a player who wants to spend more cannot.**
- **An 18+ gate**, inherited from the shop, because it is a paid purchase.

Absent:

- No streaks, and none possible — one per day is the ceiling.
- No countdown, no "last chance", no limited-time framing (§6).
- No pre-reveal rarity telegraphing: the reveal reuses `js/open.js`'s rebuilt
  choreography, which is face-down, identically wound up, and escalates only
  after the flip.
- No near-miss, no "you almost got the gold".
- No prize for collecting a set of them (kompu gacha; see `js/titles.js`).

### The honest caveat

**This is not legal advice and the feature is not risk-free.** Two things remain
true and should be said to counsel rather than argued away:

1. **A random element and a tradable prize still coexist.** The finish roll is
   chance, and a holo is worth more on a secondary market than a blue. Removing
   the species from the gamble narrows the exposure considerably; it does not
   erase it. The version with no exposure at all is a fixed finish as well as a
   fixed species, and that option should be on the table — rec 5 explicitly
   offers "only the finish randomised **or also fixed**".
2. **Zendle et al. (Computers in Human Behavior, 2019) found the loot
   box/problem-gambling link held regardless of features** including cash-out and
   pay-to-win. The literature's caution is not satisfied by good design; it is
   satisfied by not selling random things to people who should not be buying
   them, which is what the age gate and the per-day cap are for.

Per-market counsel before this takes money, especially UK, Belgium, Brazil and
the US — the same condition the audit's regulatory checklist puts on paid packs
generally.

---

## 8. UI

### Home

A single band, under the hero, above the story. Free, no wallet, no gate.

```
TODAY'S SIGHTING · UTC
[ card art ]   CARAPIP  #004
               Coolant · Insect · widths 1–5
               "…flavour line…"
               → See it in Daglabs
```

Not a purchase surface. A reader who is never going to spend anything should get
the whole of what is free here: the species, its art, and a route into the
catalogue. The mint lives on the Daglabs panel, one click away, where the odds
panel can be beside it.

Under `prefers-reduced-motion` and on a cold browser it is exactly this, static.
Nothing about it depends on a wallet.

### Daglabs

The Sighting's own panel, above the grid, and it has three states.

**Not connected** — the species, its odds, and the price. No connect prompt
dressed as a buy button; the page already has one prompt and does not need two.

**Connected, eligible, not yet mined:**

```
TODAY'S SIGHTING · CARAPIP

One Carapip, mined at cost. You know the species; the individual is rolled.
  $0.60  ·  ≈ 15.30 KAS  ·  7.65 KAS burned

WHAT THE ROLL DECIDES                 [ the odds panel, the shop's component ]
  Level        1–5, weighted low
  Blue         90.0%      most cards
  Blue holo    10.0%      about 1 in 10   ← twice the pack rate. Stated.
  Red          —          not possible from a Sighting
  Gold         —          not possible from a Sighting
  Purple       —          not possible from a Sighting

One per wallet per day, while today's supply lasts. Today closes at 01:00 your time.

                                                   [ Mine this Carapip ]
```

**Mined, or ineligible** — the panel says which, plainly, and offers nothing:

- *"Mined. The next sighting surfaces after 00:00 UTC."* — with the card it
  produced shown, which is the whole payoff and belongs here rather than being
  something to go and find in My Deck.
- *"Sightings are for wallets holding a starter deck."* — a statement, with a
  link to the shop, not a countdown and not a nag.

The odds panel is **the shop's component** (`renderOdds` in `js/shop-page.js`,
which would move to its own module). Not a copy. A second implementation is a
second thing to keep in step, and the whole disclosure argument rests on the
summary and the full table never disagreeing.

### The reveal

One card, through the same choreography as a pack: face-down, the identical
420ms wind-up, the flip, then sound and haptics. There is no "reveal all" because
there is one card, and no summary bar — the card lands on the panel.

**No "mine another" anywhere.** There is nothing to mine another of; the cap is
the mechanic. This is the one screen on the site where that is true by
construction rather than by restraint.

---

## 9. How it feeds "N of M mined"

`js/daglabs.js` already prints `${mined} of ${total} mined`, off `js/discovery.js`,
which is current holdings ∪ a local per-address record.

**A Sighting mint needs no new plumbing at all.** It mints a real instance into
the wallet, so the next `getHoldings()` read folds it into the record and the
species lights — the same path a pack pull, a trade and a campaign reward already
take. `recordHoldings()` does not care where a holding came from and must not
start caring.

Three consequences worth writing down:

- **The counter goes up by one, on the day, for a species the player chose to
  close.** That is the Zeigarnik payoff and it is the reason the feature is on
  Daglabs rather than only on Home: the gap closes in front of the catalogue that
  showed it.
- **It cannot go down.** Discovery is a memory that can only add, so mining
  today's Carapip and trading it away tomorrow leaves 004 lit.
- **It feeds the titles too** (`js/titles.js`), which are derived from the same
  standings. A Sighting can complete a type and earn a cosmetic title, and that
  is fine: the title is worth nothing, which is exactly what keeps completion
  clear of the kompu gacha prohibition. It must never become a card.

---

## 10. What has to exist first

In order. None of it is client work.

1. **The mint server**, with the quote contract HANDOFF already specifies.
2. **A real wallet**, because eligibility is "holds a starter deck" read from the
   chain, and `js/wallet.js` is a stub.
3. **The starter deck**, which is `available: false` in `data/pricing.json`
   because RULES §2's curated lists do not exist. The Sighting's eligibility rule
   names a product that cannot currently be bought.
4. **The 18+ gate** (rec 4), because this is a paid purchase.
5. **Per-market legal advice** (§7).

Until 1 and 2, any version of this is a daily species on a page with a button
that cannot honestly promise one per wallet per day. Building the free half early
— the species on Home and Daglabs, with no mint — **is** worth considering on its
own: it is the whole ritual, it needs no server beyond a published schedule, and
it is the part the research actually credits with retention.
