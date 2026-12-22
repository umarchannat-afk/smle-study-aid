"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, Play, RotateCcw, XCircle, CheckCircle2, AlertTriangle, Trash2, Pencil } from "lucide-react";
import type { Extraction, LectureMeta } from "@/lib/schema/lecture";
import type { ValidationReport } from "@/lib/content/validate";
import { CloudSetup } from "./CloudSetup";
import type { AiStatus } from "./FreePool";
import { isSessionExpired, sessionExpired } from "@/lib/client/session";
import { OPEN_EDITION } from "@/lib/edition";

type Job = { id: string; lectureId: string; status: string; stages: { name: string; status: string; error?: string }[]; costUsd: number; error?: string; includePremium: boolean; resumeAt?: string; pauseKind?: string };

/** Uploaded lecture whose study guide is not generated yet: honest status + generation job controls. */
export function PendingLecture({ meta, extraction, report }: { meta: LectureMeta; extraction: Extraction | null; report: ValidationReport | null }) {
  const router = useRouter();
  const [info, setInfo] = useState<{ aiConfigured: boolean; jobs: Job[]; allowance: { used: number; limit: number | null }; budget?: { capUsd: number }; costPreflight?: { provider: string; jobCapUsd: number; paid: boolean }; ai?: AiStatus } | null>(null);
  const [msg, setMsg] = useState("");
  const [confirmPaid, setConfirmPaid] = useState(false);
  const [title, setTitle] = useState(meta.title);
  const job = info?.jobs.find((j) => j.lectureId === meta.id);
  const written = useRef(0);

  const load = async () => {
    if (isSessionExpired()) return;
    const r = await fetch("/api/generate", { cache: "no-store" }).catch(() => null);
    if (r?.status === 401) return sessionExpired();
    if (r?.ok) setInfo(await r.json());
    // sections that are already written can be studied now: show the guide instead of this page
    const live = await fetch(`/api/generate?lecture=${encodeURIComponent(meta.id)}`, { cache: "no-store" }).catch(() => null);
    const done = live?.ok ? ((await live.json()) as { progress: { done?: number } | null }).progress?.done ?? 0 : 0;
    if (done > written.current) {
      written.current = done;
      router.refresh();
    }
  };
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (!job || !["queued", "running"].includes(job.status)) {
      if (job && (job.status === "done" || job.status === "incomplete")) router.refresh();
      if (job?.status !== "waiting") return;
      const slow = setInterval(load, 30_000);
      return () => clearInterval(slow);
    }
    const t = setInterval(load, 2500);
    return () => clearInterval(t);
  }, [job?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (action: "start" | "retry" | "cancel") => {
    setMsg("");
    const r = await fetch("/api/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, lectureId: meta.id, jobId: job?.id, confirmPaid }) });
    if (r.status === 401) return sessionExpired();
    const j = await r.json();
    if (!r.ok) setMsg(j.error);
    void load();
  };

  const emphasized = extraction ? [...new Set(extraction.pages.flatMap((p) => p.emphasis.map((e) => e.text)))] : [];
  return (
    <div className="space-y-5" data-testid="pending-lecture">
      <div>
        <span className="chip chip-saffron">Study guide not generated yet</span>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input className="input !w-auto min-w-[260px] flex-1 font-display !text-2xl !font-bold" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Lecture title" />
          <button className="btn btn-ghost btn-sm" onClick={async () => { await fetch(`/api/lectures/${meta.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ title }) }); router.refresh(); }}><Pencil size={14} /> Rename</button>
          <button className="btn btn-ghost btn-sm text-bad" data-testid="delete-lecture" onClick={async () => { if (!confirm("Delete this lecture and everything generated from it? This cannot be undone.")) return; const r = await fetch(`/api/lectures/${meta.id}`, { method: "DELETE" }); if (r.ok) router.push("/lectures"); }}><Trash2 size={14} /> Delete</button>
        </div>
        <p className="mt-1 text-sm text-muted">{meta.subject} · {meta.pageCount} pages · {meta.sourceFile}</p>
      </div>

      <section className="card p-5">
        <h2 className="text-xl font-bold">Generate the full study guide</h2>
        {info && !info.aiConfigured && !OPEN_EDITION && (
          <p className="mt-2 rounded-xl bg-saffron-soft px-3 py-2 text-sm" data-testid="ai-not-configured">
            <AlertTriangle size={14} className="mr-1 inline" /> This server is running in <strong>demo mode</strong>: live AI generation is not configured, so no AI requests (and no charges) will be made. Your extraction is saved privately below. An administrator can enable live generation by adding an AI API key (see README).
          </p>
        )}
        {info?.ai && <div className="mt-3"><CloudSetup ai={info.ai} onChange={() => void load()} /></div>}
        {info && !OPEN_EDITION && <p className="mt-2 text-sm text-muted">Generations used this month: {info.allowance.used}/{info.allowance.limit ?? "Unlimited · administrator account"}</p>}
        {info?.aiConfigured && info.costPreflight?.paid && <div className="mt-3 rounded-xl border border-saffron/40 bg-saffron-soft px-3 py-2 text-sm">Estimated cost is protected by a per-generation stop at <strong>${info.costPreflight.jobCapUsd.toFixed(2)}</strong> and a monthly stop at <strong>${Number(info.budget?.capUsd ?? 25).toFixed(2)}</strong>. Actual cost depends on lecture length and model. The request will pause at either limit.</div>}
        {info?.aiConfigured && info.costPreflight?.paid && (!job || ["failed", "canceled", "incomplete"].includes(job.status)) && <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={confirmPaid} onChange={(e) => setConfirmPaid(e.target.checked)} />I approve sending this lecture to the selected paid provider, up to the displayed cost limit.</label>}
        <div className="mt-3 flex flex-wrap gap-2">
          {(!job || ["failed", "canceled", "incomplete"].includes(job.status)) && <button className="btn btn-primary" disabled={!!(info?.costPreflight?.paid && !confirmPaid)} onClick={() => act(job ? "retry" : "start")} data-testid="generate-start">{job ? <><RotateCcw size={15} /> Retry (reuses finished stages)</> : <><Play size={15} /> Generate study guide</>}</button>}
          {job?.status === "waiting" && <button className="btn btn-primary" onClick={() => act("retry")}><RotateCcw size={15} /> Try now</button>}
          {job && ["queued", "running", "waiting"].includes(job.status) && <button className="btn btn-ghost" onClick={() => act("cancel")}><XCircle size={15} /> Cancel</button>}
        </div>
        {job?.status === "waiting" && <p className="mt-3 rounded-xl bg-saffron-soft px-3 py-2 text-sm">{job.pauseKind === "busy" ? "The free AI models are busy right now." : "Today's free AI allowance is used up."} Your lecture is saved and the guide continues by itself{job.resumeAt ? ` at ${new Date(job.resumeAt).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" })}` : ""}.</p>}
        {msg && <p className="mt-2 text-sm text-bad" data-testid="generate-error">{msg}</p>}
        {job && (
          <div className="mt-4">
            <p className="text-sm">Job status: <strong>{job.status === "waiting" ? "paused" : job.status}</strong>{job.costUsd > 0 && <> · cost so far ${job.costUsd.toFixed(3)}</>}</p>
            <ul className="mt-2 grid gap-1 sm:grid-cols-2">
              {job.stages.map((s) => (
                <li key={s.name} className="flex items-center gap-2 text-sm">
                  {s.status === "running" ? <Loader2 size={15} className="animate-spin text-teal" /> : s.status === "failed" ? <XCircle size={15} className="text-bad" /> : <CheckCircle2 size={15} className={s.status === "skipped" ? "text-muted" : "text-ok"} />}
                  {s.name} <span className="text-muted">({s.status})</span>
                </li>
              ))}
            </ul>
            {job.error && <p className="mt-2 text-sm text-bad">{job.error}</p>}
          </div>
        )}
      </section>

      {report && !OPEN_EDITION && (
        <section className="card p-5">
          <h3 className="mb-2 font-bold">Completion status</h3>
          <ul className="grid gap-1 text-sm md:grid-cols-2">{report.checks.map((c) => <li key={c.id}>{c.ok ? "✓" : "✗"} {c.label}</li>)}</ul>
        </section>
      )}

      {extraction && (
        <section className="card p-5">
          <h3 className="font-bold">Extracted content (private)</h3>
          <p className="text-sm text-muted">{extraction.pages.length} pages · {emphasized.length} emphasised phrases · {extraction.pages.filter((p) => p.needsReview).length} pages flagged for review</p>
          <div className="mt-2 flex flex-wrap gap-1">{emphasized.slice(0, 60).map((e) => <span key={e} className="chip">{e}</span>)}</div>
          <details className="mt-3"><summary className="cursor-pointer text-sm font-bold">Page text</summary>
            <ol className="mt-2 space-y-2">{extraction.pages.map((p) => <li key={p.n} className="rounded-lg bg-sunken p-2 text-xs"><strong>p.{p.n}</strong>{p.needsReview && <span className="chip chip-coral ml-1">needs review</span>}<pre className="whitespace-pre-wrap">{p.text.slice(0, 1200)}</pre></li>)}</ol>
          </details>
        </section>
      )}
      <Link href="/lectures" className="btn btn-ghost">← Back to My Lectures</Link>
    </div>
  );
}
