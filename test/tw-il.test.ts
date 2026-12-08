import { describe, expect, it } from "vitest";
import { rocDate } from "../src/adapters/tw.js";
import { lookup, search } from "../src/registry.js";
import { isValidIlCompanyNumber, isValidTwUbn } from "../src/validators.js";
import { fakeFetch, NOW } from "./helpers.js";

const opts = (f: ReturnType<typeof fakeFetch>) => ({ fetch: f, now: NOW, retryDelayMs: 0 });

describe("TW – GCIS", () => {
  const API = "https://data.gcis.nat.gov.tw/od/data/api/";
  const row = {
    Business_Accounting_NO: "12345670",
    Company_Status_Desc: "核准設立",
    Company_Name: "範例烘焙股份有限公司",
    Company_Location: "範例市範例路1號",
    Company_Setup_Date: "1050315",
    Revoke_App_Date: "",
    Register_Organization_Desc: "範例主管機關",
  };

  it("validates unified business numbers", () => {
    expect(isValidTwUbn("12345670")).toBe(true);
    expect(isValidTwUbn("04595257")).toBe(true); // 7th digit 7: the special rule
    expect(isValidTwUbn("22099132")).toBe(false);
    expect(isValidTwUbn("1234567")).toBe(false);
  });

  it("converts ROC dates", () => {
    expect(rocDate("0760221")).toBe("1987-02-21");
    expect(rocDate("1151126")).toBe("2026-11-26");
    expect(rocDate("")).toBeUndefined();
  });

  it("looks up a company", async () => {
    const f = fakeFetch({ [API]: { body: JSON.stringify([row]) } });
    const c = await lookup("TW", "1234 5670", opts(f));
    expect(c).toMatchObject({
      country: "TW",
      id: "12345670",
      name: "範例烘焙股份有限公司",
      status: "active",
      legalForm: "股份有限公司 (company limited by shares)",
      address: { formatted: "範例市範例路1號", country: "TW" },
      registeredOn: "2016-03-15",
    });
    expect(decodeURIComponent(String(f.mock.calls[0]![0]))).toContain("$filter=Business_Accounting_NO+eq+12345670");
  });

  it("returns null for an empty answer and maps dissolved companies", async () => {
    expect(await lookup("TW", "12345670", opts(fakeFetch({ [API]: { body: "" } })))).toBeNull();
    const gone = await lookup("TW", "12345670", opts(fakeFetch({ [API]: { body: JSON.stringify([{ ...row, Company_Status_Desc: "解散", Revoke_App_Date: "1100101" }]) } })));
    expect(gone).toMatchObject({ status: "inactive", dissolvedOn: "2021-01-01" });
  });

  it("searches active companies and strips filter syntax from the query", async () => {
    const f = fakeFetch({ [API]: { body: JSON.stringify([row]) } });
    const r = await search("TW", "範例烘焙' or 1 eq 1", opts(f));
    expect(r).toEqual([{ country: "TW", id: "12345670", name: "範例烘焙股份有限公司", status: "active" }]);
    const filter = new URL(String(f.mock.calls[0]![0])).searchParams.get("$filter");
    expect(filter).toBe("Company_Name like 範例烘焙 or 1 eq 1 and Company_Status eq 01");
  });
});

describe("IL – Registrar of Companies", () => {
  const API = "https://data.gov.il/api/3/action/datastore_search";
  const row = {
    "מספר חברה": 516666666,
    "שם חברה": "מאפיית דוגמה בע~מ",
    "שם באנגלית": "EXAMPLE BAKERY LTD",
    "סוג תאגיד": "ישראלית חברה פרטית",
    "סטטוס חברה": "פעילה",
    "תאריך התאגדות": "01/02/2003",
    "שם עיר": "עיר דוגמה",
    "שם רחוב": "רחוב הדוגמה",
    "מספר בית": "1",
    "מיקוד": 1234567,
    "מדינה": "ישראל",
  };

  it("validates company numbers", () => {
    expect(isValidIlCompanyNumber("516666666")).toBe(true);
    expect(isValidIlCompanyNumber("516666667")).toBe(false);
  });

  it("looks up a company and restores the abbreviation mark", async () => {
    const f = fakeFetch({ [API]: { body: { result: { records: [row] } } } });
    const c = await lookup("IL", "51-666666-6", opts(f));
    expect(c).toMatchObject({
      country: "IL",
      id: "516666666",
      name: 'מאפיית דוגמה בע"מ',
      status: "active",
      legalForm: "ישראלית חברה פרטית",
      address: { city: "עיר דוגמה", postalCode: "1234567", street: "רחוב הדוגמה 1", country: "IL" },
      otherIds: { "Name in English": "EXAMPLE BAKERY LTD" },
      registeredOn: "2003-02-01",
    });
  });

  it.each([
    ["בפרוק מרצון", "in-liquidation"],
    ["מחוסלת מרצון", "inactive"],
    ["מחוקה", "inactive"],
    ["משהו אחר", "unknown"],
  ])("status %s → %s", async (status, expected) => {
    const c = await lookup("IL", "516666666", opts(fakeFetch({ [API]: { body: { result: { records: [{ ...row, "סטטוס חברה": status }] } } } })));
    expect(c?.status).toBe(expected);
  });

  it("returns null when not found, and search shows the English name", async () => {
    expect(await lookup("IL", "516666666", opts(fakeFetch({ [API]: { body: { result: { records: [] } } } })))).toBeNull();
    const r = await search("IL", "example bakery", opts(fakeFetch({ [API]: { body: { result: { records: [row] } } } })));
    expect(r).toEqual([{ country: "IL", id: "516666666", name: 'מאפיית דוגמה בע"מ (EXAMPLE BAKERY LTD)', status: "active", city: "עיר דוגמה" }]);
  });
});
