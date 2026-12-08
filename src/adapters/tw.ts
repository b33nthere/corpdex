import type { Adapter, Company, CompanyStatus, SearchResult } from "../types.js";
import { onlyDigits, tidy } from "../util.js";
import { isValidTwUbn } from "../validators.js";

/**
 * Taiwan: company registration open data of the Ministry of Economic Affairs (GCIS,
 * data.gcis.nat.gov.tw). Free, no key. Covers companies (公司); sole proprietorships and
 * partnerships (商業) are in a separate register and not included.
 */

const API = "https://data.gcis.nat.gov.tw/od/data/api";
/** "公司登記基本資料" by unified business number. */
const BASIC = "5F64D864-61CB-4D0D-8AD9-492047CC1EA6";
/** "公司登記關鍵字查詢" by name. */
const KEYWORD = "6BBA2268-1367-4B42-9CCA-BC17499EBE8C";

interface GcisCompany {
  Business_Accounting_NO: string;
  Company_Name: string;
  Company_Status_Desc?: string;
  Company_Location?: string;
  Company_Setup_Date?: string;
  Revoke_App_Date?: string;
  Register_Organization_Desc?: string;
}

/** Registration statuses as the register writes them. Unknown ones stay "unknown". */
function statusOf(desc = ""): CompanyStatus {
  if (/^核准(設立|認許)/.test(desc)) return "active";
  if (/清算|重整|破產/.test(desc)) return "in-liquidation";
  if (/解散|撤銷|廢止|撤回|歇業/.test(desc)) return "inactive";
  return "unknown";
}

/** ROC calendar date "0760221" (year 76 = 1987) → "1987-02-21". */
export function rocDate(s: string | undefined): string | undefined {
  const m = /^(\d{2,3})(\d{2})(\d{2})$/.exec(s?.trim() ?? "");
  if (!m) return undefined;
  return `${Number(m[1]) + 1911}-${m[2]}-${m[3]}`;
}

/** The company type is part of the name in Taiwan. */
function legalFormOf(name: string): string | undefined {
  if (name.endsWith("股份有限公司")) return "股份有限公司 (company limited by shares)";
  if (name.endsWith("有限公司")) return "有限公司 (limited company)";
  if (name.endsWith("兩合公司")) return "兩合公司 (limited partnership company)";
  if (name.endsWith("無限公司")) return "無限公司 (unlimited company)";
  return undefined;
}

const url = (resource: string, filter: string, top: number) =>
  `${API}/${resource}?${new URLSearchParams({ $format: "json", $filter: filter, $skip: "0", $top: String(top) })}`;

/** The API answers an empty body (not "[]") when nothing matches. */
const parse = (text: string | null): GcisCompany[] => (text?.trim() ? (JSON.parse(text) as GcisCompany[]) : []);

function toCompany(r: GcisCompany, source: string, now: Date): Company {
  const status = statusOf(r.Company_Status_Desc);
  return tidy({
    country: "TW",
    id: r.Business_Accounting_NO,
    idType: "統一編號 (UBN)",
    name: r.Company_Name,
    status,
    legalForm: legalFormOf(r.Company_Name),
    address: r.Company_Location ? { formatted: r.Company_Location, country: "TW" } : undefined,
    registeredOn: rocDate(r.Company_Setup_Date),
    dissolvedOn: status === "inactive" ? rocDate(r.Revoke_App_Date) : undefined,
    otherIds: r.Register_Organization_Desc ? { "Registration authority": r.Register_Organization_Desc } : undefined,
    source: { register: "GCIS company registration (Ministry of Economic Affairs)", url: source, retrievedAt: now.toISOString() },
  } satisfies Company);
}

export const tw: Adapter = {
  country: "TW",
  register: "Company registration, Ministry of Economic Affairs (GCIS open data)",
  registerUrl: "https://findbiz.nat.gov.tw/",
  idType: "統一編號 (Unified Business Number)",
  idExample: "22099131",
  normalize(input) {
    const d = onlyDigits(input.replace(/^\s*TW/i, ""));
    return /^\d{8}$/.test(d) ? d : null;
  },
  validate: isValidTwUbn,
  async lookup(id, { http, now }) {
    const u = url(BASIC, `Business_Accounting_NO eq ${id}`, 1);
    const hit = parse(await http<string>(u, { responseType: "text" }))[0];
    return hit ? toCompany(hit, u, now) : null;
  },
  async search(query, { http }, limit): Promise<SearchResult[]> {
    // The filter language has no escaping: keep letters, digits and spaces only.
    const q = query.replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
    if (!q) return [];
    // The keyword API needs a status filter; 01 = registered (active) companies.
    const rows = parse(await http<string>(url(KEYWORD, `Company_Name like ${q} and Company_Status eq 01`, limit), { responseType: "text" }));
    return rows.map((r) => tidy({ country: "TW", id: r.Business_Accounting_NO, name: r.Company_Name, status: statusOf(r.Company_Status_Desc) }));
  },
};
