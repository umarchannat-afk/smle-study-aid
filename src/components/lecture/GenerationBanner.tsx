"use client";
import { useLocale } from "@/components/i18n/LocaleProvider";
/** Live generation status above a partially generated study guide. Finished sections are already usable below. */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, CheckCircle2, Clock, XCircle, MinusCircle, RotateCcw, Square, Zap } from "lucide-react";
import { CloudSetup } from "./CloudSetup";
import type { AiStatus } from "./FreePool";
import { isSessionExpired, sessionExpired } from "@/lib/client/session";

type Job = { id: string; lectureId: string; status: string; mode?: string; error?: string; outputTokens: number; createdAt: string; startedAt?: string; finishedAt?: string; model?: string; resumeAt?: string; pauseKind?: "quota" | "busy" };
type Prog = { mode: string; provider?: string; model?: string; sections: Record<string, string>; detail?: Record<string, { ms?: number; reason?: string; note?: string; startedAt?: number }>; failures: string[]; done?: number; total?: number; startedAt?: string; firstContentMs?: number | null };
const ORDER = ["overview", "keywords", "rapid-revision", "slides", "mcqs", "detailed-summaries", "diagrams", "flashcards", "clinical", "activities", "final-revision"];
const LABEL: Record<string, string> = { overview: "Overview", keywords: "High-yield keywords", "rapid-revision": "Rapid revision", slides: "Slide explanations", mcqs: "MCQs", "detailed-summaries": "Detailed summaries", diagrams: "Diagrams & animations", flashcards: "Flashcards", clinical: "Clinical scenarios", activities: "Learning games", "final-revision": "Final revision" };

/** One model: its name. Several: only how many shared the work (the tooltip lists them). */
const shortModel = (m?: string) => (m?.includes(" + ") ? `${m.split(" + ").length} AI models` : m);

