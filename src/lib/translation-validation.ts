/** Structural and safety checks for on-demand study translations. Never logs study text. */
const NEGATIVE = /\b(no|not|never|without|absence|absent|negative|neither|nor)\b|(?<![\p{L}\p{N}])(لا|لم|لن|ليس|ليست|غير|بدون|دون|عدم)(?![\p{L}\p{N}])/iu;
const MEDICAL = /\b(bilirubin|albumin|hepatocytes?|ligandin|heme oxygenase|glucuronosyltransferase|urobilinogen|conjugated|unconjugated|hyperbilirubinemia|facilitated diffusion|reticuloendothelial|Escherichia coli|Schistosoma haematobium|mg\/dL|NADPH|AST|ALT|UCB|CB|DNA|RNA)\b/gi;
const IMMUTABLE = /^(id|page|pages|answerIndex|correct|url|sourceFile|diagramId|lectureId|source|citation|provenance|format|type|mode|status|version)$/i;

/** Restore source-authored English medical terms next to their Arabic translations. */
export function preserveMedicalTerms(source: unknown, target: unknown, key = ""): unknown {
  if (typeof source === "string" && typeof target === "string") {
    if (IMMUTABLE.test(key) || /^(?:[A-Z0-9]{1,6})(?:[/%][A-Z0-9]{1,6})*$/.test(source)) return target;
    const missing = [...new Set(source.match(MEDICAL) ?? [])].filter((term) => !target.toLocaleLowerCase().includes(term.toLocaleLowerCase()));
    return missing.length ? `${target} (${missing.join(", ")})` : target;
  }
  if (Array.isArray(source) && Array.isArray(target) && source.length === target.length) {
    return source.map((item, index) => preserveMedicalTerms(item, target[index], key));
  }
  if (source && typeof source === "object" && target && typeof target === "object" && !Array.isArray(target)) {
    const sourceRecord = source as Record<string, unknown>;
    const targetRecord = target as Record<string, unknown>;
    if (Object.keys(sourceRecord).sort().join("|") !== Object.keys(targetRecord).sort().join("|")) return target;
    return Object.fromEntries(Object.keys(sourceRecord).map((childKey) => [childKey, preserveMedicalTerms(sourceRecord[childKey], targetRecord[childKey], childKey)]));
  }
  return target;
}

export type TranslationIssue = { path: string; code: "type" | "shape" | "immutable" | "number" | "negation" | "medical-term" | "not-arabic"; expectedCount?: number; actualCount?: number; missingKeys?: string[]; extraKeys?: string[] };

function normalizedNumbers(value: string) {
  const western = value.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
  return western.match(/\d+(?:\.\d+)?/g) ?? [];
}

/** Return first structural/factual problem using only a JSON path and category. */
export function translationIssue(source: unknown, target: unknown, key = "", path = "$", requireArabic = true): TranslationIssue | null {
  if (typeof source === "string") {
    if (typeof target !== "string") return { path, code: "type" };
    if (IMMUTABLE.test(key)) return source === target ? null : { path, code: "immutable" };
    if (/^(?:[A-Z0-9]{1,6})(?:[/%][A-Z0-9]{1,6})*$/.test(source)) return source === target ? null : { path, code: "immutable" };
    const sourceNumbers = normalizedNumbers(source);
    const targetNumbers = normalizedNumbers(target);
    if (sourceNumbers.join("|") !== targetNumbers.join("|")) return { path, code: "number" };
    // Require a corresponding negative expression when the source contains one.
    if (NEGATIVE.test(source) && !NEGATIVE.test(target)) return { path, code: "negation" };
    const terms = [...new Set(source.match(MEDICAL) ?? [])];
    if (terms.some((term) => !target.toLocaleLowerCase().includes(term.toLocaleLowerCase()))) return { path, code: "medical-term" };
    // Leave formulas, identifiers and very short labels alone; prose must have Arabic script.
    if (requireArabic && source.trim().split(/\s+/).length >= 4 && /\p{L}/u.test(source) && !/[\u0600-\u06FF]/u.test(target)) return { path, code: "not-arabic" };
    return null;
  }
  if (Array.isArray(source)) {
    if (!Array.isArray(target)) return { path, code: "type" };
    if (source.length !== target.length) return { path, code: "shape", expectedCount: source.length, actualCount: target.length };
    for (let i = 0; i < source.length; i++) {
      const issue = translationIssue(source[i], target[i], key, `${path}[${i}]`, requireArabic);
      if (issue) return issue;
    }
    return null;
  }
  if (source && typeof source === "object") {
    if (!target || typeof target !== "object" || Array.isArray(target)) return { path, code: "type" };
    const sourceKeys = Object.keys(source as object).sort();
    const targetKeys = Object.keys(target as object).sort();
    if (sourceKeys.join("|") !== targetKeys.join("|")) return { path, code: "shape", missingKeys: sourceKeys.filter((childKey) => !targetKeys.includes(childKey)), extraKeys: targetKeys.filter((childKey) => !sourceKeys.includes(childKey)) };
    for (const childKey of sourceKeys) {
      const issue = translationIssue((source as Record<string, unknown>)[childKey], (target as Record<string, unknown>)[childKey], childKey, `${path}.${childKey}`, requireArabic);
      if (issue) return issue;
    }
    return null;
  }
  return source === target ? null : { path, code: "type" };
}

export function isValidStudyTranslation(source: unknown, target: unknown) {
  return translationIssue(source, target) === null;
}
