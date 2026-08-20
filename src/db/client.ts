import Database from "@tauri-apps/plugin-sql";
import type { Anime, Episode, NewsItem, TrackedAnime, UpdateEvent, AppSettings } from "@/types";

// Lazily-initialized singleton connection to the local SQLite file.
// Migrations (schema creation) run automatically on the Rust side
// (see src-tauri/src/lib.rs) before this ever connects.
let dbPromise: Promise<Database> | null = null;

function getDb(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = Database.load("sqlite:animepulse.db");
  }
  return dbPromise;
}

// --- Row <-> domain mapping helpers ---

interface AnimeRow {
  id: string;
  source_id: string;
  source: string;
  title: string;
  title_japanese: string | null;
  title_english: string | null;
  synopsis: string | null;
  cover_image_url: string | null;
  banner_image_url: string | null;
  type: string | null;
  status: string;
  genres_json: string;
  studios_json: string;
  season: string | null;
  season_year: number | null;
  episodes_total: number | null;
  episodes_aired: number | null;
  start_date: string | null;
  end_date: string | null;
  next_episode_number: number | null;
  next_episode_airing_at: string | null;
  score: number | null;
  updated_at: string;
}

function rowToAnime(row: AnimeRow): Anime {
  return {
    id: row.id,
    sourceId: row.source_id,
    source: row.source as Anime["source"],
    title: row.title,
    titleJapanese: row.title_japanese,
    titleEnglish: row.title_english,
    titleSynonyms: [],
    synopsis: row.synopsis,
    coverImageUrl: row.cover_image_url,
    bannerImageUrl: row.banner_image_url,
    type: row.type,
    status: row.status as Anime["status"],
    genres: JSON.parse(row.genres_json),
    studios: JSON.parse(row.studios_json),
    season: row.season,
    seasonYear: row.season_year,
    episodesTotal: row.episodes_total,
    episodesAired: row.episodes_aired,
    startDate: row.start_date,
    endDate: row.end_date,
    nextEpisode:
      row.next_episode_number != null
        ? { number: row.next_episode_number, airingAt: row.next_episode_airing_at }
        : null,
    score: row.score,
    updatedAt: row.updated_at,
  };
}

export async function saveAnime(anime: Anime): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO anime (id, source_id, source, title, title_japanese, title_english, synopsis,
       cover_image_url, banner_image_url, type, status, genres_json, studios_json, season, season_year,
       episodes_total, episodes_aired, start_date, end_date, next_episode_number, next_episode_airing_at,
       score, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
     ON CONFLICT(id) DO UPDATE SET
       title=$4, title_japanese=$5, title_english=$6, synopsis=$7, cover_image_url=$8,
       banner_image_url=$9, type=$10, status=$11, genres_json=$12, studios_json=$13, season=$14,
       season_year=$15, episodes_total=$16, episodes_aired=$17, start_date=$18, end_date=$19,
       next_episode_number=$20, next_episode_airing_at=$21, score=$22, updated_at=$23`,
    [
      anime.id, anime.sourceId, anime.source, anime.title, anime.titleJapanese, anime.titleEnglish,
      anime.synopsis, anime.coverImageUrl, anime.bannerImageUrl, anime.type, anime.status,
      JSON.stringify(anime.genres), JSON.stringify(anime.studios), anime.season, anime.seasonYear,
      anime.episodesTotal, anime.episodesAired, anime.startDate, anime.endDate,
      anime.nextEpisode?.number ?? null, anime.nextEpisode?.airingAt ?? null, anime.score, anime.updatedAt,
    ],
  );
}

export async function getAnimeById(id: string): Promise<Anime | null> {
  const db = await getDb();
  const rows = await db.select<AnimeRow[]>("SELECT * FROM anime WHERE id = $1", [id]);
  return rows.length > 0 ? rowToAnime(rows[0]) : null;
}

export async function getTrackedAnimeList(): Promise<TrackedAnime[]> {
  const db = await getDb();
  const rows = await db.select<
    Array<{
      anime_id: string;
      added_at: string;
      monitoring_enabled: number;
      favorite: number;
      last_checked_at: string | null;
      last_known_episode: number | null;
    }>
  >("SELECT * FROM tracked_anime");
  return rows.map((r) => ({
    animeId: r.anime_id,
    addedAt: r.added_at,
    monitoringEnabled: !!r.monitoring_enabled,
    favorite: !!r.favorite,
    lastCheckedAt: r.last_checked_at,
    lastKnownEpisode: r.last_known_episode,
  }));
}

export async function trackAnime(animeId: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO tracked_anime (anime_id, added_at, monitoring_enabled, favorite, last_checked_at, last_known_episode)
     VALUES ($1, $2, 1, 0, NULL, NULL)
     ON CONFLICT(anime_id) DO NOTHING`,
    [animeId, new Date().toISOString()],
  );
}

export async function untrackAnime(animeId: string): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM tracked_anime WHERE anime_id = $1", [animeId]);
}

