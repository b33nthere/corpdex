import { builtinAdapters } from "./adapters/index.js";
import { cached, type Cache } from "./cache.js";
import { RegistryError } from "./errors.js";
import { createHttp, type HttpOptions } from "./http.js";
import type { Adapter, AdapterContext, Company, SearchResult } from "./types.js";
import { isValidPtNipc } from "./validators.js";

export interface RegistryOptions extends Omit<HttpOptions, "country"> {
  /** API keys per country, e.g. `{ GB: "…" }`. */
  apiKeys?: Record<string, string | undefined>;
  /** Countries to use. Default: all built-in adapters. Add your own with `[...builtinAdapters, myAdapter]`. */
  adapters?: Adapter[];
  /** "Now", for tests. */
  now?: Date;
  /** Reuse earlier answers, e.g. `createMemoryCache({ ttlMs: 3_600_000 })`. Errors are never cached. */
  cache?: Cache;
}

const upper = (c: string) => c.trim().toUpperCase();

function adapterFor(country: string, options: RegistryOptions): Adapter {
  const code = upper(country);
  const a = (options.adapters ?? builtinAdapters).find((x) => x.country === code);
  if (!a) throw new RegistryError("unsupported-country", `No adapter for "${code}".`, code);
  return a;
}

function context(a: Adapter, options: RegistryOptions): AdapterContext {
  const apiKey = options.apiKeys?.[a.country];
  if (a.needsApiKey && !apiKey) throw new RegistryError("needs-api-key", `Pass apiKeys: { ${a.country}: "…" }.`, a.country);
  return {
    http: createHttp({ ...options, country: a.country }),
    apiKey,
    now: options.now ?? new Date(),
  };
}

/** Countries supported by the built-in (or given) adapters. */
export function countries(options: Pick<RegistryOptions, "adapters"> = {}) {
  return (options.adapters ?? builtinAdapters).map((a) => ({
    country: a.country,
    register: a.register,
    registerUrl: a.registerUrl,
    idType: a.idType,
    idExample: a.idExample,
    needsApiKey: Boolean(a.needsApiKey),
    search: typeof a.search === "function",
  }));
}

/** Offline-only country, deliberately not exposed as a register adapter. */
function normalizePt(input: string): string | null {
  const id = input.trim().replace(/^PT/i, "").replace(/\s/g, "");
  return /^[1-9][0-9]{8}$/.test(id) ? id : null;
}

/** Clean up an identifier for a country ("1234 5679" → "12345679"). `null` if it can't be one. */
export function normalizeId(country: string, input: string, options: Pick<RegistryOptions, "adapters"> = {}): string | null {
  if (options.adapters === undefined && upper(country) === "PT") return normalizePt(String(input));
  return adapterFor(country, options).normalize(String(input));
}

/** Format and check-digit test. No network. */
export function validateId(country: string, input: string, options: Pick<RegistryOptions, "adapters"> = {}): boolean {
  if (options.adapters === undefined && upper(country) === "PT") {
    const id = normalizePt(String(input));
    return id !== null && isValidPtNipc(id);
  }
  const a = adapterFor(country, options);
  const id = a.normalize(String(input));
  return id !== null && a.validate(id);
}

/**
 * Look up one company in the official register of `country`.
 * Returns `null` if the register has no such company.
 *
 * ```ts
 * const company = await lookup("CZ", "12345679");
 * ```
 */
export async function lookup(country: string, input: string, options: RegistryOptions = {}): Promise<Company | null> {
  const a = adapterFor(country, options);
  const id = a.normalize(String(input));
  if (id === null || !a.validate(id)) throw new RegistryError("invalid-id", `Expected ${a.idType}, e.g. ${a.idExample}.`, a.country);
  return cached(options.cache, `lookup:${a.country}:${id}`, () => a.lookup(id, context(a, options)));
}

/** Search companies by name. Not every country supports this yet (see `countries()`). */
export async function search(country: string, query: string, options: RegistryOptions & { limit?: number } = {}): Promise<SearchResult[]> {
  const a = adapterFor(country, options);
  if (!a.search) throw new RegistryError("unsupported-operation", `Search by name isn't available for ${a.country} yet.`, a.country);
  const q = String(query).trim();
  if (q.length < 2) return [];
  const limit = Math.max(1, Math.min(options.limit ?? 10, 50));
  // Registers rank results in their own ways (often old, dissolved entries first), so fetch
  // more than asked and put the best matches on top.
  const results = await cached(options.cache, `search:${a.country}:${limit}:${q.toLowerCase()}`, () =>
    a.search!(q, context(a, options), Math.min(limit * 3, 50)),
  );
  return rankResults(results, q).slice(0, limit);
}

/** Lower-case, no accents, no punctuation, single spaces. */
const fold = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/**
 * Order search results: exact name, then names starting with the query as a whole word, then
 * names containing it as a word, then names merely starting with it; active companies before others; otherwise the register's order.
 */
export function rankResults<T extends Pick<SearchResult, "name" | "status">>(results: T[], query: string): T[] {
  const q = fold(query);
  const score = (r: T) => {
    const n = fold(r.name);
    const match =
      n === q ? 0 // "nokia" = "nokia"
      : n.startsWith(q + " ") ? 1 // "nokia oyj"
      : ` ${n} `.includes(` ${q} `) ? 2 // "oy nokia ab"
      : n.startsWith(q) ? 3 // "nokian renkaat"
      : 4;
    return match * 2 + (r.status === "active" ? 0 : 1);
  };
  return results
    .map((r, i) => ({ r, i, s: score(r) }))
    .sort((a, b) => a.s - b.s || a.i - b.i)
    .map((x) => x.r);
}

export interface BatchItem {
  country: string;
  id: string;
}

export interface BatchResult extends BatchItem {
  /** The company, `null` if the register has no such id, `undefined` if the lookup failed. */
  company?: Company | null;
  /** Set when the lookup failed. */
  error?: { code: string; message: string };
}

/**
 * Look up many companies at once, a few at a time, in input order.
 * Never throws for a single item: failures are reported in `error`.
 *
 * ```ts
 * const rows = await lookupMany([{ country: "CZ", id: "00006947" }, { country: "NO", id: "974760673" }]);
 * ```
 */
export async function lookupMany(items: BatchItem[], options: RegistryOptions & { concurrency?: number } = {}): Promise<BatchResult[]> {
  const results: BatchResult[] = new Array(items.length);
  const workers = Math.max(1, Math.min(options.concurrency ?? 4, 16));
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      const { country, id } = items[i]!;
      try {
        results[i] = { country, id, company: await lookup(country, id, options) };
      } catch (e) {
        const code = e instanceof RegistryError ? e.code : "unavailable";
        results[i] = { country, id, error: { code, message: (e as Error).message } };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(workers, items.length) }, worker));
  return results;
}
