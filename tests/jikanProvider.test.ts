import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { JikanAnimeProvider } from "@/providers/jikan/JikanAnimeProvider";
import { searchCache, animeDetailCache } from "@/services/cache";

const SAMPLE_ANIME_RAW = {
  mal_id: 21,
  titles: [{ type: "Japanese", title: "ワンピース" }],
  title: "One Piece",
  title_english: "One Piece",
  title_japanese: "ワンピース",
  synopsis: "Pirates searching for treasure.",
  images: { jpg: { image_url: "https://x/img.jpg", large_image_url: "https://x/img_large.jpg" } },
  type: "TV",
  status: "Currently Airing",
  airing: true,
  aired: { from: "1999-10-20T00:00:00+00:00", to: null },
  broadcast: { string: "Sundays at 09:30 (JST)" },
  episodes: null,
  genres: [{ name: "Action" }, { name: "Adventure" }],
  studios: [{ name: "Toei Animation" }],
  season: "fall",
  year: 1999,
  score: 8.7,
};

describe("JikanAnimeProvider", () => {
  beforeEach(() => {
    searchCache.clear();
    animeDetailCache.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("/anime?q=")) {
          return new Response(JSON.stringify({ data: [SAMPLE_ANIME_RAW] }), { status: 200 });
        }
        if (url.match(/\/anime\/21$/)) {
          return new Response(JSON.stringify({ data: SAMPLE_ANIME_RAW }), { status: 200 });
        }
        if (url.includes("/anime/21/episodes")) {
          return new Response(
            JSON.stringify({
              data: [
                { mal_id: 1, title: "Romance Dawn", aired: "1999-10-20" },
                { mal_id: 2, title: "The Great Swordsman", aired: "1999-11-17" },
              ],
              pagination: { has_next_page: false },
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
    const provider = new JikanAnimeProvider();
    const result = await provider.searchAnime("One Piece");
    expect(result.ok).toBe(true);
    expect(result.data).toHaveLength(1);
    const anime = result.data![0];
    expect(anime.id).toBe("jikan:21");
    expect(anime.title).toBe("One Piece");
    expect(anime.titleJapanese).toBe("ワンピース");
    expect(anime.status).toBe("airing");
    expect(anime.genres).toEqual(["Action", "Adventure"]);
    expect(anime.studios).toEqual(["Toei Animation"]);
  });

  it("never fabricates a next-episode air date when the source has none", async () => {
    const provider = new JikanAnimeProvider();
    const result = await provider.getAnime("21");
    expect(result.ok).toBe(true);
    // broadcast string exists but no reliable ISO datetime -> airingAt must stay null
    expect(result.data?.nextEpisode?.airingAt).toBeNull();
  });

  it("fetches and paginates episodes", async () => {
    const provider = new JikanAnimeProvider();
    const result = await provider.getEpisodes("21");
    expect(result.ok).toBe(true);
    expect(result.data).toHaveLength(2);
    expect(result.data?.[0].number).toBe(1);
  });

  it("returns a friendly error instead of throwing when the anime doesn't exist", async () => {
    const provider = new JikanAnimeProvider();
    const result = await provider.getAnime("999999999");
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/não encontrado/i);
  });

  it("caches search results so identical queries don't re-fetch", async () => {
    const provider = new JikanAnimeProvider();
    await provider.searchAnime("One Piece");
    await provider.searchAnime("One Piece");
    expect((fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.length).toBe(1);
  });
});
