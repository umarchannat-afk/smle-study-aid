"use client";
/**
 * History taking (OSCE): worked example stations made from this lecture, in simple English.
 * Shows exactly what to say — questions with a short "why", the explanation, instructions,
 * side effects and when to come back. Practice mode hides the words until you tap them.
 */
import { useCallback, useEffect, useState } from "react";
import { ClipboardList, Eye, EyeOff, MessageSquareQuote, Stethoscope } from "lucide-react";
import type { OsceSection, OsceStation } from "@/lib/schema/osce";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useLecture } from "../context";
import { Refs, SectionTitle } from "../bits";
import { MoreSlider } from "../MoreSlider";
import { MORE_BATCH, MORE_MAX } from "@/lib/content/more-limits";
import { OPEN_EDITION } from "@/lib/edition";

async function call(id: string, method: "GET" | "POST", count?: number): Promise<{ stations?: OsceStation[]; error?: string }> {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(`/api/lectures/${encodeURIComponent(id)}/osce`, { method, ...(count ? { headers: { "content-type": "application/json" }, body: JSON.stringify({ count }) } : {}), signal: AbortSignal.timeout(method === "POST" ? 240_000 : 20_000) });
      const j = (await r.json().catch(() => ({}))) as { stations?: OsceStation[]; error?: string };
      if (!r.ok) return { error: j.error ?? "History taking is not available right now." };
      return j;
    } catch {
      if (method === "POST" || attempt >= 1) return { error: "The connection dropped. Please try again." };
    }
  }
}

