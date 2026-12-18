/**
 * Repair of structured-output slips (raw line breaks in strings, trailing commas, cut-off endings) and
 * per-item salvage of a broken list. Copied unchanged from src/lib/ai/pipeline.ts, which is server-only
 * (node:fs), so the Pages Function and the background Worker can use it too.
 */
/**
 * Repairs common structured-output slips without changing content: trailing commas, comments, raw line breaks
 * inside strings, text after the object, and output cut off mid-way (closed after the last complete value).
 */
export function repairJson(src: string): string {
  let out = "";
  let inStr = false;
  let esc = false;
  const stack: string[] = [];
  let safe = -1;
  let safeStack: string[] = [];
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inStr) {
      if (esc) { out += ch; esc = false; continue; }
      if (ch === "\\") { out += ch; esc = true; continue; }
      if (ch === '"') { inStr = false; out += ch; continue; }
      if (ch === "\n") { out += "\\n"; continue; }
      if (ch === "\r") continue;
      if (ch === "\t") { out += "\\t"; continue; }
      out += ch;
      continue;
    }
    if (ch === '"') { inStr = true; out += ch; continue; }
    // single-quoted string -> double-quoted (outside double-quoted strings only)
    if (ch === "'") {
      let j = i + 1;
      let body = "";
      while (j < src.length && src[j] !== "'" && src[j] !== "\n") { body += src[j] === '"' ? '\\"' : src[j]; j++; }
      if (src[j] === "'") { out += `"${body}"`; i = j; continue; }
    }
    // unquoted property name: {key: ...} / , key: ...
    if (/[A-Za-z_$]/.test(ch) && /[{,]\s*$/.test(out)) {
      const m = /^[A-Za-z_$][\w$]*/.exec(src.slice(i));
      if (m && /^\s*:/.test(src.slice(i + m[0].length))) { out += `"${m[0]}"`; i += m[0].length - 1; continue; }
    }
    // Python-style literals
    if (/[TFN]/.test(ch)) {
      const m = /^(True|False|None)\b/.exec(src.slice(i));
      if (m) { out += m[1] === "True" ? "true" : m[1] === "False" ? "false" : "null"; i += m[1].length - 1; continue; }
    }
    if (ch === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (ch === "/" && src[i + 1] === "*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? src.length : e + 1; continue; }
    if (ch === ",") {
      let j = i + 1;
      while (j < src.length && /\s/.test(src[j])) j++;
      if (src[j] === "}" || src[j] === "]") continue;
      out += ch;
      continue;
    }
    if (ch === "{" || ch === "[") { stack.push(ch === "{" ? "}" : "]"); out += ch; continue; }
    if (ch === "}" || ch === "]") {
      stack.pop();
      out += ch;
      if (!stack.length) return out; // ignore anything after the top-level value
      safe = out.length;
      safeStack = [...stack];
      continue;
    }
    out += ch;
  }
  if (safe < 0) return out;
  return out.slice(0, safe).replace(/,\s*$/, "") + [...safeStack].reverse().join("");
}

/** Item objects from a `{"key": [ {...}, {...} ]}` answer that is not valid JSON as a whole: each item parsed on its own. */
export function salvageItems(text: string, key: string): unknown[] {
  const ki = text.indexOf(`"${key}"`);
  let i = text.indexOf("[", ki < 0 ? 0 : ki);
  if (i < 0) return [];
  const items: unknown[] = [];
  let depth = 0;
  let inStr = false;
  let esc = false;
  let start = -1;
  for (i += 1; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === "{" || ch === "[") { if (depth === 0 && ch === "{") start = i; depth++; continue; }
    if (ch === "}" || ch === "]") {
      if (depth === 0) break; // end of the items array
      depth--;
      if (depth === 0 && start >= 0) {
        try { items.push(JSON.parse(repairJson(text.slice(start, i + 1)))); } catch { /* unrecoverable item: skipped */ }
        start = -1;
      }
    }
  }
  return items;
}
