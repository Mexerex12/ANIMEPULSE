import { open } from "@tauri-apps/plugin-shell";
import type { NewsItem } from "@/types";
import { CATEGORY_LABELS_PT } from "@/services/newsCategorizer";

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function NewsCard({ item, animeTitle }: { item: NewsItem; animeTitle?: string }) {
  return (
    <div className="bg-base-900 border border-base-800 rounded-xl p-4 flex gap-4 animate-slide-up">
      {item.imageUrl && (
        <img src={item.imageUrl} alt="" className="w-24 h-24 object-cover rounded-lg shrink-0 hidden sm:block" loading="lazy" />
      )}
      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="px-2 py-0.5 rounded-full bg-accent-500/15 text-accent-400 font-medium">
            {CATEGORY_LABELS_PT[item.category]}
          </span>
          {animeTitle && <span className="truncate">{animeTitle}</span>}
          {!item.read && <span className="w-1.5 h-1.5 rounded-full bg-accent-400" title="Não lida" />}
        </div>
        <h3 className="font-medium text-sm leading-snug line-clamp-2">{item.title}</h3>
        {item.summary && <p className="text-xs text-slate-400 line-clamp-2">{item.summary}</p>}
        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-slate-500">
            Fonte: {item.source} · {formatDate(item.publishedAt)}
          </span>
          <button
            onClick={() => open(item.url)}
            className="text-xs font-medium text-accent-400 hover:text-accent-300 transition-colors"
          >
            Abrir notícia →
          </button>
        </div>
      </div>
    </div>
  );
}
