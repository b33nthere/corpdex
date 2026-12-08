// Run after `npm run build`:  node examples/basic.mjs
import { checkVat, lookup, RegistryError, search, validateId } from "../dist/index.js";

// Offline: format and check digit only.
console.log("valid IČO?", validateId("CZ", "00006947"));

// Look up one company. Returns null if the register has no such ID.
const company = await lookup("NO", "974 760 673");
console.log(company?.name, "·", company?.status, "·", company?.address?.formatted);

// Search by name.
for (const hit of await search("FI", "nokia", { limit: 3 })) {
  console.log(hit.id, hit.name, hit.status);
}

// EU VAT number check through VIES.
const vat = await checkVat("CZ00006947");
console.log("VAT valid:", vat.valid, vat.name ?? "");

// Errors carry a machine-readable code.
try {
  await lookup("CZ", "12345678"); // wrong check digit, no request is made
} catch (e) {
  if (e instanceof RegistryError) console.log("error code:", e.code);
}
