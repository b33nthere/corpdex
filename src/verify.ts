import { RegistryError } from "./errors.js";
import { findLei } from "./lei.js";
import { lookup, type RegistryOptions } from "./registry.js";
import type { Company, VatCheck } from "./types.js";
import { checkVat, parseVatId } from "./vies.js";
import { compareNames } from "./names.js";
import { checkCzInsolvency, type InsolvencyProceeding } from "./insolvency.js";
import { sanctionsIndex, screen, type SanctionsMatch } from "./sanctions.js";

export { compareNames, nameWords } from "./names.js";

export type CheckResult = "pass" | "warn" | "fail" | "skipped";

export interface VerifyCheck {
  /** What was checked. */
  check: "register" | "status" | "insolvency" | "name" | "vat" | "sanctions" | "lei";
  result: CheckResult;
  /** One sentence for people (and AI assistants) explaining the result. */
  detail: string;
}

export interface VerifyInput {
  country: string;
  id: string;
  /** The name you were given (on an invoice, a contract, a website). Compared with the register. */
  name?: string;
  /** The VAT number you were given. Default: the one in the register, if any. */
  vatId?: string;
}

export interface VerifyOptions extends RegistryOptions {
  /** Look for the company's LEI in GLEIF. Default true. */
  lei?: boolean;
  /** Screen the company against the EU, UN and OFAC sanctions lists. Default true. */
  sanctions?: boolean;
  /** Look for insolvency proceedings (Czech ISIR, for CZ companies). Default true. */
  insolvency?: boolean;
}

export interface VerifyResult {
  /** "fail" if any check failed, "warn" if any needs a human look, else "pass". */
  verdict: "pass" | "warn" | "fail";
  checks: VerifyCheck[];
  company: Company | null;
  vat?: VatCheck;
  lei?: Company;
  /** Ongoing insolvency proceedings (CZ only). */
  insolvency?: InsolvencyProceeding[];
  /** Sanctions list entries that match the company's ID or name. */
  sanctions?: SanctionsMatch[];
  checkedAt: string;
}

const STATUS_CHECK: Record<Company["status"], [CheckResult, string]> = {
  active: ["pass", "The company is active."],
  "in-liquidation": ["warn", "The company is in liquidation, insolvency or restructuring."],
  inactive: ["fail", "The company no longer exists (dissolved or struck off)."],
  unknown: ["warn", "The register doesn't say clearly whether the company is active."],
};

/**
 * Check a company in one call: does it exist in the official register, is it active, does the
 * name you were given match, is its EU VAT number valid (VIES), and does it have an LEI.
 *
 * ```ts
 * const r = await verify({ country: "CZ", id: "12345679", name: "Example s.r.o." });
 * if (r.verdict !== "pass") console.log(r.checks);
 * ```
 */
export async function verify(input: VerifyInput, options: VerifyOptions = {}): Promise<VerifyResult> {
  const now = options.now ?? new Date();
  const checks: VerifyCheck[] = [];
  const result = (company: Company | null, extra: Partial<VerifyResult> = {}): VerifyResult => ({
    verdict: checks.some((c) => c.result === "fail") ? "fail" : checks.some((c) => c.result === "warn") ? "warn" : "pass",
    checks,
    company,
    ...extra,
    checkedAt: now.toISOString(),
  });

  // Invalid IDs and unsupported countries are the caller's mistake: they throw, like lookup().
  const company = await lookup(input.country, input.id, options);
  if (!company) {
    checks.push({ check: "register", result: "fail", detail: `No company with this ID in the official register of ${input.country.toUpperCase()}.` });
    return result(null);
  }
  checks.push({ check: "register", result: "pass", detail: `Found in ${company.source.register}.` });

  const [statusResult, statusDetail] = STATUS_CHECK[company.status];
  checks.push({ check: "status", result: statusResult, detail: statusDetail });

  const extra: Partial<VerifyResult> = {};
  const run = <T>(enabled: boolean, f: () => Promise<T>) => (enabled ? f() : Promise.resolve(undefined));

  // The network checks don't depend on each other: run them together.
  const [insolvency, vatCheck, sanctions, lei] = await Promise.all([
    run(options.insolvency !== false && company.country === "CZ", () => insolvencyCheck(company, options, extra)),
    vatStep(input, company, options, extra),
    run(options.sanctions !== false, () => sanctionsCheck(input, company, options, extra)),
    run(options.lei !== false, () => leiCheck(input, company, options, extra)),
  ]);
  if (insolvency) checks.push(insolvency);
  if (input.name?.trim()) {
    // Some registers also give the name in English (e.g. Israel); a match with either counts.
    const names = [company.name, ...Object.entries(company.otherIds ?? {}).filter(([k]) => /name/i.test(k)).map(([, v]) => v)];
    const rank = { same: 0, similar: 1, different: 2 } as const;
    const m = names.map((n) => compareNames(input.name!, n)).sort((a, b) => rank[a] - rank[b])[0]!;
    checks.push(
      m === "same"
        ? { check: "name", result: "pass", detail: `The name matches the register: "${company.name}".` }
        : m === "similar"
          ? { check: "name", result: "warn", detail: `The name is similar but not the same. Register: "${company.name}".` }
          : { check: "name", result: "fail", detail: `The name doesn't match. Register: "${company.name}".` },
    );
  }

  checks.push(vatCheck);
  if (sanctions) checks.push(sanctions);
  if (lei) checks.push(lei);

  return result(company, extra);
}

