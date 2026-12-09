import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { builtinAdapters } from "../src/adapters/index.js";
import { RegistryError } from "../src/errors.js";
import { countries, lookup, normalizeId, search, validateId } from "../src/registry.js";
import type { Adapter } from "../src/types.js";
import { USER_AGENT, VERSION } from "../src/version.js";
import { fakeFetch, NOW } from "./helpers.js";

const ARES = "https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/12345679";

describe("errors", () => {
  it("unsupported country", async () => {
    await expect(lookup("XX", "1")).rejects.toMatchObject({ code: "unsupported-country" });
  });

  it("invalid id is rejected before any request", async () => {
    const f = fakeFetch({});
    await expect(lookup("CZ", "12345678", { fetch: f })).rejects.toMatchObject({ code: "invalid-id" });
    await expect(lookup("CZ", "hello", { fetch: f })).rejects.toBeInstanceOf(RegistryError);
    expect(f).not.toHaveBeenCalled();
  });

  it("needs-api-key when a key is required but missing", async () => {
    const f = fakeFetch({});
    await expect(lookup("GB", "01234567", { fetch: f })).rejects.toMatchObject({ code: "needs-api-key" });
    expect(f).not.toHaveBeenCalled();
  });

  it.each([
    [429, "rate-limited"],
    [401, "needs-api-key"],
    [500, "unavailable"],
    [503, "unavailable"],
  ])("HTTP %i → %s", async (status, code) => {
    await expect(lookup("CZ", "12345679", { fetch: fakeFetch({ [ARES]: { status, body: {} } }), retryDelayMs: 0 })).rejects.toMatchObject({ code, country: "CZ" });
  });

  it("network failure → unavailable", async () => {
    await expect(lookup("CZ", "12345679", { fetch: fakeFetch({ [ARES]: new TypeError("fetch failed") }), retryDelayMs: 0 })).rejects.toMatchObject({ code: "unavailable" });
  });

  it("non-JSON answer → unavailable", async () => {
    const f = (async () => new Response("<html>maintenance</html>", { status: 200 })) as unknown as typeof fetch;
    await expect(lookup("CZ", "12345679", { fetch: f })).rejects.toMatchObject({ code: "unavailable" });
  });

  it("timeout", async () => {
    const hang = ((_: unknown, init: RequestInit) =>
      new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" }))))) as unknown as typeof fetch;
    await expect(lookup("CZ", "12345679", { fetch: hang, timeoutMs: 20 })).rejects.toMatchObject({ code: "timeout" });
  });

  it("search on a country without search support", async () => {
    await expect(search("PL", "piekarnia")).rejects.toMatchObject({ code: "unsupported-operation" });
  });
});

describe("requests", () => {
  it("send the User-Agent and ask for JSON", async () => {
    const f = fakeFetch({});
    await lookup("CZ", "12345679", { fetch: f });
    const headers = f.mock.calls[0]![1]!.headers as Record<string, string>;
    expect(headers["user-agent"]).toBe(USER_AGENT);
    expect(headers.accept).toBe("application/json");
    expect(USER_AGENT).toMatch(/^corpdex\/\d/);
  });

  it("search ignores 1-character queries and caps the limit", async () => {
    const f = fakeFetch({});
    expect(await search("NO", " a ", { fetch: f })).toEqual([]);
    expect(f).not.toHaveBeenCalled();
    await search("NO", "bakeri", { fetch: f, limit: 500 });
    expect(String(f.mock.calls[0]![0])).toContain("size=50");
  });
});

describe("custom adapters", () => {
  const xx: Adapter = {
    country: "XX",
    register: "Example Register",
    registerUrl: "https://register.example/",
    idType: "Example ID",
    idExample: "A1",
    normalize: (s) => s.trim().toUpperCase(),
    validate: (id) => /^A\d$/.test(id),
    async lookup(id, { http, now }) {
      const r = await http<{ name: string }>(`https://register.example/api/${id}`);
      return r && { country: "XX", id, idType: "Example ID", name: r.name, status: "active", source: { register: "Example", url: "https://register.example/", retrievedAt: now.toISOString() } };
    },
  };

  it("can be plugged in", async () => {
    const adapters = [...builtinAdapters, xx];
    const c = await lookup("xx", "a1", { adapters, now: NOW, fetch: fakeFetch({ "https://register.example/api/A1": { body: { name: "Example Ltd" } } }) });
    expect(c?.name).toBe("Example Ltd");
    expect(countries({ adapters }).map((c) => c.country)).toContain("XX");
    expect(validateId("XX", "a2", { adapters })).toBe(true);
  });
});

describe("built-in adapters", () => {
  it.each(builtinAdapters.map((a) => [a.country, a] as const))("%s: example id is valid and metadata is complete", (_c, a) => {
    expect(a.country).toMatch(/^[A-Z]{2}$/);
    expect(a.register && a.idType && a.idExample).toBeTruthy();
    expect(a.registerUrl).toMatch(/^https:\/\//);
    const id = a.normalize(a.idExample);
    expect(id).not.toBeNull();
    expect(a.validate(id!)).toBe(true);
  });

  it("are sorted and unique", () => {
    const codes = builtinAdapters.map((a) => a.country);
    expect(codes).toEqual([...new Set(codes)].sort());
  });

  it("README lists every country", () => {
    const readme = readFileSync("README.md", "utf8");
    for (const a of builtinAdapters) expect(readme, a.country).toContain(`| ${a.country} |`);
  });
});

it("VERSION matches package.json", () => {
  expect(VERSION).toBe(JSON.parse(readFileSync("package.json", "utf8")).version);
});

describe("Portugal offline validation", () => {
  it("normalizes country prefix and spaces and checks the digit", () => {
    expect(normalizeId(" pt ", " PT 500 000 050 ")).toBe("500000050");
    expect(validateId("pt", "500 000 050")).toBe(true);
    expect(validateId("PT", "PT500000051")).toBe(false);
    expect(normalizeId("PT", "500-000-050")).toBeNull();
    expect(validateId("PT", "000000000")).toBe(false);
  });

  it("does not advertise or attempt live lookup or search", async () => {
    expect(countries().some((c) => c.country === "PT")).toBe(false);
    const f = fakeFetch({});
    await expect(lookup("PT", "500000050", { fetch: f })).rejects.toMatchObject({ code: "unsupported-country" });
    await expect(search("PT", "Example", { fetch: f })).rejects.toMatchObject({ code: "unsupported-country" });
    expect(f).not.toHaveBeenCalled();
  });

  it("preserves an explicitly supplied adapter set", () => {
    expect(() => validateId("PT", "500000050", { adapters: [] })).toThrow(RegistryError);
  });
});
