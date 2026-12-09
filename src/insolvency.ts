import { RegistryError } from "./errors.js";
import { createHttp, type HttpOptions } from "./http.js";
import { isValidIco } from "./validators.js";

/**
 * Czech insolvency register (ISIR, Ministry of Justice), through its free public web service.
 * Finds ongoing insolvency proceedings by IČO. A company can be "active" in ARES and still be
 * in insolvency, so verify() checks both.
 */

const API = "https://isir.justice.cz:8443/isir_cuzk_ws/IsirWsCuzkService";

export interface InsolvencyProceeding {
  /** Case number, e.g. "INS 10525/2016". */
  caseNumber: string;
  court?: string;
  /** ISIR state code, e.g. "UPADEK", "KONKURS", "REORGANIZ". */
  state: string;
  /** The state in plain English. */
  stateText: string;
  /** "decided": insolvency was declared (bankruptcy, reorganisation, debt relief). "pending": a petition is being decided. */
  stage: "decided" | "pending";
  startedOn?: string;
  url?: string;
}

/** ISIR states, from the register's code list. States of closed cases are left out. */
const STATES: Record<string, [string, InsolvencyProceeding["stage"]]> = {
  NEVYRIZENA: ["petition filed, not yet decided", "pending"],
  MORATORIUM: ["moratorium (protection from creditors)", "pending"],
  UPADEK: ["insolvency declared", "decided"],
  KONKURS: ["bankruptcy (konkurs)", "decided"],
  REORGANIZ: ["reorganisation", "decided"],
  ODDLUZENI: ["debt relief (oddlužení)", "decided"],
};
const CLOSED = /^(VYRIZENA|PRAVOMOCNA|ODSKRTNUTA|ZRUSENO|K-PO ZRUS|MYLN|OBZIVLA)/;

const tag = (xml: string, name: string) => new RegExp(`<(?:\\w+:)?${name}>([^<]*)<`).exec(xml)?.[1]?.trim() || undefined;

/** Parse a getIsirWsCuzkData response. Exported for tests. */
export function parseIsir(xml: string): InsolvencyProceeding[] {
  if (/<(\w+:)?Fault[\s>]/.test(xml)) throw new Error(tag(xml, "faultstring") ?? "SOAP fault");
  const error = tag(xml, "kodChyby");
  if (error && error !== "WS2") throw new Error(tag(xml, "textChyby") ?? error); // WS2 = no results
  const out: InsolvencyProceeding[] = [];
  for (const m of xml.matchAll(/<data>([\s\S]*?)<\/data>/g)) {
    const d = m[1]!;
    const state = tag(d, "druhStavKonkursu") ?? "";
    if (CLOSED.test(state) || tag(d, "datumPmUkonceniUpadku")) continue;
    const [stateText, stage] = STATES[state] ?? [state ? `state ${state}` : "unknown state", "pending"];
    out.push({
      caseNumber: `${tag(d, "druhVec") ?? "INS"} ${tag(d, "bcVec") ?? "?"}/${tag(d, "rocnik") ?? "?"}`,
      court: tag(d, "nazevOrganizace"),
      state,
      stateText,
      stage,
      startedOn: tag(d, "datumPmZahajeniUpadku")?.slice(0, 10),
      url: tag(d, "urlDetailRizeni"),
    });
  }
  return out;
}

/** Ongoing insolvency proceedings of a Czech company, by IČO. An empty array means none. */
export async function checkCzInsolvency(ico: string, options: Omit<HttpOptions, "country"> = {}): Promise<InsolvencyProceeding[]> {
  const id = String(ico).replace(/\D/g, "").padStart(8, "0");
  if (!isValidIco(id)) throw new RegistryError("invalid-id", "Expected IČO, e.g. 00006947.", "CZ");
  // ISIR is often slow: allow more time than for a register lookup.
  const http = createHttp({ ...options, timeoutMs: Math.max(options.timeoutMs ?? 0, 20_000), country: "CZ" });
  const body =
    `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:typ="http://isirws.cca.cz/types/"><soapenv:Body>` +
    `<typ:getIsirWsCuzkDataRequest><ic>${id}</ic><filtrAktualniRizeni>T</filtrAktualniRizeni></typ:getIsirWsCuzkDataRequest></soapenv:Body></soapenv:Envelope>`;
  const xml = await http<string>(API, {
    rawBody: body,
    headers: { "content-type": "text/xml; charset=utf-8", SOAPAction: '""' },
    responseType: "text",
    okStatus: [500],
  });
  try {
    return parseIsir(xml ?? "");
  } catch (e) {
    throw new RegistryError("unavailable", `(ISIR: ${(e as Error).message})`, "CZ");
  }
}
