import type { Adapter, Company, SearchResult } from "../types.js";
import { isoDate, join, onlyDigits, tidy } from "../util.js";
import { isValidLuhn } from "../validators.js";

/** France: "API Recherche d'entreprises" by the French government (data from INSEE SIRENE and RNE). Free, no key. */

const API = "https://recherche-entreprises.api.gouv.fr/search";

/** Common legal form codes (INSEE "catégories juridiques"). Unknown codes are left out. */
const LEGAL_FORMS: Record<string, string> = {
  "1000": "Entrepreneur individuel",
  "5499": "Société à responsabilité limitée (SARL)",
  "5710": "Société par actions simplifiée (SAS)",
  "5720": "Société par actions simplifiée unipersonnelle (SASU)",
  "5599": "Société anonyme (SA)",
  "9220": "Association déclarée",
};

interface FrResult {
  siren: string;
  nom_complet: string;
  nature_juridique?: string;
  etat_administratif?: "A" | "C";
  date_creation?: string;
  date_fermeture?: string | null;
  tva?: string | string[] | null;
  siege?: {
    adresse?: string;
    numero_voie?: string;
    type_voie?: string;
    libelle_voie?: string;
    code_postal?: string;
    libelle_commune?: string;
  };
}

const statusOf = (r: FrResult) => (r.etat_administratif === "C" ? "inactive" : r.etat_administratif === "A" ? "active" : "unknown");

function toCompany(r: FrResult, now: Date): Company {
  const s = r.siege;
  const vat = Array.isArray(r.tva) ? r.tva[0] : r.tva;
  return tidy({
    country: "FR",
    id: r.siren,
    idType: "SIREN",
    name: r.nom_complet,
    status: statusOf(r),
    legalForm: r.nature_juridique ? LEGAL_FORMS[r.nature_juridique] : undefined,
    address: s
      ? tidy({
          formatted: s.adresse ?? join([s.numero_voie, s.type_voie, s.libelle_voie, s.code_postal, s.libelle_commune]),
          street: join([s.numero_voie, s.type_voie, s.libelle_voie]) || undefined,
          city: s.libelle_commune,
          postalCode: s.code_postal,
          country: "FR",
        })
      : undefined,
    vatId: vat ?? undefined,
    registeredOn: isoDate(r.date_creation),
    dissolvedOn: isoDate(r.date_fermeture),
    source: { register: "Recherche d'entreprises (INSEE / RNE)", url: `https://annuaire-entreprises.data.gouv.fr/entreprise/${r.siren}`, retrievedAt: now.toISOString() },
  } satisfies Company);
}

export const fr: Adapter = {
  country: "FR",
  register: "API Recherche d'entreprises (INSEE SIRENE, RNE)",
  registerUrl: "https://annuaire-entreprises.data.gouv.fr/",
  idType: "SIREN",
  idExample: "123456782",
  normalize(input) {
    let s = input.trim();
    if (/^FR/i.test(s)) s = onlyDigits(s).slice(-9); // VAT "FR12 345678901" → SIREN
    s = onlyDigits(s);
    if (s.length === 14) s = s.slice(0, 9); // SIRET → SIREN
    return /^\d{9}$/.test(s) ? s : null;
  },
  // La Poste's SIREN is the one known exception to the Luhn rule.
  validate: (id) => isValidLuhn(id) || id === "356000000",
  async lookup(id, { http, now }) {
    const res = await http<{ results?: FrResult[] }>(`${API}?q=${id}&per_page=5`);
    const r = res?.results?.find((x) => x.siren === id);
    return r ? toCompany(r, now) : null;
  },
  async search(query, { http }, limit): Promise<SearchResult[]> {
    const res = await http<{ results?: FrResult[] }>(`${API}?q=${encodeURIComponent(query)}&per_page=${Math.min(limit, 25)}`);
    return (res?.results ?? []).map((r) =>
      tidy({ country: "FR", id: r.siren, name: r.nom_complet, status: statusOf(r), city: r.siege?.libelle_commune }),
    );
  },
};
