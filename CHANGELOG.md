# Changelog

All notable changes to this project are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [semantic versioning](https://semver.org/).

## [Unreleased]

## [0.1.0]

### Added

- Lookup by national ID for CZ (ARES), EE (e-Business Register), FI (YTJ), FR (Recherche d'entreprises), GB (Companies House), NO (Enhetsregisteret), PL (KRS) and SK (RPO).
- Search by name for every country except PL.
- EU VAT number check through VIES.
- Offline ID validation with check digits.
- Command-line tool `company-registry`.
- MCP server `company-registry-mcp` with the tools `lookup_company`, `search_companies`, `check_vat` and `list_countries`.
