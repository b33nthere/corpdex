<div align="center">

# company-registry

**Look up any company in its country's official business register, by its ID.**<br>
One API and one data shape for every country. Library, CLI and MCP server for AI assistants.

[![CI](https://github.com/b33nthere/company-registry/actions/workflows/ci.yml/badge.svg)](https://github.com/b33nthere/company-registry/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Node 20+](https://img.shields.io/badge/node-%E2%89%A520-339933)
![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)

[Quick start](#quick-start) · [Countries](#supported-countries) · [Use with Claude](#use-with-claude-mcp) · [API](#api-reference) · [Add your country](CONTRIBUTING.md#add-a-country)

<img src="docs/demo.svg" alt="Terminal: looking up the Czech Ministry of Finance by its ID and checking its VAT number" width="760">

</div>

## Why

Every country runs its own company register with its own API, ID format and field names. This package hides all of that:

- **Official sources only.** Data comes straight from government registers, not from scrapers or paid aggregators.
- **Same result everywhere.** Name, status, address, legal form and VAT number in one `Company` object, whatever the country.
- **Safe input.** IDs are cleaned up and their check digit is verified offline, before any request is sent.
- **Small.** Zero dependencies, one file per country.

## Quick start

**Command line**, no install needed:

```sh
npx company-registry CZ 00006947           # look up a company
npx company-registry search NO "bakeri"    # search by name
npx company-registry vat CZ00006947        # check an EU VAT number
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

## Supported countries

| Code | Country | Register | ID | Search | Key |
|---|---|---|---|:---:|:---:|
| CZ | Czechia | ARES | IČO | ✅ | – |
| EE | Estonia | e-Business Register | Registrikood | ✅ | – |
| FI | Finland | YTJ | Y-tunnus | ✅ | – |
| FR | France | Recherche d'entreprises (SIRENE) | SIREN / SIRET | ✅ | – |
| GB | United Kingdom | Companies House | Company number | ✅ | [free](https://developer.company-information.service.gov.uk/) |
| NO | Norway | Enhetsregisteret | Organisasjonsnummer | ✅ | – |
| PL | Poland | KRS | KRS number | – | – |
| SK | Slovakia | RPO | IČO | ✅ | – |
| EU | all 27 + XI | VIES (VAT check) | VAT number | – | – |

Missing your country? Adding one is about 100 lines. [Here is how.](CONTRIBUTING.md#add-a-country)

## Use with Claude (MCP)

Give Claude (or any MCP client) four tools: `lookup_company`, `search_companies`, `check_vat`, `list_countries`.

**Claude Code:**

```sh
claude mcp add company-registry -- npx -y -p company-registry company-registry-mcp
```

**Claude Desktop** (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "company-registry": {
      "command": "npx",
      "args": ["-y", "-p", "company-registry", "company-registry-mcp"]
    }
  }
}
```

Then ask: *"Is the Norwegian company 974760673 still active?"*

## API reference

<details>
<summary><b>Functions</b></summary>

```ts
import { lookup, search, checkVat, validateId, countries } from "company-registry";

await lookup("FR", "120 027 016");          // Company | null
await search("FI", "nokia", { limit: 5 });  // SearchResult[]
await checkVat("CZ00006947");               // { valid, name?, address?, ... }
validateId("FI", "0112038-9");              // true (offline, no request)
countries();                                // supported registers
```

`lookup` returns `null` when the register has no such company. Any other problem throws a `RegistryError`.

</details>

<details>
<summary><b>Options</b></summary>

Every function takes an optional last argument:

```ts
await lookup("GB", "00102498", {
  apiKeys: { GB: process.env.COMPANIES_HOUSE_API_KEY },
  timeoutMs: 5000,         // default 10000
  fetch: myFetch,          // custom fetch: proxy, cache, tests
  userAgent: "my-app/1.0", // default: company-registry/<version> (+repo URL)
});
```

</details>

<details>
<summary><b>The <code>Company</code> object</b></summary>

```ts
interface Company {
  country: string;          // "CZ"
  id: string;               // normalized national ID
  idType: string;           // "IČO", "SIREN", "Y-tunnus", ...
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
| `unsupported-operation` | This register has no name search (PL). |
| `needs-api-key` | Key missing or rejected (GB). |
| `rate-limited` | The register said slow down (HTTP 429). |
| `timeout` | No answer within `timeoutMs`. |
| `unavailable` | Register down or unexpected answer. |

</details>

<details>
<summary><b>CLI options and exit codes</b></summary>

```text
company-registry <country> <id>           look up one company
company-registry search <country> <name>  search by name
company-registry vat <vat-id>             check an EU VAT number
company-registry validate <country> <id>  offline check-digit test
company-registry countries                list supported registers

--json  --limit <n>  --timeout <ms>  --version  --help
```

Exit codes: `0` found or valid · `1` not found or invalid · `2` error.
For GB, set `COMPANIES_HOUSE_API_KEY`.

</details>

<details>
<summary><b>How it works</b></summary>

```text
"CZ 000 06 947"  →  adapter: normalize + check digit  →  ARES API  →  Company { ... }
                    (invalid? stop, no request)
```

Each country is one adapter file in [`src/adapters/`](src/adapters). It cleans up the ID, verifies it, calls the register through a shared HTTP helper (timeout, User-Agent, error mapping) and maps the answer to `Company`.

</details>

## Good to know

- **Privacy.** Requests go only to the official registers and VIES. No telemetry. Some register data is about people (sole traders, board members), so use it within the register's terms and your data-protection law.
- **Limits.** EE uses the register website's search endpoint, as there is no JSON API. PL covers companies (KRS) but not sole traders (CEIDG), and has no name search. Only common legal-form codes are translated.
- **Registers change.** If a lookup breaks, [tell us](https://github.com/b33nthere/company-registry/issues/new?template=register-changed.yml). A weekly CI job also checks every register live.

## Contributing

New countries are the most valuable help. Start with [CONTRIBUTING.md](CONTRIBUTING.md) or pick a task from [GOOD_FIRST_ISSUES.md](GOOD_FIRST_ISSUES.md).

```sh
npm install && npm test   # offline unit tests
npm run test:live         # smoke test against the real registers
```

## License

[MIT](LICENSE). Register data belongs to the registers and follows their terms.
