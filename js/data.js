/**
 * DAGLINGS — roster loading.
 *
 * data/daglings.json is a bare array of species. A { season, species }
 * wrapper is also accepted, so the file can grow a header later without
 * touching either page.
 */

import { setArtManifest } from "./card.js";

/**
 * Loads the roster and, alongside it, the art manifest that versions art URLs
 * (written by scripts/make-thumbs.mjs). A missing manifest is not fatal — the
 * site just serves art without a ?v=, which is how it behaved before.
 *
 * @param {string} [url]
 * @returns {Promise<{species: object[], season: number}>}
 */
export async function loadRoster(url = "data/daglings.json") {
  const [res, manifest] = await Promise.all([
    fetch(url),
    fetch("assets/daglings/manifest.json")
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({})),
  ]);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  const data = await res.json();

  setArtManifest(manifest);

  return Array.isArray(data)
    ? { species: data, season: 1 }
    : { species: data.species ?? [], season: data.season ?? 1 };
}
