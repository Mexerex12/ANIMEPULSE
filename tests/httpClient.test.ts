import { describe, it, expect, vi, afterEach } from "vitest";
import { fetchJson, HttpError } from "@/services/httpClient";

describe("fetchJson", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("retries on 500 and eventually succeeds", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls++;
        if (calls < 3) return new Response("err", { status: 500 });
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }),
    );
    const result = await fetchJson<{ ok: boolean }>("https://example.com/api", { baseDelayMs: 1, timeoutMs: 1000 });
    expect(result.ok).toBe(true);
    expect(calls).toBe(3);
  });

  it("does not retry on 404 and throws HttpError immediately", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls++;
        return new Response("not found", { status: 404 });
      }),
    );
    await expect(fetchJson("https://example.com/api", { baseDelayMs: 1 })).rejects.toBeInstanceOf(HttpError);
    expect(calls).toBe(1);
  });

  it("gives up after max retries on persistent 500s", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("err", { status: 500 })),
    );
    await expect(fetchJson("https://example.com/api", { retries: 2, baseDelayMs: 1 })).rejects.toBeInstanceOf(HttpError);
  });
});
