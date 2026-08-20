import { useEffect, useMemo, useState } from "react";
import type { NewsCategory, NewsItem } from "@/types";
import { getAllNews, getAnimeById, markNewsRead } from "@/db/client";
import NewsCard from "@/components/NewsCard";
import { EmptyState } from "@/components/Feedback";
import { useAppStore } from "@/state/store";

type FilterKey = "todos" | "nao_lidas" | NewsCategory;

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "nao_lidas", label: "Não lidas" },
  { key: "producao", label: "Produção" },
  { key: "elenco", label: "Elenco" },
  { key: "streaming", label: "Streaming" },
  { key: "premiacao", label: "Premiação" },
  { key: "manga", label: "Mangá" },
  { key: "filme", label: "Filmes" },
  { key: "trailer", label: "Trailers" },
  { key: "nova_temporada", label: "Temporadas" },
  { key: "episodio", label: "Episódios" },
  { key: "atraso", label: "Atrasos" },
  { key: "evento", label: "Eventos" },
  { key: "outros", label: "Outros" },
];

export default function News() {
  const [news, setNews] = useState<NewsItem[]>([]);
  const [animeTitles, setAnimeTitles] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<FilterKey>("todos");
  const [sortDesc, setSortDesc] = useState(true);
  const [loading, setLoading] = useState(true);
  const setUnreadCount = useAppStore((s) => s.setUnreadCount);

  async function load() {
    setLoading(true);
    const items = await getAllNews(200);
    setNews(items);
    setUnreadCount(items.filter((i) => !i.read).length);

    const uniqueAnimeIds = [...new Set(items.map((i) => i.animeId).filter((id): id is string => id !== null))];
    const titles: Record<string, string> = {};
    for (const id of uniqueAnimeIds) {
      const anime = await getAnimeById(id);
      if (anime) titles[id] = anime.title;
    }
    setAnimeTitles(titles);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    let result = news;
    if (filter === "nao_lidas") result = result.filter((i) => !i.read);
    else if (filter !== "todos") result = result.filter((i) => i.category === filter);
    return [...result].sort((a, b) =>
      sortDesc ? b.publishedAt.localeCompare(a.publishedAt) : a.publishedAt.localeCompare(b.publishedAt),
    );
  }, [news, filter, sortDesc]);

  async function handleOpenAndMarkRead(item: NewsItem) {
    if (!item.read) {
      await markNewsRead(item.id, true);
      setNews((prev) => prev.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
      setUnreadCount(news.filter((n) => !n.read && n.id !== item.id).length);
    }
  }

  return (
    <div className="p-8 space-y-6 max-w-4xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Notícias</h1>
          <p className="text-slate-400 text-sm mt-1">
            Notícias dos animes acompanhados: produção, elenco, mangá, streaming, atrasos e mais — não só episódios novos.
          </p>
        </div>
        <button
          onClick={() => setSortDesc((v) => !v)}
          className="text-xs px-3 py-1.5 rounded-lg bg-base-800 hover:bg-base-700 text-slate-300 transition-colors"
        >
          {sortDesc ? "Mais recentes primeiro" : "Mais antigas primeiro"}
        </button>
      </div>

      <div className="flex gap-1.5 flex-wrap">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`text-xs px-3 py-1.5 rounded-full transition-colors ${
              filter === f.key ? "bg-accent-500 text-white" : "bg-base-800 text-slate-400 hover:text-slate-200"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl skeleton animate-shimmer" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState title="Nenhuma notícia por aqui" description="Assim que houver novidades dos seus animes, elas aparecerão aqui." />
      ) : (
        <div className="space-y-3" onClick={(e) => e}>
          {filtered.map((item) => (
            <div key={item.id} onClick={() => handleOpenAndMarkRead(item)}>
              <NewsCard item={item} animeTitle={item.animeId ? animeTitles[item.animeId] : undefined} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
