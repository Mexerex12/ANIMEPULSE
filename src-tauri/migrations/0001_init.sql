-- AnimePulse initial schema.
-- Applied automatically on startup via tauri-plugin-sql migrations (see src-tauri/src/db.rs).
-- All data lives locally in this SQLite file; nothing is sent to a remote server.

CREATE TABLE IF NOT EXISTS anime (
    id                TEXT PRIMARY KEY,        -- e.g. "jikan:21"
    source_id         TEXT NOT NULL,
    source            TEXT NOT NULL,
    title             TEXT NOT NULL,
    title_japanese    TEXT,
    title_english     TEXT,
    synopsis          TEXT,
    cover_image_url   TEXT,
    banner_image_url  TEXT,
    type              TEXT,
    status            TEXT NOT NULL DEFAULT 'unknown',
    genres_json        TEXT NOT NULL DEFAULT '[]',
    studios_json        TEXT NOT NULL DEFAULT '[]',
    season            TEXT,
    season_year       INTEGER,
    episodes_total    INTEGER,
    episodes_aired    INTEGER,
    start_date        TEXT,
    end_date          TEXT,
    next_episode_number INTEGER,
    next_episode_airing_at TEXT,
    score             REAL,
    updated_at        TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tracked_anime (
    anime_id            TEXT PRIMARY KEY REFERENCES anime(id) ON DELETE CASCADE,
    added_at            TEXT NOT NULL,
    monitoring_enabled  INTEGER NOT NULL DEFAULT 1,
    favorite            INTEGER NOT NULL DEFAULT 0,
    last_checked_at     TEXT,
    last_known_episode  INTEGER
);

CREATE TABLE IF NOT EXISTS episode (
    id          TEXT PRIMARY KEY,       -- e.g. "jikan:21:ep:1"
    anime_id    TEXT NOT NULL REFERENCES anime(id) ON DELETE CASCADE,
    number      INTEGER NOT NULL,
    title       TEXT,
    aired_at    TEXT,
    created_at  TEXT NOT NULL,
    UNIQUE(anime_id, number)
);
CREATE INDEX IF NOT EXISTS idx_episode_anime ON episode(anime_id);

CREATE TABLE IF NOT EXISTS news (
    id            TEXT PRIMARY KEY,     -- stable dedup id, see src/services/dedup.ts
    anime_id      TEXT REFERENCES anime(id) ON DELETE CASCADE,
    title         TEXT NOT NULL,
    summary       TEXT,
    image_url     TEXT,
    url           TEXT NOT NULL,
    source        TEXT NOT NULL,
    category      TEXT NOT NULL DEFAULT 'outros',
    published_at  TEXT NOT NULL,
    fetched_at    TEXT NOT NULL,
    read          INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_news_anime ON news(anime_id);
CREATE INDEX IF NOT EXISTS idx_news_published ON news(published_at);

CREATE TABLE IF NOT EXISTS update_event (
    id          TEXT PRIMARY KEY,
    anime_id    TEXT NOT NULL REFERENCES anime(id) ON DELETE CASCADE,
    kind        TEXT NOT NULL,          -- new_episode | new_news | status_change
    payload_json TEXT NOT NULL DEFAULT '{}',
    created_at  TEXT NOT NULL,
    notified    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_event_anime ON update_event(anime_id);

CREATE TABLE IF NOT EXISTS settings (
    key    TEXT PRIMARY KEY,
    value  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS provider_cache (
    cache_key   TEXT PRIMARY KEY,
    value_json  TEXT NOT NULL,
    expires_at  TEXT NOT NULL
);
