import { RegistryError } from "./errors.js";
import { lookupLei, searchLei } from "./lei.js";
import { countries, lookup, lookupMany, search } from "./registry.js";
import type { RegistryOptions } from "./registry.js";
import { VERSION } from "./version.js";
import { checkVat } from "./vies.js";
import { verify } from "./verify.js";

/**
 * A minimal Model Context Protocol server (stdio, JSON-RPC 2.0, one message per line),
 * so AI assistants can look up companies. No SDK needed.
 */

const PROTOCOL_VERSION = "2025-06-18";

/** Protocol versions this server can speak. It only uses tools, which work the same in all of them. */
export const SUPPORTED_PROTOCOL_VERSIONS = ["2024-11-05", "2025-03-26", "2025-06-18", "2025-11-25"];

const countryList = () => countries().map((c) => c.country).join(", ");

/** All tools only read public data from remote registers. */
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

export const TOOLS = [
  {
    name: "verify_company",
    title: "Verify a company (KYB check)",
    annotations: { title: "Verify a company (KYB check)", ...READ_ONLY },
    description:
      "Check a business partner in one call: does the company exist in the official register, is it active, does the name you were given match, is it in insolvency (Czech ISIR), is its EU VAT number valid (VIES), is it on the EU, UN or OFAC sanctions lists, and does it have an LEI. Returns a verdict (pass, warn or fail) with one line per check. A sanctions name match is a warning to check by hand, not proof. Use this before paying an invoice or signing with a supplier.",
    inputSchema: {
      type: "object",
      properties: {
        country: { type: "string", description: "ISO 3166-1 alpha-2 country code of the register." },
        id: { type: "string", description: "National company identifier (IČO, SIREN, Y-tunnus, UID…)." },
        name: { type: "string", description: "Optional. The company name as given on the invoice, contract or website." },
        vat_id: { type: "string", description: "Optional. The VAT number as given. Default: the one in the register." },
      },
      required: ["country", "id"],
    },
  },
  {
    name: "lookup_company",
    title: "Look up a company",
    annotations: { title: "Look up a company", ...READ_ONLY },
    description:
      "Look up a company in the official government business register of a country by its national identifier (e.g. Czech IČO, French SIREN, Norwegian organisasjonsnummer). Returns name, status, legal form, address, VAT id and registration date. If you only have a name, call search_companies first.",
    inputSchema: {
      type: "object",
      properties: {
        country: { type: "string", description: "ISO 3166-1 alpha-2 country code. Supported: see list_countries." },
        id: { type: "string", description: "National company identifier, as written locally." },
      },
      required: ["country", "id"],
    },
  },
  {
    name: "search_companies",
    title: "Search companies by name",
    annotations: { title: "Search companies by name", ...READ_ONLY },
    description: "Search companies by name in the official business register of a country. Returns ids to use with lookup_company.",
    inputSchema: {
      type: "object",
      properties: {
        country: { type: "string", description: "ISO 3166-1 alpha-2 country code." },
        query: { type: "string", description: "Company name or part of it." },
        limit: { type: "number", description: "Maximum results (1–50, default 10)." },
      },
      required: ["country", "query"],
    },
  },
  {
    name: "check_vat",
    title: "Check an EU VAT number",
    annotations: { title: "Check an EU VAT number", ...READ_ONLY },
    description: "Check whether an EU VAT number is currently valid, using the European Commission's VIES service. Returns the registered name and address when the member state provides them.",
    inputSchema: {
      type: "object",
      properties: { vat_id: { type: "string", description: "VAT number with country prefix, e.g. CZ12345679." } },
      required: ["vat_id"],
    },
  },
  {
    name: "lookup_companies",
    title: "Look up many companies",
    annotations: { title: "Look up many companies", ...READ_ONLY },
    description: "Look up several companies at once (max 50), possibly in different countries. Failures are reported per item.",
    inputSchema: {
      type: "object",
      properties: {
        companies: {
          type: "array",
          maxItems: 50,
          items: {
            type: "object",
            properties: { country: { type: "string" }, id: { type: "string" } },
            required: ["country", "id"],
          },
        },
      },
      required: ["companies"],
    },
  },
  {
    name: "lookup_lei",
    title: "Global LEI register (GLEIF)",
    annotations: { title: "Global LEI register (GLEIF)", ...READ_ONLY },
    description:
      "Look up a Legal Entity Identifier, or search legal entities by name, in the worldwide GLEIF register. Works for any country, mostly for companies active in financial markets. Returns the national registration number when known.",
    inputSchema: {
      type: "object",
      properties: {
        lei: { type: "string", description: "A 20-character LEI. Give this or name." },
        name: { type: "string", description: "Legal name or part of it, to search." },
        limit: { type: "number", description: "Maximum search results (1–50, default 10)." },
      },
    },
  },
  {
    name: "list_countries",
    title: "Supported countries",
    annotations: { title: "Supported countries", ...READ_ONLY },
    description: "List the countries and registers supported by lookup_company and search_companies.",
    inputSchema: { type: "object", properties: {} },
  },
] as const;

