import type { Anime, TrackedAnime, UpdateEvent } from "@/types";

/**
 * Compares a tracked anime's previously-known episode count against a fresh
 * count from a provider and returns an UpdateEvent if a genuinely new
 * episode has appeared. Pure function — no I/O — so it's fully unit-testable.
 */
export function detectNewEpisode(
  tracked: TrackedAnime,
  freshEpisodeCount: number | null,
): UpdateEvent | null {
  if (freshEpisodeCount === null) return null;

  const previous = tracked.lastKnownEpisode;
  // First time we've ever checked this anime: record the baseline, don't
  // fire a notification for "episode 1..N all new" on first add.
  if (previous === null) return null;

  if (freshEpisodeCount > previous) {
    return {
      id: `evt_${tracked.animeId}_ep_${freshEpisodeCount}`,
      animeId: tracked.animeId,
      kind: "new_episode",
      payload: { previousEpisode: previous, newEpisode: freshEpisodeCount },
      createdAt: new Date().toISOString(),
      notified: false,
    };
  }

  return null;
}

/**
 * Detects a status change (e.g. "aguardando nova temporada" -> "em lançamento").
 * Returns null if status is unchanged or unknown.
 */
export function detectStatusChange(
  previousStatus: Anime["status"] | null,
  freshStatus: Anime["status"],
): { previousStatus: Anime["status"] | null; newStatus: Anime["status"] } | null {
  if (previousStatus === null) return null;
  if (previousStatus === freshStatus) return null;
  if (freshStatus === "unknown") return null;
  return { previousStatus, newStatus: freshStatus };
}
