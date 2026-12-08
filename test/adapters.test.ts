import { describe, expect, it } from "vitest";
import { lookup, normalizeId, search } from "../src/registry.js";
import * as fx from "./fixtures.js";
import { fakeFetch, NOW } from "./helpers.js";

const opts = (routes: Parameters<typeof fakeFetch>[0]) => ({ fetch: fakeFetch(routes), now: NOW, apiKeys: { GB: "test-key" } });
const retrievedAt = NOW.toISOString();

describe("CZ – ARES", () => {
  const API = "https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty";

  it("maps a company", async () => {
    const c = await lookup("cz", "123 456 79", opts({ [`${API}/12345679`]: { body: fx.ares } }));
    expect(c).toEqual({
      country: "CZ",
      id: "12345679",
      idType: "IČO",
      name: "Ukázková pekárna s.r.o.",
      status: "active",
      legalForm: "Společnost s ručením omezeným",
      address: { formatted: "Pekařská 12/3a, 12345 Vzorov", street: "Pekařská 12/3a", city: "Vzorov", postalCode: "12345", country: "CZ" },
      vatId: "CZ12345679",
      registeredOn: "2015-04-01",
      source: { register: "ARES", url: "https://ares.gov.cz/ekonomicke-subjekty?ico=12345679", retrievedAt },
    });
  });

  it("dissolved company is inactive", async () => {
    const c = await lookup("CZ", "12345679", opts({ [`${API}/12345679`]: { body: { ...fx.ares, datumZaniku: "2024-12-31" } } }));
    expect(c).toMatchObject({ status: "inactive", dissolvedOn: "2024-12-31" });
  });

  it("not found → null", async () => {
    expect(await lookup("CZ", "12345679", opts({}))).toBeNull();
  });

  it("searches by name with POST", async () => {
    const f = fakeFetch({ [`${API}/vyhledat`]: { body: fx.aresSearch } });
    const r = await search("CZ", "pekárna", { fetch: f, limit: 5 });
    expect(r).toEqual([
      { country: "CZ", id: "12345679", name: "Ukázková pekárna s.r.o.", status: "active", city: "Vzorov" },
      { country: "CZ", id: "87654326", name: "Ukázková pekárna Sever s.r.o.", status: "inactive", city: "Horní Vzorov" },
    ]);
    const init = f.mock.calls[0]![1]!;
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ obchodniJmeno: "pekárna", pocet: 15, start: 0 });
  });

  it("pads short ids", () => {
    expect(normalizeId("CZ", "19")).toBe("00000019");
    expect(normalizeId("CZ", "CZ12345679")).toBe("12345679");
    expect(normalizeId("CZ", "123456789")).toBeNull();
  });
});

describe("SK – RPO", () => {
  it("takes the current name and address", async () => {
    const c = await lookup("SK", "12345679", opts({ "https://api.statistics.sk/rpo/v1/search?identifier=12345679": { body: fx.rpo } }));
    expect(c).toMatchObject({
      country: "SK",
      name: "Vzorová pekáreň s.r.o.",
      status: "active",
      legalForm: "Spoločnosť s ručením obmedzeným",
      address: { street: "Pekárska 5/7", city: "Vzorovo", postalCode: "98765", country: "SK" },
      registeredOn: "2010-01-01",
    });
  });

  it("empty result → null", async () => {
    expect(await lookup("SK", "12345679", opts({ "https://api.statistics.sk/rpo/v1/search": { body: { results: [] } } }))).toBeNull();
  });
});

