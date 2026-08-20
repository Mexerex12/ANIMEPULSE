import { describe, it, expect } from "vitest";
import { buildNewsSearchQuery, buildSearchTerms, matchesAnimeNews, normalizeForMatch } from "@/services/newsMatcher";
import type { Anime } from "@/types";

function anime(overrides: Partial<Anime> = {}): Anime {
  return {
    id: "anilist:16498",
    sourceId: "16498",
    source: "anilist",
    title: "Attack on Titan Season 2",
    titleJapanese: "進撃の巨人",
    titleEnglish: "Attack on Titan",
    titleSynonyms: ["Shingeki no Kyojin"],
    synopsis: null,
    coverImageUrl: null,
    bannerImageUrl: null,
    type: "TV",
    status: "finished",
    genres: [],
    studios: [],
    season: null,
    seasonYear: 2017,
    episodesTotal: null,
    episodesAired: null,
    startDate: null,
    endDate: null,
    nextEpisode: null,
    score: null,
    updatedAt: "2026-08-19T00:00:00Z",
    ...overrides,
  };
}

describe("newsMatcher", () => {
  it("keeps japanese titles instead of stripping them", () => {
    expect(normalizeForMatch("進撃の巨人")).toBe("進撃の巨人");
  });

  it("matches english, japanese, romaji, abbreviation and season-stripped titles", () => {
    const terms = buildSearchTerms(anime());
    expect(matchesAnimeNews("Attack on Titan wins best animation", terms)).toBe(true);
    expect(matchesAnimeNews("進撃の巨人 インタビュー", terms)).toBe(true);
    expect(matchesAnimeNews("Shingeki no Kyojin manga ends", terms)).toBe(true);
    expect(matchesAnimeNews("AOT licensed by a new streamer", terms)).toBe(true);
  });

  it("does not match unrelated headlines", () => {
    const terms = buildSearchTerms(anime());
    expect(matchesAnimeNews("Unrelated Series Announces Cast", terms)).toBe(false);
  });

  it("builds a search query covering title variants and general news keywords", () => {
    const query = buildNewsSearchQuery(anime());
    expect(query).toContain('"Attack on Titan"');
    expect(query).toContain('"進撃の巨人"');
    expect(query).toContain("anime OR manga");
  });
});
