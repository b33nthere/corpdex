# Contributing

Thanks for helping. The most useful contribution is **a new country**: every register you add makes the library useful to a whole new group of people. Fixes, docs and tests are just as welcome.

Pick something from [GOOD_FIRST_ISSUES.md](GOOD_FIRST_ISSUES.md) or open an issue first if you plan something big.

## Setup

```sh
git clone https://github.com/b33nthere/company-registry.git
cd company-registry
npm install
npm test
```

Node.js 20 or newer. No other tools needed.

## Project layout

```text
src/
  adapters/<cc>.ts   one file per country: normalize, validate, lookup, search
  adapters/index.ts  list of built-in adapters
  registry.ts        public lookup/search functions, picks the adapter
  http.ts            fetch wrapper: timeout, User-Agent, error mapping
  validators.ts      check-digit algorithms
  vies.ts            EU VAT check
  lei.ts             worldwide LEI register (GLEIF)
  cli.ts, mcp.ts     command line and MCP server
test/
  fixtures.ts        invented register responses, one block per country
  adapters.test.ts   one describe() per country
```

## Add a country

Look at `src/adapters/no.ts` (Norway) first: it is short and covers everything.

1. **Find the official register API.** It must be run by the government (or on its behalf), be free to use, and allow automated access. Note the licence and any rate limits. Paid aggregators and scraping of HTML pages are not accepted.
2. **Create `src/adapters/<cc>.ts`** and export an `Adapter`:
   - `normalize(input)` turns what people type (spaces, dashes, country prefix) into the canonical ID, or returns `null`.
   - `validate(id)` checks the check digit offline. Put the algorithm in `src/validators.ts` with a link to its specification. If the ID has no check digit, check the format only.
   - `lookup(id, ctx)` calls the register through `ctx.http` (never `fetch` directly) and returns a `Company`, or `null` when the register says the company does not exist. `ctx.http` handles timeouts and retries. It speaks JSON by default; for XML or SOAP registers use `rawBody` and `responseType: "text"` (see `src/adapters/ch.ts`).
   - `search(query, ctx, limit)` if the register has a name search.
   - Map the register's status to `active`, `in-liquidation`, `inactive` or `unknown`. If you are not sure, use `unknown`. Never guess.
   - Leave fields out when the register does not publish them.
3. **Register it** in `src/adapters/index.ts` (keep the list sorted).
4. **Add test data** to `test/fixtures.ts`: copy the *shape* of a real response, but **invent every value**. Use a made-up company name such as "Example Bakery Ltd" and an ID that passes the check digit but is not a real company. Never commit real responses.
5. **Write tests** in `test/adapters.test.ts`: normalize, validate (valid and invalid IDs), a full lookup, not-found, and every status you map.
6. **Add a row** to the table in `README.md` (a test checks this).
7. Run `npm test` and `npm run typecheck`, and if you can, try it live: `npm run build && node dist/bin.js <CC> <some real ID>`.

In the pull request, link the API documentation and say what you could not map.

## Rules

- **No runtime dependencies.** Node's built-in `fetch` and the standard library are enough.
- **No real personal data** in tests, fixtures or examples. Invent it.
- **No secrets.** API keys come from options or environment variables only.
- Keep it small and readable. Comments explain *why*, not *what*.
- Commit messages: short, imperative ("Add Danish CVR adapter").

## Reporting a broken register

Registers change their APIs without warning. If a lookup suddenly fails, open a "Register changed" issue with the country, the ID you tried (a public company is fine) and the error.
