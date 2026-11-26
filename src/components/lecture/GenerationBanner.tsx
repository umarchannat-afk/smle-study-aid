"use client";
/** Live generation status above a partially generated study guide. Finished sections are already usable below. */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, CheckCircle2, XCircle, MinusCircle, RotateCcw, Square, Zap } from "lucide-react";
import { CloudSetup, type AiStatus } from "./CloudSetup";
import { isSessionExpired, sessionExpired } from "@/lib/client/session";

type Job = { id: string; lectureId: string; status: string; mode?: string; error?: string; outputTokens: number; createdAt: string; startedAt?: string; finishedAt?: string; model?: string };
type Prog = { mode: string; provider?: string; model?: string; sections: Record<string, string>; detail?: Record<string, { ms?: number; reason?: string; startedAt?: number }>; failures: string[]; done?: number; total?: number; startedAt?: string; firstContentMs?: number | null };
const ORDER = ["overview", "keywords", "rapid-revision", "slides", "mcqs", "detailed-summaries", "diagrams", "flashcards", "clinical", "activities", "final-revision"];
const LABEL: Record<string, string> = { overview: "Overview", keywords: "High-yield keywords", "rapid-revision": "Rapid revision", slides: "Slide explanations", mcqs: "MCQs", "detailed-summaries": "Detailed summaries", diagrams: "Diagrams & animations", flashcards: "Flashcards", clinical: "Clinical scenarios", activities: "Learning games", "final-revision": "Final revision" };

export function GenerationBanner({ lectureId, progress: initial }: { lectureId: string; progress: Prog | null }) {
  const router = useRouter();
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
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => void load(), 2000);
    return () => clearInterval(t);
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (action: "retry" | "cancel", mode?: "complete") => {
    setMsg("");
    const r = await fetch("/api/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, jobId: job?.id, mode }) });
    if (r.status === 401) return sessionExpired();
    if (!r.ok) setMsg((await r.json().catch(() => ({}))).error ?? "Request failed");
    void load();
  };
  const secs = prog?.sections ?? {};
  const shown = ORDER.filter((k) => secs[k] !== "skipped");
  const done = shown.filter((k) => secs[k] === "done").length;
  const since = job?.startedAt ?? job?.createdAt;
  const elapsed = since ? Math.round(((job?.finishedAt && !active ? Date.parse(job.finishedAt) : Date.now()) - Date.parse(since)) / 1000) : 0;
  return (
    <section className="card mb-5 p-4" data-testid="generation-banner">
      <div className="flex flex-wrap items-center gap-2">
        {active ? <Loader2 size={18} className="animate-spin text-teal" /> : <Zap size={18} className="text-saffron" />}
        <strong className="font-display">{active ? "Generating your study guide — finished sections are ready to study now" : job?.status === "done" ? (prog?.mode === "quick" ? "Quick Study guide ready" : "Study guide complete") : "Study guide partly generated"}</strong>
        <span className="chip" data-testid="banner-progress">{done}/{shown.length || "—"} sections</span>
        <span className="chip">{prog?.mode === "quick" ? "Quick Study" : "Complete Study Guide"}</span>
        {job && <span className="chip" data-testid="banner-model">{active && ai?.fallback && !(job.model ?? "").includes("local") ? `${ai.localModel ?? "Ollama"} (local fallback)` : job.model ?? prog?.model ?? "model"}</span>}
        {job && <span className="chip">{job.status} · {elapsed < 120 ? `${elapsed} s` : `${Math.round(elapsed / 60)} min`} · {job.outputTokens.toLocaleString()} tokens</span>}
        <div className="ml-auto flex gap-2">
          {active && <button className="btn btn-ghost btn-sm" onClick={() => act("cancel")}><Square size={13} /> Pause</button>}
          {job && !active && job.status !== "done" && <button className="btn btn-primary btn-sm" onClick={() => act("retry")} data-testid="banner-retry"><RotateCcw size={13} /> Resume / retry failed sections</button>}
          {job && !active && prog?.mode === "quick" && <button className="btn btn-primary btn-sm" onClick={() => act("retry", "complete")} data-testid="banner-upgrade">Upgrade to Complete Study Guide</button>}
        </div>
      </div>
      <ul className="mt-3 flex flex-wrap gap-1.5 text-xs">
        {shown.map((k) => {
          const st = secs[k];
          const d = prog?.detail?.[k];
          return (
            <li key={k} className={`chip ${st === "done" ? "chip-teal" : st === "failed" ? "chip-coral" : st === "running" ? "chip-saffron" : ""}`} title={d?.reason ?? st ?? "pending"} data-testid={`banner-section-${k}`} data-status={st ?? "pending"}>
              {st === "done" ? <CheckCircle2 size={12} /> : st === "failed" ? <XCircle size={12} /> : st === "running" ? <Loader2 size={12} className="animate-spin" /> : st === "skipped" ? <MinusCircle size={12} /> : <span className="inline-block size-2 rounded-full bg-muted" />} {LABEL[k]}
              {st === "done" && d?.ms != null && <span className="font-mono opacity-70">{Math.round(d.ms / 1000)}s</span>}
            </li>
          );
        })}
      </ul>
      {shown.filter((k) => secs[k] === "failed").map((k) => <p key={k} className="mt-1 text-sm text-bad">{LABEL[k]}: {prog?.detail?.[k]?.reason ?? "failed"}</p>)}
      {job?.error && !Object.values(secs).includes("failed") && <p className="mt-2 text-sm text-bad">{job.error}</p>}
      {msg && <p className="mt-2 text-sm text-bad">{msg}</p>}
      <div className="mt-3"><CloudSetup ai={ai} onChange={() => void load()} /></div>
    </section>
  );
}
