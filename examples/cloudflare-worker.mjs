// A remote MCP server on Cloudflare Workers (or any runtime with fetch/Request/Response).
//
//   npm install corpdex
//   wrangler deploy examples/cloudflare-worker.mjs --name corpdex-mcp --compatibility-date 2026-01-01 --compatibility-flags nodejs_compat
//
// Then add https://<your-worker>.workers.dev/mcp as a remote MCP server / connector.
// Optional secret for UK companies: wrangler secret put COMPANIES_HOUSE_API_KEY
import { createMcpHttpHandler } from "corpdex";

let handler;

export default {
  async fetch(request, env) {
    handler ??= createMcpHttpHandler({ apiKeys: { GB: env.COMPANIES_HOUSE_API_KEY } });
    return handler(request);
  },
};
