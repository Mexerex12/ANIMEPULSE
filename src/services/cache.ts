// Simple in-memory TTL cache. Backed additionally by the `provider_cache`
// SQLite table (see db/client.ts) so cached data survives app restarts.
// Kept dependency-free and framework-agnostic so it's trivially unit-testable.

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class TtlCache<T = unknown> {
  private store = new Map<string, CacheEntry<T>>();

  constructor(private defaultTtlMs: number = 5 * 60 * 1000) {}

  get(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: string, value: T, ttlMs?: number): void {
    this.store.set(key, {
      value,
      expiresAt: Date.now() + (ttlMs ?? this.defaultTtlMs),
    });
  }

  has(key: string): boolean {
    return this.get(key) !== undefined;
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }

  /** Wrap an async fetcher so repeated calls within the TTL reuse the cached value. */
  async wrap<R extends T>(key: string, ttlMs: number | undefined, fetcher: () => Promise<R>): Promise<R> {
    const cached = this.get(key);
    if (cached !== undefined) return cached as R;
    const value = await fetcher();
    this.set(key, value, ttlMs);
    return value;
  }
}

// Shared caches per concern, so different providers don't collide on keys
// and each can be cleared independently from Settings > "Limpar cache".
export const searchCache = new TtlCache(2 * 60 * 1000); // 2 min
export const animeDetailCache = new TtlCache(15 * 60 * 1000); // 15 min
export const episodesCache = new TtlCache(10 * 60 * 1000); // 10 min
export const newsCache = new TtlCache(10 * 60 * 1000); // 10 min

export function clearAllCaches(): void {
  searchCache.clear();
  animeDetailCache.clear();
  episodesCache.clear();
  newsCache.clear();
}
