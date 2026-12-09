import { describe, expect, it } from "vitest";
import {
  isValidChUid,
  isValidEeRegistryCode,
  isValidIco,
  isValidLei,
  isValidLtCode,
  isValidLuhn,
  isValidLvRegcode,
  isValidOrgnr,
  isValidRoCui,
  isValidPtNipc,
  isValidYTunnus,
} from "../src/validators.js";

/** Add a line to a table to test a new id. Use invented numbers that happen to pass. */

describe.each([
  ["IČO (CZ/SK)", isValidIco, ["12345679", "87654326", "00000019"], ["12345678", "1234567", "abcdefgh", "123456790"]],
  ["Luhn (FR SIREN)", isValidLuhn, ["123456782", "000000000"], ["123456789", "12345678a"]],
  ["Y-tunnus (FI)", isValidYTunnus, ["1234567-1"], ["1234567-2", "12345671", "123456-1"]],
  ["Organisasjonsnummer (NO)", isValidOrgnr, ["123456785"], ["123456789", "12345678"]],
  ["Registrikood (EE)", isValidEeRegistryCode, ["12345678"], ["12345679", "1234567"]],
  ["Reģistrācijas numurs (LV)", isValidLvRegcode, ["49999999994"], ["49999999995", "4999999999"]],
  ["Juridinio asmens kodas (LT)", isValidLtCode, ["123456786"], ["123456787", "12345678"]],
  ["UID (CH)", isValidChUid, ["123456788"], ["123456789", "12345678"]],
  ["CUI (RO)", isValidRoCui, ["12345674", "19"], ["12345675", "1", "12345678901"]],
  ["NIPC (PT)", isValidPtNipc, ["500000050", "500000000", "500000069", "500000131"], ["500000051", "500000001", "500000068", "500000130", "000000000", "50000005", "5000000500", "50000005a", "500000050\n"]],
  ["LEI", isValidLei, ["EXAMPLE0BAKERY000006"], ["EXAMPLE0BAKERY000007", "example0bakery000006", "EXAMPLE0BAKERY0006"]],
])("%s", (_name, fn, valid, invalid) => {
  it.each(valid)("accepts %s", (id) => expect(fn(id)).toBe(true));
  it.each(invalid)("rejects %s", (id) => expect(fn(id)).toBe(false));
});

describe("IČO edge cases", () => {
  it("remainder 0 gives check digit 1, remainder 1 gives 0", () => {
    // 0000001x: sum = 1*2 = 2 → check 9;  find ids with r=0 and r=1 by brute force
    const withRemainder = (r: number) => {
      for (let n = 0; n < 1e7; n++) {
        const s = String(n).padStart(7, "0");
        const sum = [...s].reduce((acc, d, i) => acc + Number(d) * (8 - i), 0);
        if (sum % 11 === r) return s;
      }
      throw new Error("none");
    };
    expect(isValidIco(withRemainder(0) + "1")).toBe(true);
    expect(isValidIco(withRemainder(1) + "0")).toBe(true);
  });
});
