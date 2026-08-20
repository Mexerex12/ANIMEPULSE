// A small, dependency-free HTTP client with:
// - timeouts
// - retry with exponential backoff (only on network errors / 5xx / 429)
// - a token-bucket style rate limiter per host
// This is used by every provider so no provider hand-rolls its own retry logic.

interface RequestOptions {
  timeoutMs?: number;
  retries?: number;
  baseDelayMs?: number;
  headers?: Record<string, string>;
}

class RateLimiter {
  private queue: Array<() => void> = [];
  private tokens: number;
  private readonly maxTokens: number;
  private readonly refillIntervalMs: number;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(maxRequestsPerInterval: number, intervalMs: number) {
    this.maxTokens = maxRequestsPerInterval;
    this.tokens = maxRequestsPerInterval;
    this.refillIntervalMs = intervalMs;
  }

  private ensureTimer() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.tokens = this.maxTokens;
      while (this.tokens > 0 && this.queue.length > 0) {
        const next = this.queue.shift();
        if (next) {
          this.tokens -= 1;
          next();
        }
      }
    }, this.refillIntervalMs);
    // Don't keep the process alive because of this timer in Node/test envs.
    if (typeof this.timer === "object" && this.timer && "unref" in this.timer) {
      (this.timer as unknown as { unref: () => void }).unref();
    }
  }

  async acquire(): Promise<void> {
    this.ensureTimer();
    if (this.tokens > 0) {
      this.tokens -= 1;
      return;
    }
    return new Promise((resolve) => this.queue.push(resolve));
  }
}

// Per-host limiters so one slow API can't starve requests to another.
const limiters = new Map<string, RateLimiter>();

function getLimiterForHost(host: string): RateLimiter {
  let limiter = limiters.get(host);
  if (!limiter) {
    // Conservative default: 3 requests/second per host. Jikan's public
    // rate limit is documented as 3 req/s and 60 req/min.
    limiter = new RateLimiter(3, 1000);
    limiters.set(host, limiter);
  }
  return limiter;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class HttpError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly url?: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export async function fetchJson<T>(url: string, options: RequestOptions = {}): Promise<T> {
  const res = await fetchWithRetry(url, { ...options, accept: "application/json" });
  return (await res.json()) as T;
}

export async function fetchText(url: string, options: RequestOptions = {}): Promise<string> {
  const res = await fetchWithRetry(url, { ...options, accept: "application/xml, text/xml, application/rss+xml, application/atom+xml, text/plain" });
  return res.text();
}

async function fetchWithRetry(url: string, options: RequestOptions & { accept: string }): Promise<Response> {
  const { timeoutMs = 10_000, retries = 3, baseDelayMs = 500, headers = {} } = options;

  const host = safeHost(url);
  const limiter = getLimiterForHost(host);

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    await limiter.acquire();

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(url, {
        headers: { Accept: options.accept, ...headers },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.status === 429 || res.status >= 500) {
        // Retryable server-side errors.
        const retryAfter = Number(res.headers.get("retry-after"));
        const delay = Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter * 1000
          : baseDelayMs * 2 ** attempt;
        lastError = new HttpError(`HTTP ${res.status} from ${host}`, res.status, url);
        if (attempt < retries) {
          await sleep(delay);
          continue;
        }
        throw lastError;
      }

      if (!res.ok) {
        // Non-retryable client error (404, 400, etc). Fail fast.
        throw new HttpError(`HTTP ${res.status} from ${host}`, res.status, url);
      }

      return res;
    } catch (err) {
      clearTimeout(timeout);
      lastError = err;
      const isAbort = err instanceof Error && err.name === "AbortError";
      const isHttpNonRetryable = err instanceof HttpError && err.status && err.status < 500 && err.status !== 429;

      if (isHttpNonRetryable) throw err;

      if (attempt < retries) {
        const delay = baseDelayMs * 2 ** attempt;
        await sleep(delay);
        continue;
      }
      if (isAbort) {
        throw new HttpError(`Timeout after ${timeoutMs}ms calling ${host}`, undefined, url);
      }
      throw lastError;
    }
  }

  throw lastError instanceof Error ? lastError : new HttpError("Unknown HTTP error", undefined, url);
}

function safeHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
