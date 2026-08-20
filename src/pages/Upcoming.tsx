import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { Anime } from "@/types";
import { getAnimeById, getTrackedAnimeList } from "@/db/client";
import { EmptyState } from "@/components/Feedback";

const NA = "Informação não disponível.";

export default function Upcoming() {
  const [airing, setAiring] = useState<Anime[]>([]);
  const [notYetAired, setNotYetAired] = useState<Anime[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const tracked = await getTrackedAnimeList();
      const list = (await Promise.all(tracked.map((t) => getAnimeById(t.animeId)))).filter(
        (a): a is Anime => a !== null,
      );
      setAiring(list.filter((a) => a.status === "airing"));
      setNotYetAired(list.filter((a) => a.status === "not_yet_aired"));
      setLoading(false);
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="p-8 space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-16 rounded-xl skeleton animate-shimmer" />
        ))}
      </div>
    );
  }

  return (
    <div className="p-8 space-y-8 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold">Próximos Episódios</h1>
        <p className="text-slate-400 text-sm mt-1">
          Datas exatas só aparecem quando a fonte fornece um horário confiável. Caso contrário, mostramos apenas o próximo número de episódio.
        </p>
      </div>

      <section>
        <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-3">Em lançamento</h2>
        {airing.length === 0 ? (
          <EmptyState title="Nada em lançamento no momento" />
        ) : (
          <div className="space-y-2">
            {airing.map((anime) => (
              <Link
                key={anime.id}
                to={`/anime/${encodeURIComponent(anime.id)}`}
                className="flex items-center justify-between bg-base-900 border border-base-800 rounded-lg px-4 py-3 hover:border-accent-500/50 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-14 bg-base-800 rounded overflow-hidden shrink-0">
                    {anime.coverImageUrl && <img src={anime.coverImageUrl} alt="" className="w-full h-full object-cover" />}
                  </div>
                  <span className="text-sm font-medium truncate">{anime.title}</span>
                </div>
                <div className="text-right shrink-0 ml-3">
                  <div className="text-sm text-slate-300">
                    {anime.nextEpisode && anime.nextEpisode.number > 0 ? `Episódio ${anime.nextEpisode.number}` : NA}
                  </div>
                  <div className="text-xs text-slate-500">{anime.nextEpisode?.airingAt ?? NA}</div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-3">Aguardando nova temporada</h2>
        {notYetAired.length === 0 ? (
          <EmptyState title="Nenhum anime aguardando temporada" />
        ) : (
          <div className="space-y-2">
            {notYetAired.map((anime) => (
              <Link
                key={anime.id}
                to={`/anime/${encodeURIComponent(anime.id)}`}
                className="flex items-center justify-between bg-base-900 border border-base-800 rounded-lg px-4 py-3 hover:border-accent-500/50 transition-colors"
              >
                <span className="text-sm font-medium">{anime.title}</span>
                <span className="text-xs text-slate-500">Data ainda não anunciada</span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
