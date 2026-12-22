/**
 * The student's own free Google key. It is kept in this browser and sent only to Google. With it every student has
 * their own free allowance, so nobody can use up anybody else's.
 */
import { env } from "./shims/process";
import { ME, getViewer } from "./shims/session";
import { mutate } from "@/lib/db/store";
import { testProvider } from "@/lib/ai/provider";

export const KEY_PLACE = "mn:google-key";
export const KEY_PAGE = "https://aistudio.google.com/apikey";
export const hasKey = () => !!env.AI_API_KEY;
export const keyEnd = () => (env.AI_API_KEY ?? "").slice(-4);

export function loadKey() {
  try { env.AI_API_KEY = localStorage.getItem(KEY_PLACE) || undefined; } catch { env.AI_API_KEY = undefined; }
}
async function use(key: string) {
  env.AI_API_KEY = key || undefined;
  await getViewer(); // creates the student's profile on the first visit
  mutate((db) => {
    const me = db.users.find((u) => u.id === ME);
    if (me) me.profile = { ...me.profile, cloudProviders: key ? ["gemini"] : [], cloudConsent: !!key, cloudConsentAt: new Date().toISOString() };
  });
}
export async function saveKey(key: string) {
  localStorage.setItem(KEY_PLACE, key);
  await use(key);
}
export async function forgetKey() {
  localStorage.removeItem(KEY_PLACE);
  await use("");
}

export type KeyProblem = "wrong" | "offline" | "region" | "refused";
/** Tests a key without saving it. A key whose allowance is used up, or a busy Google, still counts as working. */
export async function checkKey(key: string): Promise<{ ok: boolean; problem?: KeyProblem; detail?: string }> {
  // the list of models is free and does not count against the allowance
  const list = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!list) return { ok: false, problem: "offline" };
  if (!list.ok) {
    const detail = ((await list.json().catch(() => null)) as { error?: { message?: string } } | null)?.error?.message;
    if (list.status === 403) return { ok: false, problem: "refused", detail };
    if (/location is not supported/i.test(detail ?? "")) return { ok: false, problem: "region", detail };
    if (list.status < 500 && list.status !== 429) return { ok: false, problem: "wrong", detail };
  }
  const before = env.AI_API_KEY;
  env.AI_API_KEY = key;
  try {
    const r = await testProvider("gemini"); // one very small question
    if (r.ok || !["invalid_key", "forbidden", "account_unavailable", "payment_required"].includes(r.kind ?? "")) return { ok: true };
    return { ok: false, problem: r.kind === "invalid_key" ? "wrong" : r.kind === "account_unavailable" ? "region" : "refused", detail: r.error };
  } finally {
    env.AI_API_KEY = before;
  }
}
