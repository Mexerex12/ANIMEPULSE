import type { Anime, Episode, NewsItem, ProviderResult } from "@/types";

/**
 * Any provider that can search/fetch anime metadata.
 * Implementations: JikanAnimeProvider (MyAnimeList via Jikan), future AniListAnimeProvider.
 */
export interface AnimeProvider {
  readonly name: string;
  searchAnime(query: string, limit?: number): Promise<ProviderResult<Anime[]>>;
  getAnime(sourceId: string): Promise<ProviderResult<Anime>>;
  getEpisodes(sourceId: string): Promise<ProviderResult<Episode[]>>;
}

/**
 * Any provider that can supply news items for a given anime.
 * Implementations: JikanNewsProvider (MAL forum news via Jikan).
 * Future: RSS-based providers (Anime News Network, Crunchyroll News).
 */
export interface NewsProvider {
  readonly name: string;
  getNews(anime: Anime): Promise<ProviderResult<NewsItem[]>>;
}

/**
 * Any provider that can supply upcoming episode air schedules.
 * Implementations: JikanScheduleProvider.
 */
export interface ScheduleProvider {
  readonly name: string;
  getSchedule(anime: Anime): Promise<ProviderResult<{ number: number; airingAt: string } | null>>;
}

/**
 * Registry so the app can iterate providers generically and add new
 * sources later without touching call sites (dashboard, monitor, etc).
 */
export interface ProviderRegistry {
  animeProviders: AnimeProvider[];
  newsProviders: NewsProvider[];
  scheduleProviders: ScheduleProvider[];
}
