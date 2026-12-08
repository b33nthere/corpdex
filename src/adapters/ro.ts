import type { Adapter, Company, CompanyStatus } from "../types.js";
import { isoDate, join, onlyDigits, tidy } from "../util.js";
import { isValidRoCui } from "../validators.js";

/**
 * Romania: the public taxpayer API of ANAF (National Agency for Fiscal Administration).
 * Free, no key. Covers every registered taxpayer, including companies. ANAF asks for
 * at most 1 request per second. No name search.
 */

const API = "https://webservicesp.anaf.ro/api/PlatitorTvaRest/v9/tva";

interface AnafRecord {
  date_generale: {
    cui: number;
    denumire: string;
    adresa?: string;
    stare_inregistrare?: string;
    forma_juridica?: string;
    data_inregistrare?: string;
    nrRegCom?: string;
  };
  inregistrare_scop_Tva?: { scpTVA?: boolean };
  stare_inactiv?: { statusInactivi?: boolean; dataRadiere?: string };
  adresa_sediu_social?: {
    sdenumire_Localitate?: string;
    sdenumire_Strada?: string;
    snumar_Strada?: string;
    sdenumire_Judet?: string;
    sdetalii_Adresa?: string;
    scod_Postal?: string;
  };
}

function statusOf(r: AnafRecord): CompanyStatus {
  const state = r.date_generale.stare_inregistrare ?? "";
  if (r.stare_inactiv?.dataRadiere || /radiat|radiere/i.test(state)) return "inactive";
  if (/dizolv|lichid|insolven|faliment/i.test(state)) return "in-liquidation";
  if (/^inregistrat/i.test(state)) return "active";
  return "unknown";
}

function toCompany(r: AnafRecord, now: Date): Company {
  const g = r.date_generale;
  const s = r.adresa_sediu_social;
  const street = join([s?.sdenumire_Strada, s?.snumar_Strada, s?.sdetalii_Adresa]);
  const id = String(g.cui);
  return tidy({
    country: "RO",
    id,
    idType: "CUI",
    name: g.denumire,
    status: statusOf(r),
    legalForm: g.forma_juridica || undefined,
    address: s?.sdenumire_Localitate
      ? tidy({
          formatted: join([street, join([s.scod_Postal, s.sdenumire_Localitate]), s.sdenumire_Judet], ", "),
          street: street || undefined,
          city: s.sdenumire_Localitate,
          postalCode: s.scod_Postal || undefined,
          country: "RO",
        })
      : g.adresa
        ? { formatted: g.adresa, country: "RO" }
        : undefined,
    otherIds: g.nrRegCom ? { "Nr. Reg. Com.": g.nrRegCom } : undefined,
    vatId: r.inregistrare_scop_Tva?.scpTVA ? `RO${id}` : undefined,
    registeredOn: isoDate(g.data_inregistrare),
    dissolvedOn: isoDate(r.stare_inactiv?.dataRadiere),
    source: { register: "ANAF", url: "https://www.anaf.ro/RegistruRO/", retrievedAt: now.toISOString() },
  } satisfies Company);
}

export const ro: Adapter = {
  country: "RO",
  register: "ANAF taxpayer register (National Agency for Fiscal Administration)",
  registerUrl: "https://www.anaf.ro/",
  idType: "CUI",
  idExample: "18547290",
  normalize(input) {
    const d = onlyDigits(input.replace(/^\s*RO/i, ""));
    return /^\d{2,10}$/.test(d) ? d.replace(/^0+(?=\d{2})/, "") : null;
  },
  validate: isValidRoCui,
  async lookup(id, { http, now }) {
    const day = now.toISOString().slice(0, 10);
    const res = await http<{ found?: AnafRecord[] }>(API, { body: [{ cui: Number(id), data: day }] });
    const hit = res?.found?.[0];
    return hit ? toCompany(hit, now) : null;
  },
};
