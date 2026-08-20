// Core domain types for AnimePulse.
// These map closely to the SQLite schema in src-tauri/migrations.

export type AiringStatus =
  | "airing" // Em lançamento
  | "finished" // Finalizado
  | "not_yet_aired" // Aguardando nova temporada / ainda não estreou
  | "unknown";

export interface Anime {
  id: string; // internal id, e.g. `mal:21` or `anilist:21`
  sourceId: string; // id in the source provider (e.g. MAL id)
  source: "jikan" | "anilist" | "kitsu";
  title: string;
  titleJapanese: string | null;
  titleEnglish: string | null;
  titleSynonyms?: string[];
  synopsis: string | null;
  coverImageUrl: string | null;
  bannerImageUrl: string | null;
  type: string | null; // TV, Movie, OVA, ONA, Special
  status: AiringStatus;
  genres: string[];
  studios: string[];
  season: string | null; // e.g. "winter", "spring"
  seasonYear: number | null;
  episodesTotal: number | null;
  episodesAired: number | null;
  startDate: string | null; // ISO date
  endDate: string | null; // ISO date
  nextEpisode: NextEpisode | null;
  score: number | null;
  updatedAt: string; // ISO datetime, last time we refreshed this record
}

export interface NextEpisode {
  number: number;
  airingAt: string | null; // ISO datetime if known and reliable; null if unknown
}

export interface Episode {
  id: string;
  animeId: string;
  number: number;
  title: string | null;
  airedAt: string | null; // ISO date
  createdAt: string; // when WE first recorded it (for "new episode" detection)
}

export type NewsCategory =
  | "episodio"
  | "nova_temporada"
  | "temporada_confirmada"
  | "trailer"
  | "filme"
  | "data_lancamento"
  | "producao"
  | "elenco"
  | "manga"
  | "cancelamento"
  | "atraso"
  | "evento"
  | "merchandise"
  | "streaming"
  | "premiacao"
  | "outros";

export interface NewsItem {
  id: string; // stable dedup id, see services/dedup.ts
  animeId: string | null; // null if not tied to a tracked anime yet
  title: string;
  summary: string | null;
  imageUrl: string | null;
  url: string;
  source: string; // e.g. "MyAnimeList", "Anime News Network"
  category: NewsCategory;
  publishedAt: string; // ISO datetime
  fetchedAt: string; // ISO datetime, when we found it
  read: boolean;
}

export interface TrackedAnime {
  animeId: string;
  addedAt: string;
  monitoringEnabled: boolean;
  favorite: boolean;
  lastCheckedAt: string | null;
  lastKnownEpisode: number | null;
}

export type CheckInterval = 15 | 30 | 60 | 180 | 0; // minutes, 0 = manual only

export interface AppSettings {
  checkIntervalMinutes: CheckInterval;
  autoMonitor: boolean;
  notifyEpisodes: boolean;
  notifySeasons: boolean;
  notifyMovies: boolean;
  notifyTrailers: boolean;
  notifyNews: boolean;
  notifyMerchandise: boolean;
  theme: "dark" | "light" | "system";
}

export const DEFAULT_SETTINGS: AppSettings = {
  checkIntervalMinutes: 60,
  autoMonitor: true,
  notifyEpisodes: true,
  notifySeasons: true,
  notifyMovies: true,
  notifyTrailers: true,
  notifyNews: true,
  notifyMerchandise: false,
  theme: "dark",
};

export interface UpdateEvent {
  id: string;
  animeId: string;
  kind: "new_episode" | "new_news" | "status_change";
  payload: Record<string, unknown>;
  createdAt: string;
  notified: boolean;
}

export interface ProviderResult<T> {
  ok: boolean;
  data: T | null;
  error: string | null;
  source: string;
}
