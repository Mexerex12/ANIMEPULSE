import { useEffect, useState } from "react";
import type { Anime } from "@/types";
import { jikanAnimeProvider } from "@/providers/jikan/JikanAnimeProvider";
import { aniListAnimeProvider } from "@/providers/anilist/AniListAnimeProvider";
import { kitsuAnimeProvider } from "@/providers/kitsu/KitsuAnimeProvider";
import { saveAnime, trackAnime, getTrackedAnimeList } from "@/db/client";
import { CardSkeleton, EmptyState, ErrorBanner } from "@/components/Feedback";

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

// Providers tried in order. Jikan first (richer data: episode lists, MAL
// news), AniList as fallback since it's independent infrastructure — if
// Jikan can't reach MyAnimeList (a known, recurring issue on their end),
// search still works.
const SEARCH_PROVIDERS = [jikanAnimeProvider, aniListAnimeProvider, kitsuAnimeProvider];

export default function Search() {
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 400);
  const [results, setResults] = useState<Anime[]>([]);
  const [usedFallback, setUsedFallback] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trackedIds, setTrackedIds] = useState<Set<string>>(new Set());
  const [addingId, setAddingId] = useState<string | null>(null);

  useEffect(() => {
    getTrackedAnimeList().then((list) => setTrackedIds(new Set(list.map((t) => t.animeId))));
  }, []);

  useEffect(() => {
    if (!debouncedQuery.trim()) {
      setResults([]);
      setError(null);
      setUsedFallback(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setUsedFallback(false);

    (async () => {
      let lastError: string | null = null;
      for (let i = 0; i < SEARCH_PROVIDERS.length; i++) {
        const res = await SEARCH_PROVIDERS[i].searchAnime(debouncedQuery);
        if (cancelled) return;
        if (res.ok && res.data && res.data.length > 0) {
          setResults(res.data);
          setUsedFallback(i > 0);
          setLoading(false);
          return;
        }
        lastError = res.error;
      }
      // Every provider failed.
      setLoading(false);
      setError(lastError ?? "Não foi possível pesquisar em nenhuma fonte disponível.");
    })();

    return () => {
      cancelled = true;
    };
  }, [debouncedQuery]);

  async function handleAdd(anime: Anime) {
    setAddingId(anime.id);
    try {
      await saveAnime(anime);
      await trackAnime(anime.id);
      setTrackedIds((prev) => new Set(prev).add(anime.id));
    } finally {
      setAddingId(null);
    }
  }

  return (
    <div className="p-8 space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl font-semibold">Pesquisar anime</h1>
        <p className="text-slate-400 text-sm mt-1">Encontre um anime e adicione à sua lista de acompanhamento.</p>
      </div>

      <input
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Ex: One Piece, Jujutsu Kaisen, Solo Leveling..."
        className="w-full bg-base-900 border border-base-800 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-accent-500 transition-colors"
      />

      {error && <ErrorBanner message={error} />}

      {usedFallback && !loading && results.length > 0 && (
        <div className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
          A fonte principal (MyAnimeList) está instável no momento — mostrando resultados da AniList.
        </div>
      )}

      {loading && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      )}

      {!loading && debouncedQuery && results.length === 0 && !error && (
        <EmptyState title="Nenhum resultado encontrado" description={`Não encontramos nenhum anime para "${debouncedQuery}".`} />
      )}

      {!loading && results.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {results.map((anime) => {
            const isTracked = trackedIds.has(anime.id);
            return (
              <div key={anime.id} className="bg-base-900 border border-base-800 rounded-xl overflow-hidden animate-slide-up">
                <div className="aspect-[2/3] bg-base-800">
                  {anime.coverImageUrl && <img src={anime.coverImageUrl} alt={anime.title} className="w-full h-full object-cover" />}
                </div>
                <div className="p-3 space-y-1">
                  <h3 className="text-sm font-medium line-clamp-2">{anime.title}</h3>
                  {anime.titleJapanese && <p className="text-xs text-slate-500 truncate">{anime.titleJapanese}</p>}
                  <p className="text-xs text-slate-500">
                    {anime.seasonYear ?? "?"} · {anime.type ?? "?"} · {anime.episodesTotal ?? "?"} eps
                  </p>
                  <button
                    disabled={isTracked || addingId === anime.id}
                    onClick={() => handleAdd(anime)}
                    className="w-full mt-2 text-xs font-medium rounded-lg py-2 transition-colors disabled:opacity-60 bg-accent-500 hover:bg-accent-600 text-white disabled:hover:bg-accent-500"
                  >
                    {isTracked ? "Adicionado ✓" : addingId === anime.id ? "Adicionando..." : "Adicionar aos acompanhados"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!debouncedQuery && (
        <EmptyState title="Comece pesquisando" description="Digite o nome de um anime acima para começar." />
      )}
    </div>
  );
}
