# Good first issues

Ready-to-pick tasks. Comment on the matching GitHub issue (or open one) so nobody works on the same thing twice. [CONTRIBUTING.md](CONTRIBUTING.md) explains the setup.

## New countries

Each one is a single adapter file plus tests. Check that the API is official, free and allows automated use before you start.

1. **DK – Denmark (CVR).** The Danish Business Authority distributes CVR data to registered users. Find out whether a free, keyless route exists; otherwise build it as a "needs API key" adapter like GB. CVR number: 8 digits, mod 11.
2. **NL – Netherlands (KVK).** KVK has an API that needs a key. Kvk-nummer: 8 digits.
3. **BE – Belgium (KBO/BCE).** Public search plus open-data files that need a free registration. Enterprise number: 10 digits, mod 97.
4. **SE – Sweden (Bolagsverket).** The "valuable datasets" API needs free OAuth credentials. Organisationsnummer: 10 digits, Luhn.
5. **IE – Ireland (CRO).** The CRO open services API needs a free key. Company number: up to 6 digits.
6. **AU – Australia (ABN Lookup).** Free GUID key from the Australian Business Register. ABN: 11 digits, mod 89.
7. **NZ – New Zealand (NZBN).** Free key from the NZBN API. NZBN: 13 digits (GS1 check digit).
8. **HR – Croatia (sudreg).** The court register API needs free client credentials. OIB: 11 digits, ISO 7064 mod 11,10.
9. **DE – Germany.** No free official per-company API yet. Research task: document the options (Handelsregister, Unternehmensregister) in an issue before writing code.
10. **AT – Austria.** Research task: is there a free official API for the Firmenbuch? Document it in an issue.
11. **Validators only.** If an API is out of reach, adding just the offline check-digit validator for a country is still useful.

## Existing registers

12. **CH – search by name.** The UID web service has a `Search` operation. Work out the right SOAP envelope (eCH-0108 search parameters) and add `search` to `src/adapters/ch.ts`.
13. **CH – more legal forms.** Only the common eCH-0097 legal-form codes are translated. Add the rest.
14. **PL – sole traders (CEIDG).** Add CEIDG lookup by NIP, so sole traders work too (needs a free key).
15. **PL – better status.** Replace the heuristic in `src/adapters/pl.ts` with the documented fields for liquidation and bankruptcy.
16. **CZ / FR – more legal forms.** `cz.ts` and `fr.ts` map only the most common codes. Add the rest from the official code lists (ČSÚ, INSEE "catégorie juridique").
17. **FI – search ranking.** `search("FI", "nokia")` lists other companies before Nokia Oyj. Check the YTJ API for a better sort or filter.
18. **LT – addresses.** The Lithuanian open data has no addresses in the legal-entity model. Check whether another get.data.gov.lt dataset links addresses to `ja_kodas`.
19. **LV – liquidation status.** The Latvian open data only says "closed". Find a dataset or field that shows liquidation or insolvency in progress.
20. **EE – official API.** The adapter uses the website's autocomplete endpoint. Find out whether the e-Business Register offers a stable JSON API and switch to it.

## Tooling and docs

21. **Caching example.** Show in `examples/` how to wrap `fetch` with a small in-memory cache.
22. **README in another language.** A short `docs/README.<lang>.md` for one of the supported countries.
23. **MCP registry entry.** Add a `server.json` so the server can be listed in the official MCP registry.
24. **Python port.** A minimal Python package with the same data shape for two or three countries. Separate repository; open an issue to discuss first.
