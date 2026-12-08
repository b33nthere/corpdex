import type { Adapter, Company, CompanyStatus, SearchResult } from "../types.js";
import { isoDate, join, onlyDigits, tidy } from "../util.js";
import { isValidYTunnus } from "../validators.js";

/** Finland: YTJ open data API by the Finnish Patent and Registration Office (PRH). Free, no key, CC BY 4.0. */

const API = "https://avoindata.prh.fi/opendata-ytj-api/v3/companies";

interface Described {
  type: string;
  endDate?: string | null;
  descriptions?: { languageCode: string; description: string }[];
}

interface YtjCompany {
  businessId: { value: string; registrationDate?: string };
  names?: { name: string; type: string; endDate?: string | null }[];
  companyForms?: Described[];
  companySituations?: { type: string; endDate?: string | null }[];
  registeredEntries?: (Described & { register: string })[];
  addresses?: {
    type: number;
    street?: string;
    buildingNumber?: string;
    entrance?: string;
    apartmentNumber?: string;
    postCode?: string;
    postOffices?: { city: string; languageCode: string }[];
  }[];
  website?: { url?: string };
  status?: string;
  endDate?: string | null;
}

/** "1" Finnish, "2" Swedish, "3" English. */
const describe = (d: Described | undefined, lang = "3") =>
  d?.descriptions?.find((x) => x.languageCode === lang)?.description ?? d?.descriptions?.[0]?.description;

function statusOf(c: YtjCompany): CompanyStatus {
  if (c.endDate || c.status === "5") return "inactive";
  // KONK = bankruptcy, SELTILA = liquidation, SANE = restructuring
  if (c.companySituations?.some((s) => !s.endDate && ["KONK", "SELTILA", "SANE"].includes(s.type))) return "in-liquidation";
  if (c.status === "2") return "active";
  return "unknown";
}

const nameOf = (c: YtjCompany) => (c.names?.find((n) => n.type === "1" && !n.endDate) ?? c.names?.[0])?.name ?? "";

function toCompany(c: YtjCompany, now: Date): Company {
  const a = c.addresses?.find((x) => x.type === 1) ?? c.addresses?.[0];
  const city = a?.postOffices?.find((p) => p.languageCode === "1")?.city ?? a?.postOffices?.[0]?.city;
  const street = join([a?.street, a?.buildingNumber, a?.entrance, a?.apartmentNumber]);
  const vatLiable = c.registeredEntries?.some((e) => e.register === "6" && !e.endDate);
  return tidy({
    country: "FI",
    id: c.businessId.value,
    idType: "Y-tunnus",
    name: nameOf(c),
    status: statusOf(c),
    legalForm: describe(c.companyForms?.find((f) => !f.endDate)),
    address: a
      ? tidy({ formatted: join([street, join([a.postCode, city])], ", "), street: street || undefined, city, postalCode: a.postCode, country: "FI" })
      : undefined,
    vatId: vatLiable ? `FI${onlyDigits(c.businessId.value)}` : undefined,
    registeredOn: isoDate(c.businessId.registrationDate),
    dissolvedOn: isoDate(c.endDate),
    website: c.website?.url || undefined,
    source: { register: "YTJ (PRH)", url: `https://tietopalvelu.ytj.fi/yritys/${c.businessId.value}`, retrievedAt: now.toISOString() },
  } satisfies Company);
}

export const fi: Adapter = {
  country: "FI",
  register: "YTJ – Finnish Business Information System (PRH)",
  registerUrl: "https://tietopalvelu.ytj.fi/",
  idType: "Y-tunnus",
  idExample: "1234567-1",
  normalize(input) {
    const d = onlyDigits(input);
    if (d.length < 7 || d.length > 8) return null;
    const full = d.padStart(8, "0");
    return `${full.slice(0, 7)}-${full[7]}`;
  },
  validate: isValidYTunnus,
  async lookup(id, { http, now }) {
    const res = await http<{ companies?: YtjCompany[] }>(`${API}?businessId=${id}`);
    const c = res?.companies?.find((x) => x.businessId.value === id);
    return c ? toCompany(c, now) : null;
  },
  // The API returns one fixed-size page in business-id order; keep all of it so the
  // registry's ranking can put the best match first. `limit` is applied there.
  async search(query, { http }): Promise<SearchResult[]> {
    const res = await http<{ companies?: YtjCompany[] }>(`${API}?name=${encodeURIComponent(query)}`);
    return (res?.companies ?? []).map((c) => {
      const a = c.addresses?.find((x) => x.type === 1);
      return tidy({ country: "FI", id: c.businessId.value, name: nameOf(c), status: statusOf(c), city: a?.postOffices?.find((p) => p.languageCode === "1")?.city });
    });
  },
};
