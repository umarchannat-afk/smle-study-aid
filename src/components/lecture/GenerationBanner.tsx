"use client";
/** Live generation status shown above a partially generated study guide. Completed sections are already usable below. */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, CheckCircle2, XCircle, MinusCircle, RotateCcw, Square, Zap } from "lucide-react";

type Job = { id: string; lectureId: string; status: string; mode?: string; error?: string; outputTokens: number; createdAt: string; finishedAt?: string };
const ORDER = ["overview", "keywords", "rapid-revision", "slides", "mcqs", "detailed-summaries", "diagrams", "flashcards", "clinical", "activities"];
const LABEL: Record<string, string> = { overview: "Overview", keywords: "High-yield keywords", "rapid-revision": "Rapid revision", slides: "Slide explanations", mcqs: "MCQs", "detailed-summaries": "Detailed summaries", diagrams: "Diagrams & animations", flashcards: "Flashcards", clinical: "Clinical scenarios", activities: "Learning games" };

export function GenerationBanner({ lectureId, progress }: { lectureId: string; progress: { mode: string; sections: Record<string, string>; failures: string[] } | null }) {
  const router = useRouter();
  const [job, setJob] = useState<Job | null>(null);
  const [msg, setMsg] = useState("");
  const load = async () => {
    const r = await fetch("/api/generate", { cache: "no-store" });
    if (r.ok) setJob(((await r.json()).jobs as Job[]).find((j) => j.lectureId === lectureId) ?? null);
  };
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const active = job && (job.status === "running" || job.status === "queued");
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => { void load(); router.refresh(); }, 15000);
    return () => clearInterval(t);
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (action: "retry" | "cancel", mode?: "complete") => {
    setMsg("");
    const r = await fetch("/api/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, jobId: job?.id, mode }) });
    if (!r.ok) setMsg((await r.json()).error ?? "Request failed");
    void load();
  };
  const secs = progress?.sections ?? {};
  const mins = job ? Math.round(((job.finishedAt ? Date.parse(job.finishedAt) : Date.now()) - Date.parse(job.createdAt)) / 60000) : 0;
  return (
    <section className="card mb-5 p-4" data-testid="generation-banner">
      <div className="flex flex-wrap items-center gap-2">
        {active ? <Loader2 size={18} className="animate-spin text-teal" /> : <Zap size={18} className="text-saffron" />}
        <strong className="font-display">{active ? "Generating your study guide — you can study the finished sections now" : job?.status === "done" ? (progress?.mode === "quick" ? "Quick Study guide ready" : "Study guide complete") : "Study guide partly generated"}</strong>
        <span className="chip">{progress?.mode === "quick" ? "Quick Study" : "Complete Study Guide"}</span>
        {job && <span className="chip">{job.status} · {mins} min · {job.outputTokens.toLocaleString()} tokens</span>}
        <div className="ml-auto flex gap-2">
          {active && <button className="btn btn-ghost btn-sm" onClick={() => act("cancel")}><Square size={13} /> Pause</button>}
          {job && !active && job.status !== "done" && <button className="btn btn-primary btn-sm" onClick={() => act("retry")} data-testid="banner-retry"><RotateCcw size={13} /> Resume / retry failed sections</button>}
          {job && !active && progress?.mode === "quick" && <button className="btn btn-primary btn-sm" onClick={() => act("retry", "complete")} data-testid="banner-upgrade">Upgrade to Complete Study Guide</button>}
        </div>
      </div>
      <ul className="mt-3 flex flex-wrap gap-1.5 text-xs">
        {ORDER.map((k) => {
          const st = secs[k];
          return (
            <li key={k} className={`chip ${st === "done" ? "chip-teal" : st === "failed" ? "chip-coral" : ""}`} title={st ?? "pending"}>
              {st === "done" ? <CheckCircle2 size={12} /> : st === "failed" ? <XCircle size={12} /> : st === "skipped" ? <MinusCircle size={12} /> : <span className="inline-block size-2 rounded-full bg-muted" />} {LABEL[k]}
            </li>
          );
        })}
      </ul>
      {(job?.error || progress?.failures?.length) && <p className="mt-2 text-sm text-bad">{job?.error ?? progress?.failures.join(" · ")}</p>}
      {msg && <p className="mt-2 text-sm text-bad">{msg}</p>}
      <p className="mt-2 text-xs text-muted">Runs on your own computer with the local AI model. Generation continues if you close this tab; finished sections are saved permanently and are never regenerated.</p>
    </section>
  );
}