type PromptArg = { name: string; description: string; required?: boolean };

/** Ready-made prompts that clients show as slash commands or menu items. */
export const PROMPTS: { name: string; title: string; description: string; arguments: PromptArg[]; text: (a: Record<string, string>) => string }[] = [
  {
    name: "verify_supplier",
    title: "Verify a supplier",
    description: "Check that a company exists, is active, and that its name and VAT number match.",
    arguments: [
      { name: "country", description: "Country code, e.g. CZ", required: true },
      { name: "id", description: "Company ID from the invoice or contract", required: true },
      { name: "name", description: "Company name as given (optional)" },
      { name: "vat_id", description: "VAT number as given (optional)" },
    ],
    text: (a) =>
      `Verify this business partner with the verify_company tool: country ${a.country}, ID ${a.id}${a.name ? `, name "${a.name}"` : ""}${a.vat_id ? `, VAT ${a.vat_id}` : ""}.\n` +
      "Then give me a short report: the verdict first (OK / needs a look / do not proceed), then each problem in plain words, the official name, address and status from the register, and the source link.",
  },
  {
    name: "find_company",
    title: "Find a company by name",
    description: "Search the official register by name and show the best match in detail.",
    arguments: [
      { name: "name", description: "Company name or part of it", required: true },
      { name: "country", description: "Country code, e.g. FI", required: true },
    ],
    text: (a) =>
      `Search the official register of ${a.country} for "${a.name}" with search_companies. If one result clearly matches, look it up with lookup_company and summarise it (name, ID, status, address, legal form, source link). If several could match, list them and ask me which one I mean.`,
  },
  {
    name: "check_invoice",
    title: "Check the supplier on an invoice",
    description: "Pull the supplier's details out of invoice text and verify them in the official register.",
    arguments: [{ name: "invoice", description: "The invoice text (or the supplier part of it)", required: true }],
    text: (a) =>
      "Find the supplier on this invoice: its country, company ID, name and VAT number. Then call verify_company with them. " +
      "Tell me if anything is wrong (company dissolved, name or VAT number not matching, VAT not valid) and what to do about it. If the ID is missing, search by name and say that you did.\n\n" +
      `Invoice:\n${a.invoice}`,
  },
];

type Json = Record<string, unknown>;
type Request = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Json };

const text = (data: unknown, isError = false) => ({
  content: [{ type: "text", text: typeof data === "string" ? data : JSON.stringify(data, null, 2) }],
  // Machine-readable copy for clients that support structured tool output.
  ...(data !== null && typeof data === "object" ? { structuredContent: Array.isArray(data) ? { results: data } : data } : {}),
  ...(isError ? { isError: true } : {}),
});

