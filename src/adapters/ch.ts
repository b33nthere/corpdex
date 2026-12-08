import type { Adapter, Company, CompanyStatus } from "../types.js";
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
const ACTION = "http://www.uid.admin.ch/xmlns/uid-wse/IPublicServices/GetByUID";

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

/** Parse a GetByUID response. Exported for tests. */
export function parseUidResponse(xml: string, id: string, now: Date): Company | null {
  if (/<(?:\w+:)?Fault[\s>]/.test(xml)) throw new Error(tag(xml, "errorDetail") ?? tag(xml, "faultstring") ?? "SOAP fault");
  const org = block(xml, "organisationType");
  if (!org) return null;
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
    const xml = await http<string>(API, {
      rawBody: envelope(id),
      headers: { "content-type": "text/xml; charset=utf-8", SOAPAction: ACTION },
      responseType: "text",
      okStatus: [500],
    });
    if (xml === null) return null;
    try {
      return parseUidResponse(xml, id, now);
    } catch (e) {
      throw new RegistryError("unavailable", `(${(e as Error).message})`, "CH");
    }
  },
};
