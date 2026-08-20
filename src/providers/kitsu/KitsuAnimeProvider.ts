import type { AnimeProvider } from "@/providers/types";
import type { AiringStatus, Anime, Episode, ProviderResult } from "@/types";
import { fetchJson, HttpError } from "@/services/httpClient";
import { animeDetailCache, episodesCache, searchCache } from "@/services/cache";

const KITSU_BASE = "https://kitsu.io/api/edge";

interface KitsuTitles {
  en?: string | null;
  en_jp?: string | null;
  ja_jp?: string | null;
}

interface KitsuAnimeRaw {
  id: string;
  attributes: {
    canonicalTitle: string | null;
    titles: KitsuTitles;
    synopsis: string | null;
    posterImage?: { small?: string | null; medium?: string | null; large?: string | null; original?: string | null };
    coverImage?: { small?: string | null; large?: string | null; original?: string | null } | null;
    subtype: string | null;
    status: string | null;
    episodeCount: number | null;
    startDate: string | null;
    endDate: string | null;
    averageRating: string | null;
  };
}

interface KitsuAnimeResponse {
  data: KitsuAnimeRaw[];
}

interface KitsuSingleResponse {
  data: KitsuAnimeRaw;
}

interface KitsuEpisodeRaw {
  id: string;
  attributes: {
    number: number | null;
    canonicalTitle: string | null;
    airdate: string | null;
  };
}

interface KitsuEpisodesResponse {
  data: KitsuEpisodeRaw[];
  links?: { next?: string | null };
}

function mapStatus(raw: string | null): AiringStatus {
  switch (raw) {
    case "current":
      return "airing";
    case "finished":
      return "finished";
    case "tba":
    case "unreleased":
    case "upcoming":
      return "not_yet_aired";
    default:
      return "unknown";
  }
}

function mapAnime(raw: KitsuAnimeRaw): Anime {
  const a = raw.attributes;
  return {
    id: `kitsu:${raw.id}`,
    sourceId: raw.id,
    source: "kitsu",
    title: a.canonicalTitle ?? a.titles.en ?? a.titles.en_jp ?? a.titles.ja_jp ?? "Sem titulo",
    titleJapanese: a.titles.ja_jp ?? null,
    titleEnglish: a.titles.en ?? null,
    titleSynonyms: [a.titles.en_jp].filter((title): title is string => {
      const value = title?.trim();
      if (!value) return false;
      const used = new Set(
        [a.canonicalTitle, a.titles.en, a.titles.ja_jp].filter(Boolean).map((t) => t!.toLowerCase()),
      );
      return !used.has(value.toLowerCase());
    }),
    synopsis: a.synopsis,
    coverImageUrl: a.posterImage?.original ?? a.posterImage?.large ?? a.posterImage?.medium ?? a.posterImage?.small ?? null,
    bannerImageUrl: a.coverImage?.original ?? a.coverImage?.large ?? a.coverImage?.small ?? null,
    type: a.subtype,
    status: mapStatus(a.status),
    genres: [],
    studios: [],
    season: null,
    seasonYear: a.startDate ? Number(a.startDate.slice(0, 4)) || null : null,
    episodesTotal: a.episodeCount,
    episodesAired: null,
    startDate: a.startDate,
    endDate: a.endDate,
    nextEpisode: null,
    score: a.averageRating ? Number(a.averageRating) / 10 : null,
    updatedAt: new Date().toISOString(),
  };
}

export class KitsuAnimeProvider implements AnimeProvider {
  readonly name = "kitsu";

  async searchAnime(query: string, limit = 12): Promise<ProviderResult<Anime[]>> {
    const trimmed = query.trim();
    if (!trimmed) return { ok: true, data: [], error: null, source: this.name };

    const cacheKey = `search:${trimmed.toLowerCase()}:${limit}`;
    try {
      const data = await searchCache.wrap(cacheKey, undefined, async () => {
        const params = new URLSearchParams({ "filter[text]": trimmed, "page[limit]": String(limit) });
        const res = await fetchJson<KitsuAnimeResponse>(`${KITSU_BASE}/anime?${params.toString()}`);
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
        const res = await fetchJson<KitsuSingleResponse>(`${KITSU_BASE}/anime/${encodeURIComponent(sourceId)}`);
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
        let url: string | null = `${KITSU_BASE}/anime/${encodeURIComponent(sourceId)}/episodes?page%5Blimit%5D=20&page%5Boffset%5D=0`;

        while (url && episodes.length < 1000) {
          const currentUrl = url;
          const res: KitsuEpisodesResponse = await fetchJson<KitsuEpisodesResponse>(currentUrl);
          for (const ep of res.data) {
            if (!ep.attributes.number) continue;
            episodes.push({
              id: `kitsu:${sourceId}:ep:${ep.id}`,
              animeId: `kitsu:${sourceId}`,
              number: ep.attributes.number,
              title: ep.attributes.canonicalTitle,
              airedAt: ep.attributes.airdate,
              createdAt: new Date().toISOString(),
            });
          }
          url = res.links?.next ?? null;
        }

        return episodes.sort((a, b) => a.number - b.number);
      });
      return { ok: true, data, error: null, source: this.name };
    } catch (err) {
      return { ok: false, data: null, error: describeError(err), source: this.name };
    }
  }
}

function describeError(err: unknown): string {
  if (err instanceof HttpError) {
    if (err.status === 404) return "Anime nao encontrado nesta fonte.";
    if (err.status === 429) return "Limite de requisicoes da fonte atingido. Tentando novamente mais tarde.";
    return `Nao foi possivel atualizar esta fonte (HTTP ${err.status ?? "?"}).`;
  }
  if (err instanceof Error) return `Nao foi possivel atualizar esta fonte: ${err.message}`;
  return "Nao foi possivel atualizar esta fonte.";
}

export const kitsuAnimeProvider = new KitsuAnimeProvider();