export async function updateTrackedState(animeId: string, patch: Partial<TrackedAnime>): Promise<void> {
  const db = await getDb();
  const sets: string[] = [];
  const values: unknown[] = [];
  let i = 1;
  if (patch.monitoringEnabled !== undefined) {
    sets.push(`monitoring_enabled = $${i++}`);
    values.push(patch.monitoringEnabled ? 1 : 0);
  }
  if (patch.favorite !== undefined) {
    sets.push(`favorite = $${i++}`);
    values.push(patch.favorite ? 1 : 0);
  }
  if (patch.lastCheckedAt !== undefined) {
    sets.push(`last_checked_at = $${i++}`);
    values.push(patch.lastCheckedAt);
  }
  if (patch.lastKnownEpisode !== undefined) {
    sets.push(`last_known_episode = $${i++}`);
    values.push(patch.lastKnownEpisode);
  }
  if (sets.length === 0) return;
  values.push(animeId);
  await db.execute(`UPDATE tracked_anime SET ${sets.join(", ")} WHERE anime_id = $${i}`, values);
}

export async function getExistingNewsIds(animeId: string): Promise<Set<string>> {
  const db = await getDb();
  const rows = await db.select<Array<{ id: string }>>("SELECT id FROM news WHERE anime_id = $1", [animeId]);
  return new Set(rows.map((r) => r.id));
}

export async function saveNewsItems(items: NewsItem[]): Promise<void> {
  if (items.length === 0) return;
  const db = await getDb();
  for (const item of items) {
    await db.execute(
      `INSERT INTO news (id, anime_id, title, summary, image_url, url, source, category, published_at, fetched_at, read)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,0)
       ON CONFLICT(id) DO NOTHING`,
      [item.id, item.animeId, item.title, item.summary, item.imageUrl, item.url, item.source, item.category, item.publishedAt, item.fetchedAt],
    );
  }
}

export async function getNewsForAnime(animeId: string): Promise<NewsItem[]> {
  const db = await getDb();
  const rows = await db.select<
    Array<{
      id: string; anime_id: string | null; title: string; summary: string | null; image_url: string | null;
      url: string; source: string; category: string; published_at: string; fetched_at: string; read: number;
    }>
  >("SELECT * FROM news WHERE anime_id = $1 ORDER BY published_at DESC", [animeId]);
  return rows.map((r) => ({
    id: r.id, animeId: r.anime_id, title: r.title, summary: r.summary, imageUrl: r.image_url, url: r.url,
    source: r.source, category: r.category as NewsItem["category"], publishedAt: r.published_at,
    fetchedAt: r.fetched_at, read: !!r.read,
  }));
}

export async function getAllNews(limit = 200): Promise<NewsItem[]> {
  const db = await getDb();
  const rows = await db.select<
    Array<{
      id: string; anime_id: string | null; title: string; summary: string | null; image_url: string | null;
      url: string; source: string; category: string; published_at: string; fetched_at: string; read: number;
    }>
  >("SELECT * FROM news ORDER BY published_at DESC LIMIT $1", [limit]);
  return rows.map((r) => ({
    id: r.id, animeId: r.anime_id, title: r.title, summary: r.summary, imageUrl: r.image_url, url: r.url,
    source: r.source, category: r.category as NewsItem["category"], publishedAt: r.published_at,
    fetchedAt: r.fetched_at, read: !!r.read,
  }));
}

export async function markNewsRead(newsId: string, read = true): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE news SET read = $1 WHERE id = $2", [read ? 1 : 0, newsId]);
}

export async function saveUpdateEvents(events: UpdateEvent[]): Promise<void> {
  if (events.length === 0) return;
  const db = await getDb();
  for (const evt of events) {
    await db.execute(
      `INSERT INTO update_event (id, anime_id, kind, payload_json, created_at, notified)
       VALUES ($1,$2,$3,$4,$5,0)
       ON CONFLICT(id) DO NOTHING`,
      [evt.id, evt.animeId, evt.kind, JSON.stringify(evt.payload), evt.createdAt],
    );
  }
}

export async function saveEpisodes(episodes: Episode[]): Promise<void> {
  if (episodes.length === 0) return;
  const db = await getDb();
  for (const ep of episodes) {
    await db.execute(
      `INSERT INTO episode (id, anime_id, number, title, aired_at, created_at)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT(anime_id, number) DO NOTHING`,
      [ep.id, ep.animeId, ep.number, ep.title, ep.airedAt, ep.createdAt],
    );
  }
}

// --- Settings persisted as key/value pairs ---

export async function getSettings(defaults: AppSettings): Promise<AppSettings> {
  const db = await getDb();
  const rows = await db.select<Array<{ key: string; value: string }>>("SELECT key, value FROM settings");
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const parsed: Partial<AppSettings> = {};
  for (const key of Object.keys(defaults) as Array<keyof AppSettings>) {
    const raw = map.get(key);
    if (raw !== undefined) {
      try {
        (parsed as Record<string, unknown>)[key] = JSON.parse(raw);
      } catch {
        // ignore malformed value, fall back to default
      }
    }
  }
  return { ...defaults, ...parsed };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getDb();
  for (const [key, value] of Object.entries(settings)) {
    await db.execute(
      `INSERT INTO settings (key, value) VALUES ($1, $2)
       ON CONFLICT(key) DO UPDATE SET value = $2`,
      [key, JSON.stringify(value)],
    );
  }
}
