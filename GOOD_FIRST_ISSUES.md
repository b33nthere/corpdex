# Good first issues

Ready-to-pick tasks. Comment on the matching GitHub issue (or open one) so nobody works on the same thing twice. [CONTRIBUTING.md](CONTRIBUTING.md) explains the setup.

## New countries

Each one is a single adapter file plus tests. Check that the API is free and allows automated use before you start.

1. **DK – Denmark (CVR).** The CVR register has a public API (`cvrapi.dk` is unofficial; the official one is the Danish Business Authority's distribution). Find the official, free route first. CVR number: 8 digits, mod 11.
2. **NL – Netherlands (KVK).** KVK has an API that needs a key. Kvk-nummer: 8 digits.
3. **BE – Belgium (KBO/BCE).** Public search plus open-data files. Enterprise number: 10 digits, mod 97.
4. **DE – Germany.** No free official per-company API yet. Research task: document the options (Handelsregister, Unternehmensregister, OffeneRegister) in an issue before writing code.
5. **SE – Sweden (Bolagsverket).** Bolagsverket has a newer value-added data API. Organisationsnummer: 10 digits, Luhn.
6. **LV – Latvia (Uzņēmumu reģistrs).** Open data on data.gov.lv. Registration number: 11 digits.
7. **LT – Lithuania (Registrų centras).** Open data. Juridinio asmens kodas: 9 digits.
8. **IE – Ireland (CRO).** CRO open services API needs a free key. Company number: up to 6 digits.
9. **CH – Switzerland (Zefix).** Zefix REST API. UID: `CHE-123.456.789`, mod 11.
10. **AT – Austria.** Research task: is there a free official API for the Firmenbuch? Document it in an issue.
11. **Validators only.** If an API is out of reach, adding just the offline validator for a country is still useful.

## Existing countries

12. **PL – sole traders (CEIDG).** Add CEIDG lookup by NIP, so sole traders work too (needs a free key).
13. **PL – better status.** Replace the heuristic in `src/adapters/pl.ts` with the documented fields for liquidation and bankruptcy.
14. **CZ – more legal forms.** `src/adapters/cz.ts` maps only about ten `pravniForma` codes. Add the rest from the ČSÚ code list.
15. **FR – more legal forms.** Same for INSEE "catégorie juridique" codes in `src/adapters/fr.ts`.
16. **FI – search ranking.** `search("FI", "nokia")` lists other companies before Nokia Oyj. Check the YTJ API for a better sort or filter.
17. **EE – official API.** The adapter uses the website's autocomplete endpoint. Find out whether the e-Business Register offers a stable JSON API and switch to it.
18. **SK – registration date and legal form.** Check which RPO fields are reliable and map more of them.

## Tooling and docs

19. **Caching example.** Show in `examples/` how to wrap `fetch` with a small in-memory cache.
20. **README in another language.** A short `docs/README.<lang>.md` for one of the supported countries.
21. **`--format csv` for search results** in the CLI.
22. **Python port.** A minimal Python package with the same data shape for two or three countries. Separate repository; open an issue to discuss first.
