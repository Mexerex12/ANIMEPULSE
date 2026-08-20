import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { Anime, NewsItem } from "@/types";
import { getAnimeById, getAllNews, getTrackedAnimeList } from "@/db/client";
import AnimeCard from "@/components/AnimeCard";
import NewsCard from "@/components/NewsCard";
import { EmptyState, CardSkeleton } from "@/components/Feedback";
import { useAppStore } from "@/state/store";

export default function Dashboard() {
  const [trackedAnime, setTrackedAnime] = useState<Anime[]>([]);
  const [recentNews, setRecentNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const unreadCount = useAppStore((s) => s.unreadCount);

  useEffect(() => {
    async function load() {
      const tracked = await getTrackedAnimeList();
      const animeList = (await Promise.all(tracked.map((t) => getAnimeById(t.animeId)))).filter(
        (a): a is Anime => a !== null,
      );
      setTrackedAnime(animeList);
      const news = await getAllNews(6);
      setRecentNews(news);
      setLoading(false);
    }
    load();
  }, []);

  const upcoming = trackedAnime
    .filter((a) => a.nextEpisode && a.nextEpisode.number > 0)
    .slice(0, 5);

  if (loading) {
    return (
      <div className="p-8 space-y-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  if (trackedAnime.length === 0) {
    return (
      <div className="p-8">
        <EmptyState
          title="Bem-vindo ao AnimePulse"
          description="Escolha alguns animes para começar a acompanhar."
          action={
            <Link to="/pesquisar" className="bg-accent-500 hover:bg-accent-600 text-white text-sm font-medium px-5 py-2.5 rounded-lg transition-colors">
              Pesquisar anime
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="p-8 space-y-10 max-w-6xl">
      <div>
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <p className="text-slate-400 text-sm mt-1">
          {trackedAnime.length} animes acompanhados · {unreadCount} atualizações não lidas
        </p>
      </div>

      <section>
        <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-3">Animes acompanhados</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
          {trackedAnime.map((anime) => (
            <AnimeCard key={anime.id} anime={anime} />
          ))}
        </div>
      </section>

      {upcoming.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-3">Próximos episódios</h2>
          <div className="space-y-2">
            {upcoming.map((anime) => (
              <Link
                key={anime.id}
                to={`/anime/${encodeURIComponent(anime.id)}`}
                className="flex items-center justify-between bg-base-900 border border-base-800 rounded-lg px-4 py-3 hover:border-accent-500/50 transition-colors"
              >
                <span className="text-sm font-medium">{anime.title}</span>
                <span className="text-sm text-slate-400">Episódio {anime.nextEpisode!.number}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide">Novidades recentes</h2>
          <Link to="/noticias" className="text-xs text-accent-400 hover:text-accent-300">
            Ver todas →
          </Link>
        </div>
        {recentNews.length === 0 ? (
          <EmptyState title="Sem novidades ainda" description="Assim que houver atualizações dos seus animes, elas aparecerão aqui." />
        ) : (
          <div className="space-y-3">
            {recentNews.map((item) => (
              <NewsCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
