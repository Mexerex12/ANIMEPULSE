import { describe, it, expect } from "vitest";
import { categorize } from "@/services/newsCategorizer";

describe("categorize", () => {
  it("classifies episode news", () => {
    expect(categorize("One Piece Episode 1151 aired this week")).toBe("episodio");
  });

  it("classifies trailer news over generic season news", () => {
    expect(categorize("Jujutsu Kaisen Season 3 Trailer Released")).toBe("trailer");
  });

  it("classifies new season announcements", () => {
    expect(categorize("Solo Leveling Season 2 announced")).toBe("nova_temporada");
  });

  it("classifies movie news", () => {
    expect(categorize("One Piece Film: Red sequel announced")).toBe("filme");
  });

  it("classifies cancellation", () => {
    expect(categorize("Anime X has been cancelled by the studio")).toBe("cancelamento");
  });

  it("classifies delays", () => {
    expect(categorize("Season 2 has been delayed to next year")).toBe("atraso");
  });

  it("classifies cast news", () => {
    expect(categorize("New voice actor joins the cast of Anime Y")).toBe("elenco");
  });

  it("classifies manga news", () => {
    expect(categorize("Manga Chapter 105 releases with big reveal")).toBe("manga");
  });

  it("classifies merchandise", () => {
    expect(categorize("New figma figure announced for Anime Z")).toBe("merchandise");
  });

  it("classifies streaming and awards as general news, not episodes", () => {
    expect(categorize("One Piece comes to Netflix next month")).toBe("streaming");
    expect(categorize("Jujutsu Kaisen nominated at the Crunchyroll Anime Awards")).toBe("premiacao");
  });

  it("classifies portuguese industry headlines", () => {
    expect(categorize("Novo dublador entra no elenco")).toBe("elenco");
    expect(categorize("Entrevista com o diretor do estúdio")).toBe("producao");
  });

  it("falls back to outros when nothing matches", () => {
    expect(categorize("A completely unrelated headline about weather")).toBe("outros");
  });

  it("uses excerpt as additional signal", () => {
    expect(categorize("Big news today", "the official trailer just dropped")).toBe("trailer");
  });
});
