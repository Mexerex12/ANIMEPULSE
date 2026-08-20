import type { NewsProvider } from "@/providers/types";
import type { Anime, NewsItem, ProviderResult } from "@/types";
import { fetchText, HttpError } from "@/services/httpClient";
import { newsCache } from "@/services/cache";
import { categorize } from "@/services/newsCategorizer";
import { buildNewsId, dedupeNews } from "@/services/dedup";
import { buildNewsSearchQuery, buildSearchTerms, matchesAnimeNews } from "@/services/newsMatcher";
import { parseFeed } from "@/providers/rss/rssParser";

const MAX_ITEMS = 40;

/**
 * Per-anime Google News search (not a generic site feed). This is how we
 * pick up interviews, awards, licensing, box office, staff changes, etc.
 * that never appear on a 30-item industry RSS.
 */
export class GoogleNewsProvider implements NewsProvider {
  readonly name = "google-news";

  async getNews(anime: Anime): Promise<ProviderResult<NewsItem[]>> {
    const query = buildNewsSearchQuery(anime);
    const terms = buildSearchTerms(anime);
    if (!query || terms.length === 0) return { ok: true, data: [], error: null, source: this.name };

    const locales = [
      { hl: "en-US", gl: "US", ceid: "US:en" },
      { hl: "pt-BR", gl: "BR", ceid: "BR:pt-419" },
    ];

    try {
      const batches = await Promise.all(
        locales.map(async (locale) => {
          const url =
            `https://news.google.com/rss/search?q=${encodeURIComponent(query)}` +
            `&hl=${locale.hl}&gl=${locale.gl}&ceid=${encodeURIComponent(locale.ceid)}`;
          const cacheKey = `rss:google-news:${anime.id}:${locale.hl}`;
          return newsCache.wrap(cacheKey, undefined, async () => {
            const xml = await fetchText(url, { timeoutMs: 12_000, retries: 2 });
            return parseFeed(xml).slice(0, MAX_ITEMS);
          });
        }),
      );

      const matched = batches
        .flat()
        .filter((item) => matchesAnimeNews(`${item.title} ${item.summary ?? ""}`, terms))
        .map((item) => ({
          id: buildNewsId({ source: this.name, url: item.link, title: item.title, publishedAt: item.publishedAt }),
          animeId: anime.id,
          title: item.title,
          summary: item.summary,
          imageUrl: item.imageUrl,
          url: item.link,
          source: "Google News",
          category: categorize(item.title, item.summary),
          publishedAt: item.publishedAt,
          fetchedAt: new Date().toISOString(),
          read: false,
        } satisfies NewsItem));

      return { ok: true, data: dedupeNews(matched), error: null, source: this.name };
    } catch (err) {
      return { ok: false, data: null, error: describeError(err), source: this.name };
    }
  }
}

function describeError(err: unknown): string {
  if (err instanceof HttpError) {
    return `Nao foi possivel atualizar o Google News (HTTP ${err.status ?? "?"}).`;
  }
  if (err instanceof Error) return `Nao foi possivel atualizar o Google News: ${err.message}`;
  return "Nao foi possivel atualizar o Google News.";
}

export const googleNewsProvider = new GoogleNewsProvider();
