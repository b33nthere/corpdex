import { RegistryError } from "./errors.js";
import { findLei } from "./lei.js";
import { lookup, type RegistryOptions } from "./registry.js";
import type { Company, VatCheck } from "./types.js";
import { checkVat, parseVatId } from "./vies.js";

export type CheckResult = "pass" | "warn" | "fail" | "skipped";

export interface VerifyCheck {
  /** What was checked. */
  check: "register" | "status" | "name" | "vat" | "lei";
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
}

export interface VerifyResult {
  /** "fail" if any check failed, "warn" if any needs a human look, else "pass". */
  verdict: "pass" | "warn" | "fail";
  checks: VerifyCheck[];
  company: Company | null;
  vat?: VatCheck;
  lei?: Company;
  checkedAt: string;
}

const fold = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Legal-form words left out when names are compared ("ACME s.r.o." = "Acme"). */
const LEGAL_WORDS = new Set(
  "sro spol as akc vos ks zs ops sp z oo zoo gmbh mbh ag kg ohg ug ev sa sarl sas sasu sca snc eurl srl spa ltd limited plc llp lp llc inc corp corporation co company oy oyj ab publ asa ans da sia uab ab ou mtu tu se nv bv cv the and".split(
    " ",
  ),
);

/** Words of a company name without accents, punctuation and legal-form words. Exported for tests. */
export function nameWords(name: string): string[] {
  const words = fold(name)
    .replace(/&/g, " and ")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  // Runs of single letters are abbreviations: "s. r. o." → "sro", "a.s." → "as".
  const merged: string[] = [];
  for (let i = 0; i < words.length; i++) {
    if (words[i]!.length === 1 && words[i + 1]?.length === 1) {
      let w = "";
      while (words[i]?.length === 1) w += words[i++];
      merged.push(w);
      i--;
    } else merged.push(words[i]!);
  }
  return merged.filter((w) => !LEGAL_WORDS.has(w));
}

/** Compare two company names: "same", "similar" (most words shared) or "different". Exported for tests. */
export function compareNames(a: string, b: string): "same" | "similar" | "different" {
  const x = nameWords(a);
  const y = nameWords(b);
  if (!x.length || !y.length) return fold(a).trim() === fold(b).trim() ? "same" : "different";
  if (x.join(" ") === y.join(" ")) return "same";
  if (x.join("") === y.join("")) return "same"; // "Ex Ample" / "Example"
  const sx = new Set(x);
  const shared = y.filter((w) => sx.has(w)).length;
  return shared / Math.min(x.length, y.length) >= 0.6 && shared / Math.max(x.length, y.length) >= 0.5 ? "similar" : "different";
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

  const extra: Partial<VerifyResult> = {};
  const given = input.vatId?.replace(/[\s.\-]/g, "").toUpperCase();
  const vatId = given || company.vatId;
  if (!vatId) {
    checks.push({ check: "vat", result: "skipped", detail: "No VAT number given and none in the register (the company may not be VAT registered)." });
  } else if (!parseVatId(vatId)) {
    checks.push({ check: "vat", result: "skipped", detail: `${vatId} can't be checked in VIES (only EU VAT numbers can).` });
  } else {
    try {
      const v = await checkVat(vatId, options);
      extra.vat = v;
      const mismatch = given && company.vatId && given !== company.vatId.replace(/[\s.\-]/g, "").toUpperCase();
      if (!v.valid) checks.push({ check: "vat", result: "fail", detail: `VIES says ${v.vatId} is not a valid VAT number today.` });
      else if (mismatch) checks.push({ check: "vat", result: "warn", detail: `${v.vatId} is valid, but the register lists ${company.vatId} for this company.` });
      else checks.push({ check: "vat", result: "pass", detail: `VIES confirms ${v.vatId} is a valid VAT number.` });
    } catch (e) {
      if (e instanceof RegistryError && e.code === "invalid-id") checks.push({ check: "vat", result: "fail", detail: `${vatId} is not a well-formed VAT number.` });
      else checks.push({ check: "vat", result: "warn", detail: `The VAT number couldn't be checked right now (${e instanceof RegistryError ? e.code : "error"}). Try again later.` });
    }
  }

  if (options.lei !== false) {
    try {
      const nationalId = company.id;
      const lei = (await findLei(company.country, nationalId, options)) ?? (nationalId !== input.id.trim() ? await findLei(company.country, input.id.trim(), options) : null);
      if (lei) {
        extra.lei = lei;
        checks.push({ check: "lei", result: "pass", detail: `LEI ${lei.id} (${lei.otherIds?.["LEI registration"] ?? "status unknown"}).` });
      } else checks.push({ check: "lei", result: "skipped", detail: "No LEI found. Normal for most small companies." });
    } catch {
      checks.push({ check: "lei", result: "skipped", detail: "The LEI register couldn't be reached." });
    }
  }

  return result(company, extra);
}
