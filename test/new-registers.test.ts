import { describe, expect, it } from "vitest";
import { lookupLei, normalizeLei, searchLei } from "../src/lei.js";
import { lookup, lookupMany, normalizeId, search } from "../src/registry.js";
import * as fx from "./fixtures.js";
import { fakeFetch, NOW } from "./helpers.js";

const opts = (routes: Parameters<typeof fakeFetch>[0]) => ({ fetch: fakeFetch(routes), now: NOW, retryDelayMs: 0 });

describe("RO – ANAF", () => {
  const API = "https://webservicesp.anaf.ro/api/PlatitorTvaRest/v9/tva";

  it("posts the CUI with today's date and maps the company", async () => {
    const f = fakeFetch({ [API]: { body: fx.anaf } });
    const c = await lookup("RO", "RO 12345674", { fetch: f, now: NOW });
    expect(JSON.parse(String(f.mock.calls[0]![1]!.body))).toEqual([{ cui: 12345674, data: "2026-06-01" }]);
    expect(c).toMatchObject({
      id: "12345674",
      idType: "CUI",
      name: "EXEMPLU BRUTARIE SRL",
      status: "active",
      vatId: "RO12345674",
      otherIds: { "Nr. Reg. Com.": "J01/123/2012" },
      address: { formatted: "Str. Exemplului 1, 123456 Mun. Exemplu, EXEMPLU", city: "Mun. Exemplu", postalCode: "123456" },
      registeredOn: "2012-03-01",
    });
  });

  it("empty `found` → null", async () => {
    expect(await lookup("RO", "12345674", opts({ [API]: { body: { found: [], notFound: [12345674] } } }))).toBeNull();
  });

  it.each([
    [{ stare_inactiv: { dataRadiere: "2020-01-01" } }, "inactive"],
    [{ date_generale: { ...fx.anaf.found[0]!.date_generale, stare_inregistrare: "RADIERE din data 01.01.2020" } }, "inactive"],
    [{ date_generale: { ...fx.anaf.found[0]!.date_generale, stare_inregistrare: "DIZOLVARE din data 01.01.2020" } }, "in-liquidation"],
    [{ date_generale: { ...fx.anaf.found[0]!.date_generale, stare_inregistrare: "" } }, "unknown"],
  ])("status %#", async (patch, status) => {
    const body = { found: [{ ...fx.anaf.found[0], ...patch }] };
    expect((await lookup("RO", "12345674", opts({ [API]: { body } })))?.status).toBe(status);
  });
});

