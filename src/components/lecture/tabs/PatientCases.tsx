"use client";
/**
 * Lecture → Patient: SMLE-style patient cases built from this lecture, solved one step at a time.
 * Each step links to the slides that explain it, so the bedside answer connects back to the science.
 */
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ChevronRight, RotateCcw, Stethoscope, XCircle } from "lucide-react";
import type { PatientCase } from "@/lib/schema/cases";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useLecture } from "../context";
import { Refs, SectionTitle } from "../bits";

const STAGE: Record<string, string> = { history: "History", exam: "Examination", investigations: "Investigations", diagnosis: "Diagnosis", management: "Management" };

async function call(id: string, method: "GET" | "POST"): Promise<{ cases?: PatientCase[]; error?: string }> {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(`/api/lectures/${encodeURIComponent(id)}/cases`, { method, signal: AbortSignal.timeout(method === "POST" ? 130_000 : 20_000) });
      const j = (await r.json().catch(() => ({}))) as { cases?: PatientCase[]; error?: string };
      if (!r.ok) return { error: j.error ?? "Patient cases are not available right now." };
      return j;
    } catch {
      if (method === "POST" || attempt >= 1) return { error: "The connection dropped. Please try again." };
    }
  }
}

export function PatientCases() {
  const { lectureId } = useLecture();
  const { t } = useLocale();
  const [cases, setCases] = useState<PatientCase[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(0);

  useEffect(() => {
    let live = true;
    void call(lectureId, "GET").then((r) => { if (!live) return; setCases(r.cases ?? []); if (r.error) setError(r.error); });
    return () => { live = false; };
  }, [lectureId]);

  const generate = useCallback(async () => {
    setBusy(true); setError(null);
    const r = await call(lectureId, "POST");
    setBusy(false);
    if (r.cases?.length) { setCases(r.cases); setOpen(0); } else setError(r.error ?? "No cases came back. Please try again.");
  }, [lectureId]);

  return (
    <section data-testid="patient-cases">
      <SectionTitle kicker={t("Lecture → Patient")} title={t("Patient Cases")}>
        {t("Solve SMLE-style patients built from this lecture, one step at a time. Every answer links back to the slide that explains it.")}
      </SectionTitle>
      {cases === null && <div className="h-28 animate-pulse rounded-2xl bg-sunken" aria-busy="true" />}
      {cases !== null && cases.length === 0 && (
        <div className="card space-y-3 p-5">
          <p className="text-[15px]">{t("Turn this lecture into 3–4 patient cases: history, examination, investigations, diagnosis and management.")}</p>
          <button className="btn btn-primary" onClick={() => void generate()} disabled={busy} data-testid="cases-generate">
            <Stethoscope size={16} /> {busy ? t("Writing patient cases… (up to a minute)") : t("Make patient cases")}
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-3 rounded-lg bg-saffron-soft px-3 py-2 text-sm text-saffron">{t(error)}</p>}
      {!!cases?.length && (
        <div className="space-y-4">
          <div className="no-scrollbar flex gap-2 overflow-x-auto" role="tablist" aria-label={t("Patient Cases")}>
            {cases.map((c, i) => (
              <button key={c.id} role="tab" aria-selected={open === i} onClick={() => setOpen(i)} className={`btn btn-sm shrink-0 ${open === i ? "btn-primary" : "btn-ghost"}`} data-testid={`case-tab-${i}`}>
                {i + 1}. {c.title}
              </button>
            ))}
          </div>
          <CaseRunner key={cases[open].id} c={cases[open]} />
        </div>
      )}
    </section>
  );
}

function CaseRunner({ c }: { c: PatientCase }) {
  const { t } = useLocale();
  const [picks, setPicks] = useState<number[]>([]); // one answer per finished step
  const [choice, setChoice] = useState<number | null>(null);
  const step = picks.length; // index of the step being answered
  const done = step >= c.steps.length;
  const score = picks.filter((p, i) => p === c.steps[i].answer).length;

  return (
    <article className="card space-y-4 p-5" data-testid="case-runner">
      <header className="space-y-1">
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          <span className="rounded-full bg-teal-soft px-2 py-0.5 text-teal">{t("SMLE area")}: {t(c.area)}</span>
          <span className="rounded-full bg-sunken px-2 py-0.5 text-muted">{c.setting}</span>
        </div>
        <p className="text-[15.5px] leading-relaxed">{c.presentation}</p>
      </header>

      <ol className="space-y-3">
        {c.steps.slice(0, Math.min(step + 1, c.steps.length)).map((s, i) => {
          const answered = i < step;
          const picked = answered ? picks[i] : choice;
          return (
            <li key={i} className="rounded-xl border border-line p-4" data-testid={`case-step-${i}`}>
              <div className="card-tab">{i + 1} · {t(STAGE[s.stage] ?? s.stage)}</div>
              <p className="mt-1 text-[15px]">{s.reveal}</p>
              <p className="mt-2 font-bold">{s.question}</p>
              <div className="mt-2 grid gap-2">
                {s.options.map((o, k) => {
                  const right = answered && k === s.answer, wrong = answered && k === picked && k !== s.answer;
                  return (
                    <button key={k} disabled={answered} onClick={() => setChoice(k)} aria-pressed={picked === k}
                      className={`min-h-[44px] rounded-lg border px-3 py-2 text-start text-[14.5px] ${right ? "border-ok bg-teal-soft" : wrong ? "border-bad bg-coral-soft" : picked === k ? "border-ink bg-sunken" : "border-line hover:bg-sunken"}`}>
                      {right && <CheckCircle2 size={15} className="me-1 inline text-ok" />}{wrong && <XCircle size={15} className="me-1 inline text-bad" />}{o}
                    </button>
                  );
                })}
              </div>
              {answered ? (
                <div className="mt-3 rounded-lg bg-sunken p-3 text-[14.5px]">
                  <p>{s.explanation}</p>
                  <p className="mt-1 text-xs text-muted">{t("Why, in your lecture:")} <Refs pages={s.pages} /></p>
                </div>
              ) : (
                <button className="btn btn-primary btn-sm mt-3" disabled={choice === null} onClick={() => { setPicks((p) => [...p, choice!]); setChoice(null); }} data-testid="case-submit">
                  {t("Check answer")} <ChevronRight size={15} />
                </button>
              )}
            </li>
          );
        })}
      </ol>

      {done && (
        <footer className="space-y-2 rounded-xl bg-teal-soft p-4" data-testid="case-done">
          <p className="font-bold">{t("Case score")}: {score} / {c.steps.length}</p>
          <p className="text-[15px]"><b>{t("Bedside pearl")}:</b> {c.pearl}</p>
          {c.beyond && <p className="text-sm text-muted"><b>{t("Beyond this lecture (check guidelines)")}:</b> {c.beyond}</p>}
          <button className="btn btn-ghost btn-sm" onClick={() => { setPicks([]); setChoice(null); }}><RotateCcw size={14} /> {t("Try this case again")}</button>
        </footer>
      )}
    </article>
  );
}
