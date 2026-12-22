/** Structured JSON logs. Never logs lecture text, request bodies, cookies or credentials (keys are redacted). */
const SECRET = /key|secret|token|password|authorization|cookie|session/i;
export function redact(fields: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (SECRET.test(k)) out[k] = "[redacted]";
    else if (typeof v === "string") out[k] = v.replace(/(AIza|gsk_|sk-)[\w-]{8,}/g, "[redacted]").slice(0, 300);
    else if (typeof v === "number" || typeof v === "boolean" || v == null) out[k] = v;
    else out[k] = String(v).slice(0, 300);
  }
  return out;
}
export function logEvent(level: "info" | "warn" | "error", event: string, fields: Record<string, unknown> = {}) {
  const line = JSON.stringify({ t: new Date().toISOString(), level, event, ...redact(fields) });
  if (level === "error") console.error(line); else console.log(line);
}
