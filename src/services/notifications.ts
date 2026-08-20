import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import type { AppSettings, NewsCategory, UpdateEvent } from "@/types";
import { CATEGORY_LABELS_PT } from "@/services/newsCategorizer";

export async function ensureNotificationPermission(): Promise<boolean> {
  let granted = await isPermissionGranted();
  if (!granted) {
    const permission = await requestPermission();
    granted = permission === "granted";
  }
  return granted;
}

/** Maps a news category to the corresponding settings toggle. */
function categoryEnabled(category: NewsCategory, settings: AppSettings): boolean {
  switch (category) {
    case "episodio":
      return settings.notifyEpisodes;
    case "nova_temporada":
    case "temporada_confirmada":
      return settings.notifySeasons;
    case "filme":
      return settings.notifyMovies;
    case "trailer":
      return settings.notifyTrailers;
    case "merchandise":
      return settings.notifyMerchandise;
    case "streaming":
    case "premiacao":
    default:
      return settings.notifyNews;
  }
}

/**
 * Turns an UpdateEvent into a Windows notification, respecting the user's
 * per-category settings. Silently no-ops if permission isn't granted or the
 * category is disabled — never throws (a notification failure must not
 * break monitoring).
 */
export async function notifyForEvent(event: UpdateEvent, animeTitle: string, settings: AppSettings): Promise<void> {
  try {
    if (event.kind === "new_episode") {
      if (!settings.notifyEpisodes) return;
      const granted = await ensureNotificationPermission();
      if (!granted) return;
      sendNotification({
        title: "AnimePulse",
        body: `Novo episódio de ${animeTitle} disponível!`,
      });
      return;
    }

    if (event.kind === "status_change") {
      if (!settings.notifyNews) return;
      const granted = await ensureNotificationPermission();
      if (!granted) return;
      sendNotification({
        title: "AnimePulse",
        body: `${animeTitle} teve uma mudança de status.`,
      });
      return;
    }

    if (event.kind === "new_news") {
      const category = (event.payload.category as NewsCategory) ?? "outros";
      if (!categoryEnabled(category, settings)) return;
      const granted = await ensureNotificationPermission();
      if (!granted) return;
      const label = CATEGORY_LABELS_PT[category];
      sendNotification({
        title: `${label} — ${animeTitle}`,
        body: String(event.payload.title ?? "Nova atualização disponível."),
      });
    }
  } catch (err) {
    console.error("[notifications] failed to send notification", err);
  }
}
