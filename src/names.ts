/** Company-name comparison shared by verify() and sanctions screening. */

const fold = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Legal-form words left out when names are compared ("ACME s.r.o." = "Acme"). */
const LEGAL_WORDS = new Set(
  "sro spol as akc vos ks zs ops sp z oo zoo gmbh mbh ag kg ohg ug ev sa sarl sas sasu sca snc eurl srl spa ltd limited plc llp lp llc inc corp corporation co company oy oyj ab publ asa ans da sia uab ab ou mtu tu se nv bv cv dac clg uc the and".split(
    " ",
  ),
);

/** Irish and British legal forms written in full → the abbreviations above. */
const LONG_FORMS: [RegExp, string][] = [
  [/\bdesignated activity company\b/g, "dac"],
  [/\bpublic limited company\b/g, "plc"],
  [/\bcompany limited by guarantee\b/g, "clg"],
  [/\bunlimited company\b/g, "uc"],
];

/** Words of a company name without accents, punctuation and legal-form words. Exported for tests. */
export function nameWords(name: string): string[] {
  const words = LONG_FORMS.reduce((s, [long, short]) => s.replace(long, short), fold(name))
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