export function HistoryTaking() {
  const { lectureId } = useLecture();
  const { t } = useLocale();
  const [list, setList] = useState<OsceStation[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(0);

  useEffect(() => {
    let live = true;
    void call(lectureId, "GET").then((r) => { if (!live) return; setList(r.stations ?? []); if (r.error) setError(r.error); });
    return () => { live = false; };
  }, [lectureId]);

  const generate = useCallback(async () => {
    setBusy(true); setError(null);
    const r = await call(lectureId, "POST");
    setBusy(false);
    if (r.stations?.length) { setList(r.stations); setOpen(0); } else setError(r.error ?? "No station came back. Please try again.");
  }, [lectureId]);

  const add = async (count: number) => {
    setBusy(true); setError(null);
    // each call adds up to 3 stations; stop as soon as one adds nothing
    for (let have = list?.length ?? 0; have < count;) {
      const r = await call(lectureId, "POST", count);
      if (!r.stations?.length) { setError(r.error ?? "No station came back. Please try again."); break; }
      setList(r.stations);
      if (r.stations.length <= have) break;
      have = r.stations.length;
    }
    setBusy(false);
  };

  return (
    <section data-testid="history-taking">
      <SectionTitle kicker={t("OSCE")} title={t("History taking")}>
        {t("A worked example of what to say to the patient for this lecture: the questions to ask and why, how to explain it in plain English, the plan, side effects and when to come back.")}
      </SectionTitle>
      {list === null && <div className="h-28 animate-pulse rounded-2xl bg-sunken" aria-busy="true" />}
      {list !== null && list.length === 0 && (
        <div className="card space-y-3 p-5">
          <p className="text-[15px]">{t("Make 6 OSCE history-taking stations from this lecture, written in simple English.")}</p>
          <button className="btn btn-primary" onClick={() => void generate()} disabled={busy} data-testid="osce-generate">
            <ClipboardList size={16} /> {busy ? t("Writing 6 stations… (1–2 minutes)") : t("Make my OSCE stations")}
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-3 rounded-lg bg-saffron-soft px-3 py-2 text-sm text-saffron">{t(error)}</p>}
      {!!list?.length && (
        <div className="space-y-4">
          {list.length > 1 && (
            <div className="no-scrollbar flex gap-2 overflow-x-auto" role="tablist" aria-label={t("History taking")}>
              {list.map((s, i) => (
                <button key={s.id} role="tab" aria-selected={open === i} onClick={() => setOpen(i)} className={`btn btn-sm shrink-0 ${open === i ? "btn-primary" : "btn-ghost"}`}>{i + 1}. {s.title}</button>
              ))}
            </div>
          )}
          {!OPEN_EDITION && <MoreSlider label="Stations" have={list.length} max={MORE_MAX.osce} batch={MORE_BATCH.osce} requests={(n) => n + Math.ceil(n / MORE_BATCH.osce)} busy={busy} onAdd={(n) => void add(n)} />}
          <Station key={list[open].id} s={list[open]} />
        </div>
      )}
    </section>
  );
}

function Station({ s }: { s: OsceStation }) {
  const { t } = useLocale();
  const [practice, setPractice] = useState(false);
  const [shown, setShown] = useState<Set<string>>(new Set());
  const reveal = (k: string) => setShown((x) => new Set(x).add(k));
  const asks = s.sections.filter((x) => x.kind === "ask");
  const rest = s.sections.filter((x) => x.kind !== "ask");
  const body = (sec: OsceSection, si: number) => (
    <Part key={si} sec={sec} hidden={(k) => practice && !shown.has(`${si}.${k}`)} reveal={(k) => reveal(`${si}.${k}`)} />
  );
  return (
    <article className="card space-y-6 p-5 sm:p-6" data-testid="osce-station">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-semibold text-teal"><Stethoscope size={16} /> {s.setting}</p>
          <button className="btn btn-ghost btn-sm" onClick={() => { setPractice((p) => !p); setShown(new Set()); }} aria-pressed={practice} data-testid="osce-practice">
            {practice ? <Eye size={15} /> : <EyeOff size={15} />} {practice ? t("Show all answers") : t("Practice mode: hide answers")}
          </button>
        </div>
        <h3 className="text-xl font-bold">{t("Clinical scenario")}: {s.title}</h3>
        <p className="text-[15.5px] leading-relaxed"><b>{t("Patient")}:</b> {s.patient} {t("Likely diagnosis")}: <b>{s.diagnosis}</b>.</p>
        <p className="rounded-xl border border-line bg-sunken px-4 py-3 text-[15px]"><b>{t("Examiner")}:</b> {s.task}</p>
        {!!s.pages.length && <p className="text-sm text-muted">{t("Based on your slides")} <Refs pages={s.pages} /></p>}
      </header>
      {asks.map((sec, i) => body(sec, i))}
      {s.plan && (
        <div className="rounded-xl border border-teal/40 bg-teal-soft/40 px-4 py-3 text-[15px] leading-relaxed">
          <b>{t("Your choice")}:</b> {s.plan}
        </div>
      )}
      {rest.map((sec, i) => body(sec, asks.length + i))}
      <p className="border-t border-line pt-4 text-sm text-muted">{t("Practise saying these out loud. Examiners mark how clearly and kindly you speak, not only what you know.")}</p>
    </article>
  );
}

function Part({ sec, hidden, reveal }: { sec: OsceSection; hidden: (k: number) => boolean; reveal: (k: number) => void }) {
  const { t } = useLocale();
  const say = (text: string, k: number, cls = "") => hidden(k)
    ? <button className={`osce-hide ${cls}`} onClick={() => reveal(k)}>{t("Tap to see what to say")}</button>
    : <span className={cls}>&ldquo;{text}&rdquo;</span>;
  return (
    <section className="space-y-3" data-kind={sec.kind}>
      <h4 className="flex flex-wrap items-center gap-2 text-[17px] font-bold">
        {sec.title}
        {sec.pages.length ? <Refs pages={sec.pages} /> : (sec.kind === "instruct" || sec.kind === "warn") && <span className="chip text-xs">{t("Beyond this lecture — check guidelines")}</span>}
      </h4>
      {sec.kind === "ask" && (
        <ol className="list-decimal space-y-2.5 ps-6 text-[15.5px] leading-relaxed">
          {sec.lines.map((l, k) => <li key={k}>{say(l.say, k, "font-semibold")}{l.why && <i className="text-muted"> ({l.why})</i>}</li>)}
        </ol>
      )}
      {sec.kind === "instruct" && (
        <ul className="list-disc space-y-2.5 ps-6 text-[15.5px] leading-relaxed">
          {sec.lines.map((l, k) => <li key={k}>{l.label && <b>{l.label}: </b>}{say(l.say, k, "italic")}{l.why && <span className="text-muted"> — {l.why}</span>}</li>)}
        </ul>
      )}
      {(sec.kind === "explain" || sec.kind === "warn" || sec.kind === "safetynet") && (
        <div className={`osce-quote osce-${sec.kind} space-y-2`}>
          <MessageSquareQuote size={18} className="opacity-60" aria-hidden />
          {sec.lines.map((l, k) => <p key={k}>{say(l.say, k)}{l.why && <i className="block pt-1 text-sm font-normal text-muted">{l.why}</i>}</p>)}
        </div>
      )}
    </section>
  );
}
