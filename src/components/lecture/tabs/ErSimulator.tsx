"use client";
/**
 * ER Simulator: manage a live patient built from this lecture. Every decision changes the monitor;
 * unsafe decisions are logged as critical errors, and the debrief scores the management like an
 * examiner. Lecture-backed steps link to their slides; the rest is marked "beyond this lecture".
 */
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronRight, HeartPulse, RotateCcw, ShieldCheck, Siren, XCircle } from "lucide-react";
import { alarms, applyChange, simResult, type PatientSim, type SimAction, type Vitals } from "@/lib/schema/sim";
import { suggestFocus } from "@/lib/audio/focus";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useLecture } from "../context";
import { Refs, SectionTitle } from "../bits";
import { MoreSlider } from "../MoreSlider";
import { MORE_BATCH, MORE_MAX } from "@/lib/content/more-limits";
import { OPEN_EDITION } from "@/lib/edition";

async function call(id: string, method: "GET" | "POST", count?: number): Promise<{ sims?: PatientSim[]; error?: string }> {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(`/api/lectures/${encodeURIComponent(id)}/sim`, { method, ...(count ? { headers: { "content-type": "application/json" }, body: JSON.stringify({ count }) } : {}), signal: AbortSignal.timeout(method === "POST" ? 130_000 : 20_000) });
      const j = (await r.json().catch(() => ({}))) as { sims?: PatientSim[]; error?: string };
      if (!r.ok) return { error: j.error ?? "The ER simulator is not available right now." };
      return j;
    } catch {
      if (method === "POST" || attempt >= 1) return { error: "The connection dropped. Please try again." };
    }
  }
}

