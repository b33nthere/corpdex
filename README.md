# company-registry

Look up a company in its country's **official government business register** by its national ID, and get the same clean data shape back for every country. Check EU VAT numbers too.

It works as a **TypeScript/JavaScript library**, a **command-line tool**, and an **MCP server**, so AI assistants like Claude can look up real companies instead of guessing.

- Data comes straight from the government registers. No scraping and no paid aggregators in between.
- Zero runtime dependencies. Node.js 20 or newer.
- IDs are checked offline (format and check digit) before any request is sent.
- One file per country, so adding a new country is a small, self-contained pull request.

```text
$ npx company-registry NO 923609016
EQUINOR ASA
  Status               active
  Organisasjonsnummer  923609016
  Legal form           Allmennaksjeselskap
  Address              Forusbeen 50, 4035 STAVANGER
  VAT                  NO923609016MVA
  Registered           1972-09-18
  Website              www.equinor.com
  Source               Enhetsregisteret (Brønnøysundregistrene) · https://virksomhet.brreg.no/oppslag/enheter/923609016
```

## How it works

```text
 your input          normalize + validate         official register API          one data shape
 "CZ 123 45 679"  →  "12345679", check digit OK  →  ARES (Czech Ministry  →  { name, status, address,
                     (no request if invalid)         of Finance)              legalForm, vatId, ... }
```

1. You pass a country code and an ID in whatever form people write it (spaces, dashes, a `CZ` prefix, a SIRET instead of a SIREN).
2. The country's **adapter** normalizes it and verifies the check digit. An invalid ID fails right away with `invalid-id`, without touching the network.
3. The adapter calls that country's public register API.
4. The answer is mapped to one `Company` object. Every country returns the same fields, and `source` tells you exactly where the data came from and when.

## Supported countries

