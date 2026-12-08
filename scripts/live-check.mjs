// Smoke test against the real registers. Run with `npm run test:live`.
// Uses public bodies and large listed companies, so no personal data is involved.
import { checkVat, lookup, search } from "../dist/index.js";

const LOOKUPS = [
  ["CZ", "00006947"],   // Ministry of Finance
  ["EE", "70000310"],   // Centre of Registers and Information Systems
  ["FI", "0112038-9"],  // Nokia Oyj
  ["FR", "120027016"],  // INSEE
  ["NO", "974760673"],  // Register Centre in Brønnøysund
  ["PL", "0000028860"], // ORLEN S.A.
  ["SK", "00166197"],   // Statistical Office of the Slovak Republic
];
const SEARCHES = [["CZ", "ministerstvo"], ["EE", "registrite"], ["FI", "nokia"], ["FR", "insee"], ["NO", "brønnøysund"], ["SK", "štatistický"]];

if (process.env.COMPANIES_HOUSE_API_KEY) LOOKUPS.push(["GB", "00102498"]);
const options = { apiKeys: { GB: process.env.COMPANIES_HOUSE_API_KEY } };

let failed = 0;
async function check(label, fn) {
  try {
    const out = await fn();
    console.log(`ok    ${label}  ${out}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${label}  ${e?.code ?? ""} ${e?.message ?? e}`);
  }
}

for (const [cc, id] of LOOKUPS) {
  await check(`lookup ${cc} ${id}`, async () => {
    const c = await lookup(cc, id, options);
    if (!c?.name || c.status === "unknown") throw new Error(`unexpected result: ${JSON.stringify(c)}`);
    return `${c.name} (${c.status})`;
  });
}
for (const [cc, q] of SEARCHES) {
  await check(`search ${cc} "${q}"`, async () => {
    const r = await search(cc, q, { limit: 3 });
    if (!r.length) throw new Error("no results");
    return `${r.length} results, first: ${r[0].name}`;
  });
}
await check("vat CZ00006947", async () => {
  const v = await checkVat("CZ00006947");
  if (!v.valid) throw new Error("reported invalid");
  return "valid";
});

console.log(failed ? `\n${failed} check(s) failed` : "\nall registers answered");
process.exit(failed ? 1 : 0);
