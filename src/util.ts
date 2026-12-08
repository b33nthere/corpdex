/** Helpers shared by adapters. */

/** Keep only digits. */
export const onlyDigits = (s: string) => s.replace(/\D/g, "");

/** Remove whitespace, dots and dashes, upper-case. */
export const compact = (s: string) => s.replace(/[\s.\-/]/g, "").toUpperCase();

/** "1-8" digit string → left-padded to `len`, or null if too long/empty. */
export function padDigits(s: string, len: number): string | null {
  if (!/^\d+$/.test(s) || s.length > len) return null;
  return s.padStart(len, "0");
}

/** Accepts "2001-06-11", "2001-06-11T…", "11.06.2001". Returns YYYY-MM-DD or undefined. */
export function isoDate(s: unknown): string | undefined {
  if (typeof s !== "string" || !s) return undefined;
  const iso = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  if (iso) return iso[1];
  const eu = /^(\d{2})\.(\d{2})\.(\d{4})/.exec(s);
  if (eu) return `${eu[3]}-${eu[2]}-${eu[1]}`;
  return undefined;
}

/** Join non-empty parts with a separator. */
export const join = (parts: unknown[], sep = " ") =>
  parts
    .filter((p) => p !== undefined && p !== null && String(p).trim() !== "")
    .map((p) => String(p).trim())
    .join(sep);

/** Drop keys whose value is undefined, so results stay tidy in JSON. */
export function tidy<T extends object>(obj: T): T {
  for (const k of Object.keys(obj) as (keyof T)[]) if (obj[k] === undefined) delete obj[k];
  return obj;
}

/** Last item of a time series that is still valid (no `validTo`), else the last one. */
export function current<T extends { validTo?: string | null }>(items: T[] | undefined): T | undefined {
  if (!items?.length) return undefined;
  return [...items].reverse().find((i) => !i.validTo) ?? items[items.length - 1];
}
