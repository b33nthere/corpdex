import { handle, SUPPORTED_PROTOCOL_VERSIONS } from "./mcp.js";
import type { RegistryOptions } from "./registry.js";
import { VERSION } from "./version.js";

/**
 * MCP over Streamable HTTP, built on the web-standard `Request`/`Response`, so the same
 * handler runs in Node (see `serveHttp`), Cloudflare Workers, Deno and Bun.
 *
 * Stateless: no sessions, no server-sent events. Every POST carries one JSON-RPC message
 * and a request gets a plain `application/json` answer, which the spec allows.
 */

export interface McpHttpOptions extends RegistryOptions {
  /** Path of the MCP endpoint. Default "/mcp". */
  path?: string;
  /**
   * Browser origins allowed to call the server (DNS-rebinding protection). Requests
   * without an Origin header (servers, CLIs, desktop apps) are always allowed, and so
   * are localhost origins. Use ["*"] to allow every origin. Default: [].
   */
  allowedOrigins?: string[];
  /** Largest accepted request body in bytes. Default 1 MB. */
  maxBodyBytes?: number;
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

const rpcError = (code: number, message: string, status: number, headers: Record<string, string> = {}) =>
  json({ jsonrpc: "2.0", id: null, error: { code, message } }, status, headers);

function originAllowed(origin: string | null, allowed: string[]): boolean {
  if (!origin) return true;
  if (allowed.includes("*") || allowed.includes(origin)) return true;
  try {
    const host = new URL(origin).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
  } catch {
    return false;
  }
}

/** Build a `fetch`-style handler: `(request) => Promise<Response>`. */
export function createMcpHttpHandler(options: McpHttpOptions = {}) {
  const path = options.path ?? "/mcp";
  const allowed = options.allowedOrigins ?? [];
  const maxBody = options.maxBodyBytes ?? 1_000_000;

  return async function mcpHttp(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get("origin");
    if (!originAllowed(origin, allowed)) return rpcError(-32000, "Origin not allowed", 403);

    const cors: Record<string, string> = origin
      ? {
          "access-control-allow-origin": origin,
          "access-control-allow-methods": "POST, GET, OPTIONS",
          "access-control-allow-headers": "content-type, accept, mcp-protocol-version, mcp-session-id, authorization",
          "access-control-expose-headers": "mcp-session-id",
          vary: "Origin",
        }
      : {};

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    if (url.pathname !== path) {
      if (url.pathname === "/" && request.method === "GET") {
        return json({ name: "corpdex", version: VERSION, mcp: path }, 200, cors);
      }
      return json({ error: "Not found" }, 404, cors);
    }

    // No server-initiated messages, so no SSE stream to offer; the spec allows 405 here.
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { allow: "POST", ...cors } });

    const version = request.headers.get("mcp-protocol-version");
    if (version && !SUPPORTED_PROTOCOL_VERSIONS.includes(version)) {
      return rpcError(-32600, `Unsupported MCP-Protocol-Version: ${version}`, 400, cors);
    }

    const length = Number(request.headers.get("content-length") ?? 0);
    if (length > maxBody) return rpcError(-32600, "Request too large", 413, cors);
    const text = await request.text();
    if (text.length > maxBody) return rpcError(-32600, "Request too large", 413, cors);

    let msg: unknown;
    try {
      msg = JSON.parse(text);
    } catch {
      return rpcError(-32700, "Parse error", 400, cors);
    }
    if (Array.isArray(msg) || !msg || typeof msg !== "object") {
      return rpcError(-32600, "Send one JSON-RPC message per request", 400, cors);
    }
    const m = msg as { id?: unknown; method?: unknown };
    // Notifications and responses from the client need no answer.
    if (m.id === undefined || typeof m.method !== "string") return new Response(null, { status: 202, headers: cors });

    const res = await handle(msg as Parameters<typeof handle>[0], options);
    return json(res, 200, cors);
  };
}

export interface ServeHttpOptions extends McpHttpOptions {
  /** Default 3000. */
  port?: number;
  /** Default "127.0.0.1" (only this machine). Use "0.0.0.0" to accept outside connections. */
  host?: string;
  /** Requests per minute per client IP. Default 60 when reachable from outside, else unlimited. 0 turns it off. */
  rateLimitPerMinute?: number;
  /**
   * Behind a reverse proxy (Render, Fly, a load balancer), take the client IP for rate limiting
   * from the first address in X-Forwarded-For. Only turn this on when a proxy sets that header,
   * or clients could pick their own IP. Default false.
   */
  trustProxy?: boolean;
}

/** The client IP used for rate limiting. Exported for tests. */
export function clientIp(remoteAddress: string | undefined, forwardedFor: string | string[] | undefined, trustProxy = false): string {
  if (trustProxy) {
    const first = (Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor)?.split(",")[0]?.trim();
    if (first) return first;
  }
  return remoteAddress ?? "?";
}

/** Start an HTTP server for the MCP endpoint in Node. Resolves with the bound address. */
export async function serveHttp(options: ServeHttpOptions = {}): Promise<{ url: string; close: () => Promise<void> }> {
  const { createServer } = await import("node:http");
  const host = options.host ?? "127.0.0.1";
  const local = ["127.0.0.1", "localhost", "::1"].includes(host);
  const limit = options.rateLimitPerMinute ?? (local ? 0 : 60);
  const handler = createMcpHttpHandler(options);
  const hits = new Map<string, { start: number; count: number }>();
  // Forget an address a minute after its window started.
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [ip, h] of hits) if (now - h.start > 60_000) hits.delete(ip);
  }, 60_000);
  sweep.unref();

  const server = createServer(async (req, res) => {
    try {
      if (limit > 0) {
        const ip = clientIp(req.socket.remoteAddress, req.headers["x-forwarded-for"], options.trustProxy);
        const now = Date.now();
        const h = hits.get(ip);
        if (!h || now - h.start > 60_000) hits.set(ip, { start: now, count: 1 });
        else if (++h.count > limit) {
          res.writeHead(429, { "content-type": "application/json", "retry-after": "60" });
          res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Too many requests" } }));
          return;
        }
      }
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const c of req) {
        size += (c as Buffer).length;
        if (size > (options.maxBodyBytes ?? 1_000_000)) break;
        chunks.push(c as Buffer);
      }
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
      const request = new Request(`http://${req.headers.host ?? "localhost"}${req.url ?? "/"}`, {
        method: req.method,
        headers,
        body: req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(chunks),
      });
      const response = await handler(request);
      const out: Record<string, string> = {};
      response.headers.forEach((v, k) => (out[k] = v));
      res.writeHead(response.status, out);
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch {
      if (!res.headersSent) res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32603, message: "Internal error" } }));
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port ?? 3000, host, resolve);
  });
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : options.port;
  return {
    url: `http://${host.includes(":") ? `[${host}]` : host}:${port}${options.path ?? "/mcp"}`,
    close: () => (clearInterval(sweep), new Promise((r) => server.close(() => r()))),
  };
}
