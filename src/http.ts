import { RegistryError } from "./errors.js";
import type { Http, HttpRequest } from "./types.js";
import { USER_AGENT } from "./version.js";

export interface HttpOptions {
  /** Per-request timeout in ms. Default 10000. */
  timeoutMs?: number;
  /** Custom fetch (tests, proxies). Default: global fetch. */
  fetch?: typeof fetch;
  userAgent?: string;
  /** Country code, only used in error messages. */
  country?: string;
}

/**
 * Build the `http` helper adapters use: JSON in, JSON out, with a timeout and
 * the HTTP errors turned into `RegistryError`s. Returns `null` for "not found".
 */
export function createHttp(options: HttpOptions = {}): Http {
  const doFetch = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const userAgent = options.userAgent ?? USER_AGENT;

  return async function http<T>(url: string, req: HttpRequest = {}): Promise<T | null> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res: Response;
    try {
      res = await doFetch(url, {
        method: req.method ?? "GET",
        signal: ctrl.signal,
        headers: {
          accept: "application/json",
          "user-agent": userAgent,
          ...(req.body !== undefined ? { "content-type": "application/json" } : {}),
          ...req.headers,
        },
        body: req.body !== undefined ? JSON.stringify(req.body) : undefined,
      });
    } catch (e) {
      throw new RegistryError((e as Error)?.name === "AbortError" ? "timeout" : "unavailable", undefined, options.country);
    } finally {
      clearTimeout(timer);
    }
    if ((req.notFound ?? [404]).includes(res.status)) return null;
    if (res.status === 429) throw new RegistryError("rate-limited", undefined, options.country);
    if (res.status === 401 || res.status === 403) throw new RegistryError("needs-api-key", `(HTTP ${res.status})`, options.country);
    if (!res.ok) throw new RegistryError("unavailable", `(HTTP ${res.status})`, options.country);
    try {
      return (await res.json()) as T;
    } catch {
      throw new RegistryError("unavailable", "(response is not JSON)", options.country);
    }
  };
}
