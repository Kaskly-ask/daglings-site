# What is public, and what is not

Every file in this repo is listed below under exactly one heading. The repo may
be opened up later; this is the classification that decides what goes.

- **PUBLIC** — safe to open-source. The game's rules and its maths (the engine,
  the pack roll, the odds, the match log that makes a duel replayable), the site
  itself, and the tests that prove those claims. Anything daglings.com serves to
  every visitor is public already; this file does not pretend otherwise.
- **PRIVATE-STORY** — nothing wrong with it, but it spoils the game: the
  campaign's dialogue and cast, the lore bible, the lore page's source, the
  roster pool and prompts for species that have not surfaced yet.
- **PRIVATE-OPS** — how the thing is run: the handoff and the agent notes,
  audits and regulatory checklists, design and research docs, pricing
  reasoning, server contracts, the dev server and every dev script.

**Three mechanisms, and what each one does:**

| | what it controls |
| --- | --- |
| `docs/private/` | where private *docs* live (`story/`, `ops/`) |
| `.gitattributes` `export-ignore` | what a public mirror made with `git archive` leaves out (HANDOFF §37) |
| `_redirects` | what **daglings.com** refuses to serve. Pages deploys the whole repo, so without it every file here — this one, HANDOFF, the story docs — is a URL |

`scripts/check-public.mjs` (in `npm test`) fails if a tracked file is not
listed here, if an entry below matches nothing, or if a file's heading and its
`export-ignore` disagree. Add a file, add its line.

A trailing `/` means every file under that folder.

Reviewed at v60 (2026-10-01), after the seven overnight branches and the 2026-09
intake merged: every file they added has a line here, each overnight report and
design doc its own; the 87 provisional species' art is under `assets/` (not in the
mirror) and their source names doc stays untracked.

## PUBLIC

**The site.** Served to every visitor already.

- `index.html`
- `daglabs.html`
- `deck.html`
- `battle.html`
- `shop.html`
- `trade.html`
- `rules.html`
- `lore.html`
- `roster.html`
- `story.html`
- `404.html`
- `manifest.webmanifest`
- `sw.js`
- `_headers`
- `css/`
- `js/` — including the engine (`battle-engine.js`), the pack roll (`roll.js`), the odds (`odds.js`), the match log (`match-log.js`), the AI and its hidden-information rule (`battle-ai.js`, `ai-search.js`, `ai-view.js`, and the experimental banking plan `ai-bank.js`), and the wallet, trade and mint **stubs**, which are fakes by design (CLAUDE.md) and hold no key and no real address.

**Runtime data the site loads.** Public by being served.

- `data/daglings.json` — the roster: species only, no individuals.
- `data/decklists.json`
- `data/starters.json` — the three fixed starter-deck lists (RULES §2), card for card. Public because a fixed product's contents are something a buyer is owed, not a secret, and every species in them is on the released roster. The product itself is **not enabled** (`data/pricing.json`); the design reasoning and the arena results are PRIVATE-OPS (`docs/private/ops/DESIGN_STARTERS.md`).
- `data/cardbacks.json`
- `data/pricing.json` — the price list the shop shows. The reasoning behind it is PRIVATE-OPS (HANDOFF §20, §22).
- `data/chain.json` — the **public burn address** only. `treasury` and `mint` are `null` placeholders; the day either is filled with a real address, re-decide this line.

**The rules, and the checks that prove the maths.**

- `docs/DAGLINGS_RULES.md`
- `docs/DAGLINGS_TYPES_AND_CLASSES.md`
- `scripts/battle-rules.test.mjs` — the engine, the AI, and match replay (`replay` / `replayWithAI`).
- `scripts/odds.test.mjs` — the published odds are the engine's.
- `scripts/titles.test.mjs`
- `scripts/responsible.test.mjs`
- `scripts/journal.test.mjs`
- `scripts/decklists.test.mjs`
- `scripts/starters.test.mjs` — every starter is a legal 50-card deck on the curve, and the product stays off.
- `scripts/notes.test.mjs`
- `scripts/battle-sim.mjs`
- `scripts/ai-arena.mjs`
- `scripts/gear-sim.mjs`
- `scripts/economy-stats.mjs` — the block-economy experiment's flags and played-level statistics, shared by the sim and the arena.
- `scripts/battle-economy.test.mjs` — the economy flags: the default game unchanged, each flag doing what it claims, banking hidden-information and replay.

