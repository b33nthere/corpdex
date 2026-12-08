import type { Adapter, Company, CompanyStatus, SearchResult } from "../types.js";
import { join, onlyDigits, tidy } from "../util.js";
import { RegistryError } from "../errors.js";
import { isValidChUid } from "../validators.js";

/**
 * Switzerland: the UID register of the Federal Statistical Office, through its public
 * web service (SOAP, eCH-0108). Free, no key, limited to about 20 requests per minute.
 * Every Swiss business with a UID (CHE-123.456.789) is in it, also the ones not in the
 * commercial register.
 */

const API = "https://www.uid-wse.admin.ch/V5.0/PublicServices.svc";
const ACTION = "http://www.uid.admin.ch/xmlns/uid-wse/IPublicServices/";

/** eCH-0097 legal form codes, the common ones. Others are shown as their code. */
const LEGAL_FORMS: Record<string, string> = {
  "0101": "Sole proprietorship (Einzelunternehmen)",
  "0103": "General partnership (Kollektivgesellschaft)",
  "0104": "Limited partnership (Kommanditgesellschaft)",
  "0105": "Partnership limited by shares (Kommanditaktiengesellschaft)",
  "0106": "Company limited by shares (AG / SA)",
  "0107": "Limited liability company (GmbH / Sàrl)",
  "0108": "Cooperative (Genossenschaft)",
  "0109": "Association (Verein)",
  "0110": "Foundation (Stiftung)",
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTITIES[e] ?? m),
  );

/** Text of the first `<tag>` (any namespace prefix) inside `xml`. */
function tag(xml: string, name: string): string | undefined {
  const m = new RegExp(`<(?:\\w+:)?${name}(?:\\s[^>]*)?>([^<]*)</(?:\\w+:)?${name}>`).exec(xml);
  return m ? decode(m[1]!.trim()) || undefined : undefined;
}

/** Inner XML of the first `<tag>` block. */
function block(xml: string, name: string): string | undefined {
  const m = new RegExp(`<(?:\\w+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${name}>`).exec(xml);
  return m?.[1];
}

function statusOf(xml: string): CompanyStatus {
  const cr = block(xml, "commercialRegisterInformation") ?? "";
  if (tag(cr, "commercialRegisterStatus") === "3") return "inactive";
  if (tag(cr, "commercialRegisterLiquidationDate")) return "in-liquidation";
  const uid = tag(xml, "uidregStatusEnterpriseDetail");
  if (uid && ["5", "6", "7"].includes(uid)) return "inactive";
  if (uid && ["1", "2", "3", "4"].includes(uid)) return "active";
  return "unknown";
}

const formatUid = (id: string) => `CHE-${id.slice(0, 3)}.${id.slice(3, 6)}.${id.slice(6)}`;

const uidOf = (org: string) => tag(org, "uidOrganisationId");

function checkFault(xml: string) {
  if (/<(?:\w+:)?Fault[\s>]/.test(xml)) throw new Error(tag(xml, "errorDetail") ?? tag(xml, "faultstring") ?? "SOAP fault");
}

/** Parse a GetByUID response. Exported for tests. */
export function parseUidResponse(xml: string, id: string, now: Date): Company | null {
  checkFault(xml);
  const org = block(xml, "organisationType");
  return org ? toCompany(org, id, now) : null;
}

/** Parse a Search response: one result per UID (a company with two seats appears twice). Exported for tests. */
export function parseSearchResponse(xml: string, limit: number): SearchResult[] {
  checkFault(xml);
  const seen = new Set<string>();
  const out: SearchResult[] = [];
  const items = xml.split(/<(?:\w+:)?uidEntitySearchResultItem[\s>]/).slice(1);
  for (const item of items) {
    const id = uidOf(item);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const town = tag(block(item, "address") ?? "", "town");
    out.push(tidy({ country: "CH", id: formatUid(id), name: tag(item, "organisationName") ?? "", status: statusOf(item), city: town }));
    if (out.length >= limit) break;
  }
  return out;
}

const escapeXml = (s: string) => s.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);

