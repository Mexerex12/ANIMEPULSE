import type { AnimeProvider } from "@/providers/types";
import type { Anime, AiringStatus, Episode, ProviderResult } from "@/types";
import { HttpError } from "@/services/httpClient";
import { animeDetailCache, episodesCache, searchCache } from "@/services/cache";

// AniList's public GraphQL API. Independent infrastructure from Jikan/MAL —
// useful as a fallback when Jikan can't reach MyAnimeList (a known,
// recurring issue on Jikan's side, see jikan-me/jikan-rest GitHub issues).
// No API key required for read-only queries.
const ANILIST_URL = "https://graphql.anilist.co";

interface AniListTitle {
  romaji: string | null;
  english: string | null;
  native: string | null;
}

interface AniListDate {
  year: number | null;
  month: number | null;
  day: number | null;
}

interface AniListMedia {
  id: number;
  title: AniListTitle;
  synonyms: string[] | null;
  description: string | null;
  coverImage: { extraLarge: string | null; large: string | null };
  bannerImage: string | null;
  format: string | null;
  status: string | null; // RELEASING | FINISHED | NOT_YET_RELEASED | CANCELLED | HIATUS
  genres: string[];
  studios: { nodes: { name: string }[] };
  season: string | null;
  seasonYear: number | null;
  episodes: number | null;
  startDate: AniListDate;
  endDate: AniListDate;
  nextAiringEpisode: { episode: number; airingAt: number } | null; // airingAt = unix seconds, reliable!
  averageScore: number | null;
}

interface AniListSearchResponse {
  data: { Page: { media: AniListMedia[] } };
}

interface AniListSingleResponse {
  data: { Media: AniListMedia | null };
}

function mapStatus(raw: string | null): AiringStatus {
  switch (raw) {
    case "RELEASING":
      return "airing";
    case "FINISHED":
    case "CANCELLED":
      return "finished";
    case "NOT_YET_RELEASED":
    case "HIATUS":
      return "not_yet_aired";
    default:
      return "unknown";
  }
}

function formatAniListDate(d: AniListDate): string | null {
  if (!d.year) return null;
  const mm = String(d.month ?? 1).padStart(2, "0");
  const dd = String(d.day ?? 1).padStart(2, "0");
  return `${d.year}-${mm}-${dd}`;
}

function uniqueTitles(...values: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const trimmed = value?.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

function mapAnime(raw: AniListMedia): Anime {
  const displayTitle = raw.title.english ?? raw.title.romaji ?? raw.title.native ?? "Sem título";
  const synonyms = uniqueTitles(
    raw.title.romaji,
    ...(raw.synonyms ?? []),
  ).filter((title) => title.toLowerCase() !== displayTitle.toLowerCase());

  return {
    id: `anilist:${raw.id}`,
    sourceId: String(raw.id),
    source: "anilist",
    title: displayTitle,
    titleJapanese: raw.title.native,
    titleEnglish: raw.title.english,
    titleSynonyms: synonyms,
    // AniList descriptions contain HTML (e.g. <br>, <i>); strip tags to keep
    // the UI from rendering arbitrary external markup, per the "never
    // execute arbitrary HTML from external content" security requirement.
    synopsis: raw.description
      ? raw.description
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .replace(/\s+([.,!?;:])/g, "$1")
          .trim()
      : null,
    coverImageUrl: raw.coverImage?.extraLarge ?? raw.coverImage?.large ?? null,
    bannerImageUrl: raw.bannerImage,
    type: raw.format,
    status: mapStatus(raw.status),
    genres: raw.genres ?? [],
    studios: raw.studios?.nodes?.map((s) => s.name) ?? [],
    season: raw.season?.toLowerCase() ?? null,
    seasonYear: raw.seasonYear,
    episodesTotal: raw.episodes,
    episodesAired: null,
    startDate: formatAniListDate(raw.startDate),
    endDate: formatAniListDate(raw.endDate),
    // AniList uniquely provides a reliable unix timestamp for the next
    // episode air time, unlike Jikan's free-text broadcast string — so this
    // is the one provider that can honestly fill in `airingAt`.
    nextEpisode: raw.nextAiringEpisode
      ? { number: raw.nextAiringEpisode.episode, airingAt: new Date(raw.nextAiringEpisode.airingAt * 1000).toISOString() }
      : null,
    score: raw.averageScore ? raw.averageScore / 10 : null,
    updatedAt: new Date().toISOString(),
  };
}

async function postGraphQL<T>(query: string, variables: Record<string, unknown>, retries = 3, baseDelayMs = 500): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch(ANILIST_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ query, variables }),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.status === 429 || res.status >= 500) {
        lastError = new HttpError(`HTTP ${res.status} from graphql.anilist.co`, res.status, ANILIST_URL);
        if (attempt < retries) {
          await new Promise((resolve) => setTimeout(resolve, baseDelayMs * 2 ** attempt));
          continue;
        }
        throw lastError;
      }
      if (!res.ok) {
        throw new HttpError(`HTTP ${res.status} from graphql.anilist.co`, res.status, ANILIST_URL);
      }
      return (await res.json()) as T;
    } catch (err) {
      clearTimeout(timeout);
      lastError = err;
      const isHttpNonRetryable = err instanceof HttpError && err.status && err.status < 500 && err.status !== 429;
      if (isHttpNonRetryable) throw err;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, baseDelayMs * 2 ** attempt));
        continue;
      }
      throw lastError;
    }
  }
  throw lastError instanceof Error ? lastError : new HttpError("Unknown error calling AniList", undefined, ANILIST_URL);
}

