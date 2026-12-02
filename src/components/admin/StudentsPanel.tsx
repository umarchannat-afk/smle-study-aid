"use client";
import { useMemo, useState } from "react";
import { Download, Mail, Search, UserPlus, X } from "lucide-react";
import type { Act, AdminData } from "./types";

type U = AdminData["users"][number];
const usd = (n: number) => `$${n.toFixed(n !== 0 && n < 1 ? 4 : 2)}`;
const DAY = 864e5;

function expiry(u: U, now: number) {
  const end = u.sub?.currentPeriodEnd;
  if (!u.sub || u.sub.plan === "none") return { label: "No plan", tone: "" };
  if (!end) return { label: u.sub.status, tone: "" };
  const left = Date.parse(end) - now;
  if (left < 0) return { label: `Expired ${end.slice(0, 10)}`, tone: "text-bad" };
  if (left < 7 * DAY) return { label: `Ends ${end.slice(0, 10)} (${Math.ceil(left / DAY)} d)`, tone: "text-saffron" };
  return { label: `Renews/ends ${end.slice(0, 10)}`, tone: "" };
}

/** Owner business management: invitations, search, per-student allowance, verification, trial status, history, export. */
export function StudentsPanel({ data, act }: { data: AdminData; act: Act }) {
  const owner = data.beta.owner;
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "trial" | "unverified" | "expiring" | "paid">("all");
  const [sel, setSel] = useState<string | null>(null);
  const [invite, setInvite] = useState("");
  const [allow, setAllow] = useState("");
  const now = Date.now();
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return data.users.filter((u) => !u.demo).filter((u) => !s || u.email.toLowerCase().includes(s) || u.name.toLowerCase().includes(s) || u.id.toLowerCase().includes(s)).filter((u) => {
      if (filter === "trial") return !!u.trial?.claimed;
      if (filter === "unverified") return !u.emailVerified && u.role !== "owner";
      if (filter === "paid") return !!u.sub && u.sub.plan !== "none";
      if (filter === "expiring") return !!u.sub?.currentPeriodEnd && u.sub.plan !== "none" && Date.parse(u.sub.currentPeriodEnd) - now < 7 * DAY;
      return true;
    });
  }, [data.users, q, filter, now]);
  const cur = data.users.find((u) => u.id === sel) ?? null;
  const emails = invite.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));

  return (
    <section className="space-y-5" data-testid="students-panel">
      {!owner && <p className="rounded-xl bg-saffron-soft px-3 py-2 text-sm">Only the owner can change invitations, allowances or verification. You can view this page.</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-4">
          <h3 className="flex items-center gap-2 font-semibold"><UserPlus size={16} aria-hidden /> Beta invitations</h3>
          <p className="mt-1 text-[13px] text-muted">Invited emails are exempt from the participant cap and invitation-only mode, but still need a verified email, and every budget still applies. Nothing is emailed: send your own invitation with the sign-up link.</p>
          <textarea className="input mt-2 h-20" placeholder="one or more emails, separated by commas or new lines" value={invite} onChange={(e) => setInvite(e.target.value)} disabled={!owner} data-testid="invite-emails" />
          <button type="button" className="btn btn-primary mt-2" disabled={!owner || !emails.length} data-testid="invite-add" onClick={async () => { if (await act({ type: "invite", emails: emails.slice(0, 200) }, `${emails.length} invitation(s) saved.`)) setInvite(""); }}>Invite {emails.length || ""}</button>
          <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto text-[13px]" data-testid="invite-list">
            {data.invites.length === 0 && <li className="text-muted">No invitations yet.</li>}
            {data.invites.map((i) => (
              <li key={i.email} className="flex items-center justify-between gap-2 border-t border-line pt-1">
                <span>{i.email} <span className="text-muted">· {i.createdAt.slice(0, 10)} · {data.users.some((u) => u.email === i.email) ? "signed up" : "not signed up"}</span></span>
                <button type="button" className="text-muted hover:text-bad" aria-label={`Remove invitation for ${i.email}`} disabled={!owner} onClick={() => act({ type: "invite-remove", email: i.email }, "Invitation removed.")}><X size={14} /></button>
              </li>
            ))}
          </ul>
        </div>
        <div className="card p-4">
          <h3 className="flex items-center gap-2 font-semibold"><Download size={16} aria-hidden /> Export metrics (CSV)</h3>
          <p className="mt-1 text-[13px] text-muted">No emails, names, passwords, IP addresses, feedback text or lecture content. Students appear as a pseudonymous reference. USD figures are estimates.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(["summary", "daily", "jobs", "students"] as const).map((k) => owner
              ? <a key={k} className="btn btn-ghost" href={`/api/admin/export?kind=${k}`} download data-testid={`export-${k}`}>{k === "summary" ? "Summary" : k === "daily" ? "Daily spend" : k === "jobs" ? "Generations" : "Students"}</a>
              : <span key={k} className="btn btn-ghost opacity-50">{k}</span>)}
          </div>
        </div>
      </div>

      <div className="card p-4">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative flex-1 min-w-[220px]">
            <span className="sr-only">Search students</span>
            <Search size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
            <input className="input ps-9" placeholder="Search by email, name or id" value={q} onChange={(e) => setQ(e.target.value)} data-testid="user-search" />
          </label>
          {(["all", "trial", "unverified", "paid", "expiring"] as const).map((f) => (
            <button key={f} type="button" className={`chip ${filter === f ? "chip-teal" : ""}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f === "expiring" ? "plan ends ≤ 7 days" : f}</button>
          ))}
        </div>
        <p className="mt-2 text-[12.5px] text-muted">{rows.length} account(s)</p>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[860px] text-[13px]" data-testid="user-table">
            <thead><tr className="text-muted"><th className="text-start">Student</th><th className="text-start">Plan / expiry</th><th className="text-start">Email</th><th className="text-start">Trial</th><th className="text-end">Generations (month / allowance)</th><th className="text-end">Est. spend</th><th /></tr></thead>
            <tbody>{rows.map((u) => {
              const e = expiry(u, now);
              const allowance = u.genAllowance ?? u.planAllowance;
              return (
                <tr key={u.id} className={`border-t border-line ${sel === u.id ? "bg-teal-soft/40" : ""}`}>
                  <td><span className="font-semibold">{u.name}</span><br /><span className="text-muted">{u.email}</span>{u.role === "owner" && <span className="chip chip-coral ms-1">owner</span>}</td>
                  <td>{u.sub?.plan ?? "none"}<br /><span className={`text-[12px] ${e.tone || "text-muted"}`}>{e.label}</span></td>
                  <td>{u.emailVerified ? "verified" : <span className="text-saffron">unverified</span>}</td>
                  <td className="max-w-[220px]">{u.trial ? (u.trial.claimed ? `claimed · ${u.trial.completed}/${u.trial.lectures} done` : u.trial.eligible ? "eligible" : <span className="text-muted" title={u.trial.reason ?? ""}>{u.trial.reason}</span>) : <span className="text-muted">—</span>}{u.betaAccess && <span className={`chip ms-1 ${u.betaAccess === "granted" ? "chip-teal" : "chip-coral"}`}>{u.betaAccess}</span>}</td>
                  <td className="text-end">{u.generationsThisMonth} / {allowance ?? "trial"}{u.genAllowance != null && <span className="chip ms-1">custom</span>}</td>
                  <td className="text-end font-mono">{usd(u.spendUsd)}</td>
                  <td className="text-end"><button type="button" className="btn btn-ghost px-2 py-1" onClick={() => { setSel(u.id); setAllow(u.genAllowance == null ? "" : String(u.genAllowance)); }} data-testid={`manage-${u.id}`}>Manage</button></td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      </div>

      {cur && (
        <div className="card p-4" data-testid="user-detail">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold">{cur.name} · <span className="text-muted">{cur.email}</span></h3>
            <button type="button" className="text-muted" aria-label="Close" onClick={() => setSel(null)}><X size={16} /></button>
          </div>
          <p className="mt-1 text-[13px] text-muted">Joined {cur.createdAt.slice(0, 10)} · human check {cur.humanVerified ? "passed" : "not recorded"} · {cur.trial ? `trial: ${cur.trial.claimed ? `${cur.trial.lectures} claimed, ${cur.trial.remaining} left` : cur.trial.eligible ? "eligible now" : cur.trial.reason}` : "not on the trial"}</p>
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            <div>
              <p className="text-sm font-semibold">Generation allowance</p>
              <p className="text-[12px] text-muted">Monthly packs on a plan, or total trial packs on the free trial. Empty = default ({cur.planAllowance ?? `${data.beta.config.trialGenerations} trial`}). Budgets always apply.</p>
              <div className="mt-1 flex gap-2">
                <input className="input w-24" inputMode="numeric" value={allow} onChange={(e) => setAllow(e.target.value.replace(/\D/g, "").slice(0, 3))} disabled={!owner} aria-label="Allowance" data-testid="allowance-input" />
                <button type="button" className="btn btn-primary" disabled={!owner} data-testid="allowance-save" onClick={() => act({ type: "user-allowance", userId: cur.id, allowance: allow === "" ? null : Number(allow) }, allow === "" ? "Allowance reset to default." : `Allowance set to ${allow}.`)}>Save</button>
              </div>
            </div>
            <div>
              <p className="text-sm font-semibold">Email</p>
              <p className="text-[12px] text-muted">{cur.emailVerified ? "Verified." : "Not verified. Mark verified only if you confirmed the address yourself."}</p>
              <button type="button" className="btn btn-ghost mt-1" disabled={!owner} data-testid="verify-toggle" onClick={() => act({ type: "email-verified", userId: cur.id, verified: !cur.emailVerified }, cur.emailVerified ? "Marked unverified." : "Marked verified.")}><Mail size={14} aria-hidden /> {cur.emailVerified ? "Mark unverified" : "Mark verified"}</button>
            </div>
            <div>
              <p className="text-sm font-semibold">Beta / trial access</p>
              <p className="text-[12px] text-muted">Current: {cur.betaAccess ?? "default"}.</p>
              <div className="mt-1 flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary" disabled={!owner} onClick={() => act({ type: "beta-access", userId: cur.id, access: "granted" }, "Beta access granted.")}>Grant</button>
                <button type="button" className="btn bg-bad text-white" disabled={!owner} onClick={() => act({ type: "beta-access", userId: cur.id, access: "revoked" }, "Beta access revoked. Generated content stays readable.")}>Revoke</button>
                <button type="button" className="btn btn-ghost" disabled={!owner} onClick={() => act({ type: "beta-access", userId: cur.id, access: "none" }, "Beta access reset to default.")}>Default</button>
              </div>
            </div>
          </div>
          <h4 className="mt-4 text-sm font-semibold">Generation history (latest 10)</h4>
          <div className="overflow-x-auto">
            <table className="mt-1 w-full min-w-[720px] text-[13px]" data-testid="user-history">
              <thead><tr className="text-muted"><th className="text-start">Started</th><th className="text-start">Status</th><th className="text-start">Model</th><th className="text-end">Est. USD</th><th className="text-end">Sections ok / failed</th><th className="text-end">Retries</th></tr></thead>
              <tbody>{cur.history.length === 0 ? <tr><td colSpan={6} className="py-2 text-muted">No generations.</td></tr> : cur.history.map((j) => (
                <tr key={j.id} className="border-t border-line"><td>{j.createdAt.slice(0, 16).replace("T", " ")}</td><td>{j.status}{j.trial && " (trial)"}</td><td className="max-w-[240px] truncate" title={j.models}>{j.models || "—"}</td><td className="text-end font-mono">{usd(j.costUsd)}</td><td className="text-end" title={j.failedSections.join(", ")}>{j.sectionsOk} / {j.sectionsFailed}</td><td className="text-end">{j.retries}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