type Extra = Partial<VerifyResult>;

async function vatStep(input: VerifyInput, company: Company, options: VerifyOptions, extra: Extra): Promise<VerifyCheck> {
  const given = input.vatId?.replace(/[\s.\-]/g, "").toUpperCase();
  const vatId = given || company.vatId;
  if (!vatId) return { check: "vat", result: "skipped", detail: "No VAT number given and none in the register (the company may not be VAT registered)." };
  if (!parseVatId(vatId)) return { check: "vat", result: "skipped", detail: `${vatId} can't be checked in VIES (only EU VAT numbers can).` };
  try {
    const v = await checkVat(vatId, options);
    extra.vat = v;
    const mismatch = given && company.vatId && given !== company.vatId.replace(/[\s.\-]/g, "").toUpperCase();
    if (!v.valid) return { check: "vat", result: "fail", detail: `VIES says ${v.vatId} is not a valid VAT number today.` };
    if (mismatch) return { check: "vat", result: "warn", detail: `${v.vatId} is valid, but the register lists ${company.vatId} for this company.` };
    return { check: "vat", result: "pass", detail: `VIES confirms ${v.vatId} is a valid VAT number.` };
  } catch (e) {
    if (e instanceof RegistryError && e.code === "invalid-id") return { check: "vat", result: "fail", detail: `${vatId} is not a well-formed VAT number.` };
    return { check: "vat", result: "warn", detail: `The VAT number couldn't be checked right now (${e instanceof RegistryError ? e.code : "error"}). Try again later.` };
  }
}

async function leiCheck(input: VerifyInput, company: Company, options: VerifyOptions, extra: Extra): Promise<VerifyCheck> {
  try {
    const nationalId = company.id;
    const lei = (await findLei(company.country, nationalId, options)) ?? (nationalId !== input.id.trim() ? await findLei(company.country, input.id.trim(), options) : null);
    if (!lei) return { check: "lei", result: "skipped", detail: "No LEI found. Normal for most small companies." };
    extra.lei = lei;
    return { check: "lei", result: "pass", detail: `LEI ${lei.id} (${lei.otherIds?.["LEI registration"] ?? "status unknown"}).` };
  } catch {
    return { check: "lei", result: "skipped", detail: "The LEI register couldn't be reached." };
  }
}

async function insolvencyCheck(company: Company, options: VerifyOptions, extra: Extra): Promise<VerifyCheck> {
  try {
    const found = await checkCzInsolvency(company.id, options);
    extra.insolvency = found;
    if (!found.length) return { check: "insolvency", result: "pass", detail: "No ongoing insolvency proceedings in the Czech insolvency register (ISIR)." };
    const p = found.find((x) => x.stage === "decided") ?? found[0]!;
    return {
      check: "insolvency",
      result: p.stage === "decided" ? "fail" : "warn",
      detail: `Insolvency register (ISIR): ${p.caseNumber}, ${p.stateText}${p.startedOn ? ` since ${p.startedOn}` : ""}.`,
    };
  } catch (e) {
    return { check: "insolvency", result: "warn", detail: `The insolvency register couldn't be checked right now (${e instanceof RegistryError ? e.code : "error"}).` };
  }
}

async function sanctionsCheck(input: VerifyInput, company: Company, options: VerifyOptions, extra: Extra): Promise<VerifyCheck> {
  try {
    const index = await sanctionsIndex(options);
    const names = [company.name, ...Object.entries(company.otherIds ?? {}).filter(([k]) => /name/i.test(k)).map(([, v]) => v)];
    if (input.name?.trim()) names.push(input.name);
    const r = screen(index, names, { country: company.country, number: company.id });
    extra.sanctions = r.matches;
    const listed = (m: SanctionsMatch) => `${m.entity.list}: "${m.entity.name}"${m.entity.reference ? ` (${m.entity.reference})` : ""}`;
    const byId = r.matches.filter((m) => m.matchedBy === "id");
    if (byId.length) return { check: "sanctions", result: "fail", detail: `The company's ID is on a sanctions list. ${byId.map(listed).join("; ")}.` };
    if (r.matches.length) return { check: "sanctions", result: "warn", detail: `The name matches a sanctions list entry. Check whether it is the same company: ${r.matches.map(listed).join("; ")}.` };
    if (!r.checked.length) return { check: "sanctions", result: "warn", detail: "The sanctions lists couldn't be downloaded right now." };
    const missing = r.failed.length ? ` (${r.failed.join(", ")} couldn't be downloaded)` : "";
    return {
      check: "sanctions",
      result: r.failed.length ? "warn" : "pass",
      detail: `Not on the ${r.checked.join(", ")} sanctions lists (${r.entities.toLocaleString("en")} entities checked)${missing}.`,
    };
  } catch {
    return { check: "sanctions", result: "warn", detail: "The sanctions lists couldn't be checked right now." };
  }
}
