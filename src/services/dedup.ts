import type { NewsItem } from "@/types";

interface NewsIdInput {
  source: string;
  url: string;
  title: string;
  publishedAt: string;
}

/** Normalize a title for hashing: lowercase, strip accents/punctuation, collapse whitespace. */
export function normalizeTitle(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // strip accents
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Small, fast, deterministic string hash (djb2). No crypto dependency needed for a dedup key. */
function hash(input: string): string {
  let h = 5381;
  for (let i = 0; i < input.length; i++) {
    h = (h * 33) ^ input.charCodeAt(i);
  }
  // Force unsigned 32-bit and base36 for a compact id.
  return (h >>> 0).toString(36);
}

/**
 * Build a stable, unique news identifier from source id + URL + normalized
 * title + date, per the "não duplicar notícias" requirement. Using the URL
 * as the primary signal (most reliable), with title+date as a fallback
 * fingerprint in case the same story is republished at a different URL.
 */
export function buildNewsId(input: NewsIdInput): string {
  const day = input.publishedAt.slice(0, 10); // YYYY-MM-DD, ignore time-of-day jitter
  const normalizedTitle = normalizeTitle(input.title);
  const fingerprint = `${input.source}|${input.url}|${normalizedTitle}|${day}`;
  return `news_${hash(fingerprint)}`;
}

/** Remove duplicate news items from a list, keeping the first occurrence (by id or same story). */
export function dedupeNews(items: NewsItem[]): NewsItem[] {
  const seenIds = new Set<string>();
  const seenStories = new Set<string>();
  const result: NewsItem[] = [];
  for (const item of items) {
    if (seenIds.has(item.id)) continue;
    const storyKey = `${item.animeId ?? ""}|${normalizeTitle(item.title)}|${item.publishedAt.slice(0, 10)}`;
    if (seenStories.has(storyKey)) continue;
    seenIds.add(item.id);
    seenStories.add(storyKey);
    result.push(item);
  }
  return result;
}

/** Given items already in the DB and freshly-fetched items, return only the genuinely new ones. */
export function findNewItems(existingIds: Set<string>, fetched: NewsItem[]): NewsItem[] {
  return dedupeNews(fetched).filter((item) => !existingIds.has(item.id));
}
