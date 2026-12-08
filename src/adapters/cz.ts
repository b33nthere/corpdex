import type { Adapter, Company, SearchResult } from "../types.js";
import { isoDate, join, padDigits, tidy } from "../util.js";
import { isValidIco } from "../validators.js";

/** Czech Republic: ARES, run by the Ministry of Finance. Free, no key. */

const API = "https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty";

/** Most common legal form codes (ČSÚ code list). Unknown codes are left out. */
const LEGAL_FORMS: Record<string, string> = {
  "101": "Fyzická osoba podnikající",
  "111": "Veřejná obchodní společnost",
  "112": "Společnost s ručením omezeným",
  "113": "Komanditní společnost",
  "121": "Akciová společnost",
  "141": "Obecně prospěšná společnost",
  "205": "Družstvo",
  "325": "Organizační složka státu",
  "706": "Spolek",
  "801": "Obec",
};

interface AresAddress {
  kodStatu?: string;
  nazevObce?: string;
  nazevCastiObce?: string;
  nazevUlice?: string;
  cisloDomovni?: number;
  cisloOrientacni?: number;
  cisloOrientacniPismeno?: string;
  psc?: number;
  textovaAdresa?: string;
}

interface AresSubject {
  ico: string;
  obchodniJmeno: string;
  sidlo?: AresAddress;
  pravniForma?: string;
  dic?: string;
  datumVzniku?: string;
  datumZaniku?: string;
}

function toCompany(s: AresSubject, now: Date): Company {
  const a = s.sidlo;
  const number = join([a?.cisloDomovni, a?.cisloOrientacni ? `${a.cisloOrientacni}${a.cisloOrientacniPismeno ?? ""}` : undefined], "/");
  return tidy({
    country: "CZ",
    id: s.ico,
    idType: "IČO",
    name: s.obchodniJmeno,
    status: s.datumZaniku ? "inactive" : "active",
    legalForm: s.pravniForma ? LEGAL_FORMS[s.pravniForma] : undefined,
    address: a
      ? tidy({
          formatted: a.textovaAdresa ?? join([a.nazevUlice ?? a.nazevCastiObce, number, a.psc, a.nazevObce], ", "),
          street: join([a.nazevUlice ?? a.nazevCastiObce, number]) || undefined,
          city: a.nazevObce,
          postalCode: a.psc ? String(a.psc).padStart(5, "0") : undefined,
          country: a.kodStatu ?? "CZ",
        })
      : undefined,
    vatId: s.dic,
    registeredOn: isoDate(s.datumVzniku),
    dissolvedOn: isoDate(s.datumZaniku),
    source: { register: "ARES", url: `https://ares.gov.cz/ekonomicke-subjekty?ico=${s.ico}`, retrievedAt: now.toISOString() },
  } satisfies Company);
}

export const cz: Adapter = {
  country: "CZ",
  register: "ARES (Ministry of Finance of the Czech Republic)",
  registerUrl: "https://ares.gov.cz/",
  idType: "IČO",
  idExample: "12345679",
  normalize: (input) => padDigits(input.replace(/^\s*CZ/i, "").replace(/\s/g, ""), 8),
  validate: isValidIco,
  async lookup(id, { http, now }) {
    const s = await http<AresSubject>(`${API}/${id}`);
    return s ? toCompany(s, now) : null;
  },
  async search(query, { http }, limit): Promise<SearchResult[]> {
    const res = await http<{ ekonomickeSubjekty?: AresSubject[] }>(`${API}/vyhledat`, {
      method: "POST",
      body: { obchodniJmeno: query, pocet: limit, start: 0 },
      notFound: [404],
    });
    return (res?.ekonomickeSubjekty ?? []).map((s) =>
      tidy({ country: "CZ", id: s.ico, name: s.obchodniJmeno, status: s.datumZaniku ? "inactive" : "active", city: s.sidlo?.nazevObce }),
    );
  },
};
