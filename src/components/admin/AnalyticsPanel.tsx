"use client";
import type { AdminData } from "./types";

const usd = (n: number | null) => (n == null ? "—" : `$${n.toFixed(n !== 0 && Math.abs(n) < 1 ? 4 : 2)}`);
const dur = (ms: number | null) => (ms == null ? "—" : ms < 60e3 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60e3)} min ${Math.round((ms % 60e3) / 1000)} s`);
const num = (n: number) => n.toLocaleString("en-US");

function Stat({ label, value, sub, tone }: { label: string; value: string | number; sub?: string; tone?: "bad" }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <p className="text-[12.5px] font-semibold text-muted">{label}</p>
      <p className={`mt-0.5 font-display text-2xl font-bold ${tone === "bad" ? "text-bad" : ""}`}>{value}</p>
      {sub && <p className="text-[12px] text-muted">{sub}</p>}
    </div>
  );
}

/** Generation analytics: measured durations/sections/retries, provider-reported or estimated tokens, estimated USD. */
export function AnalyticsPanel({ data }: { data: AdminData }) {
  const a = data.analytics;
  const email = (id: string) => data.users.find((u) => u.id === id)?.email ?? id;
  const peak = Math.max(0.0001, ...a.daily.map((d) => d.usd));
  return (
    <section className="space-y-5" data-testid="analytics-panel">
      <div>
        <h2 className="font-display text-xl font-bold">Generation &amp; cost analytics</h2>
        <ul className="mt-1 list-disc ps-5 text-[13px] text-muted">{a.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Estimated spend this month" value={usd(a.budget.monthSpendUsd)} sub={`of ${usd(a.budget.monthlyUsd)} monthly cap`} tone={a.budget.remainingMonthlyUsd <= 0 ? "bad" : undefined} />
        <Stat label="Remaining global budget" value={usd(a.budget.remainingMonthlyUsd)} sub={`per-job cap ${usd(a.budget.jobUsd)}`} />
        <Stat label="Remaining beta budget" value={usd(a.budget.betaRemainingUsd)} />
        <Stat label="Avg cost per completed study pack" value={usd(a.totals.avgCostPerCompletedPackUsd)} sub={`${a.totals.completedPacks} complete packs (estimate)`} />
        <Stat label="Avg cost per finished job" value={usd(a.totals.avgCostPerFinishedJobUsd)} sub={`${a.totals.finished} finished jobs`} />
        <Stat label="Avg generation time (complete packs)" value={dur(a.totals.avgDurationMs)} sub="measured" />
        <Stat label="Sections ok / failed" value={`${a.totals.sectionsOk} / ${a.totals.sectionsFailed}`} sub={`${a.totals.retries} retries or resumes`} tone={a.totals.sectionsFailed ? "bad" : undefined} />
        <Stat label="Provider failures" value={a.totals.providerFailures} sub={`${a.totals.rateLimitErrors} rate-limit / quota`} tone={a.totals.rateLimitErrors ? "bad" : undefined} />
      </div>

      <div className="card p-4">
        <h3 className="font-semibold">Daily estimated spend (last 30 days, UTC)</h3>
        <div className="mt-3 flex h-28 items-end gap-[3px]" role="img" aria-label="Daily estimated AI spend">
          {a.daily.map((d) => (
            <div key={d.day} className="flex-1 rounded-t bg-teal/70" style={{ height: `${Math.max(2, (d.usd / peak) * 100)}%` }} title={`${d.day}: ${usd(d.usd)} (${d.calls} calls; generation ${usd(d.generationUsd)}, tutor ${usd(d.tutorUsd)})`} />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[11.5px] text-muted"><span>{a.daily[0]?.day}</span><span>peak {usd(peak === 0.0001 ? 0 : peak)}</span><span>{a.daily[a.daily.length - 1]?.day}</span></div>
        <table className="mt-3 w-full text-[13px]"><thead><tr className="text-start text-muted"><th className="text-start">Month</th><th className="text-end">Calls</th><th className="text-end">Estimated USD</th></tr></thead>
          <tbody>{a.monthly.map((m) => <tr key={m.month} className="border-t border-line"><td>{m.month}</td><td className="text-end">{num(m.calls)}</td><td className="text-end font-mono">{usd(m.usd)}</td></tr>)}</tbody></table>
      </div>

      <div className="card overflow-x-auto p-4">
        <h3 className="font-semibold">Providers and models</h3>
        <table className="mt-2 w-full min-w-[640px] text-[13px]">
          <thead><tr className="text-muted"><th className="text-start">Provider · model</th><th className="text-end">Calls</th><th className="text-end">Failed</th><th className="text-end">Input tok.</th><th className="text-end">Output tok.</th><th className="text-start ps-3">Tokens</th><th className="text-end">Est. USD</th></tr></thead>
          <tbody>{a.models.length === 0 ? <tr><td colSpan={7} className="py-2 text-muted">No AI calls recorded yet.</td></tr> : a.models.map((m) => (
            <tr key={m.key} className="border-t border-line"><td>{m.key}</td><td className="text-end">{num(m.calls)}</td><td className="text-end">{m.failed}</td><td className="text-end">{num(m.inputTokens)}</td><td className="text-end">{num(m.outputTokens)}</td><td className="ps-3 text-muted">{m.tokenReporting}</td><td className="text-end font-mono">{usd(m.costUsd)}</td></tr>
          ))}</tbody>
        </table>
      </div>

      <div className="card overflow-x-auto p-4">
        <h3 className="font-semibold">Generation history (latest 60)</h3>
        <table className="mt-2 w-full min-w-[980px] text-[13px]" data-testid="analytics-jobs">
          <thead><tr className="text-muted"><th className="text-start">Started</th><th className="text-start">Student</th><th className="text-start">Status</th><th className="text-start">Provider / model</th><th className="text-end">Tokens in / out</th><th className="text-start ps-3">Token source</th><th className="text-end">Est. USD</th><th className="text-start ps-3">Cost basis</th><th className="text-end">Time</th><th className="text-end">Sections ok / failed</th><th className="text-end">Retries</th></tr></thead>
          <tbody>{a.jobs.length === 0 ? <tr><td colSpan={11} className="py-2 text-muted">No generations yet.</td></tr> : a.jobs.map((j) => (
            <tr key={j.id} className="border-t border-line align-top">
              <td className="whitespace-nowrap">{j.createdAt.slice(0, 16).replace("T", " ")}</td>
              <td>{email(j.userId)}{j.trial && <span className="chip chip-teal ms-1">trial</span>}</td>
              <td>{j.status}</td>
              <td className="max-w-[220px] truncate" title={j.models}>{j.models || "—"}</td>
              <td className="text-end font-mono">{num(j.inputTokens)} / {num(j.outputTokens)}</td>
              <td className="ps-3 text-muted">{j.tokenSource}</td>
              <td className="text-end font-mono">{usd(j.costUsd)}</td>
              <td className="ps-3 text-muted">{j.costSource}</td>
              <td className="text-end">{dur(j.durationMs)}</td>
              <td className="text-end" title={j.failedSections.join(", ")}>{j.sectionsOk} / {j.sectionsFailed}</td>
              <td className="text-end">{j.retries}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
  );
}