async function callTool(name: string, args: Json, opts: RegistryOptions) {
  try {
    switch (name) {
      case "verify_company":
        return text(
          await verify(
            {
              country: String(args.country ?? ""),
              id: String(args.id ?? ""),
              name: args.name ? String(args.name) : undefined,
              vatId: args.vat_id ? String(args.vat_id) : undefined,
            },
            opts,
          ),
        );
      case "lookup_company": {
        const c = await lookup(String(args.country ?? ""), String(args.id ?? ""), opts);
        return text(c ?? "No company with this id in the register.");
      }
      case "search_companies":
        return text(await search(String(args.country ?? ""), String(args.query ?? ""), { ...opts, limit: Number(args.limit) || 10 }));
      case "lookup_companies": {
        const list = Array.isArray(args.companies) ? (args.companies as Json[]).slice(0, 50) : [];
        if (!list.length) return text("Give companies: [{ country, id }, …].", true);
        return text(await lookupMany(list.map((c) => ({ country: String(c.country ?? ""), id: String(c.id ?? "") })), opts));
      }
      case "lookup_lei": {
        if (args.lei) {
          const c = await lookupLei(String(args.lei), opts);
          return text(c ?? "No such LEI in the GLEIF register.");
        }
        if (args.name) return text(await searchLei(String(args.name), { ...opts, limit: Number(args.limit) || 10 }));
        return text("Give lei or name.", true);
      }
      case "check_vat":
        return text(await checkVat(String(args.vat_id ?? ""), opts));
      case "list_countries":
        return text(countries());
      default:
        return text(`Unknown tool "${name}".`, true);
    }
  } catch (e) {
    if (e instanceof RegistryError) return text(`${e.code}: ${e.message}${e.code === "unsupported-country" ? ` Supported: ${countryList()}.` : ""}`, true);
    throw e;
  }
}

/** Handle one JSON-RPC message. Returns the response, or `null` for notifications. */
export async function handle(msg: Request, opts: RegistryOptions = {}): Promise<Json | null> {
  const reply = (result: unknown) => ({ jsonrpc: "2.0", id: msg.id ?? null, result });
  const fail = (code: number, message: string) => ({ jsonrpc: "2.0", id: msg.id ?? null, error: { code, message } });
  if (msg.id === undefined) return null; // notification (e.g. notifications/initialized)
  switch (msg.method) {
    case "initialize":
      return reply({
        protocolVersion: SUPPORTED_PROTOCOL_VERSIONS.includes(String(msg.params?.protocolVersion)) ? String(msg.params?.protocolVersion) : PROTOCOL_VERSION,
        capabilities: { tools: {}, prompts: {} },
        serverInfo: { name: "corpdex", version: VERSION },
        instructions: `Look up companies in official government registers (${countryList()}), in the worldwide LEI register, and check EU VAT numbers. Data comes live from the registers; cite the source URL when you use it. To vet a supplier or customer use verify_company; with only a name, use search_companies first, then verify_company. Never guess an ID: if a search gives several matches, ask the user which one.`,
      });
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOLS });
    case "prompts/list":
      return reply({ prompts: PROMPTS.map(({ name, title, description, arguments: a }) => ({ name, title, description, arguments: a })) });
    case "prompts/get": {
      const prompt = PROMPTS.find((x) => x.name === msg.params?.name);
      if (!prompt) return fail(-32602, `Unknown prompt: ${String(msg.params?.name)}`);
      const args = (msg.params?.arguments ?? {}) as Record<string, string>;
      const missing = prompt.arguments.filter((a) => a.required && !args[a.name]?.trim()).map((a) => a.name);
      if (missing.length) return fail(-32602, `Missing arguments: ${missing.join(", ")}`);
      return reply({ description: prompt.description, messages: [{ role: "user", content: { type: "text", text: prompt.text(args) } }] });
    }
    case "tools/call": {
      const name = String(msg.params?.name ?? "");
      const args = (msg.params?.arguments ?? {}) as Json;
      try {
        return reply(await callTool(name, args, opts));
      } catch (e) {
        return reply(text(`Unexpected error: ${(e as Error).message}`, true));
      }
    }
    default:
      return fail(-32601, `Method not found: ${msg.method}`);
  }
}

/** Read newline-delimited JSON-RPC from `input`, write responses to `write`. */
export function serve(input: NodeJS.ReadableStream, write: (line: string) => void, opts: RegistryOptions = {}): void {
  let buffer = "";
  input.setEncoding?.("utf8");
  input.on("data", (chunk: string) => {
    buffer += chunk;
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line) continue;
      let msg: Request;
      try {
        msg = JSON.parse(line);
      } catch {
        write(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }) + "\n");
        continue;
      }
      handle(msg, opts).then((res) => res && write(JSON.stringify(res) + "\n"));
    }
  });
}
