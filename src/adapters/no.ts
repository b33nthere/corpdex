import type { Adapter, Company, CompanyStatus, SearchResult } from "../types.js";
import { isoDate, join, onlyDigits, tidy } from "../util.js";
import { isValidOrgnr } from "../validators.js";

/** Norway: Enhetsregisteret, run by the Brønnøysund Register Centre. Free, no key, NLOD licence. */

const API = "https://data.brreg.no/enhetsregisteret/api";

interface BrregAddress {
  adresse?: string[];
  postnummer?: string;
  poststed?: string;
  landkode?: string;
}

interface BrregUnit {
  organisasjonsnummer: string;
  navn: string;
  organisasjonsform?: { beskrivelse?: string };
  forretningsadresse?: BrregAddress;
  beliggenhetsadresse?: BrregAddress;
  postadresse?: BrregAddress;
  stiftelsesdato?: string;
  registreringsdatoEnhetsregisteret?: string;
  slettedato?: string;
  konkurs?: boolean;
  underAvvikling?: boolean;
  underTvangsavviklingEllerTvangsopplosning?: boolean;
  registrertIMvaregisteret?: boolean;
  hjemmeside?: string;
}

function statusOf(u: BrregUnit): CompanyStatus {
  if (u.slettedato) return "inactive";
  if (u.konkurs || u.underAvvikling || u.underTvangsavviklingEllerTvangsopplosning) return "in-liquidation";
  return "active";
}

function toCompany(u: BrregUnit, now: Date): Company {
  const a = u.forretningsadresse ?? u.beliggenhetsadresse ?? u.postadresse;
  const street = join(a?.adresse ?? [], ", ");
  return tidy({
    country: "NO",
    id: u.organisasjonsnummer,
    idType: "Organisasjonsnummer",
    name: u.navn,
    status: statusOf(u),
    legalForm: u.organisasjonsform?.beskrivelse,
    address: a
      ? tidy({
          formatted: join([street, join([a.postnummer, a.poststed])], ", "),
          street: street || undefined,
          city: a.poststed,
          postalCode: a.postnummer,
          country: a.landkode ?? "NO",
        })
      : undefined,
    vatId: u.registrertIMvaregisteret ? `NO${u.organisasjonsnummer}MVA` : undefined,
    registeredOn: isoDate(u.stiftelsesdato ?? u.registreringsdatoEnhetsregisteret),
    dissolvedOn: isoDate(u.slettedato),
    website: u.hjemmeside,
    source: { register: "Enhetsregisteret (Brønnøysundregistrene)", url: `https://virksomhet.brreg.no/oppslag/enheter/${u.organisasjonsnummer}`, retrievedAt: now.toISOString() },
  } satisfies Company);
}

export const no: Adapter = {
  country: "NO",
  register: "Enhetsregisteret (Brønnøysund Register Centre)",
  registerUrl: "https://www.brreg.no/",
  idType: "Organisasjonsnummer",
  idExample: "123456785",
  normalize(input) {
    const d = onlyDigits(input.replace(/MVA\s*$/i, ""));
    return /^\d{9}$/.test(d) ? d : null;
  },
  validate: isValidOrgnr,
  async lookup(id, { http, now }) {
    // Main units first, then sub-units (branches). Deleted units answer 410.
    const unit =
      (await http<BrregUnit>(`${API}/enheter/${id}`, { notFound: [404, 410] })) ??
      (await http<BrregUnit>(`${API}/underenheter/${id}`, { notFound: [404, 410] }));
    return unit ? toCompany(unit, now) : null;
  },
  async search(query, { http }, limit): Promise<SearchResult[]> {
    const res = await http<{ _embedded?: { enheter?: BrregUnit[] } }>(`${API}/enheter?navn=${encodeURIComponent(query)}&size=${limit}`);
    return (res?._embedded?.enheter ?? []).map((u) =>
      tidy({ country: "NO", id: u.organisasjonsnummer, name: u.navn, status: statusOf(u), city: u.forretningsadresse?.poststed }),
    );
  },
};
