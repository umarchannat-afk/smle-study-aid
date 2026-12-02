"use client";
import { useEffect, useState } from "react";
import { AlertTriangle, Pause, Play, Save } from "lucide-react";
import type { Act, AdminData } from "./types";

const usd = (n: number) => `$${n.toFixed(n < 1 ? 4 : 2)}`;
const NUM_FIELDS = [
  ["maxParticipants", "Max trial participants", 1],
  ["trialGenerations", "Lecture packs per trial", 1],
  ["maxPages", "Max pages (trial lecture)", 1],
  ["maxPagesPerLecture", "Max pages (any non-owner lecture)", 1],
  ["maxTokensPerTrial", "Max tokens per trial", 1000],
  ["trialSpendCapUsd", "Spend cap per trial (USD)", 0.05],
  ["betaBudgetUsd", "Global beta budget (USD)", 1],
  ["tutorMessagesPerDay", "Tutor messages / day (trial)", 1],
  ["maxClaimsPerIp", "Trial claims per network", 1],
] as const;

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: "bad" | "ok" }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <p className="text-[12.5px] font-semibold text-muted">{label}</p>
      <p className={`mt-0.5 font-display text-2xl font-bold ${tone === "bad" ? "text-bad" : ""}`}>{value}</p>
    </div>
  );
}

