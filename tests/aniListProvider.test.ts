import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { AniListAnimeProvider } from "@/providers/anilist/AniListAnimeProvider";
import { searchCache, animeDetailCache, episodesCache } from "@/services/cache";

const SAMPLE_MEDIA = {
  id: 21,
  title: { romaji: "One Piece", english: "One Piece", native: "ワンピース" },
  synonyms: ["Wan Pisu"],
  description: "Pirates <br> searching for <i>treasure</i>.",
  coverImage: { extraLarge: "https://x/large.jpg", large: "https://x/large2.jpg" },
  bannerImage: "https://x/banner.jpg",
  format: "TV",
  status: "RELEASING",
  genres: ["Action", "Adventure"],
  studios: { nodes: [{ name: "Toei Animation" }] },
  season: "FALL",
  seasonYear: 1999,
  episodes: null,
  startDate: { year: 1999, month: 10, day: 20 },
  endDate: { year: null, month: null, day: null },
  nextAiringEpisode: { episode: 1151, airingAt: 1755000000 },
  averageScore: 87,
};

describe("AniListAnimeProvider", () => {
  beforeEach(() => {
    searchCache.clear();
    animeDetailCache.clear();
    episodesCache.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? "{}"));
        if (body.query.includes("Page(")) {
          return new Response(JSON.stringify({ data: { Page: { media: [SAMPLE_MEDIA] } } }), { status: 200 });
        }
        if (body.query.includes("Media(")) {
          if (body.variables.id === 999999) {
            return new Response(JSON.stringify({ data: { Media: null } }), { status: 200 });
          }
          return new Response(JSON.stringify({ data: { Media: SAMPLE_MEDIA } }), { status: 200 });
        }
        return new Response("bad request", { status: 400 });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("maps search results, stripping HTML from the description", async () => {
    const provider = new AniListAnimeProvider();
    const result = await provider.searchAnime("One Piece");
    expect(result.ok).toBe(true);
    const anime = result.data![0];
    expect(anime.id).toBe("anilist:21");
    expect(anime.title).toBe("One Piece");
    expect(anime.titleSynonyms).toEqual(["Wan Pisu"]);
    expect(anime.synopsis).toBe("Pirates searching for treasure.");
    expect(anime.status).toBe("airing");
  });

  it("fills in a reliable next-episode airing datetime (unlike Jikan)", async () => {
    const provider = new AniListAnimeProvider();
    const result = await provider.getAnime("21");
    expect(result.ok).toBe(true);
    expect(result.data?.nextEpisode?.number).toBe(1151);
    expect(result.data?.nextEpisode?.airingAt).not.toBeNull();
  });

  it("returns a friendly error when the media doesn't exist", async () => {
    const provider = new AniListAnimeProvider();
    const result = await provider.getAnime("999999");
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/não encontrado/i);
  });

  it("derives episode numbers from nextAiringEpisode without inventing titles/dates", async () => {
    const provider = new AniListAnimeProvider();
    const result = await provider.getEpisodes("21");
    expect(result.ok).toBe(true);
    expect(result.data).toHaveLength(1150); // nextAiringEpisode.episode - 1
    expect(result.data?.[0].title).toBeNull();
    expect(result.data?.[0].airedAt).toBeNull();
  });
});