**Repo furniture.**

- `PUBLIC.md`
- `.gitignore`
- `.gitattributes`
- `package.json`
- `package-lock.json`

**Art** — served by the site, so not a secret, but **not in the mirror**: ~400 MB, and whether the art is open-sourced is a licensing decision for the owner.

- `assets/Daglings_NoBackground/` (not in the mirror)
- `assets/NpcDuelests/` (not in the mirror)
- `assets/brand/` (not in the mirror)
- `assets/daglings/` (not in the mirror)
- `assets/masterbackgroundimage/` (not in the mirror)
- `assets/og/` (not in the mirror)
- `assets/pack/` (not in the mirror)
- `assets/scene/` (not in the mirror)
- `assets/sfx/` (not in the mirror)
- `assets/BattleMusic/` (not in the mirror) — the music as delivered, and `playlists.json`, which says which track plays where.
- `assets/music/` (not in the mirror) — the looped tracks the site plays, and their manifest, written by `scripts/make-music.mjs`.

## PRIVATE-STORY

**The source docs.** Moved to `docs/private/story/`.

- `docs/private/story/DAGLINGS_CAMPAIGN_DIALOGUE.md` — every line of the campaign.
- `docs/private/story/DAGLINGS_CAMPAIGN_CAST.md` — the ten duelists, their decks and unlocks.
- `docs/private/story/DESIGN_CAMPAIGN_DECKS.md` — the ten designed decklists and rigs; `build-campaign.mjs` builds the decks from its tables.
- `docs/private/story/CAMPAIGN_SCRIPT.txt` — the whole script in play order (generated).
- `docs/private/story/DAGLINGS_LORE.md` — the lore bible.
- `docs/private/story/DAGLINGS_LORE_PAGE.md` — the lore page's source.
- `docs/private/story/DAGLINGS_BASE_ROSTER.md` — the ~200-name species pool, including species that have not surfaced.
- `docs/private/story/DAGLINGS_ART_PROMPT.md` — the prompts future species are drawn from.
- `docs/private/story/ROSTER_EXPORT.txt` — the roster as text (generated by `scripts/build-roster-export.mjs`).
- `docs/private/story/NEW_ROSTER_2026-09.md` — the 87 species of the 2026-09 intake: ids, lines, guessed types, art paths.

**Generated from them, and loaded by the live site.** They stay where they are and stay served — the game needs them — but a mirror does not carry them.

- `data/campaign.json`
- `data/lore.json`
- `data/scene.json`

## PRIVATE-OPS

**The handoff and the agent notes.** At the repo root, not in `docs/private/`: Claude Code reads `CLAUDE.md` only from the root, and HANDOFF is cited by name from CLAUDE.md and ~35 code comments.

- `HANDOFF.md` — including the mint server's quote and purchase contracts and the campaign server's duel contract (§20, §22e).
- `CLAUDE.md`

**Audits, design and research.** Moved to `docs/private/ops/`.

