import { describe, expect, it } from "vitest";
import { compareNames } from "../src/names.js";
import { lookup, normalizeId, search } from "../src/registry.js";
import { isValidIeCompanyNumber } from "../src/validators.js";
import * as fx from "./fixtures.js";
import { fakeFetch, NOW } from "./helpers.js";

const API = "https://opendata.cro.ie/api/3/action/datastore_search";
const row = fx.croIreland.result.records[0]!;
const opts = (body: unknown) => ({ fetch: fakeFetch({ [API]: { body } }), now: NOW, retryDelayMs: 0, retries: 0 });
const withRow = (patch: object) => opts({ result: { records: [{ ...row, ...patch }] } });

describe("IE – Companies Registration Office", () => {
  it.each([["999999", "999999"], [" IE 999 999 ", "999999"], ["012345", "12345"], ["84", "84"]])("normalizes %s", (input, id) => {
    expect(normalizeId("IE", input)).toBe(id);
  });

  it.each(["IE1234567T", "1234567", "0", "abc", ""])("rejects %s", async (input) => {
    await expect(lookup("IE", input, opts({}))).rejects.toMatchObject({ code: "invalid-id" });
  });

  it("validates the format", () => {
    expect(["1", "999999"].every(isValidIeCompanyNumber)).toBe(true);
    expect(["", "0", "012345", "1234567", "12A"].some(isValidIeCompanyNumber)).toBe(false);
  });

  it("maps a company", async () => {
    const o = opts(fx.croIreland);
    const c = await lookup("IE", "999999", o);
    const asked = new URL(String(o.fetch.mock.calls[0]![0]));
    expect(JSON.parse(asked.searchParams.get("filters")!)).toEqual({ company_num: 999999 });
    expect(c).toEqual({
      country: "IE",
      id: "999999",
      idType: "Company number",
      name: "EXAMPLE BAKERY LIMITED",
      status: "active",
      legalForm: "LTD - Private Company Limited by Shares",
      address: { formatted: "1 EXAMPLE STREET, EXAMPLETOWN, CO. EXAMPLE, X99 X9X9", postalCode: "X99 X9X9", country: "IE" },
      registeredOn: "2015-03-02",
      source: { register: "Companies Registration Office (CRO)", url: "https://opendata.cro.ie/dataset/companies", retrievedAt: NOW.toISOString() },
    });
  });

  it.each([
    ["Normal ", "active"],
    ["Liquidation", "in-liquidation"],
    ["Liquidation (UK)", "in-liquidation"],
    ["Examinership", "in-liquidation"],
    ["Administration", "in-liquidation"],
    ["Administration (UK)", "in-liquidation"],
    ["Dissolved", "inactive"],
    ["Dissolved-20 years", "inactive"],
    ["Dissolved PostMerger", "inactive"],
    ["Struck Off", "inactive"],
    ["Ceased IRL", "inactive"],
    ["Deleted CB Merger", "inactive"],
    ["De-Registered ICAV", "inactive"],
    ["Strike Off Listed", "unknown"],
    ["Liquidation stayed", "unknown"],
    ["Conv. to IndProvSoc", "unknown"],
    ["Something new", "unknown"],
    [null, "unknown"],
  ])("status %s → %s", async (company_status, status) => {
    expect((await lookup("IE", "999999", withRow({ company_status })))?.status).toBe(status);
  });

  it("a dissolution date wins over the status text", async () => {
    const c = await lookup("IE", "999999", withRow({ comp_dissolved_date: "2020-02-02T00:00:00" }));
    expect(c).toMatchObject({ status: "inactive", dissolvedOn: "2020-02-02" });
  });

  it("leaves out placeholders", async () => {
    const c = await lookup("IE", "999999", withRow({ company_reg_date: "1901-01-01T00:00:00", company_type: "Unknown", company_address_1: "NO ADDRESS GIVEN", company_address_2: null }));
    expect(c).not.toHaveProperty("registeredOn");
    expect(c).not.toHaveProperty("legalForm");
    expect(c).not.toHaveProperty("address");
  });

  it("not found → null, but unavailable while the snapshot is incomplete", async () => {
    expect(await lookup("IE", "999998", opts({ result: { records: [], total: 832_000 } }))).toBeNull();
    await expect(lookup("IE", "999998", opts({ result: { records: [], total: 1200 } }))).rejects.toMatchObject({ code: "unavailable" });
    await expect(lookup("IE", "999998", opts({}))).rejects.toMatchObject({ code: "unavailable" });
  });

  it("searches by name, active first, with the legal form written in full", async () => {
    const o = opts({ result: { records: [{ ...row, company_num: 999998, company_status: "Dissolved" }, row] } });
    const r = await search("IE", "Example Bakery Ltd.", { ...o, limit: 5 });
    expect(JSON.parse(new URL(String(o.fetch.mock.calls[0]![0])).searchParams.get("q")!)).toEqual({ company_name: "Example Bakery limited" });
    expect(r).toEqual([
      { country: "IE", id: "999999", name: "EXAMPLE BAKERY LIMITED", status: "active" },
      { country: "IE", id: "999998", name: "EXAMPLE BAKERY LIMITED", status: "inactive" },
    ]);
  });

  it("compares Irish legal forms, short or in full", () => {
    expect(compareNames("Example Bakery DAC", "EXAMPLE BAKERY DESIGNATED ACTIVITY COMPANY")).toBe("same");
    expect(compareNames("Example Bakery plc", "EXAMPLE BAKERY PUBLIC LIMITED COMPANY")).toBe("same");
    expect(compareNames("Example Bakery", "EXAMPLE BAKERY COMPANY LIMITED BY GUARANTEE")).toBe("same");
    expect(compareNames("Example Bakery UC", "EXAMPLE BAKERY UNLIMITED COMPANY")).toBe("same");
    expect(compareNames("Public Example", "Private Example")).not.toBe("same");
  });
});
