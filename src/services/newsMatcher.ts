import type { Anime } from "@/types";

const STOPWORDS = new Set([
  "the", "a", "an", "of", "and", "to", "no", "ni", "wa", "wo", "ga",
  "tv", "ova", "ona", "movie", "film", "season", "part", "cour", "final",
  "chapter", "special", "series",
]);

const SEASON_NOISE =
  /\b(?:tv|ova|ona|special|movie|film)?\s*(?:season\s*\d+|s\d+|\d+(?:st|nd|rd|th)\s+season|part\s*\d+|cour\s*\d+|2nd season|3rd season|final season|sequel)\b/gi;

export function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKC")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[''`]/g, "")
    .replace(/[^a-z0-9\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

function hasCjk(value: string): boolean {
  return /[\u3040-\u30ff\u3400-\u9fff]/.test(value);
}

function isUsableTerm(term: string): boolean {
  if (!term) return false;
  if (hasCjk(term)) return term.replace(/\s/g, "").length >= 2;
  if (STOPWORDS.has(term)) return false;
  const words = term.split(" ").filter((word) => word.length > 1);
  return term.length >= 4 || words.length >= 2;
}

function stripSeasonNoise(normalized: string): string {
  return normalized.replace(SEASON_NOISE, " ").replace(/\s+/g, " ").trim();
}

function abbreviation(normalized: string): string | null {
  const letters = normalized
    .split(" ")
    .filter((word) => word.length > 0 && !STOPWORDS.has(word))
    .map((word) => word[0]);
  if (letters.length < 3) return null;
  const abbr = letters.join("");
  return abbr.length >= 3 ? abbr : null;
}

function addTerm(terms: string[], value: string): void {
  if (isUsableTerm(value)) terms.push(value);
}

/**
 * Builds match/search terms from every known title variant: official names,
 * synonyms, the title without season suffixes, the part before a subtitle,
 * CJK originals, and 3+ letter abbreviations (e.g. Attack on Titan -> aot).
 */
export function buildSearchTerms(anime: Pick<Anime, "title" | "titleEnglish" | "titleJapanese" | "titleSynonyms">): string[] {
  const rawTitles = unique([
    anime.title,
    anime.titleEnglish ?? "",
    anime.titleJapanese ?? "",
    ...(anime.titleSynonyms ?? []),
  ]);

  const terms: string[] = [];
  for (const title of rawTitles) {
    const normalized = normalizeForMatch(title);
    addTerm(terms, normalized);

    const withoutSeason = stripSeasonNoise(normalized);
    if (withoutSeason !== normalized) addTerm(terms, withoutSeason);

    const subtitleSplit = title.split(/\s*[:/|—–-]\s+/);
    if (subtitleSplit.length > 1) {
      addTerm(terms, normalizeForMatch(subtitleSplit[0]));
    }

    const abbr = abbreviation(normalized);
    if (abbr) addTerm(terms, abbr);
  }

  return unique(terms);
}

export function matchesAnimeNews(text: string, terms: string[]): boolean {
  const haystack = normalizeForMatch(text);
  if (!haystack || terms.length === 0) return false;

  return terms.some((term) => {
    if (!term.includes(" ") && term.length <= 5 && /^[a-z0-9]+$/.test(term)) {
      return new RegExp(`(?:^| )${escapeRegExp(term)}(?: |$)`).test(haystack);
    }
    return haystack.includes(term);
  });
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Quoted Google/ANN-style query covering the strongest title variants. */
export function buildNewsSearchQuery(anime: Pick<Anime, "title" | "titleEnglish" | "titleJapanese" | "titleSynonyms">): string {
  const titles = unique([anime.titleEnglish ?? "", anime.title, anime.titleJapanese ?? "", ...(anime.titleSynonyms ?? [])])
    .filter((title) => title.trim().length >= 2)
    .slice(0, 4)
    .map((title) => `"${title.replace(/"/g, "").trim()}"`);

  if (titles.length === 0) return "";
  const nameClause = titles.length === 1 ? titles[0] : `(${titles.join(" OR ")})`;
  return `${nameClause} (anime OR manga OR seiyuu OR studio OR film)`;
}
