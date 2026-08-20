import type { AnimeProvider } from "@/providers/types";
import type { Anime, AiringStatus, Episode, ProviderResult } from "@/types";
import { fetchJson, HttpError } from "@/services/httpClient";
import { animeDetailCache, episodesCache, searchCache } from "@/services/cache";

// Jikan v4 is the unofficial-but-stable public REST API for MyAnimeList.
// Docs: https://docs.api.jikan.moe/
// No API key required. Documented rate limit: 3 req/s, 60 req/min.
const JIKAN_BASE = "https://api.jikan.moe/v4";

// --- Raw Jikan response shapes (only the fields we actually use) ---

interface JikanImages {
  jpg: { image_url: string | null; large_image_url: string | null };
}

interface JikanTitle {
  type: string;
  title: string;
}

interface JikanAiredProp {
  from: string | null;
  to: string | null;
}

interface JikanBroadcast {
  string: string | null;
}

interface JikanAnimeRaw {
  mal_id: number;
  titles: JikanTitle[];
  title: string;
  title_english: string | null;
  title_japanese: string | null;
  synopsis: string | null;
  images: JikanImages;
  type: string | null;
  status: string | null; // "Currently Airing" | "Finished Airing" | "Not yet aired"
  airing: boolean;
  aired: JikanAiredProp;
  broadcast: JikanBroadcast | null;
  episodes: number | null;
  genres: { name: string }[];
  studios: { name: string }[];
  season: string | null;
  year: number | null;
  score: number | null;
}

interface JikanSearchResponse {
  data: JikanAnimeRaw[];
}

interface JikanSingleResponse {
  data: JikanAnimeRaw;
}

interface JikanEpisodeRaw {
  mal_id: number;
  title: string | null;
  aired: string | null;
}

interface JikanEpisodesResponse {
  data: JikanEpisodeRaw[];
  pagination: { has_next_page: boolean };
}

function mapStatus(raw: string | null): AiringStatus {
  switch (raw) {
    case "Currently Airing":
      return "airing";
    case "Finished Airing":
      return "finished";
    case "Not yet aired":
      return "not_yet_aired";
    default:
      return "unknown";
  }
}

/** Estimate the next episode number/date from aired-episodes count + weekly broadcast, when reliable. */
function estimateNextEpisode(raw: JikanAnimeRaw): Anime["nextEpisode"] {
  if (!raw.airing) return null;

  // We only know the *count* of episodes aired so far isn't directly given by
  // Jikan on the anime object; episode count comes from the episodes endpoint.
  // Here we only expose a broadcast day/time string when present — we never
  // fabricate a concrete date, per the "never invent a date" requirement.
  if (raw.broadcast?.string) {
    return { number: -1, airingAt: null }; // number resolved later via episodes list; airingAt left null (no reliable ISO datetime from Jikan)
  }
  return null;
}

function mapAnime(raw: JikanAnimeRaw): Anime {
  const jpTitle = raw.title_japanese ?? raw.titles.find((t) => t.type === "Japanese")?.title ?? null;
  const synonyms = (raw.titles ?? [])
    .map((t) => t.title)
    .filter((title) => {
      const key = title.trim().toLowerCase();
      return key && key !== raw.title.toLowerCase() && key !== (raw.title_english ?? "").toLowerCase() && key !== (jpTitle ?? "").toLowerCase();
    });
  return {
    id: `jikan:${raw.mal_id}`,
    sourceId: String(raw.mal_id),
    source: "jikan",
    title: raw.title,
    titleJapanese: jpTitle,
    titleEnglish: raw.title_english,
    titleSynonyms: [...new Set(synonyms)],
    synopsis: raw.synopsis,
    coverImageUrl: raw.images?.jpg?.large_image_url ?? raw.images?.jpg?.image_url ?? null,
    bannerImageUrl: raw.images?.jpg?.large_image_url ?? null,
    type: raw.type,
    status: mapStatus(raw.status),
    genres: raw.genres?.map((g) => g.name) ?? [],
    studios: raw.studios?.map((s) => s.name) ?? [],
    season: raw.season,
    seasonYear: raw.year,
    episodesTotal: raw.episodes,
    episodesAired: null, // resolved separately via getEpisodes when needed
    startDate: raw.aired?.from ?? null,
    endDate: raw.aired?.to ?? null,
    nextEpisode: estimateNextEpisode(raw),
    score: raw.score,
    updatedAt: new Date().toISOString(),
  };
}

export class JikanAnimeProvider implements AnimeProvider {
  readonly name = "jikan";

  async searchAnime(query: string, limit = 12): Promise<ProviderResult<Anime[]>> {
    const trimmed = query.trim();
    if (!trimmed) return { ok: true, data: [], error: null, source: this.name };

    const cacheKey = `search:${trimmed.toLowerCase()}:${limit}`;
    try {
      const data = await searchCache.wrap(cacheKey, undefined, async () => {
        const url = `${JIKAN_BASE}/anime?q=${encodeURIComponent(trimmed)}&limit=${limit}&sfw=true`;
        const res = await fetchJson<JikanSearchResponse>(url);
        return res.data.map(mapAnime);
      });
      return { ok: true, data, error: null, source: this.name };
    } catch (err) {
      return { ok: false, data: null, error: describeError(err), source: this.name };
    }
  }

  async getAnime(sourceId: string): Promise<ProviderResult<Anime>> {
    const cacheKey = `anime:${sourceId}`;
    try {
      const data = await animeDetailCache.wrap(cacheKey, undefined, async () => {
        const url = `${JIKAN_BASE}/anime/${encodeURIComponent(sourceId)}`;
        const res = await fetchJson<JikanSingleResponse>(url);
        return mapAnime(res.data);
      });
      return { ok: true, data, error: null, source: this.name };
    } catch (err) {
      return { ok: false, data: null, error: describeError(err), source: this.name };
    }
  }

  async getEpisodes(sourceId: string): Promise<ProviderResult<Episode[]>> {
    const cacheKey = `episodes:${sourceId}`;
    try {
      const data = await episodesCache.wrap(cacheKey, undefined, async () => {
        const episodes: Episode[] = [];
        let page = 1;
        let hasNext = true;
        // Jikan paginates episodes; cap at 10 pages (1000 eps) as a sane guard.
        while (hasNext && page <= 10) {
          const url = `${JIKAN_BASE}/anime/${encodeURIComponent(sourceId)}/episodes?page=${page}`;
          const res = await fetchJson<JikanEpisodesResponse>(url);
          for (const ep of res.data) {
            episodes.push({
              id: `jikan:${sourceId}:ep:${ep.mal_id}`,
              animeId: `jikan:${sourceId}`,
              number: ep.mal_id,
              title: ep.title,
              airedAt: ep.aired,
              createdAt: new Date().toISOString(),
            });
          }
          hasNext = res.pagination?.has_next_page ?? false;
          page += 1;
        }
        return episodes;
      });
      return { ok: true, data, error: null, source: this.name };
    } catch (err) {
      return { ok: false, data: null, error: describeError(err), source: this.name };
    }
  }
}

function describeError(err: unknown): string {
  if (err instanceof HttpError) {
    if (err.status === 404) return "Anime não encontrado nesta fonte.";
    if (err.status === 429) return "Limite de requisições da fonte atingido. Tentando novamente mais tarde.";
    return `Não foi possível atualizar esta fonte (HTTP ${err.status ?? "?"}).`;
  }
  if (err instanceof Error) return `Não foi possível atualizar esta fonte: ${err.message}`;
  return "Não foi possível atualizar esta fonte.";
}

export const jikanAnimeProvider = new JikanAnimeProvider();