describe("LV – Register of Enterprises", () => {
  const API = "https://data.gov.lv/dati/api/3/action/datastore_search";
  const SQL = API + "_sql";
  const LIQ = API + "?resource_id=59e7ec49-f1c6-4410-8ee6-e7737ac5eaee";
  const empty = { success: true, result: { records: [] } };

  it("filters by regcode and maps the company", async () => {
    const f = fakeFetch({ [API]: { body: fx.urLatvia }, [LIQ]: { body: empty }, [SQL]: { body: empty } });
    const c = await lookup("LV", "LV49999999994", { fetch: f, now: NOW });
    expect(decodeURIComponent(String(f.mock.calls[0]![0]))).toContain('filters={"regcode":49999999994}');
    expect(c).toMatchObject({
      id: "49999999994",
      name: 'SIA "Paraugs Maiznīca"',
      status: "active",
      legalForm: "Sabiedrība ar ierobežotu atbildību",
      address: { formatted: "Paraugciems, Parauga iela 1, LV-1001", postalCode: "LV-1001" },
      registeredOn: "2014-09-01",
    });
  });

  it("closed or terminated → inactive; no record → null", async () => {
    const rec = fx.urLatvia.result.records[0]!;
    const c = await lookup("LV", "49999999994", opts({ [API]: { body: { result: { records: [{ ...rec, closed: "L", terminated: "2020-02-02T00:00:00" }] } } } }));
    expect(c).toMatchObject({ status: "inactive", dissolvedOn: "2020-02-02" });
    expect(await lookup("LV", "49999999994", opts({ [API]: { body: { result: { records: [] } } } }))).toBeNull();
  });

  it("maps a current liquidation alongside the insolvency check", async () => {
    const f = fakeFetch({
      [API]: { body: fx.urLatvia },
      [LIQ]: { body: { success: true, result: { records: [{ liquidation_type: "LIQUIDATION" }] } } },
      [SQL]: { body: empty },
    });
    expect((await lookup("LV", "49999999994", { fetch: f, now: NOW }))?.status).toBe("in-liquidation");
    expect(f.mock.calls).toHaveLength(3);
    const request = new URL(String(f.mock.calls[1]![0]));
    expect(JSON.parse(request.searchParams.get("filters")!)).toEqual({
      legal_entity_registration_number: 49999999994, liquidation_type: "LIQUIDATION",
    });
  });

  it("maps only an open insolvency, using the official SQL API null predicate", async () => {
    const f = fakeFetch({
      [API]: { body: fx.urLatvia }, [LIQ]: { body: empty },
      [SQL]: { body: { success: true, result: { records: [{ proceeding_form: "INSOLVENCY" }] } } },
    });
    expect((await lookup("LV", "49999999994", { fetch: f, now: NOW }))?.status).toBe("in-liquidation");
    const sql = new URL(String(f.mock.calls[2]![0])).searchParams.get("sql");
    expect(sql).toContain("debtor_registration_number = 49999999994");
    expect(sql).toContain("proceeding_form = 'INSOLVENCY'");
    expect(sql).toContain("proceeding_ended_on IS NULL");
    expect(sql).toContain("proceeding_started_on IS NOT NULL");
  });

  it.each([
    [null],
    [{ success: false }],
    [{ success: true, result: {} }],
    [{ success: true, result: { records: [{ liquidation_type: "ACTIVITY_TERMINATED" }] } }],
  ])("falls back to the main record on an invalid liquidation response %j", async (body) => {
    const f = fakeFetch({ [API]: { body: fx.urLatvia }, [LIQ]: { body }, [SQL]: { body: empty } });
    expect((await lookup("LV", "49999999994", { fetch: f, now: NOW }))?.status).toBe("active");
  });

  it.each([new Error("network down"), { status: 503 }, { body: "not JSON" }])(
    "preserves the main company when the SQL request fails: %j",
    async (failure) => {
      const f = fakeFetch({ [API]: { body: fx.urLatvia }, [LIQ]: { body: empty }, [SQL]: failure });
      const c = await lookup("LV", "49999999994", { fetch: f, now: NOW, retries: 0 });
      expect(c).toMatchObject({
        id: "49999999994",
        name: fx.urLatvia.result.records[0]!.name,
        status: "active",
        address: { formatted: "Paraugciems, Parauga iela 1, LV-1001" },
      });
    },
  );

  it("preserves the main record when both supplemental requests fail", async () => {
    const f = fakeFetch({ [API]: { body: fx.urLatvia }, [LIQ]: new Error("network down"), [SQL]: { status: 503 } });
    expect((await lookup("LV", "49999999994", { fetch: f, now: NOW, retries: 0 }))?.status).toBe("active");
  });

  it("retains a confirmed liquidation even if SQL fails", async () => {
    const f = fakeFetch({
      [API]: { body: fx.urLatvia },
      [LIQ]: { body: { success: true, result: { records: [{ liquidation_type: "LIQUIDATION" }] } } },
      [SQL]: new Error("network down"),
    });
    expect((await lookup("LV", "49999999994", { fetch: f, now: NOW, retries: 0 }))?.status).toBe("in-liquidation");
  });

  it("retains a confirmed insolvency even if the liquidation request fails", async () => {
    const f = fakeFetch({
      [API]: { body: fx.urLatvia },
      [LIQ]: new Error("network down"),
      [SQL]: { body: { success: true, result: { records: [{ proceeding_form: "INSOLVENCY" }] } } },
    });
    expect((await lookup("LV", "49999999994", { fetch: f, now: NOW, retries: 0 }))?.status).toBe("in-liquidation");
  });

  it("starts both supplemental requests before either needs to finish", async () => {
    let release!: () => void;
    let started!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const firstStarted = new Promise<void>((resolve) => { started = resolve; });
    let sqlStarted = false;
    const f: typeof fetch = async (input) => {
      const request = String(input);
      if (request.startsWith(LIQ)) {
        started();
        await gate;
        return Response.json(empty);
      }
      if (request.startsWith(SQL)) {
        sqlStarted = true;
        return Response.json(empty);
      }
      return Response.json(fx.urLatvia);
    };
    const pending = lookup("LV", "49999999994", { fetch: f, now: NOW });
    await firstStarted;
    const concurrent = sqlStarted;
    release();
    expect((await pending)?.status).toBe("active");
    expect(concurrent).toBe(true);
  });

  it("does not swallow an error from the main register", async () => {
    const f = fakeFetch({ [API]: { status: 503 } });
    await expect(lookup("LV", "49999999994", { fetch: f, now: NOW, retries: 0 })).rejects.toMatchObject({ code: "unavailable" });
    expect(f.mock.calls).toHaveLength(1);
  });

  it("keeps inactive precedence without querying the secondary datasets", async () => {
    const rec = { ...fx.urLatvia.result.records[0]!, closed: "L" };
    const f = fakeFetch({ [API]: { body: { result: { records: [rec] } } } });
    expect((await lookup("LV", "49999999994", { fetch: f, now: NOW }))?.status).toBe("inactive");
    expect(f.mock.calls).toHaveLength(1);
  });

  it("not found during the daily reload → unavailable, not null", async () => {
    const routes = {
      [API]: { body: { result: { records: [] } } },
      "https://data.gov.lv/dati/api/3/action/resource_show": { body: { result: { last_modified: "2026-06-01T11:30:00.000000" } } },
    };
    await expect(lookup("LV", "49999999994", opts(routes))).rejects.toMatchObject({ code: "unavailable" });
  });

  it("searches by name, active companies first", async () => {
    const rec = fx.urLatvia.result.records[0]!;
    const body = { result: { records: [{ ...rec, regcode: 40000000001, closed: "L" }, rec] } };
    const r = await search("LV", "Paraugs", { ...opts({ [API]: { body } }), limit: 1 });
    expect(r).toEqual([{ country: "LV", id: "49999999994", name: 'SIA "Paraugs Maiznīca"', status: "active" }]);
  });
});

