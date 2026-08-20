import { describe, it, expect } from "vitest";
import { buildNewsId, dedupeNews, findNewItems, normalizeTitle } from "@/services/dedup";
import type { NewsItem } from "@/types";

function makeNews(overrides: Partial<NewsItem> = {}): NewsItem {
  return {
    id: "placeholder",
    animeId: "jikan:21",
    title: "One Piece Episode 1151 released",
    summary: null,
    imageUrl: null,
    url: "https://myanimelist.net/news/12345",
    source: "MyAnimeList",
    category: "episodio",
    publishedAt: "2026-08-15T10:00:00Z",
    fetchedAt: "2026-08-15T10:05:00Z",
    read: false,
    ...overrides,
  };
}

describe("normalizeTitle", () => {
  it("lowercases, strips accents and punctuation, collapses whitespace", () => {
    expect(normalizeTitle("  Ação!! É Épica -- Título  ")).toBe("acao e epica titulo");
  });
});

describe("buildNewsId", () => {
  it("produces the same id for identical source+url+title+date", () => {
    const idA = buildNewsId({ source: "jikan", url: "https://x.com/1", title: "New Episode!", publishedAt: "2026-08-15T10:00:00Z" });
    const idB = buildNewsId({ source: "jikan", url: "https://x.com/1", title: "New Episode!", publishedAt: "2026-08-15T23:00:00Z" });
    // same day, different time-of-day -> should still match (day-level granularity)
    expect(idA).toBe(idB);
  });

  it("produces different ids for different URLs", () => {
    const idA = buildNewsId({ source: "jikan", url: "https://x.com/1", title: "New Episode!", publishedAt: "2026-08-15T10:00:00Z" });
    const idB = buildNewsId({ source: "jikan", url: "https://x.com/2", title: "New Episode!", publishedAt: "2026-08-15T10:00:00Z" });
    expect(idA).not.toBe(idB);
  });

  it("produces different ids for different days", () => {
    const idA = buildNewsId({ source: "jikan", url: "https://x.com/1", title: "New Episode!", publishedAt: "2026-08-15T10:00:00Z" });
    const idB = buildNewsId({ source: "jikan", url: "https://x.com/1", title: "New Episode!", publishedAt: "2026-08-16T10:00:00Z" });
    expect(idA).not.toBe(idB);
  });
});

describe("dedupeNews", () => {
  it("removes items with duplicate ids, keeping the first occurrence", () => {
    const a = makeNews({ id: "dup1", title: "First version" });
    const b = makeNews({ id: "dup1", title: "Republished version" });
    const c = makeNews({ id: "unique1" });
    const result = dedupeNews([a, b, c]);
    expect(result).toHaveLength(2);
    expect(result[0].title).toBe("First version");
  });

  it("collapses the same story coming from two sources on the same day", () => {
    const ann = makeNews({ id: "ann", source: "Anime News Network", url: "https://ann.example/1" });
    const google = makeNews({ id: "gnews", source: "Google News", url: "https://news.google.com/1" });
    const result = dedupeNews([ann, google]);
    expect(result).toHaveLength(1);
    expect(result[0].source).toBe("Anime News Network");
  });
});

describe("findNewItems", () => {
  it("filters out items whose id already exists in the DB", () => {
    const existing = new Set(["news_already_seen"]);
    const fresh = [makeNews({ id: "news_already_seen" }), makeNews({ id: "news_brand_new" })];
    const result = findNewItems(existing, fresh);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("news_brand_new");
  });

  it("returns empty array when nothing new", () => {
    const existing = new Set(["a", "b"]);
    const fresh = [makeNews({ id: "a" }), makeNews({ id: "b" })];
    expect(findNewItems(existing, fresh)).toHaveLength(0);
  });
});
