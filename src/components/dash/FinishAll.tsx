"use client";
/** One button that writes the missing parts of every unfinished guide, one after the other. */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, Loader2, Square, Wand2 } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";

type Job = { id: string; lectureId: string; status: string; batch?: boolean; resumeAt?: string };
type Info = { unfinished: number; jobs: Job[] };

export function FinishAll() {
  const { t } = useLocale();
  const router = useRouter();
  const [info, setInfo] = useState<Info | null>(null);
  const [msg, setMsg] = useState("");
  const load = async () => {
    const r = await fetch("/api/generate", { cache: "no-store" }).catch(() => null);
    if (r?.ok) setInfo((await r.json()) as Info);
  };
  const batch = (info?.jobs ?? []).filter((j) => j.batch);
  const count = (...s: string[]) => batch.filter((j) => s.includes(j.status)).length;
  const writing = count("running");
  const queued = count("queued");
  const waiting = count("waiting");
  const busy = writing + queued > 0;
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (!busy && !waiting) return;
    const i = setInterval(() => void load(), busy ? 4000 : 60_000);
    return () => clearInterval(i);
  }, [busy, waiting]);
  // the cards below show "Fully generated" as soon as a guide is finished
  const left = writing + queued + waiting;
  const before = useRef(left);
  useEffect(() => { if (left < before.current) router.refresh(); before.current = left; }, [left, router]);
  const act = async (action: "finish-all" | "stop-all") => {
    setMsg("");
    const r = await fetch("/api/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) }).catch(() => null);
    if (!r?.ok) setMsg(((await r?.json().catch(() => null)) as { error?: string } | null)?.error ?? t("The app did not answer. Try again."));
    await load();
  };
  if (!info || (!info.unfinished && !left)) return null;
  const resume = batch.map((j) => j.resumeAt).filter((x): x is string => !!x).sort()[0];
  return (
    <section className="card flex flex-wrap items-center gap-3 p-4" data-testid="finish-all">
      {busy ? <Loader2 size={20} className="animate-spin text-teal" /> : waiting ? <Clock size={20} className="text-saffron" /> : <Wand2 size={20} className="text-teal" />}
      <div className="min-w-[220px] flex-1">
        <p className="font-bold">
          {busy ? `${t("Finishing your guides")}: ${writing} ${t("being written")}, ${queued} ${t("next")}${waiting ? `, ${waiting} ${t("waiting")}` : ""}` : waiting ? `${waiting} ${t("guides are waiting for the free AI allowance")}` : `${info.unfinished} ${t(info.unfinished === 1 ? "guide is not finished" : "guides are not finished")}`}
        </p>
        <p className="text-sm text-muted">
          {waiting && !busy
            ? <>{t("The rest continues by itself. Keep the app open, or open it again later.")}{resume && ` ${t("Continues at")} ${new Date(resume).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" })}.`}</>
            : t("Only the missing parts are written. Everything that is finished stays as it is.")}
        </p>
        {msg && <p className="mt-1 text-sm text-bad">{msg}</p>}
      </div>
      {left ? <button className="btn btn-ghost btn-sm" onClick={() => act("stop-all")} data-testid="stop-all"><Square size={13} /> {t("Stop")}</button> : null}
      {!busy && <button className="btn btn-primary" onClick={() => act("finish-all")} disabled={!info.unfinished} hidden={!info.unfinished} data-testid="finish-all-start"><Wand2 size={15} /> {t("Finish all")}</button>}
    </section>
  );
}
