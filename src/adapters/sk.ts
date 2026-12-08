import type { Adapter, Company, CompanyStatus, SearchResult } from "../types.js";
import { current, isoDate, join, padDigits, tidy } from "../util.js";
import { isValidIco } from "../validators.js";

/** Slovakia: RPO (register of legal persons), run by the Statistical Office. Free, no key, CC BY 4.0. */

const API = "https://api.statistics.sk/rpo/v1/search";

interface Valued<T = string> {
  value: T;
  validFrom?: string;
  validTo?: string | null;
}

interface RpoEntity {
  identifiers?: Valued[];
  fullNames?: Valued[];
  addresses?: {
    formatedAddress?: string;
    street?: string;
    regNumber?: number;
    buildingNumber?: string;
    postalCodes?: string[];
    municipality?: { value?: string };
    validTo?: string | null;
  }[];
  legalForms?: { value?: { value?: string }; validTo?: string | null }[];
  establishment?: string;
  termination?: string;
}

const statusOf = (e: RpoEntity): CompanyStatus => (e.termination ? "inactive" : "active");

function toCompany(e: RpoEntity, id: string, now: Date): Company {
  const a = current(e.addresses);
  return tidy({
    country: "SK",
    id,
    idType: "IČO",
    name: current(e.fullNames)?.value ?? "",
    status: statusOf(e),
    legalForm: current(e.legalForms)?.value?.value,
    address: a
      ? tidy({
          formatted: a.formatedAddress ?? join([a.street, a.postalCodes?.[0], a.municipality?.value], ", "),
          street: join([a.street, join([a.regNumber, a.buildingNumber], "/")]) || undefined,
          city: a.municipality?.value,
          postalCode: a.postalCodes?.[0],
          country: "SK",
        })
      : undefined,
    registeredOn: isoDate(e.establishment),
    dissolvedOn: isoDate(e.termination),
    source: { register: "RPO", url: "https://rpo.statistics.sk/", retrievedAt: now.toISOString() },
  } satisfies Company);
}

export const sk: Adapter = {
  country: "SK",
  register: "RPO (Statistical Office of the Slovak Republic)",
  registerUrl: "https://rpo.statistics.sk/",
  idType: "IČO",
  idExample: "12345679",
  normalize: (input) => padDigits(input.replace(/^\s*SK/i, "").replace(/\s/g, ""), 8),
  validate: isValidIco,
  async lookup(id, { http, now }) {
    const res = await http<{ results?: RpoEntity[] }>(`${API}?identifier=${id}`);
    const e = res?.results?.find((r) => r.identifiers?.some((i) => i.value === id)) ?? res?.results?.[0];
    return e ? toCompany(e, id, now) : null;
  },
  async search(query, { http }, limit): Promise<SearchResult[]> {
    const res = await http<{ results?: RpoEntity[] }>(`${API}?fullName=${encodeURIComponent(query)}`);
    return (res?.results ?? []).slice(0, limit).map((e) =>
      tidy({
        country: "SK",
        id: current(e.identifiers)?.value ?? "",
        name: current(e.fullNames)?.value ?? "",
        status: statusOf(e),
        city: current(e.addresses)?.municipality?.value,
      }),
    );
  },
};
