import type { NewsProvider } from "@/providers/types";
import type { Anime, NewsItem, ProviderResult } from "@/types";
import { fetchText, HttpError } from "@/services/httpClient";
import { newsCache } from "@/services/cache";
import { categorize } from "@/services/newsCategorizer";
import { buildNewsId, dedupeNews } from "@/services/dedup";
import { buildSearchTerms, matchesAnimeNews } from "@/services/newsMatcher";
import { parseFeed, type FeedItem } from "@/providers/rss/rssParser";

interface RssNewsSource {
  name: string;
  displayName: string;
  feedUrl: string;
}

const MAX_ITEMS_PER_FEED = 80;

export class RssNewsProvider implements NewsProvider {
  readonly name: string;

  constructor(private readonly source: RssNewsSource) {
    this.name = source.name;
  }

  async getNews(anime: Anime): Promise<ProviderResult<NewsItem[]>> {
    const titleTerms = buildSearchTerms(anime);
    if (titleTerms.length === 0) return { ok: true, data: [], error: null, source: this.name };

    const cacheKey = `rss:${this.name}`;
    try {
      const items = await newsCache.wrap(cacheKey, undefined, async () => {
        const xml = await fetchText(this.source.feedUrl, { timeoutMs: 12_000, retries: 2 });
        return parseFeed(xml).slice(0, MAX_ITEMS_PER_FEED);
      });

      const matched = items
        .filter((item) => matchesAnimeNews(`${item.title} ${item.summary ?? ""}`, titleTerms))
        .map((item) => this.mapNews(item, anime));

      return { ok: true, data: dedupeNews(matched), error: null, source: this.name };
    } catch (err) {
      return { ok: false, data: null, error: describeError(err), source: this.name };
    }
  }

  private mapNews(item: FeedItem, anime: Anime): NewsItem {
    return {
      id: buildNewsId({ source: this.name, url: item.link, title: item.title, publishedAt: item.publishedAt }),
      animeId: anime.id,
      title: item.title,
      summary: item.summary,
      imageUrl: item.imageUrl,
      url: item.link,
      source: this.source.displayName,
      category: categorize(item.title, item.summary),
      publishedAt: item.publishedAt,
      fetchedAt: new Date().toISOString(),
      read: false,
    };
  }
}

function describeError(err: unknown): string {
  if (err instanceof HttpError) {
    return `Nao foi possivel atualizar ${err.url ?? "esta fonte"} (HTTP ${err.status ?? "?"}).`;
  }
  if (err instanceof Error) return `Nao foi possivel atualizar esta fonte: ${err.message}`;
  return "Nao foi possivel atualizar esta fonte.";
}

export const animeNewsNetworkProvider = new RssNewsProvider({
  name: "ann-rss",
  displayName: "Anime News Network",
  feedUrl: "https://www.animenewsnetwork.com/news/rss.xml?ann-edition=us",
});

export const animeNewsNetworkInterestProvider = new RssNewsProvider({
  name: "ann-interest-rss",
  displayName: "Anime News Network",
  feedUrl: "https://www.animenewsnetwork.com/interest/rss.xml?ann-edition=us",
});

export const animeCornerNewsProvider = new RssNewsProvider({
  name: "animecorner-rss",
  displayName: "Anime Corner",
  feedUrl: "https://animecorner.me/feed/",
});

export const otakuNewsProvider = new RssNewsProvider({
  name: "otakunews-rss",
  displayName: "Otaku News",
  feedUrl: "https://www.otakunews.com/rss/rss.xml",
});

export const crunchyrollNewsProvider = new RssNewsProvider({
  name: "crunchyroll-rss",
  displayName: "Crunchyroll News",
  feedUrl: "https://www.crunchyroll.com/news/rss",
});
