import { vi } from "vitest";

/**
 * A fake `fetch` for tests: no network. Keys are URL prefixes; the longest matching
 * prefix wins. Unknown URLs answer 404, like a register that doesn't know the id.
 */
export type Route = { status?: number; body?: unknown } | Error;

export function fakeFetch(routes: Record<string, Route>) {
  const fn = vi.fn(async (input: string | URL | Request, _init?: RequestInit) => {
    const url = String(input);
    const key = Object.keys(routes)
      .filter((k) => url.startsWith(k))
      .sort((a, b) => b.length - a.length)[0];
    const route = key ? routes[key]! : { status: 404, body: { error: "not found" } };
    if (route instanceof Error) throw route;
    return new Response(route.body === undefined ? "" : JSON.stringify(route.body), {
      status: route.status ?? 200,
      headers: { "content-type": "application/json" },
    });
  });
  return fn as unknown as typeof fetch & typeof fn;
}

/** Fixed clock for predictable `source.retrievedAt`. */
export const NOW = new Date("2026-06-01T12:00:00Z");
