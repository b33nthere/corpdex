# Changelog

All notable changes to this project are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [semantic versioning](https://semver.org/).

## [Unreleased]

## [0.4.0]

### Added

- Ireland (`IE`): lookup by company number and search by name in the open data of the Companies Registration Office. Free, no key.
- `validators.isValidIeCompanyNumber()`: format check for Irish company numbers.

### Changed

- Name comparison treats Irish and British legal forms written in full like their abbreviations, so `Example DAC` matches `EXAMPLE DESIGNATED ACTIVITY COMPANY`.

## [0.3.0]

### Added

- `validators.isValidPtNipc()`: Portuguese NIPC check digit, contributed by @SamDevlab.
- `validators.isValidItVat()`: Italian partita IVA check digit, contributed by @SamDevlab.
- Switzerland: names for all eCH-0097 v5.0 legal-form codes, contributed by @SamDevlab.

### Changed

- Poland: liquidation and bankruptcy are read from the explicit KRS section 6 fields. A cancelled or ended liquidation and a completed bankruptcy no longer show as `in-liquidation`. Contributed by @SamDevlab.
- Latvia: a lookup also checks the official liquidation and insolvency datasets of the Register of Enterprises. If those datasets are unavailable, the status from the main register is kept. Contributed by @SamDevlab.

## [0.2.2]

### Added

- `--trust-proxy` for `corpdex mcp --http`: behind a reverse proxy, rate-limit each client by its `X-Forwarded-For` address.
- Render Blueprint (`render.yaml`) for hosting the MCP server, and a free hosted instance at `https://corpdex.onrender.com/mcp`.
- Privacy policy for the hosted server (`PRIVACY.md`).
- Website: https://b33nthere.github.io/corpdex/
- Traditional Chinese introduction (`docs/README.zh-TW.md`), contributed by @lb1192176991-lab.

### Changed

- The sanctions lists are parsed row by row: loading them takes about 250 MB of memory instead of 800 MB, and a quarter of the CPU time.
- MCP tool descriptions say what each tool returns, which errors to expect, which countries it covers and when to use another tool. Tool titles are also set in `annotations.title`.
- The HTTP server's rate limiter forgets an address a minute after its window started.

## [0.2.1]

### Added

- Claude Code plugin (`/plugin install corpdex --marketplace b33nthere/corpdex`): the MCP server plus a skill that tells Claude when and how to verify a company.

### Fixed

- OFAC sanctions programmes are shown as a list ("FTO, SDGT").

## [0.2.0]

### Added

- Sanctions screening in `verify()`: the EU, UN and OFAC (SDN) lists, from their official sources, entities only. A name match is a `warn`, a registration-number match a `fail`. Also `checkSanctions()` and `corpdex sanctions <name>`.
- Czech insolvency check in `verify()` through the ISIR web service of the Ministry of Justice. Also `checkCzInsolvency()`.
- `corpdex verify-batch [file]`: verify a supplier list from a CSV file or stdin, with a text, CSV or JSON report.
- The checks inside `verify()` now run in parallel.

## [0.1.0]

### Added

- Lookup by national ID for CH (UID register), CZ (ARES), EE (e-Business Register), FI (YTJ), FR (Recherche d'entreprises), GB (Companies House), IL (Registrar of Companies), LT (Register of Legal Entities), LV (Register of Enterprises), NO (Enhetsregisteret), PL (KRS), RO (ANAF), SK (RPO) and TW (GCIS).
- Search by name for CH, CZ, EE, FI, FR, GB, IL, LT, LV, NO, SK and TW, with results sorted by how well the name matches.
- `verify()`, `corpdex verify` and the MCP tool `verify_company`: one call checks register, status, name, EU VAT number and LEI, with a pass / warn / fail verdict.
- `findLei()`: the LEI of a company, by its national ID.
- MCP prompts `verify_supplier`, `find_company` and `check_invoice`.
- Worldwide lookup and name search in the GLEIF LEI register (`lookupLei`, `searchLei`).
- Optional cache (`cache` option, `createMemoryCache`), on by default in the MCP server.
- Full official legal-form code lists for CZ (ČSÚ) and FR (INSEE).
- `lookupMany` for lists of companies, with limited concurrency and per-item errors.
- Automatic retries with backoff for HTTP 429, 502, 503, 504 and network errors (`retries`, `retryDelayMs`).
- EU VAT number check through VIES.
- Offline ID validation with check digits.
- Command-line tool `corpdex`, with `lei`, `batch` (table, CSV or JSON) and one-word ids like `CZ12345679`.
- MCP server, started with `corpdex mcp` (or `corpdex-mcp`), over stdio or Streamable HTTP (`--http`, with Origin checks and per-IP rate limiting). `createMcpHttpHandler` runs it on Cloudflare Workers, Deno or Bun; a Dockerfile is included.
- `server.json` for the official MCP Registry and a tag-triggered release workflow (npm with provenance, MCP Registry).
- MCP tools `verify_company`, `lookup_company`, `search_companies`, `lookup_companies`, `lookup_lei`, `check_vat` and `list_countries`, all marked read-only and returning structured content.
