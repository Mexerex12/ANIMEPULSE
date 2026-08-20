import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { KitsuAnimeProvider } from "@/providers/kitsu/KitsuAnimeProvider";
import { animeDetailCache, episodesCache, searchCache } from "@/services/cache";

const SAMPLE_KITSU_ANIME = {
  id: "12",
  attributes: {
    canonicalTitle: "One Piece",
    titles: { en: "One Piece", en_jp: "One Piece", ja_jp: "ワンピース" },
    synopsis: "Pirates searching for treasure.",
    posterImage: { small: "https://x/s.jpg", medium: "https://x/m.jpg", large: "https://x/l.jpg", original: "https://x/o.jpg" },
    coverImage: { large: "https://x/banner.jpg", original: "https://x/banner-original.jpg" },
    subtype: "TV",
    status: "current",
    episodeCount: null,
    startDate: "1999-10-20",
    endDate: null,
    averageRating: "87.5",
  },
};

describe("KitsuAnimeProvider", () => {
  beforeEach(() => {
    searchCache.clear();
    animeDetailCache.clear();
    episodesCache.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("/anime?")) {
          return new Response(JSON.stringify({ data: [SAMPLE_KITSU_ANIME] }), { status: 200 });
        }
        if (url.match(/\/anime\/12$/)) {
          return new Response(JSON.stringify({ data: SAMPLE_KITSU_ANIME }), { status: 200 });
        }
        if (url.includes("/anime/12/episodes")) {
          return new Response(
            JSON.stringify({
              data: [
                { id: "2", attributes: { number: 2, canonicalTitle: "The Great Swordsman", airdate: "1999-11-17" } },
                { id: "1", attributes: { number: 1, canonicalTitle: "Romance Dawn", airdate: "1999-10-20" } },
              ],
              links: { next: null },
            }),
            { status: 200 },
          );
        }
        return new Response("not found", { status: 404 });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("maps search results into normalized Anime objects", async () => {
    const provider = new KitsuAnimeProvider();
    const result = await provider.searchAnime("One Piece");
    expect(result.ok).toBe(true);
    expect(result.data?.[0].id).toBe("kitsu:12");
    expect(result.data?.[0].source).toBe("kitsu");
    expect(result.data?.[0].status).toBe("airing");
    expect(result.data?.[0].score).toBe(8.75);
  });

  it("fetches and sorts episode data when Kitsu supplies it", async () => {
    const provider = new KitsuAnimeProvider();
    const result = await provider.getEpisodes("12");
    expect(result.ok).toBe(true);
    expect(result.data?.map((ep) => ep.number)).toEqual([1, 2]);
  });
});
