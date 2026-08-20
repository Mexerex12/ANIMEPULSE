import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { RssNewsProvider } from "@/providers/rss/RssNewsProvider";
import { newsCache } from "@/services/cache";
import type { Anime } from "@/types";

const ANIME: Anime = {
  id: "anilist:21",
  sourceId: "21",
  source: "anilist",
  title: "One Piece",
  titleJapanese: "ワンピース",
  titleEnglish: "One Piece",
  synopsis: null,
  coverImageUrl: null,
  bannerImageUrl: null,
  type: "TV",
  status: "airing",
  genres: [],
  studios: [],
  season: null,
  seasonYear: 1999,
  episodesTotal: null,
  episodesAired: null,
  startDate: null,
  endDate: null,
  nextEpisode: null,
  score: null,
  updatedAt: "2026-08-19T00:00:00Z",
};

describe("RssNewsProvider", () => {
  beforeEach(() => {
    newsCache.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(
        `<?xml version="1.0"?>
        <rss><channel>
          <item>
            <title>One Piece Anime Reveals New Trailer</title>
            <link>https://example.com/one-piece</link>
            <description><![CDATA[The official trailer just dropped.]]></description>
            <pubDate>Wed, 19 Aug 2026 12:00:00 GMT</pubDate>
          </item>
          <item>
            <title>ワンピース staff interview published</title>
            <link>https://example.com/one-piece-jp</link>
            <description>Director talks about the next film.</description>
            <pubDate>Wed, 19 Aug 2026 14:00:00 GMT</pubDate>
          </item>
          <item>
            <title>Unrelated Series Announces Cast</title>
            <link>https://example.com/unrelated</link>
            <description>No matching title.</description>
            <pubDate>Wed, 19 Aug 2026 13:00:00 GMT</pubDate>
          </item>
        </channel></rss>`,
        { status: 200 },
      )),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps only feed items that mention the anime title", async () => {
    const provider = new RssNewsProvider({
      name: "test-rss",
      displayName: "Test RSS",
      feedUrl: "https://example.com/feed.xml",
    });

    const result = await provider.getNews(ANIME);

    expect(result.ok).toBe(true);
    expect(result.data).toHaveLength(2);
    expect(result.data?.map((item) => item.title).join(" ")).toContain("ワンピース");
    expect(result.data?.[0].source).toBe("Test RSS");
    expect(result.data?.[0].category).toBe("trailer");
  });
});