function toCompany(org: string, id: string, now: Date): Company {
  const addr = block(org, "address") ?? "";
  const street = join([tag(addr, "street"), tag(addr, "houseNumber")]);
  const zip = tag(addr, "swissZipCode") ?? tag(addr, "foreignZipCode");
  const town = tag(addr, "town");
  const legal = tag(org, "legalForm");
  const hr = /<(?:\w+:)?organisationIdCategory>CH\.HR<\/(?:\w+:)?organisationIdCategory>\s*<(?:\w+:)?organisationId>([^<]+)</.exec(org)?.[1];
  return tidy({
    country: "CH",
    id: formatUid(id),
    idType: "UID",
    name: tag(org, "organisationName") ?? "",
    status: statusOf(org),
    legalForm: legal ? (LEGAL_FORMS[legal] ?? `eCH-0097 code ${legal}`) : undefined,
    address: town
      ? tidy({
          formatted: join([street, join([zip, town])], ", "),
          street: street || undefined,
          city: town,
          postalCode: zip,
          country: tag(addr, "countryIdISO2") ?? "CH",
        })
      : undefined,
    otherIds: hr ? { "Commercial register": hr } : undefined,
    source: { register: "UID register (FSO)", url: `https://www.uid.admin.ch/Detail.aspx?uid_id=${formatUid(id).replace(/[.-]/g, "")}`, retrievedAt: now.toISOString() },
  } satisfies Company);
}

const envelope = (id: string) =>
  `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" xmlns:u="http://www.uid.admin.ch/xmlns/uid-wse" xmlns:e="http://www.ech.ch/xmlns/eCH-0097/5"><s:Body><u:GetByUID><u:uid><e:uidOrganisationIdCategorie>CHE</e:uidOrganisationIdCategorie><e:uidOrganisationId>${id}</e:uidOrganisationId></u:uid></u:GetByUID></s:Body></s:Envelope>`;

const searchEnvelope = (name: string, max: number) =>
  `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" xmlns:u="http://www.uid.admin.ch/xmlns/uid-wse" xmlns:u5="http://www.uid.admin.ch/xmlns/uid-wse/5" xmlns:sh="http://www.uid.admin.ch/xmlns/uid-wse-shared/2"><s:Body><u:Search><u:searchParameters><u5:uidEntitySearchParameters><u5:organisationName>${escapeXml(name)}</u5:organisationName></u5:uidEntitySearchParameters></u:searchParameters><u:config><sh:searchMode>Auto</sh:searchMode><sh:maxNumberOfRecords>${max}</sh:maxNumberOfRecords><sh:searchNameAndAddressHistory>false</sh:searchNameAndAddressHistory></u:config></u:Search></s:Body></s:Envelope>`;

async function soap(http: Parameters<NonNullable<Adapter["search"]>>[1]["http"], operation: string, body: string): Promise<string | null> {
  return http<string>(API, {
    rawBody: body,
    headers: { "content-type": "text/xml; charset=utf-8", SOAPAction: ACTION + operation },
    responseType: "text",
    okStatus: [500],
  });
}

function unavailable(e: unknown): never {
  throw new RegistryError("unavailable", `(${(e as Error).message})`, "CH");
}

export const ch: Adapter = {
  country: "CH",
  register: "UID register (Swiss Federal Statistical Office)",
  registerUrl: "https://www.uid.admin.ch/",
  idType: "UID",
  idExample: "CHE-123.456.788",
  normalize(input) {
    const d = onlyDigits(input.replace(/\s*(MWST|TVA|IVA|VAT)\s*$/i, ""));
    return /^\d{9}$/.test(d) ? d : null;
  },
  validate: isValidChUid,
  async lookup(id, { http, now }) {
    const xml = await soap(http, "GetByUID", envelope(id));
    if (xml === null) return null;
    try {
      return parseUidResponse(xml, id, now);
    } catch (e) {
      unavailable(e);
    }
  },
  async search(query, { http }, limit) {
    // Ask for extra rows: companies with several seats come back once per seat.
    const xml = await soap(http, "Search", searchEnvelope(query, Math.min(limit * 2, 100)));
    if (xml === null) return [];
    try {
      return parseSearchResponse(xml, limit);
    } catch (e) {
      unavailable(e);
    }
  },
};
