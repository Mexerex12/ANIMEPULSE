import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { GoogleNewsProvider } from "@/providers/rss/GoogleNewsProvider";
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

describe("GoogleNewsProvider", () => {
  beforeEach(() => {
    newsCache.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(
        `<?xml version="1.0"?>
        <rss><channel>
          <item>
            <title>One Piece director talks upcoming film</title>
            <link>https://news.example.com/one-piece-interview</link>
            <description>An interview about production.</description>
            <pubDate>Wed, 19 Aug 2026 12:00:00 GMT</pubDate>
          </item>
          <item>
            <title>Unrelated Series Announces Cast</title>
            <link>https://news.example.com/unrelated</link>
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

  it("searches Google News and keeps only items about the anime", async () => {
    const result = await new GoogleNewsProvider().getNews(ANIME);
    expect(result.ok).toBe(true);
    expect(result.data).toHaveLength(1);
    expect(result.data?.[0].title).toContain("One Piece");
    expect(result.data?.[0].source).toBe("Google News");
    expect(result.data?.[0].category).toBe("filme");
  });
});
