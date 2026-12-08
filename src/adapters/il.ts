import type { Adapter, Company, CompanyStatus, SearchResult } from "../types.js";
import { join, onlyDigits, tidy } from "../util.js";
import { isValidIlCompanyNumber } from "../validators.js";

/**
 * Israel: the Registrar of Companies (רשם החברות, Israel Corporations Authority), published as
 * open data on data.gov.il through its CKAN API. Free, no key. Updated regularly.
 */

const API = "https://data.gov.il/api/3/action/datastore_search";
const RESOURCE = "f004176c-b85f-4542-8901-7b3176f9a054";

/** Field names are Hebrew in the dataset. */
const F = {
  number: "מספר חברה",
  name: "שם חברה",
  english: "שם באנגלית",
  type: "סוג תאגיד",
  status: "סטטוס חברה",
  founded: "תאריך התאגדות",
  city: "שם עיר",
  street: "שם רחוב",
  house: "מספר בית",
  zip: "מיקוד",
  country: "מדינה",
} as const;

type Row = Record<string, string | number | null | undefined>;
type Datastore = { result?: { records?: Row[] } };

const str = (v: Row[string]) => (v === null || v === undefined || String(v).trim() === "" ? undefined : String(v).trim());
/** The dataset writes the Hebrew abbreviation mark (בע"מ) as "~". */
const heb = (v: Row[string]) => str(v)?.replace(/~/g, '"');

/** Statuses as the register writes them. */
function statusOf(s = ""): CompanyStatus {
  if (s === "פעילה") return "active"; // active
  if (s.startsWith("בפרוק")) return "in-liquidation"; // being wound up (voluntarily or by court)
  if (/^(מחוסלת|מחוקה|חיסול)/.test(s)) return "inactive"; // wound up, struck off, merged
  return "unknown";
}

/** "13/02/1944" → "1944-02-13". */
const ilDate = (s: string | undefined) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s ?? "");
  return m ? `${m[3]}-${m[2]}-${m[1]}` : undefined;
};

const url = (params: Record<string, string>) => `${API}?${new URLSearchParams({ resource_id: RESOURCE, ...params })}`;

function toCompany(r: Row, id: string, source: string, now: Date): Company {
  const street = join([heb(r[F.street]), str(r[F.house])]);
  const city = heb(r[F.city]);
  const zip = str(r[F.zip]);
  const english = str(r[F.english]);
  return tidy({
    country: "IL",
    id,
    idType: "מספר חברה (company number)",
    name: heb(r[F.name]) ?? english ?? "",
    status: statusOf(str(r[F.status])),
    legalForm: heb(r[F.type]),
    address: city
      ? tidy({ formatted: join([street, join([city, zip]), heb(r[F.country])], ", "), street: street || undefined, city, postalCode: zip, country: "IL" })
      : undefined,
    otherIds: english ? { "Name in English": english } : undefined,
    registeredOn: ilDate(str(r[F.founded])),
    source: { register: "Israeli Registrar of Companies (data.gov.il)", url: source, retrievedAt: now.toISOString() },
  } satisfies Company);
}

export const il: Adapter = {
  country: "IL",
  register: "Registrar of Companies, Israel Corporations Authority (open data)",
  registerUrl: "https://www.gov.il/en/departments/israeli_corporations_authority",
  idType: "מספר חברה (company number)",
  idExample: "520013954",
  normalize(input) {
    const d = onlyDigits(input.replace(/^\s*IL/i, ""));
    return /^\d{9}$/.test(d) ? d : null;
  },
  validate: isValidIlCompanyNumber,
  async lookup(id, { http, now }) {
    const u = url({ filters: JSON.stringify({ [F.number]: Number(id) }), limit: "1" });
    const hit = (await http<Datastore>(u))?.result?.records?.[0];
    return hit ? toCompany(hit, id, u, now) : null;
  },
  async search(query, { http }, limit): Promise<SearchResult[]> {
    const res = await http<Datastore>(url({ q: query, limit: String(Math.min(limit * 3, 100)) }));
    // Show the English name too, so searches in English find and rank the right company.
    return (res?.result?.records ?? []).map((r) => {
      const hebrew = heb(r[F.name]);
      const english = str(r[F.english]);
      const name = hebrew && english ? `${hebrew} (${english})` : (hebrew ?? english ?? "");
      return tidy({ country: "IL", id: String(r[F.number]).padStart(9, "0"), name, status: statusOf(str(r[F.status])), city: heb(r[F.city]) });
    });
  },
};
