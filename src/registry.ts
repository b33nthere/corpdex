import { builtinAdapters } from "./adapters/index.js";
import { RegistryError } from "./errors.js";
import { createHttp, type HttpOptions } from "./http.js";
import type { Adapter, AdapterContext, Company, SearchResult } from "./types.js";

export interface RegistryOptions extends Omit<HttpOptions, "country"> {
  /** API keys per country, e.g. `{ GB: "…" }`. */
  apiKeys?: Record<string, string | undefined>;
  /** Countries to use. Default: all built-in adapters. Add your own with `[...builtinAdapters, myAdapter]`. */
  adapters?: Adapter[];
  /** "Now", for tests. */
  now?: Date;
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

/** Clean up an identifier for a country ("1234 5679" → "12345679"). `null` if it can't be one. */
export function normalizeId(country: string, input: string, options: Pick<RegistryOptions, "adapters"> = {}): string | null {
  return adapterFor(country, options).normalize(String(input));
}

/** Format and check-digit test. No network. */
export function validateId(country: string, input: string, options: Pick<RegistryOptions, "adapters"> = {}): boolean {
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
  return a.lookup(id, context(a, options));
}

/** Search companies by name. Not every country supports this yet (see `countries()`). */
export async function search(country: string, query: string, options: RegistryOptions & { limit?: number } = {}): Promise<SearchResult[]> {
  const a = adapterFor(country, options);
  if (!a.search) throw new RegistryError("unsupported-operation", `Search by name isn't available for ${a.country} yet.`, a.country);
  const q = String(query).trim();
  if (q.length < 2) return [];
  const limit = Math.max(1, Math.min(options.limit ?? 10, 50));
  return (await a.search(q, context(a, options), limit)).slice(0, limit);
}
