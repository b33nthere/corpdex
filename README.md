<div align="center">

# company-registry

**Look up any company in its country's official business register, by its ID.**<br>
12 national registers, the global LEI register and EU VAT checks. One API, one data shape.<br>
Library, CLI, and an MCP server for Claude, Codex, Gemini, Cursor and other AI tools.

[![CI](https://github.com/b33nthere/company-registry/actions/workflows/ci.yml/badge.svg)](https://github.com/b33nthere/company-registry/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Node 20+](https://img.shields.io/badge/node-%E2%89%A520-339933)
![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)

[Quick start](#quick-start) · [Countries](#supported-registers) · [Connect your AI tool](#connect-your-ai-tool) · [API](#api-reference) · [Add your country](CONTRIBUTING.md#add-a-country)

<img src="docs/demo.svg" alt="Terminal: looking up the Czech Ministry of Finance by its ID and checking its VAT number" width="760">

</div>

## Why

Every country runs its own company register, with its own API, ID format and field names. This package hides all of that:

- **Official sources only.** Data comes live from government registers, never from scrapers or paid aggregators.
- **Same result everywhere.** Name, status, address, legal form and VAT number in one `Company` object, whatever the country.
- **Safe input.** IDs are cleaned up and their check digit is verified offline, before any request is sent.
- **Built for AI agents.** The MCP server lets an assistant check a real company instead of guessing.
- **Small and robust.** Zero dependencies, automatic retries for busy registers, one file per country.

## Quick start

**Command line**, nothing to install:

```sh
npx company-registry CZ 00006947              # look up a company
npx company-registry CZ00006947               # the same, written as one word
npx company-registry search NO "bakeri"       # search by name
npx company-registry vat CZ00006947           # check an EU VAT number
npx company-registry lei "Equinor"            # search the global LEI register
npx company-registry batch ids.txt --csv      # look up a whole list
```

**In your code:**

```sh
npm install company-registry
```

```ts
import { lookup } from "company-registry";

const company = await lookup("NO", "974 760 673");
console.log(company?.name, company?.status); // "REGISTERENHETEN I BRØNNØYSUND" "active"
```

## Supported registers

| Code | Country | Register | ID | Search | Key |
|---|---|---|---|:---:|:---:|
| CH | Switzerland | UID register (Federal Statistical Office) | UID `CHE-123.456.789` | ✅ | – |
| CZ | Czechia | ARES | IČO | ✅ | – |
| EE | Estonia | e-Business Register | Registrikood | ✅ | – |
| FI | Finland | YTJ | Y-tunnus | ✅ | – |
| FR | France | Recherche d'entreprises (SIRENE) | SIREN / SIRET | ✅ | – |
| GB | United Kingdom | Companies House | Company number | ✅ | [free](https://developer.company-information.service.gov.uk/) |
| LT | Lithuania (beta) | Register of Legal Entities (open data) | Juridinio asmens kodas | ✅ | – |
| LV | Latvia | Register of Enterprises (open data) | Reģistrācijas numurs | ✅ | – |
| NO | Norway | Enhetsregisteret | Organisasjonsnummer | ✅ | – |
| PL | Poland | KRS | KRS number | – | – |
| RO | Romania | ANAF taxpayer register | CUI / CIF | – | – |
| SK | Slovakia | RPO | IČO | ✅ | – |
| 🌍 | Worldwide | GLEIF (Legal Entity Identifiers) | LEI | ✅ | – |
| 🇪🇺 | EU 27 + XI | VIES (VAT check) | VAT number | – | – |

Missing your country? Adding one is about 100 lines. [Here is how.](CONTRIBUTING.md#add-a-country)

## Connect your AI tool

The MCP server gives your assistant six tools: `lookup_company`, `search_companies`, `lookup_companies` (many at once), `lookup_lei`, `check_vat` and `list_countries`. All of them only read public data.

Every tool below runs the same command: **`npx -y company-registry mcp`**. Pick yours:

<details open>
<summary><b>Claude Code</b></summary>

```sh
claude mcp add company-registry -- npx -y company-registry mcp
```

Add `--scope user` to have it in every project.

</details>

<details>
<summary><b>Claude Desktop</b></summary>

Settings → Developer → Edit Config, then add:

```json
{
  "mcpServers": {
    "company-registry": {
      "command": "npx",
      "args": ["-y", "company-registry", "mcp"]
    }
  }
}
```

The file is `claude_desktop_config.json` in `~/Library/Application Support/Claude/` (macOS) or `%APPDATA%\Claude\` (Windows). Restart Claude Desktop afterwards.

</details>

<details>
<summary><b>OpenAI Codex</b> (CLI and IDE extension)</summary>

```sh
codex mcp add company-registry -- npx -y company-registry mcp
```

Or add to `~/.codex/config.toml`:

```toml
[mcp_servers.company-registry]
command = "npx"
args = ["-y", "company-registry", "mcp"]
```

</details>

<details>
<summary><b>Google Antigravity</b></summary>

```sh
agy mcp add company-registry -- npx -y company-registry mcp
```

Or add to `~/.gemini/config/mcp_config.json` (all workspaces) or `.agents/mcp_config.json` (one workspace):

```json
{
  "mcpServers": {
    "company-registry": {
      "command": "npx",
      "args": ["-y", "company-registry", "mcp"]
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
    "company-registry": {
      "command": "npx",
      "args": ["-y", "company-registry", "mcp"]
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
    "company-registry": {
      "command": "npx",
      "args": ["-y", "company-registry", "mcp"]
    }
  }
}
```

</details>

<details>
<summary><b>VS Code</b> (GitHub Copilot agent mode)</summary>

```sh
code --add-mcp '{"name":"company-registry","type":"stdio","command":"npx","args":["-y","company-registry","mcp"]}'
```

Or run **MCP: Add Server** from the Command Palette and choose a stdio command.

</details>

<details>
<summary><b>Windsurf</b></summary>

Add to `~/.codeium/windsurf/mcp_config.json`:

```json
{
  "mcpServers": {
    "company-registry": {
      "command": "npx",
      "args": ["-y", "company-registry", "mcp"]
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
    "company-registry": {
      "command": "npx",
      "args": ["-y", "company-registry", "mcp"],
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
    "company-registry": {
      "command": "npx",
      "args": ["-y", "company-registry", "mcp"]
    }
  }
}
```

</details>

<details>
<summary><b>Any other MCP client</b></summary>

It is a standard stdio server: command `npx`, arguments `-y company-registry mcp`. Or install it globally with `npm install -g company-registry` and run `company-registry mcp`.

Every release is also published to the [official MCP Registry](https://registry.modelcontextprotocol.io/) as `io.github.b33nthere/company-registry`, so clients that browse the registry can install it directly.

</details>

**Good to know:**

- **UK companies** need a [free Companies House key](https://developer.company-information.service.gov.uk/). Add `"env": { "COMPANIES_HOUSE_API_KEY": "your-key" }` to the server entry (Codex: an `[mcp_servers.company-registry.env]` table; CLIs: `--env COMPANIES_HOUSE_API_KEY=your-key`).
- **Windows:** if a client can't start `npx`, use `"command": "cmd"` with `"args": ["/c", "npx", "-y", "company-registry", "mcp"]`.

Then just ask: *"Is the Norwegian company 974760673 still active?"* or *"Check these five suppliers' VAT numbers."*

### Run it as a remote server (HTTP)

Tools like claude.ai connectors or ChatGPT need a URL instead of a command. The same server speaks MCP over Streamable HTTP:

```sh
npx -y company-registry mcp --http --port 3000      # http://127.0.0.1:3000/mcp
```

To host it for others, run it with `--host 0.0.0.0` behind HTTPS, use the [Dockerfile](Dockerfile), or deploy the [Cloudflare Worker example](examples/cloudflare-worker.mjs). It is stateless, checks the `Origin` header, and limits each IP to 60 requests a minute when it is reachable from outside (`--rate-limit` changes that).

## API reference

<details>
<summary><b>Functions</b></summary>

```ts
import { lookup, lookupMany, search, lookupLei, searchLei, checkVat, validateId, countries, createMemoryCache } from "company-registry";

await lookup("FR", "120 027 016");              // Company | null
await search("FI", "nokia", { limit: 5 });      // SearchResult[]
await lookupMany([{ country: "CZ", id: "00006947" }, { country: "NO", id: "974760673" }]);
await lookupLei("OW6OFBNCKXC4US5C7523");        // Company | null (worldwide)
await searchLei("Equinor");                     // SearchResult[]
await checkVat("CZ00006947");                   // { valid, name?, address?, ... }
validateId("FI", "0112038-9");                  // true (offline, no request)
countries();                                    // supported registers
```

`lookup` returns `null` when the register has no such company. Any other problem throws a `RegistryError`.
`lookupMany` never throws for one item: each result has `company` or `error`.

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
  userAgent: "my-app/1.0", // default: company-registry/<version> (+repo URL)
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
company-registry <country> <id>           look up one company (or <country><id> as one word)
company-registry search <country> <name>  search by name
company-registry vat <vat-id>             check an EU VAT number
company-registry lei <LEI or name>        global LEI register
company-registry batch [file]             look up a list (file or stdin)
company-registry validate <country> <id>  offline check-digit test
company-registry countries                list supported registers

--json  --csv  --limit <n>  --timeout <ms>  --version  --help
```

A batch file has one company per line, as `CZ 00006947`, `CZ,00006947` or `CZ00006947`. A header row, blank lines and `#` comments are skipped, so a two-column CSV export works as it is.

Exit codes: `0` all found or valid · `1` something not found or invalid · `2` error.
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
  - **LV:** shows dissolved companies as inactive, but cannot tell when a company is in liquidation. The portal reloads the data every day; for about an hour after that, a lookup that finds nothing answers `unavailable` instead of "not found".
  - **EE:** uses the register website's search endpoint, as there is no JSON API.
  - **PL:** covers companies (KRS), but not sole traders (CEIDG).
  - **LEI:** covers mostly firms active in financial markets.
- **Registers change.** If a lookup breaks, [tell us](https://github.com/b33nthere/company-registry/issues/new?template=register-changed.yml). A weekly CI job checks every register live.

## Contributing

New countries are the most valuable help. Start with [CONTRIBUTING.md](CONTRIBUTING.md) or pick a task from [GOOD_FIRST_ISSUES.md](GOOD_FIRST_ISSUES.md).

```sh
npm install && npm test   # offline unit tests
npm run test:live         # smoke test against the real registers
```

## License

[MIT](LICENSE). Register data belongs to the registers and follows their terms.
