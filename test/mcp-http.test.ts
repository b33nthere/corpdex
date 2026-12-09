import { describe, expect, it } from "vitest";
import { clientIp, createMcpHttpHandler, serveHttp } from "../src/mcp-http.js";
import { brreg } from "./fixtures.js";
import { fakeFetch, NOW } from "./helpers.js";

const registry = { fetch: fakeFetch({ "https://data.brreg.no/enhetsregisteret/api/enheter/123456785": { body: brreg } }), now: NOW };
const handler = createMcpHttpHandler(registry);
const post = (body: unknown, headers: Record<string, string> = {}) =>
  handler(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

describe("MCP over HTTP", () => {
  it("answers requests with JSON", async () => {
    const res = await post({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "lookup_company", arguments: { country: "NO", id: "123456785" } } });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json");
    const body = (await res.json()) as { id: number; result: { structuredContent: { name: string } } };
    expect(body.id).toBe(1);
    expect(body.result.structuredContent.name).toBe("EKSEMPEL BAKERI AS");
  });

  it("initialize picks a supported protocol version", async () => {
    const ok = (await (await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25" } })).json()) as { result: { protocolVersion: string } };
    expect(ok.result.protocolVersion).toBe("2025-11-25");
    const old = (await (await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01" } })).json()) as { result: { protocolVersion: string } };
    expect(old.result.protocolVersion).toBe("2025-06-18");
  });

  it("notifications get 202 with no body", async () => {
    const res = await post({ jsonrpc: "2.0", method: "notifications/initialized" });
    expect(res.status).toBe(202);
    expect(await res.text()).toBe("");
  });

  it("rejects batches, bad JSON and unknown protocol versions", async () => {
    expect((await post([{ jsonrpc: "2.0", id: 1, method: "ping" }])).status).toBe(400);
    expect((await post("not json")).status).toBe(400);
    expect((await post({ jsonrpc: "2.0", id: 1, method: "ping" }, { "mcp-protocol-version": "1999-01-01" })).status).toBe(400);
    expect((await post({ jsonrpc: "2.0", id: 1, method: "ping" }, { "mcp-protocol-version": "2025-06-18" })).status).toBe(200);
  });

  it("blocks foreign browser origins, allows localhost and configured ones", async () => {
    expect((await post({ jsonrpc: "2.0", id: 1, method: "ping" }, { origin: "https://evil.example" })).status).toBe(403);
    const local = await post({ jsonrpc: "2.0", id: 1, method: "ping" }, { origin: "http://localhost:6274" });
    expect(local.status).toBe(200);
    expect(local.headers.get("access-control-allow-origin")).toBe("http://localhost:6274");
    const open = createMcpHttpHandler({ ...registry, allowedOrigins: ["https://app.example"] });
    const res = await open(new Request("http://x/mcp", { method: "POST", headers: { origin: "https://app.example" }, body: '{"jsonrpc":"2.0","id":1,"method":"ping"}' }));
    expect(res.status).toBe(200);
  });

  it("GET on the endpoint is 405, other paths 404, / describes the server", async () => {
    expect((await handler(new Request("http://localhost/mcp"))).status).toBe(405);
    expect((await handler(new Request("http://localhost/nope"))).status).toBe(404);
    expect(await (await handler(new Request("http://localhost/"))).json()).toMatchObject({ name: "corpdex", mcp: "/mcp" });
  });

  it("refuses bodies over the limit", async () => {
    const small = createMcpHttpHandler({ ...registry, maxBodyBytes: 10 });
    const res = await small(new Request("http://x/mcp", { method: "POST", body: '{"jsonrpc":"2.0","id":1,"method":"ping"}' }));
    expect(res.status).toBe(413);
  });

  it("serveHttp runs a real Node server", async () => {
    const server = await serveHttp({ ...registry, port: 0 });
    try {
      const res = await fetch(server.url, { method: "POST", headers: { "content-type": "application/json" }, body: '{"jsonrpc":"2.0","id":7,"method":"ping"}' });
      expect(await res.json()).toEqual({ jsonrpc: "2.0", id: 7, result: {} });
    } finally {
      await server.close();
    }
  });

  it("rate-limits per client", async () => {
    const server = await serveHttp({ ...registry, port: 0, rateLimitPerMinute: 2 });
    try {
      const ping = () => fetch(server.url, { method: "POST", body: '{"jsonrpc":"2.0","id":1,"method":"ping"}' }).then((r) => r.status);
      expect([await ping(), await ping(), await ping()]).toEqual([200, 200, 429]);
    } finally {
      await server.close();
    }
  });

  it("behind a proxy, rate-limits each forwarded client separately", async () => {
    const server = await serveHttp({ ...registry, port: 0, rateLimitPerMinute: 1, trustProxy: true });
    try {
      const ping = (ip: string) =>
        fetch(server.url, { method: "POST", headers: { "x-forwarded-for": `${ip}, 10.0.0.1` }, body: '{"jsonrpc":"2.0","id":1,"method":"ping"}' }).then((r) => r.status);
      expect([await ping("192.0.2.1"), await ping("192.0.2.2"), await ping("192.0.2.1")]).toEqual([200, 200, 429]);
    } finally {
      await server.close();
    }
  });

  it("ignores X-Forwarded-For unless told to trust the proxy", () => {
    expect(clientIp("10.0.0.1", "192.0.2.1")).toBe("10.0.0.1");
    expect(clientIp("10.0.0.1", "192.0.2.1, 10.0.0.1", true)).toBe("192.0.2.1");
    expect(clientIp(undefined, undefined, true)).toBe("?");
  });
});
