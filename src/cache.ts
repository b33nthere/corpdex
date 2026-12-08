/**
 * A cache for lookup and search results. Anything with these two methods works (a Map
 * wrapper, Redis, a KV store); `createMemoryCache` is a small in-memory one.
 * Values are plain JSON. `undefined` from `get` means "not cached".
 */
export interface Cache {
  get(key: string): unknown | Promise<unknown>;
  set(key: string, value: unknown): void | Promise<void>;
}

export interface MemoryCacheOptions {
  /** How long an entry stays fresh, in ms. Default 1 hour. */
  ttlMs?: number;
  /** Most entries kept; the oldest are dropped first. Default 1000. */
  maxEntries?: number;
}

/** In-memory cache with a time limit and a size limit. */
export function createMemoryCache(options: MemoryCacheOptions = {}): Cache & { size(): number; clear(): void } {
  const ttl = options.ttlMs ?? 60 * 60_000;
  const max = Math.max(1, options.maxEntries ?? 1000);
  const store = new Map<string, { value: unknown; expires: number }>();
  return {
    get(key) {
      const hit = store.get(key);
      if (!hit) return undefined;
      if (hit.expires <= Date.now()) {
        store.delete(key);
        return undefined;
      }
      return structuredClone(hit.value);
    },
    set(key, value) {
      store.delete(key);
      store.set(key, { value: structuredClone(value), expires: Date.now() + ttl });
      while (store.size > max) store.delete(store.keys().next().value!);
    },
    size: () => store.size,
    clear: () => store.clear(),
  };
}

/** Return the cached value for `key`, or compute it, store it and return it. Errors are not cached. */
export async function cached<T>(cache: Cache | undefined, key: string, compute: () => Promise<T>): Promise<T> {
  if (!cache) return compute();
  const hit = await cache.get(key);
  if (hit !== undefined) return hit as T;
  const value = await compute();
  await cache.set(key, value);
  return value;
}
