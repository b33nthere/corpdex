import { RegistryError } from "../errors.js";
import type { Adapter, Address, Company, CompanyStatus, SearchResult } from "../types.js";
import { isoDate, join, tidy } from "../util.js";
import { isValidIeCompanyNumber } from "../validators.js";

/**
 * Ireland: the Companies Registration Office (CRO) open data, a daily snapshot served through
 * the CKAN API of opendata.cro.ie. Free, no key, CC BY 4.0.
 * https://opendata.cro.ie/dataset/companies
 */

const API = "https://opendata.cro.ie/api/3/action/datastore_search";
const RESOURCE = "3fef41bc-b8f4-4b10-8434-ce51c29b1bba";
const DATASET = "https://opendata.cro.ie/dataset/companies";
// The register holds over 830,000 records. Far fewer means the snapshot is being reloaded.
const MIN_RECORDS = 700_000;

interface CroRecord {
  company_num: number | string;
  company_name: string;
  company_status?: string | null;
  company_type?: string | null;
  company_reg_date?: string | null;
  comp_dissolved_date?: string | null;
  company_address_1?: string | null;
  company_address_2?: string | null;
  company_address_3?: string | null;
  company_address_4?: string | null;
  eircode?: string | null;
}

type Datastore = { result?: { records?: CroRecord[]; total?: number } };

/** "Strike Off Listed", "Liquidation stayed" and conversions stay `unknown`: neither clearly active nor gone. */
function statusOf(r: CroRecord): CompanyStatus {
  const s = (r.company_status ?? "").trim().toLowerCase();
  if (r.comp_dissolved_date) return "inactive";
  if (s === "normal") return "active";
  if (/^(liquidation|administration)( \(uk\))?$|^examinership$/.test(s)) return "in-liquidation";
  if (/^(dissolved|struck off|ceased|deleted|de-registered)\b/.test(s)) return "inactive";
  return "unknown";
}

const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

function addressOf(r: CroRecord): Address | undefined {
  const lines = [r.company_address_1, r.company_address_2, r.company_address_3, r.company_address_4].map(clean);
  if (!lines.some(Boolean) || /^no address given$/i.test(lines[0]!)) return undefined;
  const code = clean(r.eircode).replace(/\s/g, "").toUpperCase();
  const eircode = /^[A-Z0-9]{7}$/.test(code) ? `${code.slice(0, 3)} ${code.slice(3)}` : undefined;
  // The four lines have no fixed meaning (street, town and county move around), so they stay together.
  return tidy({ formatted: join([...lines, eircode], ", "), postalCode: eircode, country: "IE" });
}

function toCompany(r: CroRecord, now: Date): Company {
  const type = clean(r.company_type);
  const registered = isoDate(r.company_reg_date);
  return tidy({
    country: "IE",
    id: String(r.company_num),
    idType: "Company number",
    name: clean(r.company_name),
    status: statusOf(r),
    legalForm: type && type !== "Unknown" ? type : undefined,
    address: addressOf(r),
    // 1 January 1753 and 1901 are the register's placeholders for "date not known".
    registeredOn: registered && !/^(1753|1901)-01-01$/.test(registered) ? registered : undefined,
    dissolvedOn: isoDate(r.comp_dissolved_date),
    source: { register: "Companies Registration Office (CRO)", url: DATASET, retrievedAt: now.toISOString() },
  } satisfies Company);
}

const url = (params: Record<string, string>) => `${API}?${new URLSearchParams({ resource_id: RESOURCE, ...params })}`;

/** The register writes most legal forms in full, and its search needs every word to match. */
const LONG_FORMS: Record<string, string> = {
  ltd: "limited",
  dac: "designated activity company",
  plc: "public limited company",
  clg: "company limited by guarantee",
  uc: "unlimited company",
};
const expand = (query: string) =>
  query.trim().replace(/[\s,]+(ltd|dac|plc|clg|uc)\.?$/i, (_, form: string) => ` ${LONG_FORMS[form.toLowerCase()]}`);

export const ie: Adapter = {
  country: "IE",
  register: "Companies Registration Office (CRO)",
  registerUrl: "https://www.cro.ie/",
  idType: "Company number",
  idExample: "999999",
  normalize(input) {
    const m = /^(?:IE)?0*([1-9]\d{0,5})$/i.exec(input.replace(/[\s.-]/g, ""));
    return m ? m[1]! : null;
  },
  validate: isValidIeCompanyNumber,
  async lookup(id, { http, now }) {
    const res = await http<Datastore>(url({ filters: JSON.stringify({ company_num: Number(id) }), limit: "1" }));
    const hit = res?.result?.records?.[0];
    if (hit) return toCompany(hit, now);
    // The snapshot is replaced every day. Don't claim a company doesn't exist while it is incomplete.
    const all = await http<Datastore>(url({ limit: "0" }));
    if (!((all?.result?.total ?? 0) >= MIN_RECORDS)) {
      throw new RegistryError("unavailable", "(the Irish open data is incomplete right now, try again in an hour)", "IE");
    }
    return null;
  },
  async search(query, { http }, limit): Promise<SearchResult[]> {
    // Dissolved companies outnumber active ones, so fetch more and put active companies first.
    const res = await http<Datastore>(url({ q: JSON.stringify({ company_name: expand(query) }), limit: String(Math.min(limit * 5, 100)) }));
    const rows = (res?.result?.records ?? []).map((r) => tidy({ country: "IE", id: String(r.company_num), name: clean(r.company_name), status: statusOf(r) }));
    return [...rows.filter((r) => r.status === "active"), ...rows.filter((r) => r.status !== "active")].slice(0, limit);
  },
};
