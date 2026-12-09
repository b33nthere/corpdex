import { parseArgs } from "node:util";
import { RegistryError } from "./errors.js";
import { lookupLei, searchLei } from "./lei.js";
import { countries, lookup, lookupMany, search, validateId } from "./registry.js";
import type { RegistryOptions } from "./registry.js";
import type { Company, SearchResult, VatCheck } from "./types.js";
import { VERSION } from "./version.js";
import { checkVat } from "./vies.js";
import { verify, type VerifyInput, type VerifyResult } from "./verify.js";
import { checkSanctions, type SanctionsResult } from "./sanctions.js";

const HELP = `corpdex ${VERSION}
Look up companies in official government registers.

Usage
  corpdex <country> <id>             Look up one company
  corpdex search <country> <name>    Search by name
  corpdex verify <country> <id>      Verify a company: register, status, insolvency, name, VAT, sanctions, LEI
  corpdex verify-batch [file]        Verify a list: "<country>,<id>[,<name>][,<vat>]" per line (file or stdin)
  corpdex sanctions <name>           Screen a company name against the EU, UN and OFAC sanctions lists
  corpdex <country><id>              The same, written as one word (e.g. CZ12345679)
  corpdex vat <vat-id>               Check an EU VAT number (VIES)
  corpdex lei <LEI or name>          Look up or search the global LEI register (GLEIF)
  corpdex batch [file]               Look up many: one "<country> <id>" per line (file or stdin)
  corpdex validate <country> <id>    Check the id's format and check digit (offline)
  corpdex countries                  List supported countries
  corpdex mcp [--http]               Start the MCP server for AI assistants (see: mcp --help)

Options
  -j, --json            Print JSON
      --csv             batch: print CSV
      --name <name>     verify: the name you were given
      --vat <vat-id>    verify: the VAT number you were given
      --limit <n>       Max search results (default 10)
      --timeout <ms>    Request timeout (default 10000)
  -v, --version
  -h, --help

API keys (only some registers need one)
  GB: set COMPANIES_HOUSE_API_KEY

Examples
  corpdex CZ 12345679
  corpdex search NO "bakeri"
  corpdex verify CZ 12345679 --name "Example s.r.o."
  corpdex verify-batch suppliers.csv --csv > report.csv
  corpdex vat CZ12345679
  corpdex lei "Example Bakery"
  corpdex batch ids.txt --csv > companies.csv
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
  lookupLei: typeof lookupLei;
  searchLei: typeof searchLei;
  lookupMany: typeof lookupMany;
  verify: typeof verify;
  checkSanctions: typeof checkSanctions;
  /** Reads the batch input: a file, or stdin when `path` is undefined. */
  readInput: (path?: string) => Promise<string>;
};

async function readInput(path?: string): Promise<string> {
  if (path) return (await import("node:fs/promises")).readFile(path, "utf8");
  let data = "";
  for await (const chunk of process.stdin) data += chunk;
  return data;
}

const DEPS: Deps = { lookup, search, checkVat, lookupLei, searchLei, lookupMany, verify, checkSanctions, readInput };

/** "CZ 12345679", "CZ,12345679", "CZ12345679" → { country, id }. Blank lines, # comments and a header row are skipped. */
export function parseBatch(text: string): { country: string; id: string }[] {
  const out: { country: string; id: string }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || /^country\b/i.test(line)) continue;
    const m = /^([A-Za-z]{2})[\s,;]*(.+)$/.exec(line);
    if (!m) continue;
    out.push({ country: m[1]!.toUpperCase(), id: m[2]!.replace(/^["']|["']$/g, "").trim() });
  }
  return out;
}

const csvCell = (v: unknown) => {
  const s = safe(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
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
  return results.map((r) => `${safe(r.id).padEnd(16)} ${safe(r.name)}${r.city ? ` · ${safe(r.city)}` : ""}${r.status !== "active" ? ` (${STATUS[r.status]})` : ""}`).join("\n") + "\n";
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

const MARK = { pass: "✓", warn: "!", fail: "✗", skipped: "–" } as const;
const VERDICT = { pass: "PASS", warn: "CHECK", fail: "FAIL" } as const;

export function formatVerify(r: VerifyResult): string {
  const head = r.company ? `${VERDICT[r.verdict]}  ${safe(r.company.name)} (${safe(r.company.country)} ${safe(r.company.id)})` : VERDICT[r.verdict];
  const width = Math.max(...r.checks.map((c) => c.check.length));
  const lines = r.checks.map((c) => `  ${MARK[c.result]} ${c.check.padEnd(width)}  ${safe(c.detail)}`);
  return [head, ...lines, r.company ? `  Source: ${safe(r.company.source.url)}` : ""].filter(Boolean).join("\n") + "\n";
}

/**
 * Lines of "country,id[,name][,vat]" (comma, semicolon or tab), or "CZ 12345679", or "CZ12345679".
 * Blank lines, # comments and a header row are skipped. Exported for tests.
 */
export function parseVerifyBatch(text: string): VerifyInput[] {
  const out: VerifyInput[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || /^"?country\b/i.test(line)) continue;
    const delim = [";", "\t", ","].find((d) => line.includes(d));
    const cells = delim ? line.split(delim).map((c) => c.trim().replace(/^"(.*)"$/, "$1").trim()) : [];
    if (cells.length >= 2 && /^[a-z]{2}$/i.test(cells[0]!)) {
      out.push({ country: cells[0]!.toUpperCase(), id: cells[1]!, name: cells[2] || undefined, vatId: cells[3] || undefined });
      continue;
    }
    const m = /^([a-z]{2})[\s-]*(.+)$/i.exec(line);
    if (m) out.push({ country: m[1]!.toUpperCase(), id: m[2]!.trim() });
  }
  return out;
}

/** The checks that need a look, as one line. */
const problems = (r: VerifyResult) =>
  r.checks
    .filter((c) => c.result === "fail" || c.result === "warn")
    .map((c) => `${c.check}: ${c.detail}`)
    .join(" | ");

export function formatSanctions(name: string, r: SanctionsResult): string {
  const head = r.matches.length
    ? `${r.matches.length} possible match${r.matches.length > 1 ? "es" : ""} for "${safe(name)}":`
    : `"${safe(name)}" is not on the ${r.checked.join(", ")} sanctions lists (${r.entities.toLocaleString("en")} entities checked).`;
  const lines = r.matches.map((m) => `  ${m.entity.list.padEnd(4)} ${safe(m.entity.name)}${m.entity.program ? ` · ${safe(m.entity.program)}` : ""}${m.entity.reference ? ` · ${safe(m.entity.reference)}` : ""}`);
  const failed = r.failed.length ? [`  (couldn't download: ${r.failed.join(", ")})`] : [];
  return [head, ...lines, ...failed].join("\n") + "\n";
}

