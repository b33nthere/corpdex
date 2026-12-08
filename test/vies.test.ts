import { describe, expect, it } from "vitest";
import { checkVat, parseVatId } from "../src/vies.js";
import { vies } from "./fixtures.js";
import { fakeFetch, NOW } from "./helpers.js";

const API = "https://ec.europa.eu/taxation_customs/vies/rest-api/ms";

describe("parseVatId", () => {
  it.each([
    ["CZ12345679", { country: "CZ", number: "12345679" }],
    ["cz 1234 5679", { country: "CZ", number: "12345679" }],
    ["GR123456789", { country: "EL", number: "123456789" }],
    ["NL123456789B01", { country: "NL", number: "123456789B01" }],
  ])("%s", (input, expected) => expect(parseVatId(input)).toEqual(expected));

  it.each(["12345679", "US123456789", "CZ", "CZ1"])("rejects %s", (input) => expect(parseVatId(input)).toBeNull());
});

describe("checkVat", () => {
  it("valid number with name and address", async () => {
    const r = await checkVat("CZ12345679", { fetch: fakeFetch({ [`${API}/CZ/vat/12345679`]: { body: vies } }), now: NOW });
    expect(r).toEqual({
      valid: true,
      country: "CZ",
      number: "12345679",
      vatId: "CZ12345679",
      name: "Ukázková pekárna s.r.o.",
      address: "Pekařská 12/3a, 12345  VZOROV",
      checkedAt: NOW.toISOString(),
    });
  });

  it("invalid number, '---' placeholders dropped", async () => {
    const body = { isValid: false, userError: "INVALID", name: "---", address: "---" };
    const r = await checkVat("CZ12345679", { fetch: fakeFetch({ [API]: { body } }) });
    expect(r.valid).toBe(false);
    expect(r).not.toHaveProperty("name");
  });

  it.each([
    ["MS_UNAVAILABLE", "unavailable"],
    ["MS_MAX_CONCURRENT_REQ", "rate-limited"],
  ])("VIES %s → %s", async (userError, code) => {
    await expect(checkVat("DE123456789", { fetch: fakeFetch({ [API]: { body: { isValid: false, userError } } }) })).rejects.toMatchObject({ code });
  });

  it("malformed input is rejected without a request", async () => {
    const f = fakeFetch({});
    await expect(checkVat("hello", { fetch: f })).rejects.toMatchObject({ code: "invalid-id" });
    expect(f).not.toHaveBeenCalled();
  });
});
