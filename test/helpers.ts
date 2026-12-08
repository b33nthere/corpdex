import { vi } from "vitest";

/**
 * A fake `fetch` for tests: no network. Keys are URL prefixes; the longest matching
 * prefix wins. Unknown URLs answer 404, like a register that doesn't know the id.
 *
 * A route is a response (`body` objects are sent as JSON, strings as they are), an
 * Error to throw, or an array of those, used one per call (the last one repeats).
 */
export type Reply = { status?: number; body?: unknown; headers?: Record<string, string> } | Error;
export type Route = Reply | Reply[];

export function fakeFetch(routes: Record<string, Route>) {
  const calls = new Map<string, number>();
  const fn = vi.fn(async (input: string | URL | Request, _init?: RequestInit) => {
    const url = String(input);
    const key = Object.keys(routes)
      .filter((k) => url.startsWith(k))
      .sort((a, b) => b.length - a.length)[0];
    let route: Reply = key ? (routes[key] as Reply) : { status: 404, body: { error: "not found" } };
    if (key && Array.isArray(routes[key])) {
      const list = routes[key] as Reply[];
      const n = calls.get(key) ?? 0;
      calls.set(key, n + 1);
      route = list[Math.min(n, list.length - 1)]!;
    }
    if (route instanceof Error) throw route;
    const raw = typeof route.body === "string";
    return new Response(route.body === undefined ? "" : raw ? (route.body as string) : JSON.stringify(route.body), {
      status: route.status ?? 200,
      headers: { "content-type": raw ? "text/xml" : "application/json", ...route.headers },
    });
  });
  return fn as unknown as typeof fetch & typeof fn;
}

/** Fixed clock for predictable `source.retrievedAt`. */
export const NOW = new Date("2026-06-01T12:00:00Z");
