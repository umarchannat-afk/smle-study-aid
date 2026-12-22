/** Takes the place of src/components/lecture/CloudSetup.tsx: the student's own key instead of the server's keys. */
import Link from "next/link";
import { AlertTriangle, Cloud, KeyRound } from "lucide-react";
import { FreePool, type AiStatus } from "@/components/lecture/FreePool";
import { nextReset } from "@/lib/ai/quota";
import { useSay } from "./say";

export const clockTime = (t: number) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export function CloudSetup({ ai }: { ai: AiStatus | null; onChange?: () => void }) {
  const say = useSay();
  const google = ai?.providers?.find((p) => p.id === "gemini");
  if (!google) return null;
  if (!google.configured) return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-saffron/40 bg-saffron-soft px-4 py-3 text-sm" data-testid="no-key-banner">
      <KeyRound size={18} className="shrink-0" />
      <p className="min-w-[200px] flex-1">
        <strong className="block">{say("One step first: your own free AI key", "خطوة واحدة أولًا: مفتاحك المجاني")}</strong>
        {say("It takes about 2 minutes. No card, no payment.", "يستغرق نحو دقيقتين، بلا بطاقة ولا دفع.")}
      </p>
      <Link href="/key" className="btn btn-primary btn-sm">{say("Add my free key", "أضف مفتاحي المجاني")}</Link>
    </div>
  );
  if (google.down && ["invalid_key", "forbidden", "account_unavailable"].includes(google.down.kind)) return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-coral/40 bg-coral-soft px-4 py-3 text-sm" data-testid="key-refused">
      <AlertTriangle size={18} className="shrink-0 text-bad" />
      <p className="min-w-[200px] flex-1"><strong className="block">{say("Google does not accept your key any more.", "لم تعد Google تقبل مفتاحك.")}</strong>{google.down.reason.slice(0, 200)}</p>
      <Link href="/key" className="btn btn-primary btn-sm">{say("Check my key", "افحص مفتاحي")}</Link>
    </div>
  );
  return (
    <details className="rounded-xl border border-line bg-sunken px-4 py-3 text-sm" data-testid="key-status">
      <summary className="cursor-pointer font-bold"><Cloud size={15} className="me-1 inline" /> {say("Free AI is on, with your own Google key", "الذكاء الاصطناعي المجاني يعمل بمفتاحك من Google")}</summary>
      <FreePool pool={google.pool} />
      <p className="mt-2 text-xs text-muted">
        {say(`Your free allowance starts again every day at ${clockTime(nextReset("gemini"))}. Nobody else can use it up.`, `يتجدد رصيدك المجاني كل يوم في الساعة ${clockTime(nextReset("gemini"))}، ولا يستهلكه أحد غيرك.`)}{" "}
        <Link href="/key" className="font-semibold underline">{say("Change key", "غيّر المفتاح")}</Link>
      </p>
    </details>
  );
}
