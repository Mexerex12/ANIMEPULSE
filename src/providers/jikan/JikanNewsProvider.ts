import type { NewsProvider } from "@/providers/types";
import type { Anime, NewsItem, ProviderResult } from "@/types";
import { fetchJson, HttpError } from "@/services/httpClient";
import { newsCache } from "@/services/cache";
import { categorize } from "@/services/newsCategorizer";
import { buildNewsId } from "@/services/dedup";
import { resolveMalId } from "@/services/malIdResolver";

const JIKAN_BASE = "https://api.jikan.moe/v4";

interface JikanNewsImages {
  jpg: { image_url: string | null };
}

interface JikanNewsRaw {
  mal_id: number;
  url: string;
  title: string;
  date: string; // ISO
  author_username: string | null;
  forum_url: string;
  images: JikanNewsImages | null;
  comments: number;
  excerpt: string | null;
}

interface JikanNewsResponse {
  data: JikanNewsRaw[];
}

export class JikanNewsProvider implements NewsProvider {
  readonly name = "jikan";

  async getNews(anime: Anime): Promise<ProviderResult<NewsItem[]>> {
    try {
      const malId = await resolveMalId(anime);
      if (!malId) return { ok: true, data: [], error: null, source: this.name };

      const cacheKey = `news:mal:${malId}`;
      const data = await newsCache.wrap(cacheKey, undefined, async () => {
        const url = `${JIKAN_BASE}/anime/${encodeURIComponent(malId)}/news`;
        const res = await fetchJson<JikanNewsResponse>(url);
        return res.data.map((raw) => this.mapNews(raw, anime));
      });
      return { ok: true, data, error: null, source: this.name };
    } catch (err) {
      return { ok: false, data: null, error: describeError(err), source: this.name };
    }
  }

  private mapNews(raw: JikanNewsRaw, anime: Anime): NewsItem {
    const category = categorize(raw.title, raw.excerpt);
    return {
      id: buildNewsId({ source: this.name, url: raw.url, title: raw.title, publishedAt: raw.date }),
      animeId: anime.id,
      title: raw.title,
      summary: raw.excerpt,
      imageUrl: raw.images?.jpg?.image_url ?? null,
      url: raw.url,
      source: "MyAnimeList",
      category,
      publishedAt: raw.date,
      fetchedAt: new Date().toISOString(),
      read: false,
    };
  }
}

function describeError(err: unknown): string {
  if (err instanceof HttpError) {
    if (err.status === 404) return "Sem notícias disponíveis nesta fonte.";
    return `Não foi possível atualizar esta fonte (HTTP ${err.status ?? "?"}).`;
  }
  if (err instanceof Error) return `Não foi possível atualizar esta fonte: ${err.message}`;
  return "Não foi possível atualizar esta fonte.";
}

export const jikanNewsProvider = new JikanNewsProvider();
