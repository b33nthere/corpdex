import { describe, expect, it } from "vitest";
import { main, parseBatch, safe } from "../src/cli.js";
import { RegistryError } from "../src/errors.js";
import type { Company } from "../src/types.js";

const company: Company = {
  country: "CZ",
  id: "12345679",
  idType: "IČO",
  name: "Ukázková pekárna s.r.o.",
  status: "active",
  legalForm: "Společnost s ručením omezeným",
  address: { formatted: "Pekařská 12/3a, 12345 Vzorov", country: "CZ" },
  vatId: "CZ12345679",
  registeredOn: "2015-04-01",
  source: { register: "ARES", url: "https://ares.gov.cz/", retrievedAt: "2026-06-01T12:00:00.000Z" },
};

const deps = {
  lookup: async (country: string, id: string) => {
    if (id === "down") throw new RegistryError("unavailable");
    return id.replace(/\s/g, "") === "12345679" ? { ...company, country: country.toUpperCase() } : null;
  },
  search: async () => [{ country: "CZ", id: "12345679", name: "Ukázková pekárna s.r.o.", status: "active" as const, city: "Vzorov" }],
  checkVat: async (v: string) => ({ valid: v.endsWith("9"), country: "CZ", number: "12345679", vatId: "CZ12345679", checkedAt: "x" }),
  lookupLei: async (lei: string) => (lei === "EXAMPLE0BAKERY000006" ? { ...company, id: lei, idType: "LEI" } : null),
  searchLei: async () => [{ country: "NO", id: "EXAMPLE0BAKERY000006", name: "Example Bakery Holding AS", status: "active" as const }],
  lookupMany: async (items: { country: string; id: string }[]) =>
    items.map((i) =>
      i.id === "12345679"
        ? { ...i, company }
        : i.id === "down"
          ? { ...i, error: { code: "unavailable", message: "down" } }
          : { ...i, company: null },
    ),
  readInput: async () => "country,id\nCZ,12345679\n# comment\nCZ 99999999\n",
} as never;

function run(argv: string[], env: Record<string, string> = {}) {
  const out = { stdout: "", stderr: "" };
  const io = { stdout: (s: string) => void (out.stdout += s), stderr: (s: string) => void (out.stderr += s), env };
  return main(argv, io, deps).then((code) => ({ code, ...out }));
}

describe("cli", () => {
  it("looks up a company", async () => {
    const r = await run(["CZ", "12345679"]);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("Ukázková pekárna s.r.o.");
    expect(r.stdout).toMatch(/IČO\s+12345679/);
    expect(r.stdout).toMatch(/VAT\s+CZ12345679/);
  });

  it("joins ids written with spaces", async () => {
    expect((await run(["cz", "123", "456", "79"])).code).toBe(0);
  });

  it("not found → exit 1", async () => {
    const r = await run(["CZ", "87654326"]);
    expect(r.code).toBe(1);
    expect(r.stdout).toContain("Not found");
  });

  it("--json", async () => {
    const r = await run(["CZ", "12345679", "--json"]);
    expect(JSON.parse(r.stdout)).toMatchObject({ id: "12345679", status: "active" });
  });

  it("search", async () => {
    const r = await run(["search", "CZ", "ukázková", "pekárna"]);
    expect(r.stdout).toContain("12345679         Ukázková pekárna s.r.o. · Vzorov");
  });

  it("vat", async () => {
    expect((await run(["vat", "CZ12345679"])).stdout).toContain("CZ12345679: valid");
    expect((await run(["vat", "CZ12345678"])).code).toBe(1);
  });

  it("validate works offline", async () => {
    expect((await run(["validate", "NO", "123456785"])).code).toBe(0);
    expect((await run(["validate", "NO", "123456789"])).code).toBe(1);
  });

  it("validates Portuguese check digits offline", async () => {
    expect((await run(["validate", "PT", "500", "000", "050"])).code).toBe(0);
    expect((await run(["validate", "PT", "500000051"])).code).toBe(1);
  });

  it("countries", async () => {
    const r = await run(["countries"]);
    expect(r.stdout).toMatch(/^CZ\s+IČO/m);
    expect(r.stdout).toContain("(needs API key)");
  });

  it("register errors → exit 2 on stderr, JSON with --json", async () => {
    const r = await run(["CZ", "down"]);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("unavailable");
    const j = await run(["CZ", "down", "-j"]);
    expect(JSON.parse(j.stdout)).toMatchObject({ error: "unavailable" });
  });

  it("usage errors", async () => {
    expect((await run([])).code).toBe(2);
    expect((await run(["lookup"])).code).toBe(2);
    expect((await run(["CZ"])).code).toBe(2);
    expect((await run(["search", "CZ"])).code).toBe(2);
    expect((await run(["CZ", "1", "--limit", "x"])).code).toBe(2);
    expect((await run(["--nope"])).code).toBe(2);
  });

  it("--help, --version", async () => {
    expect((await run(["--help"])).stdout).toContain("Usage");
    expect((await run(["-v"])).stdout).toMatch(/^\d+\.\d+\.\d+\n$/);
  });

  it("accepts the id glued to the country code", async () => {
    const r = await run(["CZ12345679"]);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("Ukázková pekárna s.r.o.");
  });

  it("lei: looks up an LEI, or searches by name", async () => {
    expect((await run(["lei", "EXAMPLE0BAKERY000006"])).stdout).toMatch(/LEI\s+EXAMPLE0BAKERY000006/);
    expect((await run(["lei", "Example", "Bakery"])).stdout).toContain("Example Bakery Holding AS");
  });

  it("batch: table, CSV and exit code 1 when something is not found", async () => {
    const table = await run(["batch", "ids.txt"]);
    expect(table.code).toBe(1);
    expect(table.stdout).toMatch(/CZ\s+12345679\s+active\s+Ukázková pekárna/);
    expect(table.stdout).toMatch(/99999999\s+not found/);
    const csv = await run(["batch", "ids.txt", "--csv"]);
    expect(csv.stdout.split("\n")[0]).toBe("country,id,found,status,name,legal_form,address,vat_id,registered_on,error");
    expect(csv.stdout).toContain('CZ,12345679,yes,active,Ukázková pekárna s.r.o.,Společnost s ručením omezeným,"Pekařská 12/3a, 12345 Vzorov",CZ12345679,2015-04-01,');
  });

  it("parseBatch understands spaces, commas, semicolons and glued ids", () => {
    expect(parseBatch("CZ 1\nno,2\nSK;3\nFI1234567-1\n\n# x\nCountry,Id")).toEqual([
      { country: "CZ", id: "1" },
      { country: "NO", id: "2" },
      { country: "SK", id: "3" },
      { country: "FI", id: "1234567-1" },
    ]);
  });

  it("strips terminal control characters from register data", () => {
    expect(safe("Evil\u001b]0;title\u0007 Ltd\u009b")).toBe("Evil]0;title Ltd");
  });
});
