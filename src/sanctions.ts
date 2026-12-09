import { createHttp, type HttpOptions } from "./http.js";
import { nameWords } from "./names.js";

/**
 * Sanctions screening for companies against three official, free lists:
 * - EU: the consolidated list of persons, groups and entities subject to EU financial sanctions (European Commission, FSF).
 * - UN: the UN Security Council consolidated list.
 * - OFAC: the US Treasury Specially Designated Nationals (SDN) list.
 *
 * Only entries for entities (companies, organisations) are used, never people. The lists are
 * downloaded once and kept in memory for 12 hours.
 */

export type SanctionsList = "EU" | "UN" | "OFAC";

export const SANCTIONS_SOURCES: Record<SanctionsList, { name: string; url: string }> = {
  EU: {
    name: "EU consolidated financial sanctions list",
    // The public download link published by the European Commission on data.europa.eu.
    url: "https://webgate.ec.europa.eu/fsd/fsf/public/files/csvFullSanctionsList_1_1/content?token=dG9rZW4tMjAxNw",
  },
  UN: { name: "UN Security Council consolidated list", url: "https://scsanctions.un.org/resources/xml/en/consolidated.xml" },
  OFAC: { name: "OFAC Specially Designated Nationals (SDN) list", url: "https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/SDN.CSV" },
};
const OFAC_ALIASES = "https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/ALT.CSV";

export interface SanctionedEntity {
  list: SanctionsList;
  name: string;
  aliases: string[];
  /** Sanctions programme or regime, e.g. "UKR", "RUSSIA-EO14024". */
  program?: string;
  /** The entry's reference on its list, e.g. "EU.1234.56", "QDe.001", "OFAC-12345". */
  reference?: string;
  /** Registration or tax numbers given on the list (EU only), with their country when known. */
  ids: { country?: string; number: string }[];
}

export interface SanctionsMatch {
  /** "id": a registration number on the list equals the company's ID. "name": the name (or an alias) is the same. */
  matchedBy: "id" | "name";
  entity: SanctionedEntity;
}

export interface SanctionsResult {
  matches: SanctionsMatch[];
  /** Lists that were searched. */
  checked: SanctionsList[];
  /** Lists that couldn't be downloaded. */
  failed: SanctionsList[];
  /** Number of sanctioned entities searched. */
  entities: number;
}

export interface SanctionsIndex {
  entities: SanctionedEntity[];
  checked: SanctionsList[];
  failed: SanctionsList[];
  byName: Map<string, SanctionedEntity[]>;
  byId: Map<string, SanctionedEntity[]>;
  loadedAt: number;
}

export interface SanctionsOptions extends Omit<HttpOptions, "country"> {
  /** Lists to use. Default all three. */
  lists?: SanctionsList[];
}

/**
 * CSV rows, one at a time, so a large file never sits in memory as a table: quoted fields,
 * doubled quotes, line breaks inside quotes.
 */
export function* csvRows(text: string, delimiter = ","): Generator<string[]> {
  const n = text.length;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const plain = (from: number) => {
    let k = from;
    while (k < n) {
      const c = text[k];
      if (c === delimiter || c === "\n" || c === "\r") break;
      k++;
    }
    return k;
  };
  while (i < n) {
    const row: string[] = [];
    for (;;) {
      let field: string;
      if (text[i] === '"') {
        const parts: string[] = [];
        let j = i + 1;
        for (;;) {
          const q = text.indexOf('"', j);
          if (q < 0) {
            parts.push(text.slice(j));
            i = n;
            break;
          }
          if (text[q + 1] === '"') {
            parts.push(text.slice(j, q + 1));
            j = q + 2;
            continue;
          }
          parts.push(text.slice(j, q));
          i = q + 1;
          break;
        }
        const end = plain(i);
        field = parts.join("") + text.slice(i, end);
        i = end;
      } else {
        const end = plain(i);
        field = text.slice(i, end);
        i = end;
      }
      row.push(field);
      if (i >= n) {
        yield row;
        return;
      }
      if (text[i] === delimiter) {
        i++;
        if (i >= n) {
          row.push("");
          yield row;
          return;
        }
        continue;
      }
      i += text[i] === "\r" && text[i + 1] === "\n" ? 2 : 1;
      yield row;
      break;
    }
  }
}

/** All CSV rows as an array. Exported for tests. */
export const parseCsv = (text: string, delimiter = ","): string[][] => [...csvRows(text, delimiter)];

/**
 * A copy of a string that doesn't keep the source file alive. Slices of a big string can
 * point into it, which would keep the whole 26 MB download in memory for as long as a name
 * from it is kept.
 */
