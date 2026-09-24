/**
 * DAGLINGS — roster loading.
 *
 * data/daglings.json is a bare array of species. A { season, species }
 * wrapper is also accepted, so the file can grow a header later without
 * touching either page.
 */

import { setArtManifest, setCardBacks } from "./card.js";

/**
 * Loads the roster and, alongside it, two things the card component needs
 * before it renders anything:
 *
 *   the ART MANIFEST, which versions art URLs (scripts/make-thumbs.mjs)
 *   the CARD BACKS, the list of face-down variants (scripts/cut-cardbacks.mjs)
 *
 * NEITHER IS FATAL IF MISSING. Without the manifest the site serves art with no
 * `?v=`, which is how it behaved before it existed; without the backs list
 * every card falls back to the CSS-drawn back. Both are fetched alongside the
 * roster rather than in series, so they cost one round trip between them.
 *
 * THE BACKS LIST IS WHY THE COUNT IS NEVER WRITTEN DOWN: it is generated from
 * whatever `assets/brand/cardback-*.png` files exist, so adding a variant is a
 * PNG and `npm run assets`, with no code change anywhere.
 *
 * @param {string} [url]
 * @returns {Promise<{species: object[], season: number}>}
 */
export async function loadRoster(url = "data/daglings.json") {
  const [res, manifest, backs] = await Promise.all([
    fetch(url),
    fetch("assets/daglings/manifest.json")
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({})),
    fetch("data/cardbacks.json")
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
  ]);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  const data = await res.json();

  setArtManifest(manifest);
  if (backs) setCardBacks(backs);

  return Array.isArray(data)
    ? { species: data, season: 1 }
    : { species: data.species ?? [], season: data.season ?? 1 };
}
