import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import type { Anime, Episode, NewsItem, TrackedAnime } from "@/types";
import type { AnimeProvider } from "@/providers/types";
import { jikanAnimeProvider } from "@/providers/jikan/JikanAnimeProvider";
import { aniListAnimeProvider } from "@/providers/anilist/AniListAnimeProvider";
import { kitsuAnimeProvider } from "@/providers/kitsu/KitsuAnimeProvider";
import { newsProviders } from "@/providers/newsRegistry";
import {
  getAnimeById,
  saveAnime,
  saveEpisodes,
  getNewsForAnime,
  saveNewsItems,
  getExistingNewsIds,
  trackAnime,
  untrackAnime,
  updateTrackedState,
  getTrackedAnimeList,
} from "@/db/client";
import { findNewItems } from "@/services/dedup";
import NewsCard from "@/components/NewsCard";
import { EmptyState, ErrorBanner } from "@/components/Feedback";

const STATUS_LABEL: Record<Anime["status"], string> = {
  airing: "Em lançamento",
  finished: "Finalizado",
  not_yet_aired: "Aguardando nova temporada",
  unknown: "Status desconhecido",
};

const NA = "Informação não disponível.";

// Maps an anime's `source` field to the provider that owns it, so this page
// can refresh anime added via any source (not just Jikan), following the
// same provider-registry pattern used by services/monitor.ts.
const ANIME_PROVIDERS_BY_SOURCE: Record<string, AnimeProvider> = {
  jikan: jikanAnimeProvider,
  anilist: aniListAnimeProvider,
  kitsu: kitsuAnimeProvider,
};

const NEWS_PROVIDERS = newsProviders;