const own = (s: string): string => (s.length > 12 ? (JSON.parse(JSON.stringify(s)) as string) : s);
const detach = (e: SanctionedEntity): SanctionedEntity => ({
  list: e.list,
  name: own(e.name),
  aliases: e.aliases.map(own),
  program: e.program && own(e.program),
  reference: e.reference && own(e.reference),
  ids: e.ids.map((x) => ({ number: own(x.number), country: x.country && own(x.country) })),
});

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decodeXml = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) =>
    e[0] === "#" ? String.fromCodePoint(e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTITIES[e] ?? m),
  );
const xmlTag = (xml: string, name: string) => {
  const m = new RegExp(`<${name}>([^<]*)</${name}>`).exec(xml);
  return m ? decodeXml(m[1]!).trim() : "";
};

/** Parse the EU CSV (one row per name, address or document of an entry). Exported for tests. */
export function parseEu(csv: string): SanctionedEntity[] {
  const rows = csvRows(csv, ";");
  const head = rows.next().value as string[] | undefined;
  if (!head) return [];
  const col = (name: string) => head.indexOf(name);
  const [iId, iRef, iType, iProg, iName, iNum, iNumCountry] = [
    col("Entity_LogicalId"),
    col("Entity_EU_ReferenceNumber"),
    col("Entity_SubjectType_ClassificationCode"),
    col("Entity_Regulation_Programme"),
    col("NameAlias_WholeName"),
    col("Identification_Number"),
    col("Identification_CountryIso2Code"),
  ];
  const byId = new Map<string, SanctionedEntity>();
  for (const r of rows) {
    if (r[iType] !== "enterprise") continue;
    const key = r[iId] ?? "";
    let e = byId.get(key);
    if (!e) byId.set(key, (e = { list: "EU", name: "", aliases: [], program: r[iProg] || undefined, reference: r[iRef] || undefined, ids: [] }));
    const name = r[iName]?.trim();
    if (name && name !== e.name && !e.aliases.includes(name)) e.name ? e.aliases.push(name) : (e.name = name);
    const num = r[iNum]?.trim();
    if (num && !e.ids.some((x) => x.number === num)) e.ids.push({ number: num, country: r[iNumCountry]?.trim().toUpperCase() || undefined });
  }
  const latin = (s: string) => /[a-z]/i.test(s);
  for (const e of byId.values()) {
    // Show a name in Latin script when the first one listed is, say, in Cyrillic.
    const better = latin(e.name) ? undefined : e.aliases.find(latin);
    if (better) (e.aliases = [e.name, ...e.aliases.filter((a) => a !== better)]), (e.name = better);
  }
  return [...byId.values()].filter((e) => e.name).map(detach);
}

/** Parse the UN XML (only <ENTITY> entries). Exported for tests. */
export function parseUn(xml: string): SanctionedEntity[] {
  const out: SanctionedEntity[] = [];
  for (const m of xml.matchAll(/<ENTITY>([\s\S]*?)<\/ENTITY>/g)) {
    const block = m[1]!;
    const name = [xmlTag(block, "FIRST_NAME"), xmlTag(block, "SECOND_NAME"), xmlTag(block, "THIRD_NAME")].filter(Boolean).join(" ");
    if (!name) continue;
    const aliases = [...block.matchAll(/<ALIAS_NAME>([^<]*)<\/ALIAS_NAME>/g)].map((a) => decodeXml(a[1]!).trim()).filter((a) => a && a !== name);
    out.push({ list: "UN", name, aliases, program: xmlTag(block, "UN_LIST_TYPE") || undefined, reference: xmlTag(block, "REFERENCE_NUMBER") || undefined, ids: [] });
  }
  return out.map(detach);
}

/** Parse OFAC SDN.CSV and ALT.CSV (no header rows; entities have type "-0-"). Exported for tests. */
export function parseOfac(sdn: string, alt = ""): SanctionedEntity[] {
  const blank = (s: string | undefined) => (s ?? "").trim().replace(/^-0-$/, "");
  const byNum = new Map<string, SanctionedEntity>();
  for (const r of csvRows(sdn)) {
    if (r.length < 4 || blank(r[2])) continue; // r[2] = SDN_Type: individual, vessel, aircraft; empty for entities
    const name = blank(r[1]);
    if (!name) continue;
    byNum.set(blank(r[0]), { list: "OFAC", name, aliases: [], program: blank(r[3]).split(/\]\s*\[/).join(", ") || undefined, reference: `OFAC-${blank(r[0])}`, ids: [] });
  }
  for (const r of csvRows(alt)) {
    const e = byNum.get(blank(r[0]));
    const name = blank(r[3]);
    if (e && name && !e.aliases.includes(name)) e.aliases.push(name);
  }
  return [...byNum.values()].map(detach);
}

