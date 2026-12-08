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
