import { RegistryError } from "./errors.js";
import type { Http, HttpRequest } from "./types.js";
import { USER_AGENT } from "./version.js";

export interface HttpOptions {
  /** Per-request timeout in ms. Default 10000. */
  timeoutMs?: number;
  /** How many times to retry after a network error, HTTP 429, 502, 503 or 504. Default 2. */
  retries?: number;
  /** First retry delay in ms, doubled on every retry. A `Retry-After` header wins (max 10 s). Default 500. */
  retryDelayMs?: number;
  /** Custom fetch (tests, proxies, caching). Default: global fetch. */
  fetch?: typeof fetch;
  userAgent?: string;
  /** Country code, only used in error messages. */
  country?: string;
}

const RETRY_STATUS = [429, 502, 503, 504];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function retryAfterMs(res: Response): number | undefined {
  const h = res.headers.get("retry-after");
  if (!h) return undefined;
  const s = Number(h);
  const ms = Number.isFinite(s) ? s * 1000 : Date.parse(h) - Date.now();
  return Number.isFinite(ms) ? Math.min(Math.max(ms, 0), 10_000) : undefined;
}

/**
 * Build the `http` helper adapters use: a timeout, a User-Agent, retries for
 * temporary failures, and HTTP errors turned into `RegistryError`s.
 * Returns `null` for "not found".
 */
export function createHttp(options: HttpOptions = {}): Http {
  const doFetch = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const retries = Math.max(0, options.retries ?? 2);
  const baseDelay = options.retryDelayMs ?? 500;
  const userAgent = options.userAgent ?? USER_AGENT;
  const fail = (code: ConstructorParameters<typeof RegistryError>[0], detail?: string) => new RegistryError(code, detail, options.country);

  async function once(url: string, req: HttpRequest): Promise<Response> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const json = req.body !== undefined;
    try {
      return await doFetch(url, {
        method: req.method ?? (json || req.rawBody !== undefined ? "POST" : "GET"),
        signal: ctrl.signal,
        headers: {
          accept: req.responseType === "text" ? "*/*" : "application/json",
          "user-agent": userAgent,
          ...(json ? { "content-type": "application/json" } : {}),
          ...req.headers,
        },
        body: json ? JSON.stringify(req.body) : req.rawBody,
      });
    } catch (e) {
      throw fail((e as Error)?.name === "AbortError" ? "timeout" : "unavailable");
    } finally {
      clearTimeout(timer);
    }
  }

  return async function http<T>(url: string, req: HttpRequest = {}): Promise<T | null> {
    let res: Response | undefined;
    for (let attempt = 0; ; attempt++) {
      const last = attempt >= retries;
      try {
        res = await once(url, req);
      } catch (e) {
        // Timeouts are not retried: the caller already waited `timeoutMs`.
        if (last || (e as RegistryError).code === "timeout") throw e;
        await sleep(baseDelay * 2 ** attempt);
        continue;
      }
      if (last || !RETRY_STATUS.includes(res.status)) break;
      await sleep(retryAfterMs(res) ?? baseDelay * 2 ** attempt);
    }
    if ((req.notFound ?? [404]).includes(res.status)) return null;
    if (res.status === 429) throw fail("rate-limited");
    if (res.status === 401 || res.status === 403) throw fail("needs-api-key", `(HTTP ${res.status})`);
    if (!res.ok && !(req.okStatus ?? []).includes(res.status)) throw fail("unavailable", `(HTTP ${res.status})`);
    if (req.responseType === "text") return (await res.text()) as T;
    try {
      return (await res.json()) as T;
    } catch {
      throw fail("unavailable", "(response is not JSON)");
    }
  };
}