export function BetaPanel({ data, act }: { data: AdminData; act: Act }) {
  const b = data.beta;
  const s = b.stats;
  const [draft, setDraft] = useState<Record<string, number>>({});
  const [userId, setUserId] = useState("");
  useEffect(() => setDraft({}), [data]);
  const val = (k: string) => (draft[k] ?? (b.config as unknown as Record<string, number>)[k]);
  const dirty = Object.keys(draft).length > 0;
  const realUsers = data.users.filter((u) => !u.demo);

  return (
    <div className="space-y-5" data-testid="admin-beta">
      {b.config.generationPaused && (
        <p role="alert" className="flex items-center gap-2 rounded-xl bg-coral-soft px-4 py-3 font-semibold text-bad"><AlertTriangle size={18} aria-hidden /> Emergency pause is ON: no AI calls are made for anyone (generation, tutor, translation).</p>
      )}
      <section className="card p-5">
        <h2 className="text-xl font-bold">Beta overview</h2>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Registered students" value={s.students} />
          <Stat label="Trial participants" value={`${s.participants} / ${b.config.maxParticipants}`} />
          <Stat label="Active (generating)" value={s.activeParticipants} />
          <Stat label="Trial packs claimed / completed" value={`${s.claimed} / ${s.completed}`} />
          <Stat label="Jobs done / incomplete" value={`${s.jobs.done} / ${s.jobs.incomplete}`} />
          <Stat label="Jobs failed / running" value={`${s.jobs.failed} / ${s.jobs.running}`} tone={s.jobs.failed ? "bad" : undefined} />
          <Stat label="Provider failures" value={s.providerFailures} tone={s.providerFailures ? "bad" : undefined} />
          <Stat label="Rate-limit errors" value={s.rateLimitErrors} tone={s.rateLimitErrors ? "bad" : undefined} />
          <Stat label="Trial spend (est.)" value={usd(s.trialSpendUsd)} />
          <Stat label="Remaining beta budget" value={usd(s.remainingBetaUsd)} tone={s.remainingBetaUsd <= 0 ? "bad" : "ok"} />
          <Stat label="AI spend this month (est.)" value={`${usd(s.monthSpendUsd)} / $${b.hardCaps.monthlyUsd}`} />
          <Stat label="AI spend all time (est.)" value={usd(s.totalSpendUsd)} />
        </div>
        <p className="mt-3 text-[13px] text-muted">Costs are estimates from provider token counts × the price table; free-tier and local models count as $0. Hard caps from the server environment always apply: ${b.hardCaps.jobUsd} per job, ${b.hardCaps.monthlyUsd} per month, beta budget ceiling ${b.ceilingUsd}.</p>
      </section>

      <section className="card p-5">
        <h2 className="text-xl font-bold">Trial & generation controls</h2>
        {!b.owner && <p className="mt-1 text-[14px] font-semibold text-bad">Only the owner account can change these.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={!b.owner} data-testid="beta-toggle-trial" className={`btn ${b.config.trialEnabled ? "btn-ghost" : "btn-primary"}`} onClick={() => act({ type: "beta-config", patch: { trialEnabled: !b.config.trialEnabled } }, b.config.trialEnabled ? "Free trial disabled. Existing trial content stays available." : "Free trial enabled for eligible new students.")}>
            {b.config.trialEnabled ? "Disable free trial" : "Enable free trial"}
          </button>
          <button type="button" disabled={!b.owner} data-testid="beta-toggle-pause" className={`btn ${b.config.generationPaused ? "btn-primary" : "bg-bad text-white"}`} onClick={() => act({ type: "beta-config", patch: { generationPaused: !b.config.generationPaused } }, b.config.generationPaused ? "AI generation resumed." : "Emergency pause on: all AI calls stopped.")}>
            {b.config.generationPaused ? <><Play size={15} aria-hidden /> Resume AI generation</> : <><Pause size={15} aria-hidden /> Emergency pause all AI</>}
          </button>
          <label className="flex items-center gap-2 rounded-xl border border-line px-3 text-[14px]">
            <input type="checkbox" disabled={!b.owner} checked={b.config.requireApproval} onChange={(e) => act({ type: "beta-config", patch: { requireApproval: e.target.checked } }, e.target.checked ? "Trial is now invitation-only." : "Trial open to all eligible students.")} />
            Invitation-only (owner must grant access)
          </label>
        </div>
        <p className="mt-2 text-[13.5px] text-muted">Status: trial <strong>{b.config.trialEnabled ? "enabled" : "disabled"}</strong>. A trial claim also needs the sign-up human check (Turnstile) in production, unless you grant access.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {NUM_FIELDS.map(([k, label, step]) => (
            <label key={k} className="text-[13px] font-semibold">
              {label}
              <input type="number" min={0} step={step} disabled={!b.owner} className="input mt-1 w-full" value={val(k)} onChange={(e) => setDraft({ ...draft, [k]: Number(e.target.value) })} data-testid={`beta-${k}`} />
            </label>
          ))}
        </div>
        <button type="button" className="btn btn-primary mt-3" disabled={!b.owner || !dirty} data-testid="beta-save" onClick={() => act({ type: "beta-config", patch: draft }, "Beta limits saved.")}>
          <Save size={15} aria-hidden /> Save limits
        </button>
      </section>

      <section className="card p-5">
        <h2 className="text-xl font-bold">Beta access</h2>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="text-[13px] font-semibold">
            Student
            <select className="input mt-1 min-w-64" value={userId} onChange={(e) => setUserId(e.target.value)} data-testid="beta-user">
              <option value="">Choose…</option>
              {realUsers.map((u) => <option key={u.id} value={u.id}>{u.email}{u.betaAccess ? ` (${u.betaAccess})` : ""}</option>)}
            </select>
          </label>
          <button type="button" className="btn btn-primary" disabled={!b.owner || !userId} onClick={() => act({ type: "beta-access", userId, access: "granted" }, "Beta access granted.")} data-testid="beta-grant">Grant</button>
          <button type="button" className="btn bg-bad text-white" disabled={!b.owner || !userId} onClick={() => act({ type: "beta-access", userId, access: "revoked" }, "Beta access revoked: no trial generation or AI tutor. Generated content stays readable.")}>Revoke</button>
          <button type="button" className="btn btn-ghost" disabled={!b.owner || !userId} onClick={() => act({ type: "beta-access", userId, access: "none" }, "Beta access reset to default.")}>Reset</button>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-[13.5px]">
            <thead className="text-muted"><tr><th className="py-1.5 pe-3">Participant</th><th className="pe-3">Claimed</th><th className="pe-3">Packs</th><th className="pe-3">Spend</th><th>Access</th></tr></thead>
            <tbody>
              {b.participants.length === 0 && <tr><td colSpan={5} className="py-3 text-muted">No trial claims yet.</td></tr>}
              {b.participants.map((p) => (
                <tr key={p.userId} className="border-t border-line"><td className="py-1.5 pe-3">{p.email}</td><td className="pe-3">{p.claimedAt.slice(0, 10)}</td><td className="pe-3">{p.completed}/{p.lectures}</td><td className="pe-3">{usd(p.spendUsd)}</td><td>{p.access ?? "default"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="text-xl font-bold">Recent generations (estimated cost per lecture)</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-[13.5px]">
            <thead className="text-muted"><tr><th className="py-1.5 pe-3">Date</th><th className="pe-3">Student</th><th className="pe-3">Status</th><th className="pe-3">Cost</th><th className="pe-3">Tokens</th><th>Model</th></tr></thead>
            <tbody>
              {b.lectures.length === 0 && <tr><td colSpan={6} className="py-3 text-muted">No generation jobs yet.</td></tr>}
              {b.lectures.map((l) => (
                <tr key={l.id} className="border-t border-line"><td className="py-1.5 pe-3">{l.createdAt.slice(0, 16).replace("T", " ")}</td><td className="pe-3">{l.email}{l.trial && <span className="chip chip-teal ms-1">trial</span>}</td><td className={`pe-3 ${l.status === "failed" ? "text-bad" : ""}`}>{l.status}</td><td className="pe-3">{usd(l.costUsd)}</td><td className="pe-3">{l.tokens.toLocaleString()}</td><td className="max-w-56 truncate">{l.model}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card p-5">
        <h2 className="text-xl font-bold">Recent provider errors</h2>
        <ul className="mt-2 space-y-1 text-[13.5px]">
          {s.recentErrors.length === 0 && <li className="text-muted">None recorded.</li>}
          {s.recentErrors.map((e, i) => <li key={i} className="border-t border-line pt-1"><span className="font-mono text-[12px] text-muted">{e.at.slice(0, 16).replace("T", " ")}</span> {e.provider ? `[${e.provider}] ` : ""}{e.error}</li>)}
        </ul>
      </section>
    </div>
  );
}

const CAT: Record<string, string> = { explanation: "Medical explanation", mcq: "MCQ answer", animation: "Animation / game", missing: "Missing content", translation: "Translation", suggestion: "Suggestion" };

export function FeedbackPanel({ data, act }: { data: AdminData; act: Act }) {
  const [filter, setFilter] = useState<string>("open");
  const rows = data.feedback.filter((f) => filter === "all" || f.status === filter || f.category === filter);
  return (
    <section className="card p-5" data-testid="admin-feedback">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="text-xl font-bold">Student feedback</h2>
        <select className="input" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter feedback">
          <option value="open">Open</option><option value="resolved">Resolved</option><option value="all">All</option>
          {Object.entries(CAT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <ul className="mt-3 space-y-2">
        {rows.length === 0 && <li className="text-muted">No feedback in this view.</li>}
        {rows.map((f) => (
          <li key={f.id} className="rounded-xl border border-line p-3 text-[14px]">
            <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
              <span className="chip chip-teal">{CAT[f.category] ?? f.category}</span>
              <span>{f.email}</span><span>{f.createdAt.slice(0, 16).replace("T", " ")}</span>
              {f.lectureId && <span className="font-mono">{f.lectureId}</span>}
              {f.page && <span className="font-mono">{f.page}</span>}
            </div>
            <p className="mt-1.5 whitespace-pre-wrap">{f.message}</p>
            <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => act({ type: "feedback", id: f.id, status: f.status === "open" ? "resolved" : "open" }, f.status === "open" ? "Marked resolved." : "Reopened.")}>
              {f.status === "open" ? "Mark resolved" : "Reopen"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
