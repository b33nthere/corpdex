import { cached, type Cache } from "./cache.js";
import { RegistryError } from "./errors.js";
import { createHttp, type HttpOptions } from "./http.js";
import type { Company, CompanyStatus, SearchResult } from "./types.js";
import { join, tidy } from "./util.js";
import { isValidLei } from "./validators.js";

/**
 * GLEIF, the Global Legal Entity Identifier Foundation: the worldwide LEI register used by
 * banks and regulators. Free, no key, CC0. Covers ~3 million legal entities in 200+ jurisdictions,
 * mostly companies that trade in financial markets.
 */

const API = "https://api.gleif.org/api/v1/lei-records";

export interface LeiOptions extends Omit<HttpOptions, "country"> {
  now?: Date;
  cache?: Cache;
}

interface GleifAddress {
  addressLines?: string[];
  city?: string;
  postalCode?: string | null;
  country?: string;
}

interface GleifRecord {
  id: string;
  attributes: {
    lei: string;
    entity: {
      legalName: { name: string };
      legalAddress?: GleifAddress;
      registeredAs?: string | null;
      registeredAt?: { id?: string | null } | null;
      jurisdiction?: string | null;
      legalForm?: { id?: string | null; other?: string | null } | null;
      status?: string;
    };
    registration?: { status?: string };
  };
}

const statusOf = (r: GleifRecord): CompanyStatus =>
  r.attributes.entity.status === "ACTIVE" ? "active" : r.attributes.entity.status === "INACTIVE" ? "inactive" : "unknown";

function toCompany(r: GleifRecord, now: Date): Company {
  const e = r.attributes.entity;
  const a = e.legalAddress;
  const street = join(a?.addressLines ?? [], ", ");
  const country = (e.jurisdiction ?? a?.country ?? "").slice(0, 2).toUpperCase();
  return tidy({
    country,
    id: r.attributes.lei,
    idType: "LEI",
    name: e.legalName.name,
    status: statusOf(r),
    legalForm: e.legalForm?.other || undefined,
    address: a?.city
      ? tidy({
          formatted: join([street, join([a.postalCode, a.city]), a.country], ", "),
          street: street || undefined,
          city: a.city,
          postalCode: a.postalCode ?? undefined,
          country: a.country ?? country,
        })
      : undefined,
    otherIds: tidy({
      "National ID": e.registeredAs ?? undefined,
      "LEI registration": r.attributes.registration?.status,
    }) as Record<string, string>,
    source: { register: "GLEIF", url: `https://search.gleif.org/#/record/${r.attributes.lei}`, retrievedAt: now.toISOString() },
  } satisfies Company);
}

const http = (o: LeiOptions) => createHttp({ ...o, country: "LEI" });
const H = { headers: { accept: "application/vnd.api+json" } };

/** Normalize an LEI ("5493 00..." → upper case, no spaces). `null` if it can't be one. */
export function normalizeLei(input: string): string | null {
  const s = String(input).replace(/[\s-]/g, "").toUpperCase();
  return /^[0-9A-Z]{20}$/.test(s) ? s : null;
}

/** Look up a Legal Entity Identifier in the GLEIF register. `null` if no such LEI exists. */
export async function lookupLei(input: string, options: LeiOptions = {}): Promise<Company | null> {
  const lei = normalizeLei(input);
  if (!lei || !isValidLei(lei)) throw new RegistryError("invalid-id", "Expected a 20-character LEI, e.g. 5493001KJTIIGC8Y1R12.", "LEI");
  return cached(options.cache, `lei:${lei}`, async () => {
    const res = await http(options)<{ data: GleifRecord }>(`${API}/${lei}`, H);
    return res ? toCompany(res.data, options.now ?? new Date()) : null;
  });
}

/** Search the GLEIF register by name, worldwide. */
export async function searchLei(query: string, options: LeiOptions & { limit?: number } = {}): Promise<SearchResult[]> {
  const q = String(query).trim();
  if (q.length < 2) return [];
  const limit = Math.max(1, Math.min(options.limit ?? 10, 50));
  const params = new URLSearchParams({ "filter[fulltext]": q, "page[size]": String(limit) });
  const res = await cached(options.cache, `lei-search:${limit}:${q.toLowerCase()}`, () => http(options)<{ data: GleifRecord[] }>(`${API}?${params}`, H));
  return (res?.data ?? []).map((r) =>
    tidy({
      country: (r.attributes.entity.jurisdiction ?? r.attributes.entity.legalAddress?.country ?? "").slice(0, 2).toUpperCase(),
      id: r.attributes.lei,
      name: r.attributes.entity.legalName.name,
      status: statusOf(r),
      city: r.attributes.entity.legalAddress?.city,
    }),
  );
}

/**
 * Find the LEI of a company by its national register ID (e.g. "CZ", "45274649").
 * `null` if it has none: most small companies don't.
 */
export async function findLei(country: string, nationalId: string, options: LeiOptions = {}): Promise<Company | null> {
  const cc = String(country).trim().toUpperCase();
  const id = String(nationalId).trim();
  if (!/^[A-Z]{2}$/.test(cc) || !id) throw new RegistryError("invalid-id", "Expected a country code and a national ID.", "LEI");
  const params = new URLSearchParams({ "filter[entity.registeredAs]": id, "page[size]": "10" });
  const res = await cached(options.cache, `lei-national:${cc}:${id}`, () => http(options)<{ data: GleifRecord[] }>(`${API}?${params}`, H));
  const match = (res?.data ?? []).find((r) => {
    const e = r.attributes.entity;
    return (e.jurisdiction ?? "").slice(0, 2).toUpperCase() === cc || e.legalAddress?.country?.toUpperCase() === cc;
  });
  return match ? toCompany(match, options.now ?? new Date()) : null;
}
