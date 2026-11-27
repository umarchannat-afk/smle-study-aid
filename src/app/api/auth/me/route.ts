import { z } from "zod";
import { CLOUD_PROVIDERS } from "@/lib/ai/config";
import { getViewer, isOwnerUser, publicUser } from "@/lib/auth/session";
import { mutate } from "@/lib/db/store";
import { err, json } from "@/lib/api";

export async function GET() {
  const v = await getViewer();
  return json({ user: v ? publicUser(v) : null });
}

const Profile = z.object({
  country: z.string().max(60).optional(),
  university: z.string().max(120).optional(),
  program: z.string().max(60).optional(),
  year: z.number().int().min(1).max(7).optional(),
  semester: z.number().int().min(1).max(3).optional(),
  subjects: z.array(z.string().max(60)).max(30).optional(),
  goals: z.array(z.string().max(60)).max(10).optional(),
  language: z.enum(["en", "ar-en"]).optional(),
  onboarded: z.boolean().optional(),
  cloudConsent: z.boolean().optional(),
  cloudProviders: z.array(z.enum(CLOUD_PROVIDERS)).max(CLOUD_PROVIDERS.length).optional(),
  studyPrefs: z.object({
    interfaceLanguage: z.enum(["en", "ar"]), content: z.enum(["en", "ar", "both"]), answer: z.enum(["en", "ar", "both"]), speech: z.enum(["en-US", "ar-SA"]),
    speechRate: z.number().min(0.5).max(2.5), speakNewAnswers: z.boolean(), voiceRate: z.number().min(0.5).max(2.5),
    voices: z.object({ en: z.string().max(200), ar: z.string().max(200) }).partial(), engine: z.enum(["auto", "browser", "mac"]),
  }).partial().optional(),
});

/** Update own profile (onboarding). Plan/role fields are NOT accepted here. */
export async function PATCH(req: Request) {
  const v = await getViewer();
  if (!v) return err(401, "Sign in required");
  const p = Profile.safeParse(await req.json().catch(() => null));
  if (!p.success) return err(400, "Invalid profile");
  mutate((db) => {
    const u = db.users.find((x) => x.id === v.user.id)!;
    const prev = u.profile ?? {};
    let providers = p.data.cloudProviders ?? prev.cloudProviders ?? (prev.cloudConsent ? ["gemini"] : []);
    if (p.data.cloudConsent === false) providers = [];
    if (p.data.cloudConsent === true && !p.data.cloudProviders && !providers.includes("gemini")) providers = [...providers, "gemini"];
    const consentChanged = p.data.cloudConsent !== undefined || p.data.cloudProviders !== undefined;
    const studyPrefs = p.data.studyPrefs ? { ...(prev as { studyPrefs?: Record<string, unknown> }).studyPrefs, ...p.data.studyPrefs } : (prev as { studyPrefs?: Record<string, unknown> }).studyPrefs;
    u.profile = { ...prev, ...p.data, studyPrefs, cloudProviders: [...new Set(providers)], cloudConsent: providers.length > 0, ...(consentChanged ? { cloudConsentAt: new Date().toISOString() } : {}) };
  });
  return json({ ok: true });
}

/** Account deletion (spec §19). Removes user, subscription, progress and usage rows. */
export async function DELETE() {
  const v = await getViewer();
  if (!v) return err(401, "Sign in required");
  if (isOwnerUser(v.user)) return err(400, "The configured owner account cannot be deleted here. Change OWNER_EMAIL first if you need to transfer ownership.");
  if (v.user.demo) return err(400, "Seeded demo accounts cannot be deleted");
  mutate((db) => {
    db.users = db.users.filter((u) => u.id !== v.user.id);
    db.subscriptions = db.subscriptions.filter((s) => s.userId !== v.user.id);
    delete db.progress[v.user.id];
    db.usage = db.usage.filter((u) => u.userId !== v.user.id);
  });
  return json({ ok: true });
}
