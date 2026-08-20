import type { Anime } from "@/types";
import { fetchJson } from "@/services/httpClient";
import { newsCache } from "@/services/cache";
import { buildSearchTerms, matchesAnimeNews, normalizeForMatch } from "@/services/newsMatcher";

const ANILIST_URL = "https://graphql.anilist.co";
const JIKAN_BASE = "https://api.jikan.moe/v4";
const KITSU_BASE = "https://kitsu.io/api/edge";

interface AniListMalResponse {
  data: { Media: { idMal: number | null } | null };
}

interface JikanSearchHit {
  mal_id: number;
  title: string;
  title_english: string | null;
  title_japanese: string | null;
}

interface KitsuMapping {
  attributes: { externalSite: string | null; externalId: string | null };
}

/**
 * News on MyAnimeList is keyed by MAL id. Animes added via AniList/Kitsu
 * still get that feed if we can resolve a MAL id from mappings or a
 * conservative title search.
 */
export async function resolveMalId(anime: Anime): Promise<string | null> {
  if (anime.source === "jikan") return anime.sourceId;

  const cacheKey = `mal-id:${anime.id}`;
  return newsCache.wrap(cacheKey, undefined, async () => {
    if (anime.source === "anilist") {
      const fromAniList = await resolveFromAniList(anime.sourceId);
      if (fromAniList) return fromAniList;
    }
    if (anime.source === "kitsu") {
      const fromKitsu = await resolveFromKitsu(anime.sourceId);
      if (fromKitsu) return fromKitsu;
    }
    return resolveFromJikanSearch(anime);
  });
}

async function resolveFromAniList(sourceId: string): Promise<string | null> {
  const res = await fetch(ANILIST_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      query: "query ($id: Int) { Media(id: $id, type: ANIME) { idMal } }",
      variables: { id: Number(sourceId) },
    }),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as AniListMalResponse;
  const idMal = json.data?.Media?.idMal;
  return idMal ? String(idMal) : null;
}

async function resolveFromKitsu(sourceId: string): Promise<string | null> {
  const res = await fetchJson<{ data: KitsuMapping[] }>(
    `${KITSU_BASE}/anime/${encodeURIComponent(sourceId)}/mappings`,
  );
  const mapping = res.data.find((item) => (item.attributes.externalSite ?? "").toLowerCase().includes("myanimelist"));
  const externalId = mapping?.attributes.externalId;
  return externalId ? String(externalId) : null;
}

async function resolveFromJikanSearch(anime: Anime): Promise<string | null> {
  const query = (anime.titleEnglish || anime.title).trim();
  if (query.length < 3) return null;
  const res = await fetchJson<{ data: JikanSearchHit[] }>(
    `${JIKAN_BASE}/anime?q=${encodeURIComponent(query)}&limit=5&sfw=true`,
  );
  const terms = buildSearchTerms(anime);
  const wanted = normalizeForMatch(anime.titleEnglish || anime.title);
  const hit = res.data.find((candidate) => {
    const candidateText = `${candidate.title} ${candidate.title_english ?? ""} ${candidate.title_japanese ?? ""}`;
    return matchesAnimeNews(candidateText, terms) && (
      normalizeForMatch(candidate.title) === wanted ||
      normalizeForMatch(candidate.title_english ?? "") === wanted ||
      matchesAnimeNews(candidate.title, terms)
    );
  });
  return hit ? String(hit.mal_id) : null;
}
