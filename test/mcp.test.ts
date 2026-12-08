import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { handle, serve, TOOLS } from "../src/mcp.js";
import { brreg } from "./fixtures.js";
import { fakeFetch, NOW } from "./helpers.js";

const opts = { fetch: fakeFetch({ "https://data.brreg.no/enhetsregisteret/api/enheter/123456785": { body: brreg } }), now: NOW };
const call = (name: string, args: object) => handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, opts);

describe("MCP server", () => {
  it("initialize echoes the protocol version", async () => {
    const r = await handle({ jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion: "2025-03-26" } });
    expect(r).toMatchObject({ id: 0, result: { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "corpdex" } } });
  });

  it("lists tools with input schemas", async () => {
    const r = (await handle({ jsonrpc: "2.0", id: 1, method: "tools/list" })) as { result: { tools: typeof TOOLS } };
    expect(r.result.tools.map((t) => t.name)).toEqual(["verify_company", "lookup_company", "search_companies", "check_vat", "lookup_companies", "lookup_lei", "list_countries"]);
    for (const t of r.result.tools) expect(t.inputSchema.type).toBe("object");
  });

  it("lookup_company returns the company as JSON text", async () => {
    const r = (await call("lookup_company", { country: "NO", id: "123456785" })) as { result: { content: { text: string }[] } };
    expect(JSON.parse(r.result.content[0]!.text)).toMatchObject({ name: "EKSEMPEL BAKERI AS" });
  });

  it("errors are tool results with isError, not protocol errors", async () => {
    const r = (await call("lookup_company", { country: "XX", id: "1" })) as { result: { isError: boolean; content: { text: string }[] } };
    expect(r.result.isError).toBe(true);
    expect(r.result.content[0]!.text).toMatch(/^unsupported-country: .*Supported: CH, CZ, EE/);
  });

  it("notifications get no response, unknown methods get -32601", async () => {
    expect(await handle({ jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
    expect(await handle({ jsonrpc: "2.0", id: 9, method: "nope" })).toMatchObject({ error: { code: -32601 } });
  });

  it("marks every tool read-only and returns structured content", async () => {
    for (const t of TOOLS) expect(t.annotations.readOnlyHint).toBe(true);
    const r = (await call("lookup_company", { country: "NO", id: "123456785" })) as { result: { structuredContent: { name: string } } };
    expect(r.result.structuredContent.name).toBe("EKSEMPEL BAKERI AS");
  });

  it("lookup_companies reports each item", async () => {
    const r = (await call("lookup_companies", { companies: [{ country: "NO", id: "123456785" }, { country: "XX", id: "1" }] })) as {
      result: { structuredContent: { results: { company?: { name: string }; error?: { code: string } }[] } };
    };
    expect(r.result.structuredContent.results.map((x) => x.company?.name ?? x.error?.code)).toEqual(["EKSEMPEL BAKERI AS", "unsupported-country"]);
  });

  it("lookup_lei needs lei or name", async () => {
    const r = (await call("lookup_lei", {})) as { result: { isError: boolean } };
    expect(r.result.isError).toBe(true);
  });

  it("serve() speaks newline-delimited JSON over a stream", async () => {
    const input = new PassThrough();
    const lines: string[] = [];
    serve(input, (l) => lines.push(l), opts);
    input.write('{"jsonrpc":"2.0","id":1,"method":"ping"}\nnot json\n');
    input.write('{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"list_countries"}}\n');
    await new Promise((r) => setTimeout(r, 20));
    const msgs = lines.map((l) => JSON.parse(l));
    expect(msgs).toContainEqual({ jsonrpc: "2.0", id: 1, result: {} });
    expect(msgs).toContainEqual({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    expect(msgs.find((m) => m.id === 2).result.content[0].text).toContain('"country": "CZ"');
  });
});
