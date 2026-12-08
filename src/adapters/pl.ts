import type { Adapter, Company, CompanyStatus } from "../types.js";
import { isoDate, join, padDigits, tidy } from "../util.js";

/**
 * Poland: KRS (National Court Register), run by the Ministry of Justice. Free, no key.
 * Looks in the business register (P) first, then associations and foundations (S).
 * Sole traders are in CEIDG, which needs a key: not supported yet.
 */

const API = "https://api-krs.ms.gov.pl/api/krs/OdpisAktualny";

interface KrsExtract {
  odpis: {
    naglowekA: Record<string, unknown> & { numerKRS: string; dataRejestracjiWKRS?: string };
    dane: {
      dzial1: {
        danePodmiotu: { nazwa: string; formaPrawna?: string; identyfikatory?: { nip?: string; regon?: string } };
        siedzibaIAdres?: {
          adres?: { ulica?: string; nrDomu?: string; nrLokalu?: string; miejscowosc?: string; kodPocztowy?: string; kraj?: string };
          adresStronyInternetowej?: string;
        };
      };
      dzial6?: Record<string, unknown>;
    };
  };
}

function statusOf(x: KrsExtract): CompanyStatus {
  // A header field starting with "dataWykreslenia" means the entity was struck off.
  if (Object.keys(x.odpis.naglowekA).some((k) => k.startsWith("dataWykreslenia") && x.odpis.naglowekA[k])) return "inactive";
  const d6 = x.odpis.dane.dzial6 ?? {};
  if (Object.keys(d6).some((k) => /likwidac|upadlo/i.test(k))) return "in-liquidation";
  return "active";
}

function toCompany(x: KrsExtract, now: Date): Company {
  const p = x.odpis.dane.dzial1.danePodmiotu;
  const a = x.odpis.dane.dzial1.siedzibaIAdres?.adres;
  const street = join([a?.ulica, join([a?.nrDomu, a?.nrLokalu], "/")]);
  const id = x.odpis.naglowekA.numerKRS;
  const www = x.odpis.dane.dzial1.siedzibaIAdres?.adresStronyInternetowej;
  const otherIds: Record<string, string> = {};
  if (p.identyfikatory?.nip) otherIds.NIP = p.identyfikatory.nip;
  if (p.identyfikatory?.regon) otherIds.REGON = p.identyfikatory.regon;
  return tidy({
    country: "PL",
    id,
    idType: "KRS",
    name: p.nazwa,
    status: statusOf(x),
    legalForm: p.formaPrawna,
    address: a
      ? tidy({
          formatted: join([street, join([a.kodPocztowy, a.miejscowosc])], ", "),
          street: street || undefined,
          city: a.miejscowosc,
          postalCode: a.kodPocztowy,
          country: "PL",
        })
      : undefined,
    otherIds: Object.keys(otherIds).length ? otherIds : undefined,
    registeredOn: isoDate(x.odpis.naglowekA.dataRejestracjiWKRS),
    website: www ? www.toLowerCase() : undefined,
    source: { register: "KRS", url: `https://wyszukiwarka-krs.ms.gov.pl/`, retrievedAt: now.toISOString() },
  } satisfies Company);
}

export const pl: Adapter = {
  country: "PL",
  register: "KRS (National Court Register, Ministry of Justice)",
  registerUrl: "https://wyszukiwarka-krs.ms.gov.pl/",
  idType: "KRS",
  idExample: "0000123456",
  normalize(input) {
    const s = input.replace(/^\s*KRS/i, "").replace(/\s/g, "");
    return padDigits(s, 10);
  },
  validate: (id) => /^\d{10}$/.test(id) && id !== "0000000000",
  async lookup(id, { http, now }) {
    for (const register of ["P", "S"]) {
      const x = await http<KrsExtract>(`${API}/${id}?rejestr=${register}&format=json`);
      if (x?.odpis) return toCompany(x, now);
    }
    return null;
  },
};
