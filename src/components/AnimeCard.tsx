import { Link } from "react-router-dom";
import type { Anime } from "@/types";

const STATUS_LABEL: Record<Anime["status"], string> = {
  airing: "Em lançamento",
  finished: "Finalizado",
  not_yet_aired: "Aguardando nova temporada",
  unknown: "Status desconhecido",
};

const STATUS_COLOR: Record<Anime["status"], string> = {
  airing: "bg-emerald-500",
  finished: "bg-slate-500",
  not_yet_aired: "bg-amber-500",
  unknown: "bg-slate-600",
};

export default function AnimeCard({ anime }: { anime: Anime }) {
  return (
    <Link
      to={`/anime/${encodeURIComponent(anime.id)}`}
      className="group bg-base-900 border border-base-800 rounded-xl overflow-hidden hover:border-accent-500/50 transition-colors animate-fade-in"
    >
      <div className="aspect-[2/3] bg-base-800 overflow-hidden">
        {anime.coverImageUrl ? (
          <img
            src={anime.coverImageUrl}
            alt={anime.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-slate-600 text-sm">Sem capa</div>
        )}
      </div>
      <div className="p-3 space-y-1.5">
        <h3 className="text-sm font-medium leading-tight line-clamp-2">{anime.title}</h3>
        <div className="flex items-center gap-1.5 text-xs text-slate-400">
          <span className={`w-1.5 h-1.5 rounded-full ${STATUS_COLOR[anime.status]}`} />
          {STATUS_LABEL[anime.status]}
        </div>
        {anime.nextEpisode && anime.nextEpisode.number > 0 && (
          <div className="text-xs text-slate-500">Próximo episódio: {anime.nextEpisode.number}</div>
        )}
      </div>
    </Link>
  );
}
