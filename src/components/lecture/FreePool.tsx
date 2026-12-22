"use client";
import { useLocale } from "@/components/i18n/LocaleProvider";
/** What GET /api/generate says about the AI (`ai`), and the list of free models that share the work. */
export type PoolModel = { model: string; role: string; used: number; limit: number | null; about: boolean; state: "ready" | "used-up" | "resting" | "unavailable"; until: string | null };
export type ProviderStatus = { id: string; label: string; configured: boolean; enabled: boolean; eligible: boolean; reason: string; modelFast: string; keyEnv: string; keyUrl: string; privacy: string; privacyUrl: string; zeroCost: string; zeroCostCheck: string; down: { kind: string; reason: string; until: number } | null; limited: { model: string; until: string; usedUp?: boolean }[]; pool?: PoolModel[] };
export type AiStatus = {
  provider: string; modelFast: string; modelQuality: string; keyMissing: boolean; keyUrl: string; free: boolean;
  fallback?: { kind: string; reason: string; at: string; local?: boolean } | null; route?: { provider?: string; to?: string; reason: string } | null;
  localModel?: string; limited?: { model: string; until: string }[]; mode?: string; providers?: ProviderStatus[];
};

const ROLE: Record<string, { en: string; ar: string }> = {
  fast: { en: "everyday work", ar: "العمل اليومي" },
  quality: { en: "MCQs and clinical cases", ar: "الأسئلة والحالات السريرية" },
  backup: { en: "slow backup", ar: "احتياطي بطيء" },
};
/** Free models that share the work, with what is left today. Each has its own allowance, so one takes over from the other. */
export function FreePool({ pool }: { pool?: PoolModel[] }) {
  const ar = useLocale().locale === "ar";
  if (!pool?.length) return null;
  const time = (iso: string | null, soon: string) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : soon);
  const use = (m: PoolModel) => {
    const used = m.used.toLocaleString("en"), limit = m.limit?.toLocaleString("en");
    switch (m.state) {
      case "unavailable": return ar ? "غير متاح لهذا المفتاح" : "not offered for this key";
      case "used-up": return ar ? `انتهى رصيده حتى ${time(m.until, "الغد")}` : `used up until ${time(m.until, "tomorrow")}`;
      case "resting": return ar ? `مشغول، يُجرَّب مجددًا ${time(m.until, "قريبًا")}` : `busy, tried again at ${time(m.until, "soon")}`;
      default: return limit ? (ar ? `استُخدم ${used} من ${m.about ? "نحو " : ""}${limit} اليوم` : `${used} of ${m.about ? "about " : ""}${limit} used today`) : ar ? `استُخدم ${used} اليوم` : `${used} used today`;
    }
  };
  const ready = pool.filter((m) => m.state === "ready").length;
  return (
    <span className="mt-1 block text-xs" data-testid="free-pool">
      <span className="font-bold">{ar ? `${ready} من ${pool.length} نماذج مجانية جاهزة.` : `${ready} of ${pool.length} free models ready.`}</span>{" "}
      <span className="text-muted">{ar ? "عندما ينتهي رصيد أحدها يتولى التالي العمل." : "When one is used up, the next takes over."}</span>
      <span className="mt-1 grid gap-x-4 gap-y-0.5 sm:grid-cols-2">
        {pool.map((m) => (
          <span key={m.model} className="flex items-baseline gap-1.5">
            <span className={`inline-block size-2 shrink-0 rounded-full ${m.state === "ready" ? "bg-ok" : m.state === "unavailable" ? "bg-muted" : "bg-saffron"}`} aria-hidden />
            <span><bdi className="font-mono">{m.model}</bdi> <span className="text-muted">({ROLE[m.role]?.[ar ? "ar" : "en"] ?? m.role}): {use(m)}</span></span>
          </span>
        ))}
      </span>
    </span>
  );
}