export default function AnimeDetail() {
  const { id } = useParams<{ id: string }>();
  const [anime, setAnime] = useState<Anime | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [tracked, setTracked] = useState<TrackedAnime | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    if (!id) return;
    setLoading(true);
    setError(null);

    // 1. Load whatever we have locally first (instant paint).
    const local = await getAnimeById(id);
    if (local) {
      setAnime(local);
      setNews(await getNewsForAnime(id));
    }
    const trackedList = await getTrackedAnimeList();
    setTracked(trackedList.find((t) => t.animeId === id) ?? null);

    // 2. Refresh from whichever provider owns this anime's source.
    const [source, sourceId] = id.split(":");
    const provider = ANIME_PROVIDERS_BY_SOURCE[source];

    if (provider) {
      const [animeResult, episodesResult] = await Promise.all([
        provider.getAnime(sourceId),
        provider.getEpisodes(sourceId),
      ]);

      if (animeResult.ok && animeResult.data) {
        const freshAnime = animeResult.data;
        await saveAnime(freshAnime);
        setAnime(freshAnime);

        const newsResults = await Promise.all(NEWS_PROVIDERS.map((p) => p.getNews(freshAnime)));
        const fetchedNews = newsResults.filter((r) => r.ok && r.data).flatMap((r) => r.data as NewsItem[]);
        if (fetchedNews.length > 0) {
          const existingIds = await getExistingNewsIds(id);
          const newItems = findNewItems(existingIds, fetchedNews);
          if (newItems.length > 0) await saveNewsItems(newItems);
          setNews(await getNewsForAnime(id));
        } else if (newsResults.some((r) => r.error) && local) {
          // Only surface the news error if we otherwise loaded successfully;
          // don't stack it on top of a bigger "anime failed to load" error.
        }
      } else if (!local) {
        setError(animeResult.error ?? "Não foi possível carregar este anime.");
      }

      if (episodesResult.ok && episodesResult.data) {
        await saveEpisodes(episodesResult.data);
        setEpisodes(episodesResult.data);
      }
    }

    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function handleToggleTrack() {
    if (!anime) return;
    if (tracked) {
      await untrackAnime(anime.id);
      setTracked(null);
    } else {
      await trackAnime(anime.id);
      setTracked({ animeId: anime.id, addedAt: new Date().toISOString(), monitoringEnabled: true, favorite: false, lastCheckedAt: null, lastKnownEpisode: null });
    }
  }

  async function handleToggleMonitoring() {
    if (!tracked) return;
    const patch = { monitoringEnabled: !tracked.monitoringEnabled };
    await updateTrackedState(tracked.animeId, patch);
    setTracked({ ...tracked, ...patch });
  }

  async function handleToggleFavorite() {
    if (!tracked) return;
    const patch = { favorite: !tracked.favorite };
    await updateTrackedState(tracked.animeId, patch);
    setTracked({ ...tracked, ...patch });
  }

  async function handleRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  if (loading && !anime) {
    return (
      <div className="p-8 space-y-4 max-w-4xl">
        <div className="h-8 w-1/2 rounded skeleton animate-shimmer" />
        <div className="h-64 w-full rounded-xl skeleton animate-shimmer" />
      </div>
    );
  }

  if (!anime) {
    return (
      <div className="p-8">
        <ErrorBanner message={error ?? "Anime não encontrado."} />
      </div>
    );
  }

  return (
    <div className="max-w-4xl">
      <div className="h-56 bg-base-800 relative overflow-hidden">
        {anime.bannerImageUrl && <img src={anime.bannerImageUrl} alt="" className="w-full h-full object-cover opacity-40" />}
        <div className="absolute inset-0 bg-gradient-to-t from-base-950 to-transparent" />
      </div>

      <div className="p-8 -mt-24 relative flex gap-6">
        <div className="w-40 shrink-0 aspect-[2/3] bg-base-800 rounded-xl overflow-hidden shadow-xl border border-base-700">
          {anime.coverImageUrl && <img src={anime.coverImageUrl} alt={anime.title} className="w-full h-full object-cover" />}
        </div>

        <div className="flex-1 pt-16 space-y-3 min-w-0">
          <div>
            <h1 className="text-2xl font-bold">{anime.title}</h1>
            {anime.titleJapanese && <p className="text-slate-400 text-sm">{anime.titleJapanese}</p>}
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-full bg-base-800 text-slate-300">{STATUS_LABEL[anime.status]}</span>
            {anime.genres.map((g) => (
              <span key={g} className="px-2.5 py-1 rounded-full bg-base-800 text-slate-400">
                {g}
              </span>
            ))}
          </div>

          <div className="flex gap-2 pt-2">
            <button
              onClick={handleToggleTrack}
              className={`text-sm font-medium px-4 py-2 rounded-lg transition-colors ${
                tracked ? "bg-base-800 text-slate-300 hover:bg-base-700" : "bg-accent-500 hover:bg-accent-600 text-white"
              }`}
            >
              {tracked ? "Remover dos acompanhados" : "Adicionar aos acompanhados"}
            </button>
            {tracked && (
              <>
                <button onClick={handleToggleMonitoring} className="text-sm px-4 py-2 rounded-lg bg-base-800 hover:bg-base-700 text-slate-300 transition-colors">
                  {tracked.monitoringEnabled ? "Pausar monitoramento" : "Retomar monitoramento"}
                </button>
                <button onClick={handleToggleFavorite} className="text-sm px-4 py-2 rounded-lg bg-base-800 hover:bg-base-700 text-slate-300 transition-colors">
                  {tracked.favorite ? "★ Favorito" : "☆ Favoritar"}
                </button>
              </>
            )}
            <button onClick={handleRefresh} disabled={refreshing} className="text-sm px-4 py-2 rounded-lg bg-base-800 hover:bg-base-700 text-slate-300 transition-colors disabled:opacity-50">
              {refreshing ? "Atualizando..." : "Atualizar agora"}
            </button>
          </div>
        </div>
      </div>

      <div className="px-8 pb-8 space-y-8">
        {error && <ErrorBanner message={error} />}

        <section>
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-2">Sinopse</h2>
          <p className="text-sm text-slate-300 leading-relaxed">{anime.synopsis ?? NA}</p>
        </section>

        <section className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
          <Info label="Estúdio" value={anime.studios.join(", ") || NA} />
          <Info label="Temporada" value={anime.season ? `${anime.season} ${anime.seasonYear ?? ""}` : NA} />
          <Info label="Episódios" value={anime.episodesTotal ? String(anime.episodesTotal) : NA} />
          <Info label="Início" value={anime.startDate ?? NA} />
          <Info label="Término" value={anime.endDate ?? NA} />
          <Info label="Próximo episódio" value={anime.nextEpisode && anime.nextEpisode.number > 0 ? `Episódio ${anime.nextEpisode.number}` : NA} />
        </section>

        <section>
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-3">Notícias</h2>
          {news.length === 0 ? (
            <EmptyState title="Sem notícias ainda" description="Buscamos notícias gerais (produção, elenco, mangá, streaming), não só episódios novos." />
          ) : (
            <div className="space-y-3">
              {news.map((item) => (
                <NewsCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-3">Episódios</h2>
          {episodes.length === 0 ? (
            <EmptyState title="Sem episódios listados" />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {episodes.slice(0, 20).map((ep) => (
                <div key={ep.id} className="bg-base-900 border border-base-800 rounded-lg px-3 py-2 text-sm flex justify-between">
                  <span className="truncate">
                    {ep.number}. {ep.title ?? NA}
                  </span>
                  <span className="text-slate-500 text-xs shrink-0 ml-2">{ep.airedAt ?? ""}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-slate-500 text-xs mb-0.5">{label}</div>
      <div className="text-slate-200">{value}</div>
    </div>
  );
}