describe("PL – KRS", () => {
  const API = "https://api-krs.ms.gov.pl/api/krs/OdpisAktualny/0000123456";

  it("maps a company with NIP and REGON", async () => {
    const c = await lookup("PL", "123456", opts({ [`${API}?rejestr=P`]: { body: fx.krs } }));
    expect(c).toMatchObject({
      id: "0000123456",
      idType: "KRS",
      status: "active",
      address: { formatted: "UL. PRZYKŁADOWA 1/2, 00-001 WZOROWO", postalCode: "00-001" },
      otherIds: { NIP: "1234563218", REGON: "123456785" },
      registeredOn: "2012-03-05",
      website: "www.example.pl",
    });
  });

  it("falls back to the associations register (S)", async () => {
    const f = fakeFetch({ [`${API}?rejestr=S`]: { body: fx.krs } });
    expect(await lookup("PL", "0000123456", { fetch: f })).not.toBeNull();
    expect(f.mock.calls.map((c) => String(c[0]))).toEqual([`${API}?rejestr=P&format=json`, `${API}?rejestr=S&format=json`]);
  });

  it("detects liquidation and deletion", async () => {
    const liq = structuredClone(fx.krs);
    liq.odpis.dane.dzial6 = { likwidacja: {} } as never;
    expect((await lookup("PL", "123456", opts({ [`${API}?rejestr=P`]: { body: liq } })))?.status).toBe("in-liquidation");
    const del = structuredClone(fx.krs);
    (del.odpis.naglowekA as Record<string, string>).dataWykresleniaZRejestruPrzedsiebiorcow = "01.01.2024";
    expect((await lookup("PL", "123456", opts({ [`${API}?rejestr=P`]: { body: del } })))?.status).toBe("inactive");
  });
});

describe("FR – Recherche d'entreprises", () => {
  const API = "https://recherche-entreprises.api.gouv.fr/search";

  it("maps a company", async () => {
    const c = await lookup("FR", "123 456 782", opts({ [`${API}?q=123456782`]: { body: fx.frSearch } }));
    expect(c).toMatchObject({
      id: "123456782",
      idType: "SIREN",
      name: "BOULANGERIE EXEMPLE",
      status: "active",
      legalForm: "Société à responsabilité limitée (sans autre indication)",
      address: { city: "EXEMPLEVILLE", postalCode: "75000", street: "1 RUE DE L'EXEMPLE" },
      vatId: "FR12123456782",
      registeredOn: "2018-09-01",
    });
  });

  it("accepts SIRET and VAT numbers as input", () => {
    expect(normalizeId("FR", "12345678200012")).toBe("123456782");
    expect(normalizeId("FR", "FR12 123456782")).toBe("123456782");
  });

  it("ignores search hits with another SIREN", async () => {
    const other = { results: [{ ...fx.frSearch.results[0], siren: "999999999" }] };
    expect(await lookup("FR", "123456782", opts({ [API]: { body: other } }))).toBeNull();
  });

  it("closed company is inactive", async () => {
    const closed = { results: [{ ...fx.frSearch.results[0], etat_administratif: "C", date_fermeture: "2022-02-02" }] };
    expect(await lookup("FR", "123456782", opts({ [API]: { body: closed } }))).toMatchObject({ status: "inactive", dissolvedOn: "2022-02-02" });
  });
});

describe("FI – YTJ", () => {
  const API = "https://avoindata.prh.fi/opendata-ytj-api/v3/companies";

  it("maps a company and derives the VAT id", async () => {
    const c = await lookup("FI", "12345671", opts({ [`${API}?businessId=1234567-1`]: { body: fx.ytj } }));
    expect(c).toMatchObject({
      id: "1234567-1",
      idType: "Y-tunnus",
      name: "Esimerkki Leipomo Oy",
      status: "active",
      legalForm: "Limited company",
      address: { formatted: "Esimerkkikatu 4 B, 00100 ESIMERKKI", city: "ESIMERKKI" },
      vatId: "FI12345671",
      registeredOn: "2011-02-03",
      website: "www.example.fi",
    });
  });

  it("bankruptcy → in-liquidation", async () => {
    const b = structuredClone(fx.ytj);
    b.companies[0]!.companySituations = [{ type: "KONK" }] as never;
    expect((await lookup("FI", "1234567-1", opts({ [API]: { body: b } })))?.status).toBe("in-liquidation");
  });

  it("pads 6+1 digit ids", () => expect(normalizeId("FI", "234567-1")).toBe("0234567-1"));
});

