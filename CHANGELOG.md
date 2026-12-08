# Changelog

All notable changes to this project are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [semantic versioning](https://semver.org/).

## [Unreleased]

## [0.1.0]

### Added

- Lookup by national ID for CH (UID register), CZ (ARES), EE (e-Business Register), FI (YTJ), FR (Recherche d'entreprises), GB (Companies House), LT (Register of Legal Entities), LV (Register of Enterprises), NO (Enhetsregisteret), PL (KRS), RO (ANAF) and SK (RPO).
- Search by name for CH, CZ, EE, FI, FR, GB, LT, LV, NO and SK, with results sorted by how well the name matches.
- Worldwide lookup and name search in the GLEIF LEI register (`lookupLei`, `searchLei`).
- Optional cache (`cache` option, `createMemoryCache`), on by default in the MCP server.
- Full official legal-form code lists for CZ (ČSÚ) and FR (INSEE).
- `lookupMany` for lists of companies, with limited concurrency and per-item errors.
- Automatic retries with backoff for HTTP 429, 502, 503, 504 and network errors (`retries`, `retryDelayMs`).
- EU VAT number check through VIES.
- Offline ID validation with check digits.
- Command-line tool `company-registry`, with `lei`, `batch` (table, CSV or JSON) and one-word ids like `CZ12345679`.
- MCP server, started with `company-registry mcp` (or `company-registry-mcp`), over stdio or Streamable HTTP (`--http`, with Origin checks and per-IP rate limiting). `createMcpHttpHandler` runs it on Cloudflare Workers, Deno or Bun; a Dockerfile is included.
- `server.json` for the official MCP Registry and a tag-triggered release workflow (npm with provenance, MCP Registry).
- MCP tools `lookup_company`, `search_companies`, `lookup_companies`, `lookup_lei`, `check_vat` and `list_countries`, all marked read-only and returning structured content.