- `docs/private/ops/REPORT_BLOCK_ECONOMY.md` — the block-economy experiment: the four candidate fixes measured, and the recommendation.
- `docs/private/ops/music-seams/` — waveform pictures of each music loop's seam, written by `scripts/make-music.mjs`.
- `docs/private/ops/AUDIT_2026-09.md` — includes the regulatory must-do checklist for paid packs.
- `docs/private/ops/AUDIT_SWEEP_2026-09.md`
- `docs/private/ops/AUDIT_CUTSCENES.md`
- `docs/private/ops/DAGLINGS_CARD_SPEC.md`
- `docs/private/ops/DAGLINGS_PROJECT_BRIEF.md`
- `docs/private/ops/DESIGN_DAILY_SIGHTING.md`
- `docs/private/ops/DESIGN_ONCHAIN_CARDS.md` — a card as a covenant UTXO on Kaspa L1, evolution as a covenant transition, wager escrow, and the testnet-10 prototype plan.
- `docs/private/ops/REPORT_ONCHAIN_V2.md` — overnight item 2: what the v2 design added, and its findings.
- `docs/private/ops/REPORT_SITE_CSS_SPLIT.md` — overnight item 7: how site.css was split per page, and the proof the cascade did not change.
- `docs/private/ops/REPORT_ROSTER_SCALE.md` — overnight item 5: the roster at 150, what changed and what needs a decision.
- `docs/private/ops/DESIGN_STARTERS.md` — the three starter lists: method, arena results, every iteration.
- `docs/private/ops/REPORT_STARTERS.md` — overnight item 6: the starter lists, the balance results and what is left before sale.
- `docs/private/ops/DESIGN_TRAPS.md` — trap cards: the experiment behind `CONFIG.traps` (off), rules text, hidden-information argument, AI.
- `docs/private/ops/DESIGN_TRAP_CARDS.md` — rig gear: the set of twenty, the rig pile, the beta switch, and the per-gear sim and arena numbers (§7).
- `docs/private/ops/REPORT_TRAPS.md` — overnight item 4: trap cards, what shipped and the sim results.
- `docs/private/ops/PACK_ASSET.md`
- `docs/private/ops/RESEARCH_CAMPAIGN_WRITING.md`
- `docs/private/ops/RESEARCH_TCG_RETENTION.md`
- `docs/private/ops/RESEARCH_KASPA_2026-09.md` — Kaspa after Toccata: covenants, tokens, tooling, fees.
- `docs/private/ops/pack-reference.png`
- `docs/private/ops/intake-2026-09/` — the intake's backdrop-cut report and review crops.

**Dev tools and every other script.** The dev server, the asset pipeline, the story builds, the browser flows, the performance probes.

- `tools/`
- `dev/`
- `_redirects` — it names the private paths.
- `scripts/assets.mjs`
- `scripts/starter-arena.mjs` — the design tool that balanced the starters; it reads the campaign's decks.
- `scripts/composite-cards.mjs`
- `scripts/make-square.mjs`
- `scripts/make-thumbs.mjs`
- `scripts/make-og.mjs`
- `scripts/make-icons.mjs`
- `scripts/make-sfx-manifest.mjs`
- `scripts/cut-pack.mjs`
- `scripts/cut-deck.mjs`
- `scripts/cut-cardbacks.mjs`
- `scripts/cut-portraits.mjs`
- `scripts/cut-scene-cutouts.mjs`
- `scripts/make-silhouettes.mjs`
- `scripts/make-music.mjs`
- `scripts/intake-cut.mjs`
- `scripts/build-roster-export.mjs`
- `scripts/contact-sheet.mjs`
- `scripts/build-lore.mjs`
- `scripts/build-campaign.mjs`
- `scripts/campaign-decks.test.mjs`
- `scripts/campaign-arena.mjs` — each duelist's deck at its tier against Medium with the pool deck and the three starters.
- `scripts/campaign-triggers.test.mjs`
- `scripts/scene-cues.test.mjs`
- `scripts/share.test.mjs` — it inspects `scripts/make-og.mjs`.
- `scripts/check-clicks.mjs`
- `scripts/check-sw.mjs`
- `scripts/check-mobile.mjs`
- `scripts/check-pwa.mjs`
- `scripts/check-safearea.mjs`
- `scripts/check-public.mjs`
- `scripts/perf-deck.mjs`
- `scripts/perf-mobile.mjs`
- `scripts/perf-roster.mjs` — measures the pages at a synthetic roster size (HANDOFF §38).
- `scripts/perf-lore.mjs` — profiles the lore page on the phone preset: TTI, long tasks while scrolling, live listeners, art bytes.
- `scripts/roster-scale.test.mjs` — the pure modules at a synthetic 150-species roster; reads the private campaign data.
- `scripts/clicks/`
- `scripts/lib/`
