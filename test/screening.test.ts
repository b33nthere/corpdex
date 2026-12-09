import { describe, expect, it } from "vitest";
import { main, parseVerifyBatch } from "../src/cli.js";
import { parseIsir } from "../src/insolvency.js";
import { checkSanctions, loadSanctionsIndex, parseCsv, parseEu, parseOfac, parseUn, SANCTIONS_SOURCES, screen } from "../src/sanctions.js";
import type { VerifyResult } from "../src/verify.js";
import { fakeFetch } from "./helpers.js";
import { euCsv, isirFound, isirNone, ofacAlt, ofacSdn, screeningRoutes, unXml } from "./screening-fixtures.js";

describe("sanctions lists", () => {
  it("parses CSV with quotes, doubled quotes and line breaks", () => {
    expect(parseCsv('a,"b,c","say ""hi""\nthere"\r\nd,e,f')).toEqual([
      ["a", "b,c", 'say "hi"\nthere'],
      ["d", "e", "f"],
    ]);
  });

  it("EU: entities only, names merged, Latin name preferred, IDs kept", () => {
    const eu = parseEu(euCsv);
    expect(eu.map((e) => e.name)).toEqual(["Fictional Trading LLC", "Imaginary Shipping; Co", "Fictive Bank"]);
    expect(eu[0]).toMatchObject({ list: "EU", reference: "EU.9001.01", aliases: ["Фиктивная торговля"], ids: [{ number: "99999994", country: "CZ" }] });
    expect(eu[2]!.aliases).toEqual(["Фиктивный банк"]);
  });

  it("UN: entities with aliases, XML entities decoded", () => {
    expect(parseUn(unXml)).toEqual([{ list: "UN", name: "IMAGINARY FRONT & PARTNERS", aliases: ["IFP GROUP"], program: "XX", reference: "XXe.001", ids: [] }]);
  });

  it("OFAC: no people, vessels or aircraft; aliases from ALT.CSV", () => {
    expect(parseOfac(ofacSdn, ofacAlt)).toEqual([{ list: "OFAC", name: "MADE-UP HOLDINGS LIMITED", aliases: ["MUH TRADING"], program: "EXAMPLE-EO, EXAMPLE2", reference: "OFAC-101", ids: [] }]);
  });

  it("matches names regardless of case, accents and legal form, but not short acronyms", async () => {
    const index = await loadSanctionsIndex({ fetch: fakeFetch(screeningRoutes()), retryDelayMs: 0 });
    expect(index.checked).toEqual(["EU", "UN", "OFAC"]);
    expect(screen(index, ["made-up holdings"]).matches.map((m) => m.entity.list)).toEqual(["OFAC"]);
    expect(screen(index, ["Imaginary Front and Partners"]).matches).toHaveLength(1);
    expect(screen(index, ["Fictional Trading"]).matches).toHaveLength(1);
    expect(screen(index, ["IFP"]).matches).toHaveLength(0);
    expect(screen(index, ["Ukázková pekárna s.r.o."]).matches).toHaveLength(0);
    expect(screen(index, ["Other"], { country: "CZ", number: "99999994" }).matches[0]).toMatchObject({ matchedBy: "id" });
    expect(screen(index, ["Other"], { country: "SK", number: "99999994" }).matches).toHaveLength(0);
  });

  it("reports lists that couldn't be downloaded instead of failing", async () => {
    const routes = { ...screeningRoutes(), [SANCTIONS_SOURCES.EU.url]: { status: 500, body: "" } };
    const r = await checkSanctions("Fictive Bank", { fetch: fakeFetch(routes), retries: 0 });
    expect(r).toMatchObject({ checked: ["UN", "OFAC"], failed: ["EU"], matches: [] });
  });
});

describe("insolvency register (ISIR)", () => {
  it("parses ongoing proceedings and skips closed ones", () => {
    expect(parseIsir(isirNone)).toEqual([]);
    expect(parseIsir(isirFound("ODSKRTNUTA"))).toEqual([]);
    expect(parseIsir(isirFound("REORGANIZ"))).toEqual([
      {
        caseNumber: "INS 1234/2026",
        court: "Krajský soud v Příkladově",
        state: "REORGANIZ",
        stateText: "reorganisation",
        stage: "decided",
        startedOn: "2026-03-01",
        url: "https://isir.justice.cz/isir/ueu/evidence_upadcu_detail.do?id=EXAMPLE",
      },
    ]);
  });

  it("throws on a service error", () => {
    expect(() => parseIsir("<stav><kodChyby>SERVER1</kodChyby><textChyby>Chyba serveru</textChyby></stav>")).toThrow("Chyba serveru");
  });
});

describe("verify-batch", () => {
  it("reads CSV, semicolons, tabs and plain lines; skips headers and comments", () => {
    expect(parseVerifyBatch('country,id,name\n# suppliers\nCZ,12345679,"Ukázková pekárna"\nsk;12345678;;SK2020123456\nNO\t123456785\nFI 1234567-1\n\n')).toEqual([
      { country: "CZ", id: "12345679", name: "Ukázková pekárna", vatId: undefined },
      { country: "SK", id: "12345678", name: undefined, vatId: "SK2020123456" },
      { country: "NO", id: "123456785", name: undefined, vatId: undefined },
      { country: "FI", id: "1234567-1" },
    ]);
  });

  const fake = (verdict: VerifyResult["verdict"], name: string): VerifyResult => ({
    verdict,
    checks: verdict === "pass" ? [] : [{ check: "status", result: verdict, detail: "The company is in liquidation." }],
    company: { country: "CZ", id: "12345679", name, status: "active", source: { register: "ARES", url: "https://example.com/r", retrievedAt: "" } } as VerifyResult["company"],
    checkedAt: "",
  });

  it("prints a CSV report and exits with the worst verdict", async () => {
    let stdout = "";
    let stderr = "";
    const code = await main(["verify-batch", "list.csv", "--csv"], { stdout: (s) => (stdout += s), stderr: (s) => (stderr += s), env: {} }, {
      readInput: async () => "CZ,12345679\nCZ,87654326",
      verify: async (input: { id: string }) => (input.id === "12345679" ? fake("pass", "Ukázková pekárna s.r.o.") : fake("warn", 'Pekárna "Sever", s.r.o.')),
    } as unknown as Parameters<typeof main>[2]);
    expect(code).toBe(3);
    expect(stdout.split("\n")[0]).toBe("country,id,verdict,name,status,problems,source");
    expect(stdout).toContain('CZ,12345679,pass,Ukázková pekárna s.r.o.,active,,https://example.com/r');
    expect(stdout).toContain('"Pekárna ""Sever"", s.r.o."');
    expect(stdout).toContain("status: The company is in liquidation.");
    expect(stderr).toBe("");
  });

  it("prints a summary and exits 2 on empty input", async () => {
    let stderr = "";
    const io = { stdout: () => {}, stderr: (s: string) => (stderr += s), env: {} };
    expect(await main(["verify-batch"], io, { readInput: async () => "\n" } as unknown as Parameters<typeof main>[2])).toBe(2);
    expect(stderr).toContain("No input");
  });
});
