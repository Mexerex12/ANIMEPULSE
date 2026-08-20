import { describe, it, expect } from "vitest";
import { detectNewEpisode, detectStatusChange } from "@/services/changeDetector";
import type { TrackedAnime } from "@/types";

function makeTracked(overrides: Partial<TrackedAnime> = {}): TrackedAnime {
  return {
    animeId: "jikan:21",
    addedAt: "2026-01-01T00:00:00Z",
    monitoringEnabled: true,
    favorite: false,
    lastCheckedAt: "2026-08-14T00:00:00Z",
    lastKnownEpisode: 1150,
    ...overrides,
  };
}

describe("detectNewEpisode", () => {
  it("detects a new episode when the count increased", () => {
    const event = detectNewEpisode(makeTracked({ lastKnownEpisode: 1150 }), 1151);
    expect(event).not.toBeNull();
    expect(event?.kind).toBe("new_episode");
    expect(event?.payload).toEqual({ previousEpisode: 1150, newEpisode: 1151 });
  });

  it("does not fire when count is unchanged", () => {
    expect(detectNewEpisode(makeTracked({ lastKnownEpisode: 1150 }), 1150)).toBeNull();
  });

  it("does not fire when count decreased (bad data from source)", () => {
    expect(detectNewEpisode(makeTracked({ lastKnownEpisode: 1150 }), 1149)).toBeNull();
  });

  it("does not fire on first-ever check (no baseline yet)", () => {
    expect(detectNewEpisode(makeTracked({ lastKnownEpisode: null }), 12)).toBeNull();
  });

  it("does not fire when fresh count is unavailable", () => {
    expect(detectNewEpisode(makeTracked({ lastKnownEpisode: 10 }), null)).toBeNull();
  });
});

describe("detectStatusChange", () => {
  it("detects a transition from not_yet_aired to airing", () => {
    const result = detectStatusChange("not_yet_aired", "airing");
    expect(result).toEqual({ previousStatus: "not_yet_aired", newStatus: "airing" });
  });

  it("returns null when unchanged", () => {
    expect(detectStatusChange("airing", "airing")).toBeNull();
  });

  it("returns null when there was no previous status recorded", () => {
    expect(detectStatusChange(null, "airing")).toBeNull();
  });

  it("returns null when fresh status is unknown (avoid false alarms on bad data)", () => {
    expect(detectStatusChange("airing", "unknown")).toBeNull();
  });
});