/** Runs the CLI and returns the exit code: 0 found/valid, 1 not found/invalid, 2 error. Exported for tests. */
export async function main(argv: string[], io: CliIO, deps: Deps = DEPS): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        json: { type: "boolean", short: "j" },
        csv: { type: "boolean" },
        name: { type: "string" },
        vat: { type: "string" },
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
        if (rest.length < 2) return io.stderr("Usage: corpdex validate <country> <id>\n"), 2;
        const ok = validateId(rest[0]!, rest.slice(1).join(" "));
        out({ valid: ok }, ok ? "valid format\n" : "NOT valid\n");
        return ok ? 0 : 1;
      }
      case "vat": {
        if (rest.length < 1) return io.stderr("Usage: corpdex vat <vat-id>\n"), 2;
        const v = await deps.checkVat(rest.join(""), opts);
        out(v, formatVat(v));
        return v.valid ? 0 : 1;
      }
      case "lei": {
        if (rest.length < 1) return io.stderr("Usage: corpdex lei <LEI or company name>\n"), 2;
        const q = rest.join(" ");
        if (/^[0-9A-Z]{18}\d{2}$/i.test(q.replace(/\s/g, ""))) {
          const c = await deps.lookupLei(q, opts);
          if (!c) return out(null, "No such LEI.\n"), 1;
          out(c, formatCompany(c));
          return 0;
        }
        const r = await deps.searchLei(q, { ...opts, limit });
        out(r, formatSearch(r));
        return r.length ? 0 : 1;
      }
      case "batch": {
        const items = parseBatch(await deps.readInput(rest[0]));
        if (!items.length) return io.stderr('No input. Give a file, or stdin, with one "<country> <id>" per line.\n'), 2;
        const rows = await deps.lookupMany(items, opts);
        if (o.json) {
          io.stdout(JSON.stringify(rows, null, 2) + "\n");
        } else if (o.csv) {
          const head = ["country", "id", "found", "status", "name", "legal_form", "address", "vat_id", "registered_on", "error"];
          const lines = rows.map((r) =>
            [r.country, r.company?.id ?? r.id, r.error ? "" : r.company ? "yes" : "no", r.company?.status, r.company?.name, r.company?.legalForm, r.company?.address?.formatted, r.company?.vatId, r.company?.registeredOn, r.error?.code]
              .map(csvCell)
              .join(","),
          );
          io.stdout([head.join(","), ...lines].join("\n") + "\n");
        } else {
          io.stdout(
            rows
              .map((r) => `${safe(r.country)}  ${safe(r.id).padEnd(16)} ${r.error ? `error: ${r.error.code}` : r.company ? `${STATUS[r.company.status].padEnd(21)} ${safe(r.company.name)}` : "not found"}`)
              .join("\n") + "\n",
          );
        }
        return rows.some((r) => r.error) ? 2 : rows.some((r) => !r.company) ? 1 : 0;
      }
      case "verify": {
        if (rest.length < 2) return io.stderr("Usage: corpdex verify <country> <id> [--name <name>] [--vat <vat-id>]\n"), 2;
        const r = await deps.verify({ country: rest[0]!, id: rest.slice(1).join(" "), name: o.name, vatId: o.vat }, opts);
        out(r, formatVerify(r));
        // 0 pass, 1 fail, 3 needs a look
        return r.verdict === "pass" ? 0 : r.verdict === "fail" ? 1 : 3;
      }
      case "verify-batch": {
        const items = parseVerifyBatch(await deps.readInput(rest[0]));
        if (!items.length) return io.stderr('No input. Give a file, or stdin, with one "<country>,<id>[,<name>][,<vat>]" per line.\n'), 2;
        type Row = { input: VerifyInput; result?: VerifyResult; error?: { code: string; message: string } };
        const rows: Row[] = items.map((input) => ({ input }));
        // A few at a time: registers and VIES limit how fast they may be asked.
        let next = 0;
        const worker = async () => {
          while (next < rows.length) {
            const row = rows[next++]!;
            try {
              row.result = await deps.verify(row.input, opts);
            } catch (e) {
              if (!(e instanceof RegistryError)) throw e;
              row.error = { code: e.code, message: e.message };
            }
          }
        };
        await Promise.all(Array.from({ length: Math.min(3, rows.length) }, worker));
        if (o.json) {
          io.stdout(JSON.stringify(rows, null, 2) + "\n");
        } else if (o.csv) {
          const head = ["country", "id", "verdict", "name", "status", "problems", "source"];
          const lines = rows.map(({ input, result, error }) =>
            [input.country, result?.company?.id ?? input.id, error ? "error" : result!.verdict, result?.company?.name ?? input.name, result?.company?.status, error ? `${error.code}: ${error.message}` : problems(result!), result?.company?.source.url]
              .map(csvCell)
              .join(","),
          );
          io.stdout([head.join(","), ...lines].join("\n") + "\n");
        } else {
          io.stdout(
            rows
              .map(({ input, result, error }) => {
                const verdict = error ? "ERROR" : VERDICT[result!.verdict];
                const name = result?.company?.name ?? input.name ?? "";
                const issue = error ? `${error.code}: ${error.message}` : problems(result!);
                return `${verdict.padEnd(6)} ${safe(input.country)} ${safe(result?.company?.id ?? input.id).padEnd(14)} ${safe(name)}${issue ? `\n         ${safe(issue)}` : ""}`;
              })
              .join("\n") + "\n",
          );
          const count = (v: string) => rows.filter((r) => (r.error ? "error" : r.result!.verdict) === v).length;
          io.stderr(`${rows.length} checked: ${count("pass")} pass, ${count("warn")} need a look, ${count("fail")} fail, ${count("error")} errors\n`);
        }
        return rows.some((r) => r.error) ? 2 : rows.some((r) => r.result!.verdict === "fail") ? 1 : rows.some((r) => r.result!.verdict === "warn") ? 3 : 0;
      }
      case "sanctions": {
        if (rest.length < 1) return io.stderr("Usage: corpdex sanctions <company name>\n"), 2;
        const name = rest.join(" ");
        const r = await deps.checkSanctions(name, opts);
        out(r, formatSanctions(name, r));
        if (!r.checked.length) return 2;
        return r.matches.length ? 1 : 0;
      }
      case "search": {
        if (rest.length < 2) return io.stderr("Usage: corpdex search <country> <name>\n"), 2;
        const r = await deps.search(rest[0]!, rest.slice(1).join(" "), { ...opts, limit });
        out(r, formatSearch(r));
        return r.length ? 0 : 1;
      }
      default: {
        // "CZ12345679" (one word, e.g. a VAT number) → country CZ, id 12345679
        const joined = !rest.length && cmd ? /^([a-z]{2})[\s-]?(\d.*)$/i.exec(cmd) : null;
        const country = joined ? joined[1]! : cmd;
        const id = joined ? joined[2]! : rest.join(" ");
        if (!country || !/^[a-z]{2}$/i.test(country) || !id) {
          io.stderr(`Unknown command "${safe(cmd)}".\n\n${HELP}`);
          return 2;
        }
        const c = await deps.lookup(country, id, opts);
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