export function GenerationBanner({ lectureId, progress: initial }: { lectureId: string; progress: Prog | null }) {
  const router = useRouter();
  const { t } = useLocale();
  const [job, setJob] = useState<Job | null>(null);
  const [prog, setProg] = useState<Prog | null>(initial);
  const [ai, setAi] = useState<AiStatus | null>(null);
  const [msg, setMsg] = useState("");
  const lastDone = useRef(initial?.done ?? 0);
  const load = async () => {
    try {
      if (isSessionExpired()) return;
      const r = await fetch(`/api/generate?lecture=${encodeURIComponent(lectureId)}`, { cache: "no-store" });
      if (r.status === 401) return sessionExpired();
      if (!r.ok) return;
      const j = (await r.json()) as { job: Job | null; progress: Prog | null; ai: AiStatus };
      setJob(j.job);
      setAi(j.ai);
      if (j.progress) {
        setProg(j.progress);
        // a section finished: re-render the study guide so it appears immediately
        if ((j.progress.done ?? 0) !== lastDone.current) {
          lastDone.current = j.progress.done ?? 0;
          router.refresh();
        }
      }
    } catch {
      /* offline for a moment — next poll retries */
    }
  };
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const active = !!job && (job.status === "running" || job.status === "queued");
  const waiting = job?.status === "waiting";
  useEffect(() => {
    if (!active && !waiting) return;
    const t = setInterval(() => { if (!document.hidden) void load(); }, active ? 2000 : 30_000); // no polling while the iPad tab is hidden
    const back = () => { if (!document.hidden) void load(); };
    document.addEventListener("visibilitychange", back);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", back); };
  }, [active, waiting]); // eslint-disable-line react-hooks/exhaustive-deps
  const [custom, setCustom] = useState<string[]>([]);
  const act = async (action: "retry" | "cancel", mode?: "complete" | "custom", sections?: string[], regenerate = false) => {
    setMsg("");
    const r = await fetch("/api/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, jobId: job?.id, mode, sections, regenerate }) });
    if (r.status === 401) return sessionExpired();
    if (!r.ok) setMsg((await r.json().catch(() => ({}))).error ?? "Request failed");
    void load();
  };
  const secs = prog?.sections ?? {};
  const shown = ORDER.filter((k) => secs[k] !== "skipped");
  const done = shown.filter((k) => secs[k] === "done").length;
  const completed = job?.status === "done" || (!!prog && shown.length > 0 && done === shown.length && !prog.failures.length);
  const since = job?.startedAt ?? job?.createdAt;
  const elapsed = since ? Math.round(((job?.finishedAt && !active ? Date.parse(job.finishedAt) : Date.now()) - Date.parse(since)) / 1000) : 0;
  return (
    <section className="card mb-5 p-4" data-testid="generation-banner">
      <div className="flex flex-wrap items-center gap-2">
        {active ? <Loader2 size={18} className="animate-spin text-teal" /> : waiting ? <Clock size={18} className="text-saffron" /> : <Zap size={18} className="text-saffron" />}
        <strong className="font-display">{t(active ? "Generating your study guide — finished sections are ready to study now" : completed ? (prog?.mode === "express" ? "Express Revision ready" : prog?.mode === "quick" ? "Quick Study guide ready" : prog?.mode === "custom" ? "Selected sections ready" : "Study guide complete") : waiting ? "Paused — it continues by itself" : "Study guide partly generated")}</strong>
        <span className="chip" data-testid="banner-progress">{done}/{shown.length || "—"} {t("sections")}</span>
        <span className="chip">{t(prog?.mode === "express" ? "Express Revision" : prog?.mode === "quick" ? "Quick Study" : prog?.mode === "custom" ? "Custom sections" : "Complete Study Guide")}</span>
        {job && <span className="chip" data-testid="banner-model" title={job.model}>{active && ai?.fallback?.local && !(job.model ?? "").includes("local") ? `${ai.localModel ?? "Ollama"} (local fallback)` : shortModel(job.model) ?? prog?.model ?? "model"}</span>}
        {job && <span className="chip">{!active && completed ? "done" : waiting ? t("paused") : job.status} · {elapsed < 120 ? `${elapsed} s` : `${Math.round(elapsed / 60)} min`} · {job.outputTokens.toLocaleString()} tokens</span>}
        <div className="ml-auto flex gap-2">
          {active && <button className="btn btn-ghost btn-sm" onClick={() => act("cancel")}><Square size={13} /> {t("Pause")}</button>}
          {job && !active && !completed && <button className="btn btn-primary btn-sm" onClick={() => act("retry")} data-testid="banner-retry"><RotateCcw size={13} /> {t(waiting ? "Try now" : "Resume / retry failed sections")}</button>}
          {job && !active && (prog?.mode === "quick" || prog?.mode === "express" || prog?.mode === "custom") && <button className="btn btn-primary btn-sm" onClick={() => act("retry", "complete")} data-testid="banner-upgrade">{t("Upgrade to Complete Study Guide")}</button>}
        </div>
      </div>
      {waiting && (
        <p className="mt-2 rounded-xl bg-saffron-soft px-3 py-2 text-sm" data-testid="banner-waiting">
          {t(job?.pauseKind === "busy" ? "The free AI models are busy right now. Everything finished so far is saved, and the rest continues by itself." : "Today's free AI allowance is used up. Everything finished so far is saved, and the rest continues by itself when Google renews it.")}{" "}
          {job?.resumeAt && <strong>{t("Continues at")} {new Date(job.resumeAt).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" })}.</strong>}{" "}
          <span className="text-muted">{t("Keep the app open, or open it again later.")}</span>
        </p>
      )}
      <ul className="mt-3 flex flex-wrap gap-1.5 text-xs">
        {shown.map((k) => {
          const st = secs[k];
          const d = prog?.detail?.[k];
          return (
            <li key={k} className={`chip ${st === "done" ? "chip-teal" : st === "failed" ? "chip-coral" : st === "running" || st === "paused" ? "chip-saffron" : ""}`} title={d?.note ?? d?.reason ?? st ?? "pending"} data-testid={`banner-section-${k}`} data-status={st ?? "pending"}>
              {st === "done" ? <CheckCircle2 size={12} /> : st === "failed" ? <XCircle size={12} /> : st === "running" ? <Loader2 size={12} className="animate-spin" /> : st === "paused" ? <Clock size={12} /> : st === "skipped" ? <MinusCircle size={12} /> : <span className="inline-block size-2 rounded-full bg-muted" />} {t(LABEL[k])}
              {st === "done" && !!d?.ms && <span className="font-mono opacity-70">{Math.round(d.ms / 1000)}s</span>}
            </li>
          );
        })}
      </ul>
      {job && !active && (
        <details className="mt-2 text-sm" data-testid="custom-generate">
          <summary className="cursor-pointer text-muted">{t("Generate or regenerate only some sections…")}</summary>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {ORDER.map((k) => <label key={k} className={`chip cursor-pointer ${custom.includes(k) ? "chip-teal" : ""}`}><input type="checkbox" className="sr-only" checked={custom.includes(k)} onChange={(e) => setCustom(e.target.checked ? [...custom, k] : custom.filter((x) => x !== k))} />{t(LABEL[k])}</label>)}
          </div>
          <p className="mt-1 text-xs text-muted">{t("Finished parts are reused from saved checkpoints; only missing parts are generated. Other sections are left exactly as they are.")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button className="btn btn-primary btn-sm" disabled={!custom.length} onClick={() => act("retry", "custom", custom)} data-testid="custom-start">{t("Generate missing parts of selected")} ({custom.length})</button>
            <button className="btn btn-ghost btn-sm" disabled={!custom.length} onClick={() => { if (confirm("Regenerate the selected sections from scratch? The current version stays until the new one is ready, and its checkpoints are kept in a backup folder.")) void act("retry", "custom", custom, true); }} data-testid="custom-regenerate">{t("Regenerate selected (replace)")}</button>
          </div>
        </details>
      )}
      {shown.filter((k) => secs[k] === "failed").map((k) => <p key={k} className="mt-1 text-sm text-bad">{LABEL[k]}: {prog?.detail?.[k]?.reason ?? "failed"}</p>)}
      {shown.filter((k) => secs[k] === "done" && prog?.detail?.[k]?.note).map((k) => <p key={k} className="mt-1 text-xs text-muted">{t(LABEL[k])}: {prog!.detail![k].note}</p>)}
      {job?.error && !Object.values(secs).includes("failed") && <p className="mt-2 text-sm text-bad">{job.error}</p>}
      {msg && <p className="mt-2 text-sm text-bad">{msg}</p>}
      <div className="mt-3"><CloudSetup ai={ai} onChange={() => void load()} /></div>
    </section>
  );
}
