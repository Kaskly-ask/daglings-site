# Report — overnight item 7: `site.css` split along page seams

Branch `refactor/site-css-split` · preview <https://refactor-site-css-split.daglings.pages.dev>
· 2 commits on `main` 7a67828 (94d92e5 the split, e65164c CLAUDE.md) · 2026-09-28

**Result: the per-page split (design B) is done and renders identically** — 0 of
148 captures differ, including 86 beyond the standard snapshot set.

## File layout

| file | linked by | contents |
| --- | --- | --- |
| `css/site.css` | every page | rules more than one page can match (353 of 737 selector rules) |
| `css/home.css` | `index.html` | 130 rules: hero, width line, story sections, chain record, name fan, and their MOBILE PASS lines |
| `css/daglabs.css` | `daglabs.html` (`roster.html` redirects there) | 54 rules: standing/titles, catalogue cells, chips, scale, prompt, reveal |
| `css/deck.css` | `deck.html` | 144 rules: nicknames/notes, community decks, builder, Save and My decks |
| `css/trade.css` | `trade.html` | 56 rules: board, listings, picker, statusbar, room |

- Each page file is linked straight after `site.css` and before any other page
  stylesheet; rules keep their original relative order, and each page's share
  of the MOBILE PASS stays last in its file.
- Battle, shop, rules and lore get no file of their own (1, 2, 16 and 0
  one-page rules; the 16 are the shared rules diagrams, shared on purpose).
- Five sections whose banner says they are shared by design stay whole in
  `site.css` (file-header safety rules, Kaspa mark, burn counter, TOC, pictured
  deck), so `.kaspamark--cap` and `.burn--hero` are still where CLAUDE.md says.
- Also: four `<link>`s; `sw.js` `v51-css` with the four files in
  `SHELL_FILES`; two `js/home.js` comments repointed; the CLAUDE.md line.

## Bytes per page

All CSS a page links, LF as committed, each file gzipped separately.

| page | before raw / gzip | after raw / gzip | gzip change |
| --- | --- | --- | --- |
| index | 207,607 / 61,878 | 177,755 / 56,684 | −8.4% |
| daglabs | 207,607 / 61,878 | 160,917 / 51,217 | −17.2% |
| deck | 207,607 / 61,878 | 173,362 / 54,028 | −12.7% |
| trade | 207,607 / 61,878 | 159,503 / 50,505 | −18.4% |
| battle | 277,686 / 81,808 | 220,851 / 67,818 | −17.1% |
| shop | 278,818 / 86,059 | 221,983 / 72,069 | −16.3% |
| rules | 228,381 / 67,989 | 171,546 / 53,999 | −20.6% |
| lore | 220,033 / 65,914 | 163,198 / 51,924 | −21.2% |
| 404 | 207,607 / 61,878 | 150,772 / 47,888 | −22.6% |

Brotli shows the same pattern (−7.4% to −21.7%). `site.css` alone goes from
130,340 / 36,693 gz to 73,505 / 22,703 gz.

## Why the cascade is unchanged

`site.css` was cut into atoms — one selector under its chain of
`@media`/`@container` conditions, with its declarations. On a page only two
things can differ: rules it no longer loads (these must be unable to match
anything on it), and pairs whose order flipped (a moved rule now after a shared
rule it used to precede — which matters only if both hit the same element or
pseudo-element, set the same property with the same `!important`, and tie on
specificity). Media conditions were treated as all active at once
(conservative, width-independent); properties were compared as physical
longhands; every keyframe travels with its only user.

- **Assignment:** which pages a rule can match came from a token scan of each
  page's HTML plus every JS module it can import (comments counted, which is
  conservative — `.hero`, `.record`, `.enter`, `.lists` stayed shared because
  other pages' comments mention them), and from a rule matcher run in every
  captured state with dynamic pseudo-classes stripped. A rule matching exactly
  one page moved; any moved rule that met a later shared rule on one element
  with a real tie went back to shared.
- **Three demotions back to shared**, each the hazard the sweep named:
  `.dkdecks__close` (twice) against the MOBILE PASS's later
  `.btn { display: inline-flex }`, and `.record__title .kaspamark__logo`
  against the Kaspa-mark section's later sizing.
- **57 pairs never observed together** survived a static filter and were
  cleared by hand (e.g. `[data-reveal]` exists only on index sections; the rest
  are descendant pairs in containers that never nest).
- **An independent verifier** using the browser's own CSS parser checked all 11
  pages: every new rule is an unedited original; every dropped rule is
  impossible on its page and never observed there; no flipped pair with a
  possible tie was ever observed on one element (index 2,323 possible ties, 0
  observed; daglabs 2,149 / 0; deck 5,897 / 0; trade 1,876 / 0); keyframes and
  at-rules intact; the union of the new files equals the original's 737 atoms.
  **0 failures.**

## Snapshot proof

- **Standard tool** (62 captures, 31 states at 390 and 1440): 0 differ; 30
  INFO-only (the new stylesheet in the list).
- **Widened** (148 captures: 43 extra states — journal seeded, nav menu open,
  showcases, hero flipped, all of Daglabs discovered, nickname editor, a card in
  an active trade, the builder with a deck open/Unsaved/Saved/stale/grouped, the
  My decks panel, every trade room state, the shop quote and pack overlay, both
  battle sheets, rules and lore contents open): 0 differ; 94 INFO-only.
- **Negative control:** loading `home.css` before `site.css` on index made the
  same tool report 6 of 6 captures changed (rumor section padding 234 → 108 px).
  Reverted.
- **Not covered:** 19 moved rules never matched in any capture (e.g.
  `.labreveal`, never created under reduced motion; `.dksave.is-saved`, whose
  flash ends before capture) — all built from one-class literals and cleared
  statically; the install prompt, Story's in-duel HUD, barks and end screens
  (the battle page only loses rules, so it has no flipped pairs); hover and
  in-between widths (the matcher treats them as always on).

## The editing cost (written in each file header and in CLAUDE.md)

Page files now win every specificity tie against `site.css`. A rule another page
can match belongs in `site.css`. An equal-specificity override of `site.css`
from a page file is now deliberate, not an accident of order. An override of a
rule in a page file goes below it, in that file.

## Tests

`npm test` green (23/23 click flows) **against a warmed server**
(`DAGLINGS_PORT=8951`). With a freshly started server, four dev-gated flows
fail under load (pack-reveal, story-staging, story-reward, and story-ladder or
shop-agegate): the server's first `/__assets.json` took 15–17 s tonight,
because it waits for the full art check, and those flows wait 10–15 s.
**Unmodified HEAD failed the same four flows with the same 14 assertions**, so
it is not the split. Also run against this worktree: check-sw ok (90 shell
files), check-safearea all ok, check-mobile 0 issues, check-pwa 24/24
(caching `daglings-shell-v51-css`).

The splitting and verification tooling is in the session scratchpad
(`csssplit/`), not committed.

## Note on how this report was written

The subagent's harness blocked it from writing this file; the lead wrote it from
the subagent's report.
