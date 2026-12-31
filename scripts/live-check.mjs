// Smoke test against the real registers. Run with `npm run test:live`.
// Uses public bodies and large listed companies, so no personal data is involved.
import { checkVat, lookup, lookupLei, search, searchLei } from "../dist/index.js";

const LOOKUPS = [
  ["CH", "CHE-105.909.036"], // Nestlé AG
  ["CZ", "00006947"],   // Ministry of Finance
  ["EE", "70000310"],   // Centre of Registers and Information Systems
  ["FI", "0112038-9"],  // Nokia Oyj
  ["FR", "120027016"],  // INSEE
  ["IE", "104547"],     // Ryanair DAC
  ["LT", "124110246"],  // State Enterprise Centre of Registers
  ["LV", "40008234596"], // a registered association in Riga
  ["NO", "974760673"],  // Register Centre in Brønnøysund
  ["PL", "0000028860"], // ORLEN S.A.
  ["RO", "1590082"],    // OMV Petrom SA
  ["SK", "00166197"],   // Statistical Office of the Slovak Republic
];
const SEARCHES = [["CH", "Nestlé"], ["CZ", "ministerstvo"], ["EE", "registrite"], ["FI", "nokia"], ["FR", "insee"], ["IE", "ryanair"], ["LT", "Registrų centras"], ["LV", "Latvijas"], ["NO", "brønnøysund"], ["SK", "štatistický"]];

if (process.env.COMPANIES_HOUSE_API_KEY) LOOKUPS.push(["GB", "00102498"]);
const options = { apiKeys: { GB: process.env.COMPANIES_HOUSE_API_KEY } };

// Registers marked beta in the README: reported, but they don't fail the run.
const BETA = ["LT"];

let failed = 0;
async function check(label, fn) {
  try {
    const out = await fn();
    console.log(`ok    ${label}  ${out}`);
  } catch (e) {
    const beta = BETA.some((cc) => label.includes(` ${cc} `));
    if (!beta) failed++;
    console.log(`${beta ? "warn" : "FAIL"}  ${label}  ${e?.code ?? ""} ${e?.message ?? e}`);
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
await check("lei OW6OFBNCKXC4US5C7523", async () => {
  const c = await lookupLei("OW6OFBNCKXC4US5C7523");
  if (!c?.name) throw new Error("not found");
  return `${c.name} (${c.status})`;
});
await check('lei search "Equinor"', async () => {
  const r = await searchLei("Equinor", { limit: 3 });
  if (!r.length) throw new Error("no results");
  return `${r.length} results`;
});
await check("vat CZ00006947", async () => {
  const v = await checkVat("CZ00006947");
  if (!v.valid) throw new Error("reported invalid");
  return "valid";
});

console.log(failed ? `\n${failed} check(s) failed` : "\nall registers answered");
process.exit(failed ? 1 : 0);
