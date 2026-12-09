import { describe, expect, it } from "vitest";
import { validators } from "../src/index.js";

describe("Portuguese NIPC", () => {
  // Synthetic checksum-valid fixtures, not assertions of registration.
  it.each([
    "500000050", // remainder 0
    "500000000", // remainder 1
    "500000069", // remainder 2
    "500000131", // remainder 10
    "600000001",
    "800000005",
    "900000007",
  ])("accepts %s", (id) => {
    expect(validators.isValidPtNipc(id)).toBe(true);
  });

  it.each([
    "500000051", "500000001", "500000068", "600000002",
  ])("rejects incorrect check digit %s", (id) => {
    expect(validators.isValidPtNipc(id)).toBe(false);
  });

  // These have correct arithmetic but an invalid NIPC prefix.
  it.each([
    "000000000", "100000002", "200000004", "300000006",
    "400000008", "700000003",
  ])("rejects invalid prefix %s", (id) => {
    expect(validators.isValidPtNipc(id)).toBe(false);
  });

  it.each([
    "", "50000005", "5000000500", "50000005a", "PT500000050",
    " 500000050", "500 000 050", "500000050\n",
  ])("rejects malformed input %j", (id) => {
    expect(validators.isValidPtNipc(id)).toBe(false);
  });
});
