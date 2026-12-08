import { RegistryError } from "../errors.js";
import type { Adapter, Company, CompanyStatus, SearchResult } from "../types.js";
import { isoDate, onlyDigits, tidy } from "../util.js";
import { isValidLvRegcode } from "../validators.js";

/**
 * Latvia: the Register of Enterprises (Uzņēmumu reģistrs) open data, served through the
 * CKAN API of the national open data portal data.gov.lv. Free, no key, CC0. Updated daily.
 */

const API = "https://data.gov.lv/dati/api/3/action/datastore_search";
const RESOURCE = "25e80bf3-f107-4ab4-89ef-251b5b9374e9";
const RESOURCE_API = "https://data.gov.lv/dati/api/3/action/resource_show";
const RELOAD_WINDOW_MS = 90 * 60_000;

interface UrRecord {
  regcode: number;
  name: string;
  type_text?: string;
  registered?: string | null;
  terminated?: string | null;
  /** " " = active, "L" = liquidated, "R" = removed after reorganisation. */
  closed?: string | null;
  address?: string | null;
  index?: number | null;
}

type Datastore = { result?: { records?: UrRecord[] } };

function statusOf(r: UrRecord): CompanyStatus {
  const closed = (r.closed ?? "").trim();
  if (closed || r.terminated) return "inactive";
  return "active";
}

const postal = (r: UrRecord) => (r.index ? `LV-${String(r.index).padStart(4, "0")}` : undefined);

function toCompany(r: UrRecord, now: Date): Company {
  const id = String(r.regcode);
  return tidy({
    country: "LV",
    id,
    idType: "Reģistrācijas numurs",
    name: r.name,
    status: statusOf(r),
    legalForm: r.type_text || undefined,
    address: r.address ? tidy({ formatted: [r.address, postal(r)].filter(Boolean).join(", "), postalCode: postal(r), country: "LV" }) : undefined,
    registeredOn: isoDate(r.registered),
    dissolvedOn: isoDate(r.terminated),
    source: { register: "Uzņēmumu reģistrs", url: `https://info.ur.gov.lv/#/data-search?regcode=${id}`, retrievedAt: now.toISOString() },
  } satisfies Company);
}

const url = (params: Record<string, string>) => `${API}?${new URLSearchParams({ resource_id: RESOURCE, ...params })}`;

export const lv: Adapter = {
  country: "LV",
  register: "Uzņēmumu reģistrs (Register of Enterprises of the Republic of Latvia)",
  registerUrl: "https://www.ur.gov.lv/",
  idType: "Reģistrācijas numurs",
  idExample: "40003000002",
  normalize(input) {
    const d = onlyDigits(input.replace(/^\s*LV/i, ""));
    return /^\d{11}$/.test(d) ? d : null;
  },
  validate: isValidLvRegcode,
  async lookup(id, { http, now }) {
    const res = await http<Datastore>(url({ filters: JSON.stringify({ regcode: Number(id) }), limit: "1" }));
    const hit = res?.result?.records?.[0];
    if (hit) return toCompany(hit, now);
    // The portal reloads the whole register every day, which takes a while. During the reload
    // a missing company may just not be loaded yet, so don't claim it doesn't exist.
    const meta = await http<{ result?: { last_modified?: string | null } }>(`${RESOURCE_API}?id=${RESOURCE}`);
    const modified = Date.parse(`${meta?.result?.last_modified ?? ""}Z`);
    if (Number.isFinite(modified) && now.getTime() - modified < RELOAD_WINDOW_MS) {
      throw new RegistryError("unavailable", "(the Latvian open data is being reloaded, try again in an hour)", "LV");
    }
    return null;
  },
  async search(query, { http }, limit): Promise<SearchResult[]> {
    // Full-text search ranks old, dissolved branches high, so fetch more and put active companies first.
    const res = await http<Datastore>(url({ q: query, limit: String(Math.min(limit * 5, 100)) }));
    const rows = (res?.result?.records ?? []).map((r) => tidy({ country: "LV", id: String(r.regcode), name: r.name, status: statusOf(r) }));
    return [...rows.filter((r) => r.status === "active"), ...rows.filter((r) => r.status !== "active")].slice(0, limit);
  },
};