const SEARCH_QUERY = `
query ($search: String, $perPage: Int) {
  Page(page: 1, perPage: $perPage) {
    media(search: $search, type: ANIME, sort: SEARCH_MATCH) {
      id title { romaji english native } synonyms description
      coverImage { extraLarge large } bannerImage format status genres
      studios(isMain: true) { nodes { name } }
      season seasonYear episodes
      startDate { year month day } endDate { year month day }
      nextAiringEpisode { episode airingAt }
      averageScore
    }
  }
}`;

const DETAIL_QUERY = `
query ($id: Int) {
    Media(id: $id, type: ANIME) {
    id title { romaji english native } synonyms description
    coverImage { extraLarge large } bannerImage format status genres
    studios(isMain: true) { nodes { name } }
    season seasonYear episodes
    startDate { year month day } endDate { year month day }
    nextAiringEpisode { episode airingAt }
    averageScore
  }
}`;

export class AniListAnimeProvider implements AnimeProvider {
  readonly name = "anilist";

  async searchAnime(query: string, limit = 12): Promise<ProviderResult<Anime[]>> {
    const trimmed = query.trim();
    if (!trimmed) return { ok: true, data: [], error: null, source: this.name };

    const cacheKey = `search:${trimmed.toLowerCase()}:${limit}`;
    try {
      const data = await searchCache.wrap(cacheKey, undefined, async () => {
        const res = await postGraphQL<AniListSearchResponse>(SEARCH_QUERY, { search: trimmed, perPage: limit });
        return res.data.Page.media.map(mapAnime);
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
        const res = await postGraphQL<AniListSingleResponse>(DETAIL_QUERY, { id: Number(sourceId) });
        if (!res.data.Media) throw new HttpError("Anime não encontrado nesta fonte.", 404, ANILIST_URL);
        return mapAnime(res.data.Media);
      });
      return { ok: true, data, error: null, source: this.name };
    } catch (err) {
      return { ok: false, data: null, error: describeError(err), source: this.name };
    }
  }

  async getEpisodes(sourceId: string): Promise<ProviderResult<Episode[]>> {
    // AniList doesn't expose a reliable per-episode list (titles/air dates)
    // through the public API the way Jikan does. Rather than inventing
    // episode titles/dates, we honestly report only episode *numbers* when
    // the total count is known, per the "never invent data" requirement.
    const cacheKey = `episodes:${sourceId}`;
    try {
      const data = await episodesCache.wrap(cacheKey, undefined, async () => {
        const res = await postGraphQL<AniListSingleResponse>(DETAIL_QUERY, { id: Number(sourceId) });
        const media = res.data.Media;
        if (!media) throw new HttpError("Anime não encontrado nesta fonte.", 404, ANILIST_URL);
        const knownCount = media.nextAiringEpisode ? media.nextAiringEpisode.episode - 1 : media.episodes ?? 0;
        const episodes: Episode[] = [];
        for (let n = 1; n <= knownCount; n++) {
          episodes.push({
            id: `anilist:${sourceId}:ep:${n}`,
            animeId: `anilist:${sourceId}`,
            number: n,
            title: null,
            airedAt: null,
            createdAt: new Date().toISOString(),
          });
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

export const aniListAnimeProvider = new AniListAnimeProvider();
