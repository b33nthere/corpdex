import type { Adapter, Company, CompanyStatus, SearchResult } from "../types.js";
import { isoDate, onlyDigits, tidy } from "../util.js";
import { isValidLtCode } from "../validators.js";

/**
 * Lithuania: the Register of Legal Entities (JAR) kept by the State Enterprise Centre of
 * Registers, published as open data through the national data API get.data.gov.lt.
 * Free, no key, CC BY 4.0. The open data has no street addresses.
 */

const API = "https://get.data.gov.lt/datasets/gov/rc/jar/iregistruoti/JuridinisAsmuo";
const FIELDS = "select(ja_kodas,ja_pavadinimas,pilnas_adresas,reg_data,isreg_data,forma.pavadinimas,statusas.pavadinimas)";

interface JarRecord {
  ja_kodas: number;
  ja_pavadinimas: string;
  pilnas_adresas?: string | null;
  reg_data?: string | null;
  isreg_data?: string | null;
  forma?: { pavadinimas?: string | null } | null;
  statusas?: { pavadinimas?: string | null } | null;
}

function statusOf(r: JarRecord): CompanyStatus {
  const s = r.statusas?.pavadinimas ?? "";
  if (r.isreg_data || /išregistr/i.test(s)) return "inactive";
  if (/likvid|bankrut|restruktūriz/i.test(s)) return "in-liquidation";
  // "Teisinis statusas neįregistruotas" = no special legal status recorded, i.e. operating normally.
  if (/neįregistruotas/i.test(s)) return "active";
  return s ? "unknown" : "active";
}

function toCompany(r: JarRecord, now: Date): Company {
  const id = String(r.ja_kodas);
  return tidy({
    country: "LT",
    id,
    idType: "Juridinio asmens kodas",
    name: r.ja_pavadinimas,
    status: statusOf(r),
    legalForm: r.forma?.pavadinimas || undefined,
    address: r.pilnas_adresas ? { formatted: r.pilnas_adresas, country: "LT" } : undefined,
    registeredOn: isoDate(r.reg_data),
    dissolvedOn: isoDate(r.isreg_data),
    source: { register: "Juridinių asmenų registras (Registrų centras)", url: `https://www.registrucentras.lt/jar/p/dok.php?kod=${id}`, retrievedAt: now.toISOString() },
  } satisfies Company);
}

export const lt: Adapter = {
  country: "LT",
  register: "Register of Legal Entities (State Enterprise Centre of Registers)",
  registerUrl: "https://www.registrucentras.lt/",
  idType: "Juridinio asmens kodas",
  idExample: "123456786",
  normalize(input) {
    const d = onlyDigits(input.replace(/^\s*LT/i, ""));
    return /^\d{9}$/.test(d) ? d : null;
  },
  validate: isValidLtCode,
  async lookup(id, { http, now }) {
    const res = await http<{ _data?: JarRecord[] }>(`${API}?ja_kodas=${id}&${FIELDS}`);
    const hit = res?._data?.[0];
    return hit ? toCompany(hit, now) : null;
  },
  async search(query, { http }, limit): Promise<SearchResult[]> {
    const q = query.replace(/["\\]/g, "");
    const res = await http<{ _data?: JarRecord[] }>(`${API}?contains(ja_pavadinimas,${encodeURIComponent(`"${q}"`)})&${FIELDS}&limit(${limit})`);
    return (res?._data ?? []).map((r) => tidy({ country: "LT", id: String(r.ja_kodas), name: r.ja_pavadinimas, status: statusOf(r) }));
  },
};