| Country | Register | ID | Lookup | Search by name | API key |
|---|---|---|---|---|---|
| CZ | ARES (Ministry of Finance) | IČO, 8 digits | ✅ | ✅ | no |
| EE | e-Business Register (RIK) | Registrikood, 8 digits | ✅ | ✅ | no |
| FI | YTJ (Finnish Patent and Registration Office) | Y-tunnus, `1234567-1` | ✅ | ✅ | no |
| FR | API Recherche d'entreprises (INSEE SIRENE, RNE) | SIREN, 9 digits (SIRET and FR VAT accepted) | ✅ | ✅ | no |
| GB | Companies House | Company number, 8 characters | ✅ | ✅ | [free key](https://developer.company-information.service.gov.uk/) |
| NO | Enhetsregisteret (Brønnøysund Register Centre) | Organisasjonsnummer, 9 digits | ✅ | ✅ | no |
| PL | KRS (National Court Register) | KRS number, 10 digits | ✅ | – | no |
| SK | RPO (Statistical Office of the Slovak Republic) | IČO, 8 digits | ✅ | ✅ | no |
| EU | VIES (European Commission) | VAT number, e.g. `CZ12345679` | ✅ | – | no |

Your country is missing? See [Add a country](CONTRIBUTING.md#add-a-country). It is usually one file of about 100 lines.

## Install

```sh
npm install company-registry
```

Or run the CLI without installing: `npx company-registry --help`.

## Command line

```sh
company-registry CZ 00006947              # look up one company
company-registry search FI "kahvila"      # search by name
company-registry vat CZ00006947          # check an EU VAT number in VIES
company-registry validate NO 923609016    # offline check-digit test, no request
company-registry countries                # list supported registers
company-registry CZ 00006947 --json       # machine-readable output
```

Exit codes: `0` found / valid, `1` not found / invalid, `2` error (bad input, register unavailable, timeout).

For GB, set `COMPANIES_HOUSE_API_KEY` in your environment.

## Library

```ts
import { lookup, search, checkVat, validateId, RegistryError } from "company-registry";

const company = await lookup("NO", "923 609 016");
if (company) {
  console.log(company.name, company.status, company.address?.formatted);
} else {
  console.log("No company with this ID");
}

const hits = await search("CZ", "ministerstvo financí", { limit: 5 });

const vat = await checkVat("CZ00006947");
console.log(vat.valid, vat.name);

validateId("FI", "1234567-1"); // true, offline

try {
  await lookup("GB", "01234567"); // no API key given
} catch (e) {
  if (e instanceof RegistryError) console.log(e.code); // "needs-api-key"
}
```

`lookup` returns `null` when the register has no company with that ID. Everything else that goes wrong throws a `RegistryError`.

### Options

All functions take an optional last argument:

```ts
await lookup("GB", "01234567", {
  apiKeys: { GB: process.env.COMPANIES_HOUSE_API_KEY },
  timeoutMs: 5000,          // default 10000
  fetch: myFetch,           // custom fetch (proxy, caching, tests)
  userAgent: "my-app/1.0",  // default: company-registry/<version> (+repo URL)
});
```

### The data shape

```ts
interface Company {
  country: string;          // "CZ"
  id: string;               // normalized national ID
  idType: string;           // "IČO", "SIREN", "Y-tunnus", ...
  name: string;
  status: "active" | "in-liquidation" | "inactive" | "unknown";
  legalForm?: string;
  address?: { formatted: string; street?: string; city?: string; postalCode?: string; country: string };
  vatId?: string;           // when the register publishes it
  otherIds?: Record<string, string>;  // e.g. PL: { NIP, REGON }
  registeredOn?: string;    // YYYY-MM-DD
  dissolvedOn?: string;
  website?: string;
  source: { register: string; url: string; retrievedAt: string };
}
```

Fields a register does not publish are left out, never invented.

### Errors

`RegistryError.code` is one of:

| Code | Meaning |
|---|---|
| `invalid-id` | The ID has the wrong format or check digit. No request was made. |
| `unsupported-country` | No adapter for this country (yet). |
| `unsupported-operation` | The register has no name search (e.g. PL). |
| `needs-api-key` | The register needs a key (GB) or rejected it. |
| `rate-limited` | The register asked us to slow down (HTTP 429). |
| `timeout` | No answer within `timeoutMs`. |
| `unavailable` | The register is down or returned something unexpected. |

## MCP server (Claude and other AI assistants)

The package includes an MCP server with four tools: `lookup_company`, `search_companies`, `check_vat` and `list_countries`.

Add it to Claude Desktop (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "company-registry": {
      "command": "npx",
      "args": ["-y", "-p", "company-registry", "company-registry-mcp"],
      "env": { "COMPANIES_HOUSE_API_KEY": "optional, only for GB" }
    }
  }
}
```

Or in Claude Code:

```sh
claude mcp add company-registry -- npx -y -p company-registry company-registry-mcp
```

Then ask things like *"Is the Norwegian company 923609016 still active, and what is its VAT number?"*

The server speaks MCP over stdio (JSON-RPC 2.0) and has no dependencies of its own.

## Privacy and security

- The library talks only to the official register endpoints listed above, plus VIES. Nothing else, no telemetry.
- Requests carry a neutral User-Agent naming this project. You can override it.
- API keys are read from options or environment variables and are only sent to the register they belong to.
- Text from registers is stripped of terminal control characters before the CLI prints it.
- Tests run on invented companies with a fake `fetch`. They never call real registers.

Registers publish company data, but some of it is about people (sole traders, board members). Use it according to the register's terms and your local data protection law.

## Limitations

Being honest about what this does not do (yet):

- **EE** uses the public website's search endpoint of the e-Business Register, because the official open-data API is bulk files and SOAP. It works, but it is not a versioned API.
- **PL** covers the KRS (companies). Sole traders live in CEIDG, which is not supported yet. KRS has no name-search API, and its status detection is a heuristic.
- **GB** needs a free API key, so it is covered by tests but not by the live check in CI.
- Legal-form codes are translated for the most common forms only. Others show the register's own text or code.
- Registers change their APIs. If something breaks, [open an issue](https://github.com/b33nthere/company-registry/issues/new?template=register-changed.yml).

## Development

```sh
npm install
npm test            # unit tests, offline
npm run typecheck
npm run test:live   # smoke test against the real registers (needs internet)
```

## Contributing

New countries are the most useful contribution. [CONTRIBUTING.md](CONTRIBUTING.md) walks you through it step by step, and [GOOD_FIRST_ISSUES.md](GOOD_FIRST_ISSUES.md) lists ready-to-pick tasks.

## License

[MIT](LICENSE). The data belongs to the respective registers and is subject to their terms.
