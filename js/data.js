/**
 * DAGLINGS — roster loading.
 *
 * data/daglings.json is a bare array of species. A { season, species }
 * wrapper is also accepted, so the file can grow a header later without
 * touching either page.
 */

/**
 * @param {string} [url]
 * @returns {Promise<{species: object[], season: number}>}
 */
export async function loadRoster(url = "data/daglings.json") {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  const data = await res.json();

  return Array.isArray(data)
    ? { species: data, season: 1 }
    : { species: data.species ?? [], season: data.season ?? 1 };
}
