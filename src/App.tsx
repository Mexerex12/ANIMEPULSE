import { useEffect } from "react";
import { Routes, Route } from "react-router-dom";
import { listen } from "@tauri-apps/api/event";
import Sidebar from "@/components/Sidebar";
import Dashboard from "@/pages/Dashboard";
import MyAnimes from "@/pages/MyAnimes";
import News from "@/pages/News";
import Upcoming from "@/pages/Upcoming";
import Search from "@/pages/Search";
import AnimeDetail from "@/pages/AnimeDetail";
import SettingsPage from "@/pages/Settings";
import { runMonitorPass } from "@/services/monitor";
import { jikanAnimeProvider } from "@/providers/jikan/JikanAnimeProvider";
import { aniListAnimeProvider } from "@/providers/anilist/AniListAnimeProvider";
import { kitsuAnimeProvider } from "@/providers/kitsu/KitsuAnimeProvider";
import { newsProviders } from "@/providers/newsRegistry";
import {
  getTrackedAnimeList,
  getAnimeById,
  getExistingNewsIds,
  saveAnime,
  saveNewsItems,
  saveUpdateEvents,
  updateTrackedState,
  getAllNews,
  getSettings,
} from "@/db/client";
import { notifyForEvent } from "@/services/notifications";
import { DEFAULT_SETTINGS } from "@/types";
import { useAppStore } from "@/state/store";

export default function App() {
  const setUnreadCount = useAppStore((s) => s.setUnreadCount);
  const setIsMonitoring = useAppStore((s) => s.setIsMonitoring);
  const setLastCheckError = useAppStore((s) => s.setLastCheckError);
  const setSettings = useAppStore((s) => s.setSettings);

  useEffect(() => {
    // Load initial unread count + settings for the sidebar badge / notification gating.
    getAllNews(500).then((items) => setUnreadCount(items.filter((i) => !i.read).length));
    getSettings(DEFAULT_SETTINGS).then(setSettings);
  }, [setUnreadCount, setSettings]);

  useEffect(() => {
    // The Rust-side ticker (src-tauri/src/ticker.rs) fires this event on the
    // configured interval, including while the window is minimized. All the
    // actual "what changed" logic lives in TypeScript (services/monitor.ts)
    // so it stays testable and provider-agnostic.
    const unlisten = listen("monitor://tick", async () => {
      await runCheck();
    });
    return () => {
      unlisten.then((fn) => fn());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runCheck() {
    setIsMonitoring(true);
    setLastCheckError(null);
    try {
      const settings = await getSettings(DEFAULT_SETTINGS);
      const result = await runMonitorPass({
        animeProviders: [jikanAnimeProvider, aniListAnimeProvider, kitsuAnimeProvider],
        newsProviders,
        getTrackedAnime: getTrackedAnimeList,
        getAnimeById,
        getExistingNewsIds,
        saveAnimeSnapshot: saveAnime,
        saveNewsItems,
        saveUpdateEvents,
        updateTrackedState,
        onNewEvent: async (event) => {
          const anime = await getAnimeById(event.animeId);
          await notifyForEvent(event, anime?.title ?? "Anime", settings);
        },
      });

      if (result.errors.length > 0) {
        setLastCheckError(`${result.errors.length} fonte(s) não puderam ser atualizadas.`);
      }
      const items = await getAllNews(500);
      setUnreadCount(items.filter((i) => !i.read).length);
    } catch (err) {
      setLastCheckError(err instanceof Error ? err.message : "Erro ao verificar atualizações.");
    } finally {
      setIsMonitoring(false);
    }
  }

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <main className="flex-1 overflow-y-auto">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/meus-animes" element={<MyAnimes />} />
          <Route path="/noticias" element={<News />} />
          <Route path="/proximos-episodios" element={<Upcoming />} />
          <Route path="/pesquisar" element={<Search />} />
          <Route path="/anime/:id" element={<AnimeDetail />} />
          <Route path="/configuracoes" element={<SettingsPage />} />
        </Routes>
      </main>
    </div>
  );
}