/** `preset` shows prepared patients without an account, a request or an AI call (public tour). */
export function ErSimulator({ preset }: { preset?: PatientSim[] } = {}) {
  const { lectureId } = useLecture();
  const { t } = useLocale();
  const [sims, setSims] = useState<PatientSim[] | null>(preset ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(0);
  useEffect(() => suggestFocus("er"), []); // highlights ER Mode in the focus audio button; never plays by itself

  useEffect(() => {
    if (preset) return;
    let live = true;
    void call(lectureId, "GET").then((r) => { if (!live) return; setSims(r.sims ?? []); if (r.error) setError(r.error); });
    return () => { live = false; };
  }, [lectureId, preset]);

  const generate = useCallback(async (count: number = MORE_BATCH.sims) => {
    setBusy(true); setError(null);
    // each call adds up to 3 patients; stop as soon as one adds nothing
    for (let have = -1; ;) {
      const r = await call(lectureId, "POST", count);
      if (!r.sims?.length) { setError(r.error ?? "No simulation came back. Please try again."); break; }
      setSims(r.sims);
      setOpen((o) => (r.sims!.length > o ? o : 0));
      if (r.sims.length >= count || r.sims.length <= have) break;
      have = r.sims.length;
    }
    setBusy(false);
  }, [lectureId]);

  return (
    <section data-testid="er-simulator">
      <SectionTitle kicker={t("ER Simulator")} title={t("Manage a live patient")}>
        {t("Every decision changes the patient's vital signs. Unsafe choices are flagged as critical errors, and an examiner-style debrief tells you if your management was safe.")}
      </SectionTitle>
      {sims === null && <div className="h-28 animate-pulse rounded-2xl bg-sunken" aria-busy="true" />}
      {sims !== null && sims.length === 0 && (
        <div className="card space-y-3 p-5">
          <p className="text-[15px]">{t("Turn this lecture into 3 live patients you stabilise, investigate, diagnose and treat.")}</p>
          <button className="btn btn-primary" onClick={() => void generate()} disabled={busy} data-testid="sim-generate">
            <Siren size={16} /> {busy ? t("Preparing the patient… (up to a minute)") : t("Start the ER simulator")}
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-3 rounded-lg bg-saffron-soft px-3 py-2 text-sm text-saffron">{t(error)}</p>}
      {!!sims?.length && (
        <div className="space-y-4">
          {sims.length > 1 && (
            <div className="no-scrollbar flex gap-2 overflow-x-auto" role="tablist" aria-label={t("ER Simulator")}>
              {sims.map((s, i) => (
                <button key={s.id} role="tab" aria-selected={open === i} onClick={() => setOpen(i)} className={`btn btn-sm shrink-0 ${open === i ? "btn-primary" : "btn-ghost"}`}>{i + 1}. {s.title}</button>
              ))}
            </div>
          )}
          <SimRunner key={sims[open].id} sim={sims[open]} />
          {!preset && !OPEN_EDITION && <MoreSlider label="Patients" have={sims.length} max={MORE_MAX.sims} batch={MORE_BATCH.sims} busy={busy} onAdd={(n) => void generate(n)} />}
          {!preset && OPEN_EDITION && sims.length < 3 && <button className="btn btn-ghost btn-sm" onClick={() => void generate()} disabled={busy}><Siren size={14} /> {busy ? t("Preparing more patients…") : t(`Add ${3 - sims.length} more patient${3 - sims.length > 1 ? "s" : ""}`)}</button>}
        </div>
      )}
    </section>
  );
}

const VERDICT: Record<SimAction["verdict"], { label: string; cls: string }> = {
  best: { label: "Best next step", cls: "border-ok bg-teal-soft" },
  ok: { label: "Reasonable, not the best", cls: "border-saffron bg-saffron-soft" },
  wrong: { label: "Not helpful", cls: "border-line bg-sunken" },
  harmful: { label: "Critical error — unsafe", cls: "border-bad bg-coral-soft" },
};

function SimRunner({ sim }: { sim: PatientSim }) {
  const { t } = useLocale();
  const [picks, setPicks] = useState<number[]>([]);
  const [shown, setShown] = useState<number | null>(null); // action just taken, feedback visible
  const vitals = picks.reduce<Vitals>((v, p, i) => applyChange(v, sim.stages[i].actions[p].change), sim.vitals);
  const stage = shown === null ? picks.length : picks.length - 1;
  const done = shown === null && picks.length >= sim.stages.length;
  const res = simResult(sim, picks);
  const st = sim.stages[Math.min(stage, sim.stages.length - 1)];

  return (
    <article className="card space-y-4 p-4 sm:p-5" data-testid="sim-runner">
      <header className="space-y-1">
        <div className="flex flex-wrap gap-2 text-xs font-bold">
          <span className="rounded-full bg-coral-soft px-2 py-0.5 text-coral">{t("SMLE area")}: {t(sim.area)}</span>
          <span className="rounded-full bg-sunken px-2 py-0.5 text-muted">{sim.setting}</span>
        </div>
        <p className="text-[15.5px] leading-relaxed">{sim.patient}</p>
      </header>

      <Monitor v={vitals} />

      {picks.length > 0 && (
        <ol className="space-y-1.5 text-[14px]" aria-label={t("Your decisions")}>
          {picks.slice(0, shown === null ? picks.length : picks.length - 1).map((p, i) => {
            const a = sim.stages[i].actions[p];
            return <li key={i} className="flex items-start gap-2"><span className="sim-dot" data-v={a.verdict} aria-hidden /><span><b>{i + 1} · {sim.stages[i].title}:</b> {a.label}</span></li>;
          })}
        </ol>
      )}

      {!done && (
        <div className="rounded-xl border border-line p-4" data-testid="sim-stage">
          <div className="card-tab">{stage + 1} / {sim.stages.length} · {st.title}</div>
          <p className="mt-1 text-[15px]">{st.situation}</p>
          <p className="mt-2 font-bold">{t("What do you do now?")}</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {st.actions.map((a, k) => {
              const taken = shown === k;
              return (
                <button key={k} disabled={shown !== null} onClick={() => { setPicks((p) => [...p, k]); setShown(k); }}
                  className={`min-h-[48px] rounded-lg border px-3 py-2 text-start text-[14.5px] ${taken ? VERDICT[a.verdict].cls : "border-line hover:bg-sunken"}`} data-testid={`sim-action-${k}`}>
                  {taken && (a.verdict === "best" ? <CheckCircle2 size={15} className="me-1 inline text-ok" /> : a.verdict === "harmful" ? <XCircle size={15} className="me-1 inline text-bad" /> : null)}{a.label}
                </button>
              );
            })}
          </div>
          {shown !== null && (() => {
            const a = st.actions[shown];
            const best = st.actions.find((x) => x.verdict === "best")!;
            return (
              <div className={`mt-3 rounded-lg border p-3 text-[14.5px] ${VERDICT[a.verdict].cls}`} data-testid="sim-feedback">
                <p className="font-bold">{a.verdict === "harmful" && <AlertTriangle size={15} className="me-1 inline text-bad" />}{t(VERDICT[a.verdict].label)}</p>
                <p className="mt-1">{a.result}</p>
                <p className="mt-1 text-muted">{a.why}</p>
                {a.verdict !== "best" && <p className="mt-1"><b>{t("Best next step")}:</b> {best.label}</p>}
                <p className="mt-3 flex flex-wrap items-center gap-2 text-[15px] font-semibold text-muted">{a.pages.length ? <>{t("Why, in your lecture:")} <Refs pages={a.pages} /></> : t("Beyond this lecture — check current guidelines.")}</p>
                <button className="btn btn-primary btn-sm mt-3" onClick={() => setShown(null)} data-testid="sim-next">
                  {picks.length >= sim.stages.length ? t("See the examiner's debrief") : t("Next")} <ChevronRight size={15} />
                </button>
              </div>
            );
          })()}
        </div>
      )}

      {done && (
        <footer className={`space-y-2 rounded-xl p-4 ${res.safe ? "bg-teal-soft" : "bg-coral-soft"}`} data-testid="sim-debrief">
          <p className="flex items-center gap-2 text-lg font-extrabold">{res.safe ? <ShieldCheck size={20} className="text-ok" /> : <AlertTriangle size={20} className="text-bad" />}{res.safe ? t("Safe management") : t("Unsafe management")} · {res.score} / {res.max}</p>
          {res.critical.length > 0 && <p className="text-[15px]"><b>{t("Critical errors")}:</b> {res.critical.map((i) => sim.stages[i].actions[picks[i]].label).join(" · ")}</p>}
          <p className="text-[15px]"><b>{t("Examiner's debrief")}:</b> {sim.debrief}</p>
          {sim.beyond && <p className="text-sm text-muted"><b>{t("Beyond this lecture (check guidelines)")}:</b> {sim.beyond}</p>}
          <button className="btn btn-ghost btn-sm" onClick={() => { setPicks([]); setShown(null); }}><RotateCcw size={14} /> {t("Run this patient again")}</button>
        </footer>
      )}
    </article>
  );
}

const ROWS: { k: keyof Vitals; label: string; unit: string; cls: string }[] = [
  { k: "hr", label: "HR", unit: "bpm", cls: "sim-hr" }, { k: "sbp", label: "BP", unit: "mmHg", cls: "sim-bp" },
  { k: "spo2", label: "SpO₂", unit: "%", cls: "sim-spo2" }, { k: "rr", label: "RR", unit: "/min", cls: "sim-rr" }, { k: "temp", label: "Temp", unit: "°C", cls: "sim-temp" },
];

function Monitor({ v }: { v: Vitals }) {
  const { t } = useLocale();
  const bad = alarms(v);
  return (
    <div className={`sim-monitor${bad.length ? " alarm" : ""}`} role="group" aria-label={t("Patient monitor")} data-testid="sim-monitor">
      <div className="sim-ecg" aria-hidden>
        <svg viewBox="0 0 800 60" preserveAspectRatio="none" style={{ animationDuration: `${(60 / v.hr) * 2}s` }}>
          <path d={Array.from({ length: 8 }, (_, i) => `M${i * 100} 34 h30 l6 -6 l6 6 h8 l4 8 l6 -34 l6 40 l4 -14 h10 q8 -10 16 0 h4`).join(" ")} />
        </svg>
        <HeartPulse size={16} className="sim-beat" style={{ animationDuration: `${60 / v.hr}s` }} />
      </div>
      <dl className="sim-vitals">
        {ROWS.map((r) => (
          <div key={r.k} className={`${r.cls}${bad.includes(r.k) ? " bad" : ""}`}>
            <dt>{r.label}</dt>
            <dd>{r.k === "sbp" ? `${Math.round(v.sbp)}/${Math.round(v.dbp)}` : r.k === "temp" ? v.temp.toFixed(1) : Math.round(v[r.k])}<small>{r.unit}</small></dd>
          </div>
        ))}
      </dl>
      {bad.length > 0 && <p className="sim-alarm" role="status"><Siren size={14} /> {t("Alarm")}: {bad.map((k) => ROWS.find((r) => r.k === k || (k === "dbp" && r.k === "sbp"))?.label).join(", ")}</p>}
    </div>
  );
}