describe("NO – Brønnøysund", () => {
  const API = "https://data.brreg.no/enhetsregisteret/api";

  it("maps a company with VAT", async () => {
    const c = await lookup("NO", "123 456 785 MVA", opts({ [`${API}/enheter/123456785`]: { body: fx.brreg } }));
    expect(c).toMatchObject({
      id: "123456785",
      name: "EKSEMPEL BAKERI AS",
      status: "active",
      legalForm: "Aksjeselskap",
      address: { formatted: "Eksempelgata 1, 0001 EKSEMPELBY", country: "NO" },
      vatId: "NO123456785MVA",
      registeredOn: "2016-05-17",
    });
  });

  it("falls back to sub-units, treats 410 Gone as not found", async () => {
    const sub = await lookup("NO", "123456785", opts({ [`${API}/underenheter/123456785`]: { body: fx.brreg } }));
    expect(sub?.name).toBe("EKSEMPEL BAKERI AS");
    expect(await lookup("NO", "123456785", opts({ [`${API}/enheter/`]: { status: 410 }, [`${API}/underenheter/`]: { status: 410 } }))).toBeNull();
  });

  it("bankrupt → in-liquidation, deleted → inactive", async () => {
    const st = async (extra: object) => (await lookup("NO", "123456785", opts({ [`${API}/enheter/`]: { body: { ...fx.brreg, ...extra } } })))?.status;
    expect(await st({ konkurs: true })).toBe("in-liquidation");
    expect(await st({ slettedato: "2023-01-01" })).toBe("inactive");
  });
});

describe("EE – e-Business Register", () => {
  it("maps a company", async () => {
    const c = await lookup("EE", "12345678", opts({ "https://ariregister.rik.ee/est/api/autocomplete?q=12345678": { body: fx.ariregister } }));
    expect(c).toMatchObject({ id: "12345678", name: "Näidis Pagar OÜ", status: "active", address: { city: "Näidislinn", postalCode: "10001" } });
  });

  it.each([
    ["L", "in-liquidation"],
    ["N", "in-liquidation"],
    ["K", "inactive"],
    ["X", "unknown"],
  ])("status %s → %s", async (code, status) => {
    const body = { data: [{ ...fx.ariregister.data[0], status: code }] };
    expect((await lookup("EE", "12345678", opts({ "https://ariregister.rik.ee/": { body } })))?.status).toBe(status);
  });
});

describe("GB – Companies House", () => {
  it("sends the API key with Basic auth and maps the company", async () => {
    const f = fakeFetch({ "https://api.company-information.service.gov.uk/company/01234567": { body: fx.companiesHouse } });
    const c = await lookup("GB", "1234567", { fetch: f, now: NOW, apiKeys: { GB: "test-key" } });
    expect(c).toMatchObject({
      id: "01234567",
      name: "EXAMPLE BAKERY LIMITED",
      status: "active",
      legalForm: "Private limited company",
      address: { formatted: "1 Example Street, Exampleton, EX1 1AA", postalCode: "EX1 1AA" },
    });
    const headers = f.mock.calls[0]![1]!.headers as Record<string, string>;
    expect(headers.authorization).toBe(`Basic ${Buffer.from("test-key:").toString("base64")}`);
  });

  it.each([
    ["liquidation", "in-liquidation"],
    ["dissolved", "inactive"],
  ])("status %s → %s", async (s, status) => {
    const c = await lookup("GB", "01234567", opts({ "https://api.company-information.service.gov.uk/": { body: { ...fx.companiesHouse, company_status: s } } }));
    expect(c?.status).toBe(status);
  });

  it("normalizes Scottish numbers", () => expect(normalizeId("GB", "sc 12345")).toBe("SC012345"));
});
