---
name: verify-company
description: Use when the user wants to check, vet or verify a company, supplier, customer or business partner, look up a company by its registration number (IČO, SIREN, Y-tunnus, company number, UID, KRS…), check an EU VAT number, screen a company against sanctions lists, or check the supplier on an invoice before paying it. Uses the corpdex MCP tools, which read official government registers.
---

# Verify a company with corpdex

The corpdex MCP server reads official government registers live. Use its tools instead of guessing or searching the web.

## Which tool

- **The user has a country and an ID** → `verify_company` (country, id, optionally the name and VAT number they were given). It checks the register, status, insolvency (CZ), name, VAT (VIES), sanctions (EU, UN, OFAC) and LEI in one call.
- **The user has only a name** → `search_companies` first. If several companies match, show them and ask which one. Never pick one yourself and never guess an ID.
- **Only facts, no verdict** → `lookup_company`. Several at once → `lookup_companies`.
- **A VAT number on its own** → `check_vat`.
- **A country corpdex doesn't cover** → `lookup_lei` searches the worldwide LEI register by name. Say that the national register isn't covered. `list_countries` shows what is.

## Reporting the result

- Start with the verdict: **pass**, **warn** ("needs a look") or **fail**, then one line per check that isn't a pass.
- A sanctions **name** match is a lead, not proof. Say which list and entry matched and that the user should confirm it is the same company. A match on the registration number is serious.
- A Czech insolvency `fail` means insolvency was declared (bankruptcy, reorganisation, debt relief). Give the case number and the ISIR link.
- If a service was down (VIES, ISIR, sanctions lists), say that the check couldn't be done and suggest trying later. Don't present it as a problem with the company.
- Cite the source URL from the result, so the user can check it in the register.

## Invoices

When the user pastes an invoice, take the supplier's country, registration number, name and VAT number from it and call `verify_company` with all four. A name or VAT number that doesn't match the register is the main warning sign of a fake invoice.
