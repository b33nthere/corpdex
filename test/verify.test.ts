import { describe, expect, it } from "vitest";
import { main } from "../src/cli.js";
import { handle } from "../src/mcp.js";
import { compareNames, nameWords, verify } from "../src/verify.js";
import * as fx from "./fixtures.js";
import { fakeFetch, NOW } from "./helpers.js";

const ARES = "https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/12345679";
const VIES = "https://ec.europa.eu/taxation_customs/vies/rest-api/ms/CZ/vat/";
const GLEIF = "https://api.gleif.org/api/v1/lei-records";

const leiCz = { data: { ...fx.gleif.data, attributes: { ...fx.gleif.data.attributes, entity: { ...fx.gleif.data.attributes.entity, registeredAs: "12345679", jurisdiction: "CZ" } } } };

const routes = (over: Record<string, unknown> = {}) =>
  fakeFetch({
    [ARES]: { body: fx.ares },
    [VIES + "12345679"]: { body: fx.vies },
    [VIES + "87654321"]: { body: { ...fx.vies, isValid: false, userError: "INVALID" } },
    [GLEIF]: { body: { data: [leiCz.data] } },
    ...(over as Record<string, { body: unknown }>),
  });
const opts = (f = routes()) => ({ fetch: f, now: NOW, retryDelayMs: 0 });

describe("name matching", () => {
  it.each([
    ["Ukázková pekárna s.r.o.", "UKAZKOVA PEKARNA, spol. s r. o.", "same"],
    ["Example a. s.", "Example a.s.", "same"],
    ["Beispiel Bäckerei GmbH", "Beispiel Baeckerei", "different"],
    ["Example Bakery Ltd", "Example Bakery Holding Limited", "similar"],
    ["Example Bakery", "Other Bakery", "different"],
    ["Example & Sons", "Example and Sons Oy", "same"],
  ] as const)("%s vs %s → %s", (a, b, expected) => {
    expect(compareNames(a, b)).toBe(expected);
  });

  it("drops legal forms and joins spaced abbreviations", () => {
    expect(nameWords("Kowalski sp. z o.o.")).toEqual(["kowalski"]);
  });
});

describe("verify", () => {
  it("passes a good company and reports every check", async () => {
    const r = await verify({ country: "CZ", id: "12345679", name: "Ukázková pekárna, s. r. o." }, opts());
    expect(r.verdict).toBe("pass");
    expect(r.checks.map((c) => `${c.check}:${c.result}`)).toEqual(["register:pass", "status:pass", "name:pass", "vat:pass", "lei:pass"]);
    expect(r.vat?.valid).toBe(true);
    expect(r.lei?.id).toBe("EXAMPLE0BAKERY000006");
    expect(r.checkedAt).toBe(NOW.toISOString());
  });

  it("fails when the company is not in the register", async () => {
    const r = await verify({ country: "CZ", id: "12345679" }, opts(fakeFetch({})));
    expect(r).toMatchObject({ verdict: "fail", company: null, checks: [{ check: "register", result: "fail" }] });
  });

  it("fails on a wrong name or an invalid VAT number", async () => {
    const r = await verify({ country: "CZ", id: "12345679", name: "Jiná firma s.r.o.", vatId: "CZ 87654321" }, opts());
    expect(r.verdict).toBe("fail");
    expect(r.checks.find((c) => c.check === "name")?.result).toBe("fail");
    expect(r.checks.find((c) => c.check === "vat")?.result).toBe("fail");
  });

  it("warns when VIES is down", async () => {
    const f = routes({ [VIES + "12345679"]: { status: 503, body: {} } });
    const r = await verify({ country: "CZ", id: "12345679" }, { ...opts(f), retries: 0 });
    expect(r.checks.find((c) => c.check === "vat")).toMatchObject({ result: "warn" });
    expect(r.verdict).toBe("warn");
  });

  it("skips the LEI check when asked and doesn't fail without an LEI", async () => {
    const without = await verify({ country: "CZ", id: "12345679" }, opts(routes({ [GLEIF]: { body: { data: [] } } })));
    expect(without.checks.find((c) => c.check === "lei")?.result).toBe("skipped");
    expect(without.verdict).toBe("pass");
    const off = await verify({ country: "CZ", id: "12345679" }, { ...opts(), lei: false });
    expect(off.checks.some((c) => c.check === "lei")).toBe(false);
  });

  it("throws for an invalid ID, like lookup", async () => {
    await expect(verify({ country: "CZ", id: "12345678" }, opts())).rejects.toMatchObject({ code: "invalid-id" });
  });
});

describe("verify in the CLI and MCP", () => {
  it("CLI prints the verdict and exits 0 on pass", async () => {
    let stdout = "";
    const code = await main(["verify", "CZ", "12345679", "--name", "Ukázková pekárna"], { stdout: (s) => (stdout += s), stderr: () => {}, env: {} }, {
      verify: (input, o) => verify(input, { ...o, ...opts() }),
    } as Parameters<typeof main>[2]);
    expect(code).toBe(0);
    expect(stdout).toContain("PASS  Ukázková pekárna s.r.o. (CZ 12345679)");
    expect(stdout).toContain("✓ vat");
  });

  it("MCP tool verify_company", async () => {
    const r = (await handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "verify_company", arguments: { country: "CZ", id: "12345679", vat_id: "CZ87654321" } } }, opts())) as {
      result: { structuredContent: { verdict: string } };
    };
    expect(r.result.structuredContent.verdict).toBe("fail");
  });

  it("MCP prompts", async () => {
    const list = (await handle({ jsonrpc: "2.0", id: 1, method: "prompts/list" })) as { result: { prompts: { name: string }[] } };
    expect(list.result.prompts.map((p) => p.name)).toEqual(["verify_supplier", "find_company", "check_invoice"]);
    const got = (await handle({ jsonrpc: "2.0", id: 2, method: "prompts/get", params: { name: "verify_supplier", arguments: { country: "CZ", id: "12345679" } } })) as {
      result: { messages: { content: { text: string } }[] };
    };
    expect(got.result.messages[0]!.content.text).toContain("verify_company tool: country CZ, ID 12345679.");
    const missing = (await handle({ jsonrpc: "2.0", id: 3, method: "prompts/get", params: { name: "find_company", arguments: { name: "x" } } })) as { error: { code: number } };
    expect(missing.error.code).toBe(-32602);
  });
});
