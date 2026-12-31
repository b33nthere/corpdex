/**
 * Check-digit algorithms. Pure functions, no network.
 * Each one takes digits only (already normalized) and returns true/false.
 */

const digits = (s: string) => [...s].map(Number);

/** Weighted sum mod 11, the most common scheme in Europe. */
function mod11(nums: number[], weights: number[]): number {
  return nums.reduce((sum, d, i) => sum + d * (weights[i] ?? 0), 0) % 11;
}

/** Czech and Slovak IČO: 8 digits, weights 8…2. */
export function isValidIco(id: string): boolean {
  if (!/^\d{8}$/.test(id)) return false;
  const d = digits(id);
  const r = mod11(d.slice(0, 7), [8, 7, 6, 5, 4, 3, 2]);
  const check = (11 - r) % 10; // r=0 → 1, r=1 → 0
  return check === d[7];
}

/** Luhn, used by the French SIREN (9 digits). */
export function isValidLuhn(id: string): boolean {
  if (!/^\d+$/.test(id)) return false;
  let sum = 0;
  [...id].reverse().forEach((c, i) => {
    let n = Number(c);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  });
  return sum % 10 === 0;
}

/** Finnish Y-tunnus "1234567-8": weights 7,9,10,5,8,4,2. */
export function isValidYTunnus(id: string): boolean {
  const m = /^(\d{7})-(\d)$/.exec(id);
  if (!m) return false;
  const r = mod11(digits(m[1]!), [7, 9, 10, 5, 8, 4, 2]);
  if (r === 1) return false;
  return (r === 0 ? 0 : 11 - r) === Number(m[2]);
}

/** Norwegian organisasjonsnummer: 9 digits, weights 3,2,7,6,5,4,3,2. */
export function isValidOrgnr(id: string): boolean {
  if (!/^\d{9}$/.test(id)) return false;
  const d = digits(id);
  const r = mod11(d.slice(0, 8), [3, 2, 7, 6, 5, 4, 3, 2]);
  const check = r === 0 ? 0 : 11 - r;
  return check !== 10 && check === d[8];
}

/** Estonian registry code: 8 digits, two-pass weights. */
export function isValidEeRegistryCode(id: string): boolean {
  if (!/^\d{8}$/.test(id)) return false;
  const d = digits(id);
  let r = mod11(d.slice(0, 7), [1, 2, 3, 4, 5, 6, 7]);
  if (r === 10) {
    r = mod11(d.slice(0, 7), [3, 4, 5, 6, 7, 8, 9]);
    if (r === 10) r = 0;
  }
  return r === d[7];
}

/** Latvian registration number: 11 digits, weights 9,1,4,8,3,10,2,5,7,6, check = (3 - sum) mod 11. */
export function isValidLvRegcode(id: string): boolean {
  if (!/^\d{11}$/.test(id)) return false;
  const d = digits(id);
  const sum = d.slice(0, 10).reduce((s, x, i) => s + x * [9, 1, 4, 8, 3, 10, 2, 5, 7, 6][i]!, 0);
  const check = (((3 - (sum % 11)) % 11) + 11) % 11;
  return check === d[10];
}

/** Lithuanian legal entity code: 9 digits, two-pass mod 11 (weights 1–8, then 3–9,1). */
export function isValidLtCode(id: string): boolean {
  if (!/^\d{9}$/.test(id)) return false;
  const d = digits(id);
  let r = mod11(d.slice(0, 8), [1, 2, 3, 4, 5, 6, 7, 8]);
  if (r === 10) {
    r = mod11(d.slice(0, 8), [3, 4, 5, 6, 7, 8, 9, 1]);
    if (r === 10) r = 0;
  }
  return r === d[8];
}

/** Irish company number (CRO): 1 to 6 digits without leading zeros. It has no check digit, so this only checks the format. */
export function isValidIeCompanyNumber(id: string): boolean {
  return /^[1-9]\d{0,5}$/.test(id);
}