describe("LT – Register of Legal Entities", () => {
  const API = "https://get.data.gov.lt/datasets/gov/rc/jar/iregistruoti/JuridinisAsmuo";

  it("maps the company", async () => {
    const c = await lookup("LT", "123456786", opts({ [`${API}?ja_kodas=123456786`]: { body: fx.jarLithuania } }));
    expect(c).toMatchObject({ id: "123456786", name: "UAB Pavyzdinė kepykla", status: "active", legalForm: "Uždaroji akcinė bendrovė", registeredOn: "2011-05-10" });
    expect(c?.address).toBeUndefined();
  });

  it.each([
    ["Likviduojamas", null, "in-liquidation"],
    ["Bankrutavęs", null, "in-liquidation"],
    ["Išregistruotas", "2020-01-01", "inactive"],
    ["Kažkas naujo", null, "unknown"],
  ])("status %s → %s", async (name, isreg, status) => {
    const body = { _data: [{ ...fx.jarLithuania._data[0], statusas: { pavadinimas: name }, isreg_data: isreg }] };
    expect((await lookup("LT", "123456786", opts({ [API]: { body } })))?.status).toBe(status);
  });

  it("search quotes the name and strips quotes from it", async () => {
    const f = fakeFetch({ [API]: { body: fx.jarLithuania } });
    await search("LT", 'kepykla"', { fetch: f, now: NOW });
    expect(decodeURIComponent(String(f.mock.calls[0]![0]))).toContain('contains(ja_pavadinimas,"kepykla")');
  });
});

describe("CH – UID register", () => {
  const API = "https://www.uid-wse.admin.ch/V5.0/PublicServices.svc";

  it("sends a SOAP request and maps the answer", async () => {
    const f = fakeFetch({ [API]: { body: fx.uidSwitzerland } });
    const c = await lookup("CH", "CHE-123.456.788 MWST", { fetch: f, now: NOW });
    const init = f.mock.calls[0]![1]!;
    expect(init.method).toBe("POST");
    expect(String(init.body)).toContain("<e:uidOrganisationId>123456788</e:uidOrganisationId>");
    expect((init.headers as Record<string, string>).SOAPAction).toMatch(/GetByUID$/);
    expect(c).toMatchObject({
      id: "CHE-123.456.788",
      name: "Beispiel Bäckerei & Co. AG",
      status: "active",
      legalForm: "Company limited by shares (AG / SA)",
      address: { formatted: "Beispielweg 1, 9999 Musterhausen", city: "Musterhausen", postalCode: "9999", country: "CH" },
      otherIds: { "Commercial register": "CH00000000000" },
    });
  });

  it("empty result → null; SOAP fault → unavailable", async () => {
    expect(await lookup("CH", "123456788", opts({ [API]: { body: fx.uidNotFound } }))).toBeNull();
    const fault = `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><s:Fault><faultcode>s:Client</faultcode><faultstring>Data_validation_failed</faultstring></s:Fault></s:Body></s:Envelope>`;
    await expect(lookup("CH", "123456788", opts({ [API]: { status: 500, body: fault } }))).rejects.toMatchObject({ code: "unavailable" });
  });

  it("deleted → inactive", async () => {
    const body = fx.uidSwitzerland.replace("<uidregStatusEnterpriseDetail>3<", "<uidregStatusEnterpriseDetail>6<");
    expect((await lookup("CH", "123456788", opts({ [API]: { body } })))?.status).toBe("inactive");
  });

  it("normalizes the UID", () => expect(normalizeId("CH", "che 123 456 788")).toBe("123456788"));
});

