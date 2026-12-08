import { describe, expect, it } from "vitest";
import { parseSearchResponse } from "../src/adapters/ch.js";
import { cached, createMemoryCache } from "../src/cache.js";
import { lookup, rankResults, search } from "../src/registry.js";
import * as fx from "./fixtures.js";
import { fakeFetch, NOW } from "./helpers.js";

const CH_API = "https://www.uid-wse.admin.ch/V5.0/PublicServices.svc";

const item = (uid: string, name: string, town: string, status = "3") =>
  `<uidEntitySearchResultItem><organisation><organisation xmlns="http://www.ech.ch/xmlns/eCH-0108/5"><organisationIdentification><uid><uidOrganisationIdCategorie>CHE</uidOrganisationIdCategorie><uidOrganisationId>${uid}</uidOrganisationId></uid><organisationName>${name}</organisationName></organisationIdentification><address><town>${town}</town></address></organisation><uidregInformation><uidregStatusEnterpriseDetail>${status}</uidregStatusEnterpriseDetail></uidregInformation></organisation></uidEntitySearchResultItem>`;

const chSearch = `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><SearchResponse xmlns="http://www.uid.admin.ch/xmlns/uid-wse"><SearchResult>${[
  item("123456788", "Beispiel Bäckerei &amp; Co. AG", "Musterhausen"),
  item("123456788", "Beispiel Bäckerei &amp; Co. AG", "Zweitort"),
  item("111111113", "Alte Beispiel Bäckerei GmbH", "Musterdorf", "6"),
].join("")}</SearchResult></SearchResponse></s:Body></s:Envelope>`;

describe("CH – search by name", () => {
  it("parses results and keeps one per UID", () => {
    expect(parseSearchResponse(chSearch, 10)).toEqual([
      { country: "CH", id: "CHE-123.456.788", name: "Beispiel Bäckerei & Co. AG", status: "active", city: "Musterhausen" },
      { country: "CH", id: "CHE-111.111.113", name: "Alte Beispiel Bäckerei GmbH", status: "inactive", city: "Musterdorf" },
    ]);
    expect(parseSearchResponse(chSearch, 1)).toHaveLength(1);
  });

  it("sends a Search SOAP request with the name escaped", async () => {
    const f = fakeFetch({ [CH_API]: { body: chSearch } });
    const r = await search("CH", "Bäckerei <&>", { fetch: f, now: NOW, retryDelayMs: 0 });
    expect(r[0]?.id).toBe("CHE-123.456.788");
    const init = f.mock.calls[0]![1]!;
    const body = String(init.body);
    expect(body).toContain("<u:Search>");
    expect(body).toContain("<u5:organisationName>Bäckerei &#60;&#38;&#62;</u5:organisationName>");
    expect(new Headers(init.headers).get("soapaction")).toMatch(/IPublicServices\/Search$/);
  });
});

describe("rankResults", () => {
  const r = (name: string, status: "active" | "inactive" = "active") => ({ name, status });

  it("puts the exact name first, then names starting with the query as a word", () => {
    const ranked = rankResults(
      [r("Nokian Renkaat Oyj"), r("Oy Nokia Service Ab"), r("Nokia Solutions Oy"), r("NOKIA"), r("Something else")],
      "nokia",
    );
    expect(ranked.map((x) => x.name)).toEqual(["NOKIA", "Nokia Solutions Oy", "Oy Nokia Service Ab", "Nokian Renkaat Oyj", "Something else"]);
  });

  it("ignores accents and case, and puts active companies first in a group", () => {
    const ranked = rankResults([r("Pekárna Old", "inactive"), r("PEKARNA New")], "pekarna");
    expect(ranked.map((x) => x.name)).toEqual(["PEKARNA New", "Pekárna Old"]);
  });

  it("keeps the original order when scores tie", () => {
    const ranked = rankResults([r("B bakery"), r("A bakery")], "zzz");
    expect(ranked.map((x) => x.name)).toEqual(["B bakery", "A bakery"]);
  });
});

describe("cache", () => {
  it("returns a stored copy until it expires", async () => {
    const c = createMemoryCache({ ttlMs: 50 });
    const value = { a: 1 };
    c.set("k", value);
    value.a = 2;
    expect(c.get("k")).toEqual({ a: 1 });
    await new Promise((res) => setTimeout(res, 70));
    expect(c.get("k")).toBeUndefined();
  });

  it("drops the oldest entries above maxEntries", () => {
    const c = createMemoryCache({ maxEntries: 2 });
    c.set("a", 1);
    c.set("b", 2);
    c.set("c", 3);
    expect(c.size()).toBe(2);
    expect(c.get("a")).toBeUndefined();
    expect(c.get("c")).toBe(3);
  });

  it("does not cache errors", async () => {
    const c = createMemoryCache();
    await expect(cached(c, "k", () => Promise.reject(new Error("down")))).rejects.toThrow("down");
    expect(await cached(c, "k", async () => "ok")).toBe("ok");
    expect(await cached(c, "k", async () => "other")).toBe("ok");
  });

  it("lets a second lookup skip the network", async () => {
    const f = fakeFetch({ [CH_API]: { body: fx.uidSwitzerland } });
    const options = { fetch: f, now: NOW, retryDelayMs: 0, cache: createMemoryCache() };
    const first = await lookup("CH", "CHE-123.456.788", options);
    const second = await lookup("CH", "CHE123456788", options);
    expect(second).toEqual(first);
    expect(f).toHaveBeenCalledTimes(1);
  });
});
