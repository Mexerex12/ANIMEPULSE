import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { Anime, TrackedAnime } from "@/types";
import { getAnimeById, getTrackedAnimeList, untrackAnime, updateTrackedState } from "@/db/client";
import { EmptyState, CardSkeleton } from "@/components/Feedback";

const STATUS_LABEL: Record<Anime["status"], string> = {
  airing: "Em lançamento",
  finished: "Finalizado",
  not_yet_aired: "Aguardando nova temporada",
  unknown: "Status desconhecido",
};

interface Row {
  anime: Anime;
  tracked: TrackedAnime;
}

type FilterKey = "todos" | "favoritos" | "pausados";

export default function MyAnimes() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterKey>("todos");

  async function load() {
    setLoading(true);
    const tracked = await getTrackedAnimeList();
    const result: Row[] = [];
    for (const t of tracked) {
      const anime = await getAnimeById(t.animeId);
      if (anime) result.push({ anime, tracked: t });
    }
    setRows(result);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleRemove(animeId: string) {
    await untrackAnime(animeId);
    setRows((prev) => prev.filter((r) => r.anime.id !== animeId));
  }

  async function handleToggleMonitoring(animeId: string, current: boolean) {
    await updateTrackedState(animeId, { monitoringEnabled: !current });
    setRows((prev) => prev.map((r) => (r.anime.id === animeId ? { ...r, tracked: { ...r.tracked, monitoringEnabled: !current } } : r)));
  }

  async function handleToggleFavorite(animeId: string, current: boolean) {
    await updateTrackedState(animeId, { favorite: !current });
    setRows((prev) => prev.map((r) => (r.anime.id === animeId ? { ...r, tracked: { ...r.tracked, favorite: !current } } : r)));
  }

  const filtered = rows.filter((r) => {
    if (filter === "favoritos") return r.tracked.favorite;
    if (filter === "pausados") return !r.tracked.monitoringEnabled;
    return true;
  });

  if (loading) {
    return (
      <div className="p-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>
    );
  }

  return (
    <div className="p-8 space-y-6 max-w-6xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Meus Animes</h1>
          <p className="text-slate-400 text-sm mt-1">{rows.length} animes acompanhados</p>
        </div>
        <div className="flex gap-1 bg-base-900 border border-base-800 rounded-lg p-1">
          {(["todos", "favoritos", "pausados"] as FilterKey[]).map((key) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`text-xs px-3 py-1.5 rounded-md transition-colors capitalize ${
                filter === key ? "bg-accent-500 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {key}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhum anime aqui"
          description="Ajuste o filtro ou adicione novos animes na página de pesquisa."
          action={
            <Link to="/pesquisar" className="bg-accent-500 hover:bg-accent-600 text-white text-sm font-medium px-5 py-2.5 rounded-lg transition-colors">
              Pesquisar anime
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {filtered.map(({ anime, tracked }) => (
            <div key={anime.id} className="bg-base-900 border border-base-800 rounded-xl overflow-hidden animate-fade-in">
              <Link to={`/anime/${encodeURIComponent(anime.id)}`} className="block aspect-[2/3] bg-base-800">
                {anime.coverImageUrl && <img src={anime.coverImageUrl} alt={anime.title} className="w-full h-full object-cover" />}
              </Link>
              <div className="p-3 space-y-1.5">
                <h3 className="text-sm font-medium line-clamp-2">{anime.title}</h3>
                <p className="text-xs text-slate-400">{STATUS_LABEL[anime.status]}</p>
                {!tracked.monitoringEnabled && <p className="text-xs text-amber-500">Monitoramento pausado</p>}
                <div className="flex gap-1.5 pt-1">
                  <button
                    onClick={() => handleToggleFavorite(anime.id, tracked.favorite)}
                    className="flex-1 text-xs py-1.5 rounded-md bg-base-800 hover:bg-base-700 transition-colors"
                    title="Favoritar"
                  >
                    {tracked.favorite ? "★" : "☆"}
                  </button>
                  <button
                    onClick={() => handleToggleMonitoring(anime.id, tracked.monitoringEnabled)}
                    className="flex-1 text-xs py-1.5 rounded-md bg-base-800 hover:bg-base-700 transition-colors"
                    title={tracked.monitoringEnabled ? "Pausar" : "Retomar"}
                  >
                    {tracked.monitoringEnabled ? "⏸" : "▶"}
                  </button>
                  <button
                    onClick={() => handleRemove(anime.id)}
                    className="flex-1 text-xs py-1.5 rounded-md bg-base-800 hover:bg-red-500/20 hover:text-red-400 transition-colors"
                    title="Remover"
                  >
                    ✕
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
