import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { resolveMalId } from "@/services/malIdResolver";
import { newsCache } from "@/services/cache";
import type { Anime } from "@/types";

const ANILIST_ANIME: Anime = {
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

describe("resolveMalId", () => {
  beforeEach(() => {
    newsCache.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the source id when the anime already comes from Jikan/MAL", async () => {
    const id = await resolveMalId({ ...ANILIST_ANIME, id: "jikan:21", source: "jikan" });
    expect(id).toBe("21");
  });

  it("uses AniList idMal for animes added from AniList", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ data: { Media: { idMal: 21 } } }), { status: 200 })),
    );
    const id = await resolveMalId(ANILIST_ANIME);
    expect(id).toBe("21");
  });
});