describe("LEI – GLEIF", () => {
  const API = "https://api.gleif.org/api/v1/lei-records";

  it("looks up an LEI", async () => {
    const c = await lookupLei("example0bakery000006", opts({ [`${API}/EXAMPLE0BAKERY000006`]: { body: fx.gleif } }));
    expect(c).toMatchObject({
      country: "NO",
      id: "EXAMPLE0BAKERY000006",
      idType: "LEI",
      name: "Example Bakery Holding AS",
      status: "active",
      otherIds: { "National ID": "123456785", "LEI registration": "ISSUED" },
      address: { formatted: "Eksempelgata 1, 0001 Eksempelby, NO" },
    });
  });

  it("rejects a bad checksum before any request; 404 → null", async () => {
    const f = fakeFetch({});
    await expect(lookupLei("EXAMPLE0BAKERY000007", { fetch: f })).rejects.toMatchObject({ code: "invalid-id" });
    expect(f).not.toHaveBeenCalled();
    expect(await lookupLei("EXAMPLE0BAKERY000006", opts({}))).toBeNull();
  });

  it("searches by name", async () => {
    const f = fakeFetch({ [API]: { body: { data: [fx.gleif.data] } } });
    const r = await searchLei("Example Bakery", { fetch: f, limit: 3 });
    expect(r).toEqual([{ country: "NO", id: "EXAMPLE0BAKERY000006", name: "Example Bakery Holding AS", status: "active", city: "Eksempelby" }]);
    expect(decodeURIComponent(String(f.mock.calls[0]![0]))).toContain("filter[fulltext]=Example+Bakery");
  });

  it("normalizes", () => expect(normalizeLei("exam ple0 bake ry00 0006")).toBe("EXAMPLE0BAKERY000006"));
});

describe("retries", () => {
  const ARES = "https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/12345679";

  it("retries 503 and network errors, then succeeds", async () => {
    const f = fakeFetch({ [ARES]: [{ status: 503 }, new TypeError("fetch failed"), { body: fx.ares }] });
    const c = await lookup("CZ", "12345679", { fetch: f, retryDelayMs: 0 });
    expect(c?.name).toBe(fx.ares.obchodniJmeno);
    expect(f).toHaveBeenCalledTimes(3);
  });

  it("gives up after `retries` and honours retries: 0", async () => {
    const f = fakeFetch({ [ARES]: { status: 429, headers: { "retry-after": "0" } } });
    await expect(lookup("CZ", "12345679", { fetch: f, retries: 1 })).rejects.toMatchObject({ code: "rate-limited" });
    expect(f).toHaveBeenCalledTimes(2);
    const g = fakeFetch({ [ARES]: { status: 503 } });
    await expect(lookup("CZ", "12345679", { fetch: g, retries: 0 })).rejects.toMatchObject({ code: "unavailable" });
    expect(g).toHaveBeenCalledTimes(1);
  });

  it("does not retry 404 or 500", async () => {
    const f = fakeFetch({ [ARES]: { status: 500 } });
    await expect(lookup("CZ", "12345679", { fetch: f, retryDelayMs: 0 })).rejects.toMatchObject({ code: "unavailable" });
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe("lookupMany", () => {
  it("keeps input order and reports errors per item", async () => {
    const rows = await lookupMany(
      [
        { country: "NO", id: "123456785" },
        { country: "CZ", id: "12345678" },
        { country: "XX", id: "1" },
        { country: "NO", id: "987654325" },
      ],
      opts({ "https://data.brreg.no/enhetsregisteret/api/enheter/123456785": { body: fx.brreg } }),
    );
    expect(rows.map((r) => r.company?.name ?? r.error?.code ?? r.company)).toEqual(["EKSEMPEL BAKERI AS", "invalid-id", "unsupported-country", null]);
  });
});
