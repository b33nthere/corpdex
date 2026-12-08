import type { Adapter, Company, CompanyStatus, SearchResult } from "../types.js";
import { isoDate, join, tidy } from "../util.js";

/**
 * United Kingdom: Companies House public data API. Free, but needs an API key:
 * register at https://developer.company-information.service.gov.uk/ and pass
 * `apiKeys: { GB: "…" }` (CLI: COMPANIES_HOUSE_API_KEY).
 */

const API = "https://api.company-information.service.gov.uk";

const LEGAL_FORMS: Record<string, string> = {
  ltd: "Private limited company",
  plc: "Public limited company",
  llp: "Limited liability partnership",
  "private-unlimited": "Private unlimited company",
  "private-limited-guarant-nsc": "Private company limited by guarantee",
  "limited-partnership": "Limited partnership",
};

interface ChCompany {
  company_number: string;
  company_name: string;
  company_status?: string;
  type?: string;
  date_of_creation?: string;
  date_of_cessation?: string;
  registered_office_address?: {
    address_line_1?: string;
    address_line_2?: string;
    locality?: string;
    postal_code?: string;
    country?: string;
  };
}

function statusOf(s: string | undefined): CompanyStatus {
  if (!s) return "unknown";
  if (["active", "open", "registered"].includes(s)) return "active";
  if (["liquidation", "receivership", "administration", "insolvency-proceedings", "voluntary-arrangement"].includes(s)) return "in-liquidation";
  if (["dissolved", "converted-closed", "removed", "closed"].includes(s)) return "inactive";
  return "unknown";
}

function toCompany(c: ChCompany, now: Date): Company {
  const a = c.registered_office_address;
  const street = join([a?.address_line_1, a?.address_line_2], ", ");
  return tidy({
    country: "GB",
    id: c.company_number,
    idType: "Company number",
    name: c.company_name,
    status: statusOf(c.company_status),
    legalForm: c.type ? (LEGAL_FORMS[c.type] ?? c.type) : undefined,
    address: a
      ? tidy({ formatted: join([street, a.locality, a.postal_code], ", "), street: street || undefined, city: a.locality, postalCode: a.postal_code, country: "GB" })
      : undefined,
    registeredOn: isoDate(c.date_of_creation),
    dissolvedOn: isoDate(c.date_of_cessation),
    source: { register: "Companies House", url: `https://find-and-update.company-information.service.gov.uk/company/${c.company_number}`, retrievedAt: now.toISOString() },
  } satisfies Company);
}

const auth = (key: string | undefined) => ({ authorization: `Basic ${Buffer.from(`${key ?? ""}:`).toString("base64")}` });

export const gb: Adapter = {
  country: "GB",
  register: "Companies House",
  registerUrl: "https://find-and-update.company-information.service.gov.uk/",
  idType: "Company number",
  idExample: "01234567",
  needsApiKey: true,
  normalize(input) {
    const s = input.replace(/\s/g, "").toUpperCase();
    if (/^\d{1,8}$/.test(s)) return s.padStart(8, "0");
    if (/^[A-Z]{2}\d{1,6}$/.test(s)) return s.slice(0, 2) + s.slice(2).padStart(6, "0");
    return null;
  },
  validate: (id) => /^(\d{8}|[A-Z]{2}\d{6})$/.test(id),
  async lookup(id, { http, apiKey, now }) {
    const c = await http<ChCompany>(`${API}/company/${id}`, { headers: auth(apiKey) });
    return c ? toCompany(c, now) : null;
  },
  async search(query, { http, apiKey }, limit): Promise<SearchResult[]> {
    const res = await http<{ items?: { company_number: string; title: string; company_status?: string; address?: { locality?: string } }[] }>(
      `${API}/search/companies?q=${encodeURIComponent(query)}&items_per_page=${limit}`,
      { headers: auth(apiKey) },
    );
    return (res?.items ?? []).map((i) =>
      tidy({ country: "GB", id: i.company_number, name: i.title, status: statusOf(i.company_status), city: i.address?.locality }),
    );
  },
};
