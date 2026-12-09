import { parseArgs } from "node:util";
import { createMemoryCache } from "./cache.js";
import { serve } from "./mcp.js";
import { serveHttp } from "./mcp-http.js";
import { VERSION } from "./version.js";

export const MCP_HELP = `corpdex mcp ${VERSION}
MCP server for official company registers.

  corpdex mcp                       stdio (what desktop and CLI clients start)
  corpdex mcp --http [--port 3000]  Streamable HTTP on http://127.0.0.1:3000/mcp

Options for --http
  --port <n>             default 3000, or $PORT
  --host <addr>          default 127.0.0.1; 0.0.0.0 to accept outside connections
  --allow-origin <url>   allow a browser origin (repeatable, "*" for all)
  --rate-limit <n>       requests per minute per IP (default 60 when not on 127.0.0.1, 0 = off)
  --trust-proxy          behind a reverse proxy: rate-limit by the X-Forwarded-For client IP

Environment: COMPANIES_HOUSE_API_KEY enables GB.
`;

/** Start the MCP server (stdio by default, HTTP with --http). Used by `corpdex mcp` and `corpdex-mcp`. */
export async function runMcp(argv: string[]): Promise<void> {
  const { values: o } = parseArgs({
    args: argv,
    options: {
      http: { type: "boolean" },
      port: { type: "string" },
      host: { type: "string" },
      "allow-origin": { type: "string", multiple: true },
      "rate-limit": { type: "string" },
      "trust-proxy": { type: "boolean" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
    },
  });
  // Assistants often ask about the same company several times in one conversation:
  // remember answers for an hour instead of asking the register again.
  const registry = { apiKeys: { GB: process.env.COMPANIES_HOUSE_API_KEY }, cache: createMemoryCache({ ttlMs: 60 * 60_000, maxEntries: 5000 }) };

  if (o.help) return void process.stdout.write(MCP_HELP);
  if (o.version) return void process.stdout.write(VERSION + "\n");
  if (o.http) {
    const { url } = await serveHttp({
      ...registry,
      port: Number(o.port ?? process.env.PORT ?? 3000),
      host: o.host,
      allowedOrigins: o["allow-origin"],
      rateLimitPerMinute: o["rate-limit"] !== undefined ? Number(o["rate-limit"]) : undefined,
      trustProxy: o["trust-proxy"] ?? false,
    });
    process.stderr.write(`corpdex MCP server listening on ${url}\n`);
    return;
  }
  // stdout is the protocol channel: log only to stderr.
  serve(process.stdin, (line) => process.stdout.write(line), registry);
}
