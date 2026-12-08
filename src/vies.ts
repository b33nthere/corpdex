import { RegistryError } from "./errors.js";
import { createHttp, type HttpOptions } from "./http.js";
import type { VatCheck } from "./types.js";

/** EU VAT validation through VIES, the European Commission's service. Free, no key. */

const API = "https://ec.europa.eu/taxation_customs/vies/rest-api/ms";

/** VIES member state codes. Greece is "EL", Northern Ireland is "XI". */
export const VIES_COUNTRIES = [
  "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "EL", "ES", "FI", "FR", "HR", "HU",
  "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK", "XI",
];

/** Split "CZ 1234 5679" / "gr123456789" into `{ country: "CZ", number: "12345679" }`. */
export function parseVatId(input: string): { country: string; number: string } | null {
  const s = input.replace(/[\s.\-]/g, "").toUpperCase();
  const m = /^([A-Z]{2})([0-9A-Z+*]{2,13})$/.exec(s);
  if (!m) return null;
  const country = m[1] === "GR" ? "EL" : m[1]!;
  return VIES_COUNTRIES.includes(country) ? { country, number: m[2]! } : null;
}

interface ViesResponse {
  isValid: boolean;
  userError?: string;
  name?: string;
  address?: string;
  vatNumber?: string;
}

const clean = (s: string | undefined) => (s && s.trim() !== "---" ? s.replace(/\s*\n\s*/g, ", ").trim() : undefined);

export interface VatOptions extends HttpOptions {
  now?: Date;
}

/**
 * Ask VIES whether an EU VAT number is valid right now.
 * Throws `RegistryError` "invalid-id" for malformed input (nothing is sent),
 * "unavailable" / "rate-limited" when the national service behind VIES is down.
 */
export async function checkVat(input: string, options: VatOptions = {}): Promise<VatCheck> {
  const parsed = parseVatId(input);
  if (!parsed) throw new RegistryError("invalid-id", "Expected an EU VAT number like CZ12345679.");
  const http = createHttp({ ...options, country: parsed.country });
  const res = await http<ViesResponse>(`${API}/${parsed.country}/vat/${encodeURIComponent(parsed.number)}`);
  if (!res) throw new RegistryError("unavailable", "VIES returned no data.", parsed.country);
  const err = res.userError ?? "";
  if (/MAX_CONCURRENT_REQ/.test(err)) throw new RegistryError("rate-limited", `(VIES: ${err})`, parsed.country);
  if (err && !["VALID", "INVALID"].includes(err)) throw new RegistryError("unavailable", `(VIES: ${err})`, parsed.country);
  const name = clean(res.name);
  const address = clean(res.address);
  return {
    valid: res.isValid === true,
    country: parsed.country,
    number: parsed.number,
    vatId: parsed.country + parsed.number,
    ...(name ? { name } : {}),
    ...(address ? { address } : {}),
    checkedAt: (options.now ?? new Date()).toISOString(),
  };
}