/** Swiss UID (CHE-123.456.789) as 9 digits: weights 5,4,3,2,7,6,5,4, check = 11 - r; 10 is never issued. */
export function isValidChUid(id: string): boolean {
  if (!/^\d{9}$/.test(id)) return false;
  const d = digits(id);
  const r = 11 - mod11(d.slice(0, 8), [5, 4, 3, 2, 7, 6, 5, 4]);
  const check = r === 11 ? 0 : r;
  return check !== 10 && check === d[8];
}

/** Romanian CUI/CIF: 2–10 digits; body padded to 9, weights 7,5,3,2,1,7,5,3,2, check = sum*10 mod 11 (10 → 0). */
export function isValidRoCui(id: string): boolean {
  if (!/^\d{2,10}$/.test(id)) return false;
  const d = digits(id.slice(0, -1).padStart(9, "0"));
  const sum = d.reduce((s, x, i) => s + x * [7, 5, 3, 2, 1, 7, 5, 3, 2][i]!, 0);
  const check = ((sum * 10) % 11) % 10;
  return check === Number(id.at(-1));
}

/**
 * Portuguese NIPC format and check digit (9 digits), weighted mod 11.
 * https://proderam2020.madeira.gov.pt/images/documentos/Candidaturas/ACAPORAMA/Guia_de_validacao_M19.2.2.i_32929.pdf#page=3
 * NIPC prefixes 5, 6, 8, 9: Decreto-Lei 129/98, art. 13(2).
 * https://diariodarepublica.pt/dr/legislacao-consolidada/decreto-lei/1998-34526475-48958575
 * Checks format and arithmetic, not assignment or registration.
 */
export function isValidPtNipc(id: string): boolean {
  if (id.length !== 9 || !/^[5689][0-9]{8}$/.test(id)) return false;
  const d = digits(id);
  const r = mod11(d.slice(0, 8), [9, 8, 7, 6, 5, 4, 3, 2]);
  return (r < 2 ? 0 : 11 - r) === d[8];
}

/**
 * Italian partita IVA: 11 digits, Luhn check digit.
 * Ministry of Finance decree 23 December 1976, no. 13813, art. 9:
 * https://def.finanze.it/DocTribFrontend/executePrintArticolo.do?codiceOrdinamento=200000900000000&id=%7B9BCC7F03-1710-4C43-8F59-C157797D746E%7D&idAttoNormativo=%7B8D93A450-E5FE-47FC-A6F0-F938769051BF%7D
 * Format and arithmetic only; this does not verify registration.
 */
export function isValidItVat(id: string): boolean {
  return id.length === 11 && /^[0-9]{11}$/.test(id) && id !== "00000000000" && isValidLuhn(id);
}

/** Legal Entity Identifier (ISO 17442): 20 characters, ISO 7064 MOD 97-10, remainder 1. */
export function isValidLei(id: string): boolean {
  if (!/^[0-9A-Z]{18}\d{2}$/.test(id)) return false;
  let r = 0;
  for (const ch of id) {
    const v = ch >= "A" ? ch.charCodeAt(0) - 55 : Number(ch);
    r = (r * (v > 9 ? 100 : 10) + v) % 97;
  }
  return r === 1;
}

/**
 * Taiwan unified business number (統一編號): 8 digits, weights 1,2,1,2,1,2,4,1, digit sums of the
 * products added up must be divisible by 5. If the 7th digit is 7, its product (28) may count as 1 or 0.
 */
export function isValidTwUbn(id: string): boolean {
  if (!/^\d{8}$/.test(id)) return false;
  const d = digits(id);
  const sum = d.reduce((s, x, i) => {
    const p = x * [1, 2, 1, 2, 1, 2, 4, 1][i]!;
    return s + Math.floor(p / 10) + (p % 10);
  }, 0);
  return sum % 5 === 0 || (d[6] === 7 && (sum + 1) % 5 === 0);
}

/** Israeli company number (מספר חברה): 9 digits, weights 1,2,1,2,… with digit sums, total divisible by 10. */
export function isValidIlCompanyNumber(id: string): boolean {
  if (!/^\d{9}$/.test(id)) return false;
  const sum = digits(id).reduce((s, x, i) => {
    const p = x * (i % 2 ? 2 : 1);
    return s + (p > 9 ? p - 9 : p);
  }, 0);
  return sum % 10 === 0;
}
