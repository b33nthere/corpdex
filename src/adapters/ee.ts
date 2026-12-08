import type { Adapter, Company, CompanyStatus, SearchResult } from "../types.js";
import { onlyDigits, tidy } from "../util.js";
import { isValidEeRegistryCode } from "../validators.js";

/**
 * Estonia: e-Business Register (Centre of Registers and Information Systems).
 * Uses the search endpoint of the public register website, which needs no key.
 * The official XML/JSON API needs a contract; switching to the open data files is an open issue.
 */

const API = "https://ariregister.rik.ee/est/api/autocomplete";

interface EeHit {
  reg_code: number | string;
  name: string;
  status?: string;
  legal_address?: string;
  zip_code?: string;
  url?: string;
}

/** R = registered, L = in liquidation, N = bankrupt, K = deleted. */
function statusOf(h: EeHit): CompanyStatus {
  switch (h.status) {
    case "R":
      return "active";
    case "L":
    case "N":
      return "in-liquidation";
    case "K":
      return "inactive";
    default:
      return "unknown";
  }
}

const cityOf = (h: EeHit) => {
  // "Harju maakond, Tallinn, Kesklinna linnaosa, Sadama tn 25" → "Tallinn"
  const parts = (h.legal_address ?? "").split(",").map((s) => s.trim());
  return parts.length > 2 ? parts[1] : undefined;
};

function toCompany(h: EeHit, now: Date): Company {
  const id = String(h.reg_code).padStart(8, "0");
  return tidy({
    country: "EE",
    id,
    idType: "Registrikood",
    name: h.name,
    status: statusOf(h),
    address: h.legal_address
      ? tidy({ formatted: [h.legal_address, h.zip_code].filter(Boolean).join(", "), city: cityOf(h), postalCode: h.zip_code, country: "EE" })
      : undefined,
    source: { register: "e-Business Register (RIK)", url: h.url ?? `https://ariregister.rik.ee/eng/company/${id}`, retrievedAt: now.toISOString() },
  } satisfies Company);
}

export const ee: Adapter = {
  country: "EE",
  register: "e-Business Register (Centre of Registers and Information Systems)",
  registerUrl: "https://ariregister.rik.ee/",
  idType: "Registrikood",
  idExample: "12345678",
  normalize(input) {
    const d = onlyDigits(input);
    return /^\d{8}$/.test(d) ? d : null;
  },
  validate: isValidEeRegistryCode,
  async lookup(id, { http, now }) {
    const res = await http<{ data?: EeHit[] }>(`${API}?q=${id}`);
    const h = res?.data?.find((x) => String(x.reg_code).padStart(8, "0") === id);
    return h ? toCompany(h, now) : null;
  },
  async search(query, { http }, limit): Promise<SearchResult[]> {
    const res = await http<{ data?: EeHit[] }>(`${API}?q=${encodeURIComponent(query)}`);
    return (res?.data ?? []).slice(0, limit).map((h) =>
      tidy({ country: "EE", id: String(h.reg_code).padStart(8, "0"), name: h.name, status: statusOf(h), city: cityOf(h) }),
    );
  },
};
