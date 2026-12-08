import { parseArgs } from "node:util";
import { RegistryError } from "./errors.js";
import { countries, lookup, search, validateId } from "./registry.js";
import type { RegistryOptions } from "./registry.js";
import type { Company, SearchResult, VatCheck } from "./types.js";
import { VERSION } from "./version.js";
import { checkVat } from "./vies.js";

const HELP = `company-registry ${VERSION}
Look up companies in official government registers.

Usage
  company-registry <country> <id>             Look up one company
  company-registry search <country> <name>    Search by name
  company-registry vat <vat-id>               Check an EU VAT number (VIES)
  company-registry validate <country> <id>    Check the id's format and check digit (offline)
  company-registry countries                  List supported countries

Options
  -j, --json            Print JSON
      --limit <n>       Max search results (default 10)
      --timeout <ms>    Request timeout (default 10000)
  -v, --version
  -h, --help

API keys (only some registers need one)
  GB: set COMPANIES_HOUSE_API_KEY

Examples
  company-registry CZ 12345679
  company-registry search NO "bakeri"
  company-registry vat CZ12345679
`;

export interface CliIO {
  stdout: (s: string) => void;
  stderr: (s: string) => void;
  env: Record<string, string | undefined>;
}

type Deps = {
  lookup: typeof lookup;
  search: typeof search;
  checkVat: typeof checkVat;
};

/** Remove terminal control characters from register data before printing it. */
export const safe = (s: unknown) => String(s ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, "");

const STATUS: Record<Company["status"], string> = {
  active: "active",
  "in-liquidation": "in liquidation",
  inactive: "inactive (dissolved)",
  unknown: "status unknown",
};

export function formatCompany(c: Company): string {
  const rows: [string, string | undefined][] = [
    ["Status", STATUS[c.status]],
    [c.idType, c.id],
    ["Legal form", c.legalForm],
    ["Address", c.address?.formatted],
    ["VAT", c.vatId],
    ...Object.entries(c.otherIds ?? {}),
    ["Registered", c.registeredOn],
    ["Dissolved", c.dissolvedOn],
    ["Website", c.website],
    ["Source", `${c.source.register} · ${c.source.url}`],
  ];
  const width = Math.max(...rows.filter(([, v]) => v).map(([k]) => k.length));
  return [
    safe(c.name),
    ...rows.filter(([, v]) => v).map(([k, v]) => `  ${safe(k).padEnd(width)}  ${safe(v)}`),
  ].join("\n") + "\n";
}

export function formatSearch(results: SearchResult[]): string {
  if (!results.length) return "No companies found.\n";
  return results.map((r) => `${safe(r.id).padEnd(12)} ${safe(r.name)}${r.city ? ` · ${safe(r.city)}` : ""}${r.status !== "active" ? ` (${STATUS[r.status]})` : ""}`).join("\n") + "\n";
}

export function formatVat(v: VatCheck): string {
  return [
    `${safe(v.vatId)}: ${v.valid ? "valid" : "NOT valid"}`,
    v.name ? `  ${safe(v.name)}` : "",
    v.address ? `  ${safe(v.address)}` : "",
  ]
    .filter(Boolean)
    .join("\n") + "\n";
}

/** Runs the CLI and returns the exit code: 0 found/valid, 1 not found/invalid, 2 error. Exported for tests. */
export async function main(argv: string[], io: CliIO, deps: Deps = { lookup, search, checkVat }): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        json: { type: "boolean", short: "j" },
        limit: { type: "string" },
        timeout: { type: "string" },
        version: { type: "boolean", short: "v" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch (e) {
    io.stderr(`${(e as Error).message}\n\n${HELP}`);
    return 2;
  }
  const { values: o, positionals: args } = parsed;
  if (o.help) return io.stdout(HELP), 0;
  if (o.version) return io.stdout(VERSION + "\n"), 0;

  const timeoutMs = o.timeout ? Number(o.timeout) : undefined;
  const limit = o.limit ? Number(o.limit) : undefined;
  if ((timeoutMs !== undefined && !(timeoutMs > 0)) || (limit !== undefined && !(limit > 0))) return io.stderr("--timeout and --limit need a positive number\n"), 2;
  const opts: RegistryOptions = { timeoutMs, apiKeys: { GB: io.env.COMPANIES_HOUSE_API_KEY } };
  const out = (data: unknown, text: string) => io.stdout(o.json ? JSON.stringify(data, null, 2) + "\n" : text);

  const [cmd, ...rest] = args;
  try {
    switch (cmd?.toLowerCase()) {
      case undefined:
        io.stderr(HELP);
        return 2;
      case "countries": {
        const list = countries();
        out(list, list.map((c) => `${c.country}  ${c.idType.padEnd(20)} ${c.register}${c.needsApiKey ? "  (needs API key)" : ""}`).join("\n") + "\n");
        return 0;
      }
      case "validate": {
        if (rest.length < 2) return io.stderr("Usage: company-registry validate <country> <id>\n"), 2;
        const ok = validateId(rest[0]!, rest.slice(1).join(" "));
        out({ valid: ok }, ok ? "valid format\n" : "NOT valid\n");
        return ok ? 0 : 1;
      }
      case "vat": {
        if (rest.length < 1) return io.stderr("Usage: company-registry vat <vat-id>\n"), 2;
        const v = await deps.checkVat(rest.join(""), opts);
        out(v, formatVat(v));
        return v.valid ? 0 : 1;
      }
      case "search": {
        if (rest.length < 2) return io.stderr("Usage: company-registry search <country> <name>\n"), 2;
        const r = await deps.search(rest[0]!, rest.slice(1).join(" "), { ...opts, limit });
        out(r, formatSearch(r));
        return r.length ? 0 : 1;
      }
      default: {
        if (!cmd || !/^[a-z]{2}$/i.test(cmd) || rest.length < 1) {
          io.stderr(`Unknown command "${safe(cmd)}".\n\n${HELP}`);
          return 2;
        }
        const c = await deps.lookup(cmd, rest.join(" "), opts);
        if (!c) {
          out(null, "Not found in the register.\n");
          return 1;
        }
        out(c, formatCompany(c));
        return 0;
      }
    }
  } catch (e) {
    if (e instanceof RegistryError) {
      if (o.json) io.stdout(JSON.stringify({ error: e.code, message: e.message }, null, 2) + "\n");
      else io.stderr(`${safe(e.message)}\n`);
      return 2;
    }
    throw e;
  }
}