/** Normalized name key. Names shorter than 4 letters (acronyms like "ANO") are not matched: too many false hits. */
function nameKey(name: string): string | null {
  const key = nameWords(name).join(" ");
  return key.replace(/\s/g, "").length >= 4 ? key : null;
}
const idKey = (s: string) => s.replace(/[^0-9a-z]/gi, "").toUpperCase();

function buildIndex(entities: SanctionedEntity[], checked: SanctionsList[], failed: SanctionsList[]): SanctionsIndex {
  const byName = new Map<string, SanctionedEntity[]>();
  const byId = new Map<string, SanctionedEntity[]>();
  const add = (map: Map<string, SanctionedEntity[]>, key: string | null, e: SanctionedEntity) => {
    if (!key) return;
    const list = map.get(key);
    if (!list) map.set(key, [e]);
    else if (!list.includes(e)) list.push(e);
  };
  for (const e of entities) {
    for (const n of [e.name, ...e.aliases]) add(byName, nameKey(n), e);
    for (const id of e.ids) if (idKey(id.number).length >= 5) add(byId, idKey(id.number), e);
  }
  return { entities, checked, failed, byName, byId, loadedAt: Date.now() };
}

/** Download and index the lists. Lists that fail are reported in `failed`, not thrown. */
export async function loadSanctionsIndex(options: SanctionsOptions = {}): Promise<SanctionsIndex> {
  const lists = options.lists ?? (["EU", "UN", "OFAC"] as SanctionsList[]);
  // The EU file is about 25 MB: give it more time than a register lookup.
  const http = createHttp({ ...options, timeoutMs: Math.max(options.timeoutMs ?? 0, 60_000), country: "sanctions" });
  const text = async (url: string) => (await http<string>(url, { responseType: "text" })) ?? "";
  const load: Record<SanctionsList, () => Promise<SanctionedEntity[]>> = {
    EU: async () => parseEu(await text(SANCTIONS_SOURCES.EU.url)),
    UN: async () => parseUn(await text(SANCTIONS_SOURCES.UN.url)),
    OFAC: async () => {
      const [sdn, alt] = await Promise.all([text(SANCTIONS_SOURCES.OFAC.url), text(OFAC_ALIASES).catch(() => "")]);
      return parseOfac(sdn, alt);
    },
  };
  const results = await Promise.allSettled(lists.map((l) => load[l]()));
  const entities: SanctionedEntity[] = [];
  const checked: SanctionsList[] = [];
  const failed: SanctionsList[] = [];
  results.forEach((r, i) => {
    // An empty list means the download returned nothing useful: count it as failed.
    if (r.status === "fulfilled" && r.value.length) entities.push(...r.value), checked.push(lists[i]!);
    else failed.push(lists[i]!);
  });
  return buildIndex(entities, checked, failed);
}

const TTL_MS = 12 * 60 * 60_000;
const memo = new WeakMap<object, { at: number; index: Promise<SanctionsIndex> }>();
const DEFAULT_KEY = {};

/** The index, downloaded at most every 12 hours per `fetch` function (failed downloads are retried next time). */
export function sanctionsIndex(options: SanctionsOptions = {}): Promise<SanctionsIndex> {
  const key = (options.fetch as object | undefined) ?? DEFAULT_KEY;
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.index;
  const index = loadSanctionsIndex(options);
  memo.set(key, { at: Date.now(), index });
  index.then((i) => i.failed.length && memo.delete(key)).catch(() => memo.delete(key));
  return index;
}

/** Search an index for a company by its names and, optionally, its national ID. */
export function screen(index: SanctionsIndex, names: string[], id?: { country: string; number: string }): SanctionsResult {
  const matches: SanctionsMatch[] = [];
  const seen = new Set<SanctionedEntity>();
  if (id) {
    for (const e of index.byId.get(idKey(id.number)) ?? []) {
      if (e.ids.some((x) => idKey(x.number) === idKey(id.number) && (!x.country || x.country === id.country.toUpperCase()))) {
        seen.add(e), matches.push({ matchedBy: "id", entity: e });
      }
    }
  }
  for (const n of names) {
    for (const e of index.byName.get(nameKey(n) ?? "") ?? []) if (!seen.has(e)) seen.add(e), matches.push({ matchedBy: "name", entity: e });
  }
  return { matches, checked: index.checked, failed: index.failed, entities: index.entities.length };
}

/**
 * Screen a company name against the EU, UN and OFAC sanctions lists.
 *
 * ```ts
 * const r = await checkSanctions("Example Trading LLC");
 * if (r.matches.length) console.log(r.matches);
 * ```
 * A name match is a lead to check by hand, not proof. Pass `id` to also match registration numbers (EU list).
 */
export async function checkSanctions(
  name: string,
  options: SanctionsOptions & { id?: { country: string; number: string } } = {},
): Promise<SanctionsResult> {
  return screen(await sanctionsIndex(options), [name], options.id);
}
