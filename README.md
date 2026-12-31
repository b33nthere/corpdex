<div align="center">

<img src="docs/logo.svg" alt="" width="96" height="96">

# corpdex

**Look up and verify companies in official government registers.**<br>
15 national registers, the global LEI register and EU VAT checks. One API, one data shape.<br>
Library, CLI, and an MCP server for Claude, Codex, Gemini, Cursor and other AI tools.

[![CI](https://github.com/b33nthere/corpdex/actions/workflows/ci.yml/badge.svg)](https://github.com/b33nthere/corpdex/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Node 20+](https://img.shields.io/badge/node-%E2%89%A520-339933)
![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
[![npm](https://img.shields.io/npm/v/corpdex)](https://www.npmjs.com/package/corpdex)
[![Glama MCP server](https://glama.ai/mcp/servers/b33nthere/corpdex/badges/score.svg)](https://glama.ai/mcp/servers/b33nthere/corpdex)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/b33nthere/corpdex/badge)](https://scorecard.dev/viewer/?uri=github.com/b33nthere/corpdex)

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-b33nthere-corpdex-17b3a3b2/badge.svg)](https://www.tensorblock.co/mcp/servers/github-b33nthere-corpdex-17b3a3b2)

[Website](https://b33nthere.github.io/corpdex/) · [Quick start](#quick-start) · [Countries](#supported-registers) · [Connect your AI tool](#connect-your-ai-tool) · [API](#api-reference) · [Add your country](CONTRIBUTING.md#add-a-country) · [繁體中文](docs/README.zh-TW.md)

<img src="docs/demo.svg" alt="Terminal: looking up the Czech Ministry of Finance by its ID and checking its VAT number" width="760">

</div>

## Why

Every country runs its own company register, with its own API, ID format and field names. This package hides all of that:

- **Official sources only.** Data comes live from government registers, never from scrapers or paid aggregators.
- **Same result everywhere.** Name, status, address, legal form and VAT number in one `Company` object, whatever the country.
- **Safe input.** IDs are cleaned up and their check digit is verified offline, before any request is sent.
- **Verify in one call.** `verify()` checks that a company exists, is active, is not in insolvency (CZ), has the name you were given, a valid EU VAT number, is not on the EU, UN or OFAC sanctions lists, and has an LEI. You get a pass / warn / fail verdict.
- **Check a whole supplier list.** `corpdex verify-batch suppliers.csv --csv > report.csv` gives a report you can open in Excel.
- **Built for AI agents.** The MCP server lets an assistant check a real company instead of guessing, with ready-made prompts for vetting suppliers and invoices.
- **Small and robust.** Zero dependencies, automatic retries for busy registers, one file per country.

## Quick start

**Command line**, nothing to install:

```sh
npx corpdex CZ 00006947              # look up a company
npx corpdex verify CZ 00006947 --name "Ministerstvo financí"   # verify it
npx corpdex CZ00006947               # the same, written as one word
npx corpdex search NO "bakeri"       # search by name
npx corpdex vat CZ00006947           # check an EU VAT number
npx corpdex lei "Equinor"            # search the global LEI register
npx corpdex batch ids.txt --csv      # look up a whole list
```

**In your code:**

```sh
npm install corpdex
```

```ts
import { lookup } from "corpdex";

const company = await lookup("NO", "974 760 673");
console.log(company?.name, company?.status); // "REGISTERENHETEN I BRØNNØYSUND" "active"
```

**Verify a supplier** before you pay it:

```ts
import { verify } from "corpdex";

const r = await verify({ country: "CZ", id: "00006947", name: "Ministerstvo financí" });
r.verdict; // "pass" | "warn" | "fail"
r.checks;  // [{ check: "register", result: "pass", detail: "Found in ARES." }, { check: "status", … }, …]
```

```text
$ npx corpdex verify CZ 00006947 --name "Ministerstvo financí"
PASS  Ministerstvo financí (CZ 00006947)
  ✓ register    Found in ARES.
  ✓ status      The company is active.
  ✓ insolvency  No ongoing insolvency proceedings in the Czech insolvency register (ISIR).
  ✓ name        The name matches the register: "Ministerstvo financí".
  ✓ vat         VIES confirms CZ00006947 is a valid VAT number.
  ✓ sanctions   Not on the EU, UN, OFAC sanctions lists (12,210 entities checked).
  ✓ lei         LEI 3157007EFDLQABN47912 (ISSUED).
  Source: https://ares.gov.cz/ekonomicke-subjekty?ico=00006947
```

Names are compared without accents, punctuation and legal-form words, so `CEZ a.s.` matches `ČEZ, a. s.`. A name that only partly matches gives `warn`.

## Supported registers

| Code | Country | Register | ID | Search | Key |
|---|---|---|---|:---:|:---:|
| CH | Switzerland | UID register (Federal Statistical Office) | UID `CHE-123.456.789` | ✅ | – |
| CZ | Czechia | ARES | IČO | ✅ | – |
| EE | Estonia | e-Business Register | Registrikood | ✅ | – |
| FI | Finland | YTJ | Y-tunnus | ✅ | – |
| FR | France | Recherche d'entreprises (SIRENE) | SIREN / SIRET | ✅ | – |
| GB | United Kingdom | Companies House | Company number | ✅ | [free](https://developer.company-information.service.gov.uk/) |
| IE | Ireland | Companies Registration Office (open data) | Company number | ✅ | – |
| IL | Israel | Registrar of Companies (open data) | מספר חברה (company number) | ✅ | – |
| LT | Lithuania (beta) | Register of Legal Entities (open data) | Juridinio asmens kodas | ✅ | – |
| LV | Latvia | Register of Enterprises (open data) | Reģistrācijas numurs | ✅ | – |
| NO | Norway | Enhetsregisteret | Organisasjonsnummer | ✅ | – |
| PL | Poland | KRS | KRS number | – | – |
| RO | Romania | ANAF taxpayer register | CUI / CIF | – | – |
| SK | Slovakia | RPO | IČO | ✅ | – |
| TW | Taiwan | Company registration, Ministry of Economic Affairs (GCIS) | 統一編號 (UBN) | ✅ | – |
| 🌍 | Worldwide | GLEIF (Legal Entity Identifiers) | LEI | ✅ | – |
| 🇪🇺 | EU 27 + XI | VIES (VAT check) | VAT number | – | – |

Missing your country? Adding one is about 100 lines. [Here is how.](CONTRIBUTING.md#add-a-country)

## Connect your AI tool

The MCP server gives your assistant seven tools: `verify_company`, `lookup_company`, `search_companies`, `lookup_companies` (many at once), `lookup_lei`, `check_vat` and `list_countries`. All of them only read public data.

It also offers three prompts, which most clients show as slash commands: **verify_supplier**, **find_company** and **check_invoice** (paste an invoice, get the supplier checked).

**Try it before installing.** corpdex is listed on [Glama](https://glama.ai/mcp/servers/b33nthere/corpdex), where you can browse its tools, see its quality score and test it online with the [MCP Inspector](https://glama.ai/mcp/inspector).

Every tool below runs the same command: **`npx -y corpdex mcp`**. Pick yours:

<details open>
<summary><b>Claude Code</b></summary>

As a plugin, with the MCP server and a skill that tells Claude when and how to verify a company:

```text
/plugin install corpdex --marketplace b33nthere/corpdex
```

On Claude Code older than 2.1.275, run `/plugin marketplace add b33nthere/corpdex` first, then `/plugin install corpdex@corpdex`.

Or only the MCP server:

```sh
claude mcp add corpdex -- npx -y corpdex mcp
```

Add `--scope user` to have it in every project.

</details>

<details>
<summary><b>Claude Desktop</b></summary>

Settings → Developer → Edit Config, then add:

```json
{
  "mcpServers": {
    "corpdex": {
      "command": "npx",
      "args": ["-y", "corpdex", "mcp"]
    }
  }
}
```

The file is `claude_desktop_config.json` in `~/Library/Application Support/Claude/` (macOS) or `%APPDATA%\Claude\` (Windows). Restart Claude Desktop afterwards.

</details>

<details>
<summary><b>OpenAI Codex</b> (CLI and IDE extension)</summary>

```sh
codex mcp add corpdex -- npx -y corpdex mcp
```

Or add to `~/.codex/config.toml`:

```toml
[mcp_servers.corpdex]
command = "npx"
args = ["-y", "corpdex", "mcp"]
```

</details>

<details>
<summary><b>Google Antigravity</b></summary>

```sh
agy mcp add corpdex -- npx -y corpdex mcp
```

Or add to `~/.gemini/config/mcp_config.json` (all workspaces) or `.agents/mcp_config.json` (one workspace):

```json
{
  "mcpServers": {
    "corpdex": {
      "command": "npx",
      "args": ["-y", "corpdex", "mcp"]
    }
  }
}
```

</details>

<details>
<summary><b>Gemini CLI</b></summary>

Add to `~/.gemini/settings.json` (or `.gemini/settings.json` in a project):

```json
{
  "mcpServers": {
    "corpdex": {
      "command": "npx",
      "args": ["-y", "corpdex", "mcp"]
    }
  }
}
```

Check it with `gemini mcp list`.

</details>

<details>
<summary><b>Cursor</b></summary>

Add to `~/.cursor/mcp.json` (all projects) or `.cursor/mcp.json` (one project):

```json
{
  "mcpServers": {
    "corpdex": {
      "command": "npx",
      "args": ["-y", "corpdex", "mcp"]
    }
  }
}
```

</details>

<details>
<summary><b>VS Code</b> (GitHub Copilot agent mode)</summary>

```sh
code --add-mcp '{"name":"corpdex","type":"stdio","command":"npx","args":["-y","corpdex","mcp"]}'
```

Or run **MCP: Add Server** from the Command Palette and choose a stdio command.

</details>

<details>
<summary><b>Windsurf</b></summary>

Add to `~/.codeium/windsurf/mcp_config.json`:

```json
{
  "mcpServers": {
    "corpdex": {
      "command": "npx",
      "args": ["-y", "corpdex", "mcp"]
    }
  }
}
```

</details>

<details>
<summary><b>Zed</b></summary>

Add to your Zed settings (`zed: open settings`). Zed calls MCP servers `context_servers`:

```json
{
  "context_servers": {
    "corpdex": {
      "command": "npx",
      "args": ["-y", "corpdex", "mcp"],
      "env": {}
    }
  }
}
```

</details>

<details>
<summary><b>Cline</b> and <b>Kiro</b></summary>

Both use the common `mcpServers` format:

- **Cline:** MCP Servers panel → Configure MCP Servers (`cline_mcp_settings.json`).
- **Kiro:** `~/.kiro/settings/mcp.json` (all workspaces) or `.kiro/settings/mcp.json` (one workspace).

```json
{
  "mcpServers": {
    "corpdex": {
      "command": "npx",
      "args": ["-y", "corpdex", "mcp"]
    }
  }
}
```

</details>

<details>
<summary><b>Any other MCP client</b></summary>

It is a standard stdio server: command `npx`, arguments `-y corpdex mcp`. Or install it globally with `npm install -g corpdex` and run `corpdex mcp`.

Every release is also published to the [official MCP Registry](https://registry.modelcontextprotocol.io/) as `io.github.b33nthere/corpdex`, so clients that browse the registry can install it directly.

</details>

**Good to know:**

- **UK companies** need a [free Companies House key](https://developer.company-information.service.gov.uk/). Add `"env": { "COMPANIES_HOUSE_API_KEY": "your-key" }` to the server entry (Codex: an `[mcp_servers.corpdex.env]` table; CLIs: `--env COMPANIES_HOUSE_API_KEY=your-key`).
- **Windows:** if a client can't start `npx`, use `"command": "cmd"` with `"args": ["/c", "npx", "-y", "corpdex", "mcp"]`.

Then just ask: *"Is the Norwegian company 974760673 still active?"* or *"Check these five suppliers' VAT numbers."*

### Run it as a remote server (HTTP)

**Hosted instance:** `https://corpdex.onrender.com/mcp` ([privacy](PRIVACY.md)). Add it as a custom connector in claude.ai (Settings → Connectors) or any client that takes an MCP URL, no install needed. It runs on a free plan, so the first request after a quiet spell can take up to a minute while it wakes up, and each IP gets 60 requests a minute. For anything regular, run your own.

Tools like claude.ai connectors or ChatGPT need a URL instead of a command. The same server speaks MCP over Streamable HTTP:

```sh
npx -y corpdex mcp --http --port 3000      # http://127.0.0.1:3000/mcp
```

To host it for others, run it with `--host 0.0.0.0` behind HTTPS, use the [Dockerfile](Dockerfile), or deploy the [Cloudflare Worker example](examples/cloudflare-worker.mjs). It is stateless, checks the `Origin` header, and limits each IP to 60 requests a minute when it is reachable from outside (`--rate-limit` changes that). Behind a reverse proxy add `--trust-proxy`, so the limit applies to each client (from `X-Forwarded-For`) and not to the proxy.

**Render.** The repository has a [Render Blueprint](render.yaml): in the Render dashboard choose New → Blueprint and pick your fork. It runs on the free plan (which sleeps after 15 minutes without traffic). The sanctions lists need about 250 MB of memory while they load, so a Cloudflare Worker on the free plan (10 ms of CPU per request) can't run the sanctions check; everything else works there.

## API reference

<details>
<summary><b>Functions</b></summary>

```ts
import { lookup, lookupMany, search, verify, lookupLei, searchLei, findLei, checkVat, validateId, countries, createMemoryCache } from "corpdex";

await lookup("FR", "120 027 016");              // Company | null
await verify({ country: "FI", id: "0112038-9", name: "Nokia" }); // { verdict, checks, company, vat?, lei? }
await search("FI", "nokia", { limit: 5 });      // SearchResult[]
await lookupMany([{ country: "CZ", id: "00006947" }, { country: "NO", id: "974760673" }]);
await lookupLei("OW6OFBNCKXC4US5C7523");        // Company | null (worldwide)
await searchLei("Equinor");                     // SearchResult[]
await findLei("CZ", "45274649");                // the LEI of a company, by its national ID
await checkVat("CZ00006947");                   // { valid, name?, address?, ... }
validateId("FI", "0112038-9");                  // true (offline, no request)
countries();                                    // supported registers
```

`lookup` returns `null` when the register has no such company. Any other problem throws a `RegistryError`.
`lookupMany` never throws for one item: each result has `company` or `error`.
`verify` throws only for an invalid ID or an unsupported country. A register, VIES, ISIR or GLEIF being down becomes a `warn` or `skipped` check. Pass `{ lei: false }`, `{ sanctions: false }` or `{ insolvency: false }` to skip a check.

**Sanctions.** The EU consolidated financial sanctions list, the UN Security Council consolidated list and the US OFAC SDN list are downloaded from their official sources on first use (about 35 MB, a few seconds) and kept in memory for 12 hours. Only entities are screened, never people. A match on the name is a `warn`: check by hand whether it is the same company. A match on the registration number (the EU list gives some) is a `fail`. `checkSanctions(name)` screens a name on its own.

**Insolvency.** For Czech companies, `verify` asks the insolvency register (ISIR, Ministry of Justice) for ongoing proceedings. Declared insolvency, bankruptcy, reorganisation or debt relief is a `fail`; a petition not yet decided is a `warn`. `checkCzInsolvency(ico)` gives the proceedings themselves.

</details>

<details>
<summary><b>Options</b></summary>

Every function takes an optional last argument:

```ts
await lookup("GB", "00102498", {
  apiKeys: { GB: process.env.COMPANIES_HOUSE_API_KEY },
  timeoutMs: 5000,         // per request, default 10000
  retries: 2,              // after HTTP 429/502/503/504 or a network error, default 2
  fetch: myFetch,          // custom fetch: proxy, cache, tests
  userAgent: "my-app/1.0", // default: corpdex/<version> (+repo URL)
  cache: createMemoryCache(), // optional: reuse answers for an hour instead of asking again
});

await lookupMany(items, { concurrency: 4 }); // parallel lookups, default 4
```

`cache` takes anything with `get(key)` and `set(key, value)`, so a Redis or KV wrapper works too. `createMemoryCache({ ttlMs, maxEntries })` is the built-in one (default 1 hour, 1000 entries). Errors are never cached. The MCP server uses a memory cache by default.

Search results are sorted by how well the name matches: the exact name first, then names that start with your words, then the rest, with active companies before closed ones.

</details>

<details>
<summary><b>The <code>Company</code> object</b></summary>

```ts
interface Company {
  country: string;          // "CZ"
  id: string;               // normalized national ID
  idType: string;           // "IČO", "SIREN", "UID", "LEI", ...
  name: string;
  status: "active" | "in-liquidation" | "inactive" | "unknown";
  legalForm?: string;
  address?: { formatted: string; street?: string; city?: string; postalCode?: string; country: string };
  vatId?: string;
  otherIds?: Record<string, string>;  // e.g. PL: { NIP, REGON }
  registeredOn?: string;    // YYYY-MM-DD
  dissolvedOn?: string;
  website?: string;
  source: { register: string; url: string; retrievedAt: string };
}
```

A field the register does not publish is left out, never guessed.

</details>

<details>
<summary><b>Errors</b></summary>

| `RegistryError.code` | Meaning |
|---|---|
| `invalid-id` | Wrong format or check digit. No request was made. |
| `unsupported-country` | No adapter for this country yet. |
| `unsupported-operation` | This register has no name search. |
| `needs-api-key` | Key missing or rejected (GB). |
| `rate-limited` | The register kept saying slow down (HTTP 429), even after retries. |
| `timeout` | No answer within `timeoutMs`. |
| `unavailable` | Register down or unexpected answer. |

</details>

<details>
<summary><b>CLI commands, batch files and exit codes</b></summary>

```text
corpdex <country> <id>           look up one company (or <country><id> as one word)
corpdex search <country> <name>  search by name
corpdex verify <country> <id>    verify a company (--name, --vat)
corpdex verify-batch [file]      verify a list, one "country,id[,name][,vat]" per line (--csv, --json)
corpdex sanctions <name>         screen a name against the EU, UN and OFAC sanctions lists
corpdex vat <vat-id>             check an EU VAT number
corpdex lei <LEI or name>        global LEI register
corpdex batch [file]             look up a list (file or stdin)
corpdex validate <country> <id>  offline check-digit test
corpdex countries                list supported registers

--json  --csv  --name <name>  --vat <vat-id>  --limit <n>  --timeout <ms>  --version  --help
```

A batch file has one company per line, as `CZ 00006947`, `CZ,00006947` or `CZ00006947`. A header row, blank lines and `#` comments are skipped, so a two-column CSV export works as it is.

Exit codes: `0` all found or valid · `1` something not found or invalid · `2` error. `verify` and `verify-batch` exit `0` on pass, `1` on fail and `3` when something needs a look (`verify-batch` exits `2` if any line couldn't be checked). `sanctions` exits `1` when it finds a match.
For GB, set `COMPANIES_HOUSE_API_KEY`.

</details>

<details>
<summary><b>How it works</b></summary>

```text
"CZ 000 06 947"  →  adapter: normalize + check digit  →  ARES API  →  Company { ... }
                    (invalid? stop, no request)
```

Each country is one adapter file in [`src/adapters/`](src/adapters). It cleans up the ID, verifies it, calls the register through a shared HTTP helper (timeout, retries, User-Agent, error mapping) and maps the answer to `Company`.

</details>

## Good to know

- **Privacy.** Requests go only to the official registers, GLEIF and VIES. No telemetry. Some register data is about people (sole traders, board members), so use it within the register's terms and your data-protection law.
- **Coverage notes.**
  - **CH:** the UID register covers every Swiss business, not only commercial-register entries, and allows about 20 requests a minute.
  - **RO:** data comes from the tax authority. It includes every registered company, but has no name search.
  - **LT (beta):** the open-data API has no street addresses, and its filtered queries are sometimes so slow that lookups time out.
  - **IE:** the open data is a daily snapshot, so a new company or a status change can take a day or more to appear. Companies listed for strike-off get the status `unknown`. Company numbers have no check digit. Contains Irish Public Sector Data licensed under a Creative Commons Attribution 4.0 International (CC BY 4.0) licence.
  - **LV:** a lookup also checks the official liquidation and insolvency datasets; search results show only the basic status. The portal reloads the data every day; for about an hour after that, a lookup that finds nothing answers `unavailable` instead of "not found".
  - **EE:** uses the register website's search endpoint, as there is no JSON API.
  - **PL:** covers companies (KRS), but not sole traders (CEIDG).
  - **TW:** covers companies (公司), not sole proprietorships (商業). Name search finds registered (active) companies only.
  - **IL:** names are in Hebrew, with the English name in `otherIds` when the register has one. Search works in both languages.
  - **LEI:** covers mostly firms active in financial markets.
- **Registers change.** If a lookup breaks, [tell us](https://github.com/b33nthere/corpdex/issues/new?template=register-changed.yml). A weekly CI job checks every register live.

## Contributing

New countries are the most valuable help: Denmark, the Netherlands, Belgium, Sweden, Australia, New Zealand and Croatia are [open for the taking](https://github.com/b33nthere/corpdex/issues?q=is%3Aissue+is%3Aopen+label%3A%22new+country%22). Each one is a single adapter file plus tests, and [CONTRIBUTING.md](CONTRIBUTING.md) walks you through it. Smaller tasks are labelled [good first issue](https://github.com/b33nthere/corpdex/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22). Comment on an issue to claim it; pull requests get a review within a day or two.

```sh
npm install && npm test   # offline unit tests
npm run test:live         # smoke test against the real registers
```

## License

[MIT](LICENSE). Register data belongs to the registers and follows their terms.
