import type { AnimeProvider, NewsProvider } from "@/providers/types";
import type { Anime, CheckInterval, TrackedAnime, UpdateEvent, NewsItem } from "@/types";
import { detectNewEpisode, detectStatusChange } from "@/services/changeDetector";
import { findNewItems } from "@/services/dedup";

export interface MonitorDeps {
  animeProviders: AnimeProvider[];
  newsProviders: NewsProvider[];
  /** Load persisted tracked anime + last-known state. */
  getTrackedAnime: () => Promise<TrackedAnime[]>;
  getAnimeById: (animeId: string) => Promise<Anime | null>;
  getExistingNewsIds: (animeId: string) => Promise<Set<string>>;
  /** Persist results. */
  saveAnimeSnapshot: (anime: Anime) => Promise<void>;
  saveNewsItems: (items: NewsItem[]) => Promise<void>;
  saveUpdateEvents: (events: UpdateEvent[]) => Promise<void>;
  updateTrackedState: (animeId: string, patch: Partial<TrackedAnime>) => Promise<void>;
  /** Called for each event that should surface a notification, subject to user settings filtering upstream. */
  onNewEvent?: (event: UpdateEvent) => void;
}

export interface MonitorRunResult {
  checked: number;
  failed: number;
  newEvents: UpdateEvent[];
  errors: Array<{ animeId: string; message: string }>;
}

const MAX_CONCURRENT_CHECKS = 4;

/** Simple concurrency-limited map, so we never fire 100+ requests at once. */
async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index]);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

/**
 * Runs one full monitoring pass over all tracked+enabled anime:
 * for each, fetch fresh data from the first provider that succeeds
 * (fallback chain), detect new episodes/news/status changes, persist
 * results, and collect events for notification. Never throws — a single
 * anime or provider failure is isolated and reported in `errors`.
 */
export async function runMonitorPass(deps: MonitorDeps): Promise<MonitorRunResult> {
  const tracked = (await deps.getTrackedAnime()).filter((t) => t.monitoringEnabled);

  const errors: Array<{ animeId: string; message: string }> = [];
  const allEvents: UpdateEvent[] = [];

  await mapWithConcurrency(tracked, MAX_CONCURRENT_CHECKS, async (t) => {
    try {
      const events = await checkOneAnime(t, deps);
      allEvents.push(...events);
    } catch (err) {
      errors.push({ animeId: t.animeId, message: err instanceof Error ? err.message : String(err) });
    }
  });

  if (allEvents.length > 0) {
    await deps.saveUpdateEvents(allEvents);
    for (const event of allEvents) {
      deps.onNewEvent?.(event);
    }
  }

  return {
    checked: tracked.length,
    failed: errors.length,
    newEvents: allEvents,
    errors,
  };
}

async function checkOneAnime(tracked: TrackedAnime, deps: MonitorDeps): Promise<UpdateEvent[]> {
  const previousAnime = await deps.getAnimeById(tracked.animeId);
  if (!previousAnime) return [];

  const [sourceKind, sourceId] = tracked.animeId.split(":");
  const events: UpdateEvent[] = [];

  // --- Fetch fresh anime data, trying providers in order (fallback chain) ---
  let freshAnime: Anime | null = null;
  for (const provider of deps.animeProviders) {
    if (provider.name !== sourceKind) continue; // only providers matching this anime's source for now
    const result = await provider.getAnime(sourceId);
    if (result.ok && result.data) {
      freshAnime = result.data;
      break;
    }
    // provider failed -> loop continues to next provider (fallback), never throws
  }

  if (freshAnime) {
    await deps.saveAnimeSnapshot(freshAnime);

    const statusChange = detectStatusChange(previousAnime.status, freshAnime.status);
    if (statusChange) {
      events.push({
        id: `evt_${tracked.animeId}_status_${freshAnime.status}_${Date.now()}`,
        animeId: tracked.animeId,
        kind: "status_change",
        payload: statusChange,
        createdAt: new Date().toISOString(),
        notified: false,
      });
    }
  }

  // --- Fetch episode list to detect new episodes ---
  let freshEpisodeCount: number | null = null;
  for (const provider of deps.animeProviders) {
    if (provider.name !== sourceKind) continue;
    const result = await provider.getEpisodes(sourceId);
    if (result.ok && result.data) {
      freshEpisodeCount = result.data.length;
      break;
    }
  }

  const episodeEvent = detectNewEpisode(tracked, freshEpisodeCount);
  if (episodeEvent) events.push(episodeEvent);

  // --- Fetch news, deduped against what we already have ---
  if (freshAnime) {
    const existingIds = await deps.getExistingNewsIds(tracked.animeId);
    const newsResults = await Promise.all(deps.newsProviders.map((p) => p.getNews(freshAnime!)));
    const allFetched = newsResults.filter((r) => r.ok && r.data).flatMap((r) => r.data as NewsItem[]);
    const newItems = findNewItems(existingIds, allFetched);

    if (newItems.length > 0) {
      await deps.saveNewsItems(newItems);
      for (const item of newItems) {
        events.push({
          id: `evt_${tracked.animeId}_news_${item.id}`,
          animeId: tracked.animeId,
          kind: "new_news",
          payload: { newsId: item.id, title: item.title, category: item.category },
          createdAt: new Date().toISOString(),
          notified: false,
        });
      }
    }
  }

  await deps.updateTrackedState(tracked.animeId, {
    lastCheckedAt: new Date().toISOString(),
    lastKnownEpisode: freshEpisodeCount ?? tracked.lastKnownEpisode,
  });

  return events;
}

export function intervalToMs(interval: CheckInterval): number | null {
  if (interval === 0) return null; // manual only
  return interval * 60 * 1000;
}
