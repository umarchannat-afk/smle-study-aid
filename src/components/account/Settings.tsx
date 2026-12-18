"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useState } from "react";
import { AlertTriangle, ArrowRight, Check, Download, Loader2, Moon, Pencil, Receipt, Sun, Trash2 } from "lucide-react";
import { getPrefs, setPrefs } from "@/lib/prefs";
import type { PlanId } from "@/config/plans";
import { formatDate, formatUsd } from "@/components/public/format";
import { OwnerTools } from "./OwnerTools";
import { AIControlCentre } from "./AIControlCentre";
import { VoiceDiagnostics } from "../speech/VoiceDiagnostics";
import { DeviceDiagnostics } from "../speech/DeviceDiagnostics";
import { LanguageSwitch } from "@/components/i18n/LanguageSwitch";
import { LanguagePreferences } from "./LanguagePreferences";
import { useLocale } from "@/components/i18n/LocaleProvider";

export type SettingsData = {
  isOwner?: boolean;
  isAdmin?: boolean;
  user: {
    name: string;
    email: string;
    role: string;
    demo: boolean;
    createdAt: string;
    profile: {
      country?: string;
      university?: string;
      program?: string;
      year?: number;
      semester?: number;
      subjects?: string[];
      goals?: string[];
      language?: "en" | "ar-en";
      onboarded?: boolean;
    };
  };
  sub: { plan: PlanId; status: string; periodEnd: string | null; cancelAtPeriodEnd: boolean };
  plan: { id: PlanId; name: string; billing: "monthly" | "one-time" | "none" };
  plans: Record<"basic" | "advanced" | "lifetime", { name: string; priceUsd: number | null; available: boolean }>;
};

type Invoice = { id: string; plan: PlanId; amountUsd: number; status: "paid-demo" | "failed-demo" | "refunded-demo"; createdAt: string; note: string };

const STATUS: Record<string, { label: string; tone: string }> = {
  active: { label: "Active", tone: "chip-teal" },
  canceled: { label: "Cancelled", tone: "chip-coral" },
  past_due: { label: "Payment failed (demo)", tone: "chip-coral" },
  expired: { label: "Expired", tone: "chip-coral" },
  none: { label: "No subscription", tone: "" },
};
const INV_STATUS: Record<Invoice["status"], string> = { "paid-demo": "Paid (demo)", "failed-demo": "Failed (demo)", "refunded-demo": "Refunded (demo)" };

function Section({ id, kicker, title, children, aside }: { id: string; kicker: string; title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="card scroll-mt-20 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="card-tab">{kicker}</p>
          <h2 id={`${id}-h`} className="mt-1 text-2xl font-bold">{title}</h2>
        </div>
        {aside}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Switch({ checked, onChange, label, hint, testid }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; testid?: string }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div>
        <p id={`${id}-l`} className="font-semibold">{label}</p>
        {hint && <p id={`${id}-h`} className="text-[13.5px] text-muted">{hint}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-l`}
        aria-describedby={hint ? `${id}-h` : undefined}
        onClick={() => onChange(!checked)}
        data-testid={testid}
        className="relative inline-flex h-11 w-[60px] shrink-0 items-center rounded-full"
      >
        <span className={`absolute inset-x-0 top-1/2 h-7 -translate-y-1/2 rounded-full border-[1.5px] transition-colors ${checked ? "border-teal bg-teal" : "border-line bg-sunken"}`} />
        <span className={`relative ml-1 size-5 rounded-full bg-surface shadow transition-transform ${checked ? "translate-x-[30px]" : ""}`} />
      </button>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-dashed border-line py-2.5 last:border-b-0 sm:flex-row sm:gap-4">
      <dt className="w-44 shrink-0 font-mono text-[13.5px] uppercase tracking-[.08em] text-muted sm:pt-0.5">{k}</dt>
      <dd className="min-w-0 break-words">{v}</dd>
    </div>
  );
}

export function Settings({ data }: { data: SettingsData }) {
  const router = useRouter();
  const { t } = useLocale();
  const { user, sub, plan, plans } = data;
  const p = user.profile;

  /* ---------- appearance ---------- */
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [reduceMotion, setReduceMotion] = useState(false);
  const [sound, setSound] = useState(false);
  useEffect(() => {
    const pr = getPrefs();
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
    setReduceMotion(!!pr.reduceMotion);
    setSound(!!pr.sound);
  }, []);

  /* ---------- billing ---------- */
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [invError, setInvError] = useState<string | null>(null);

  const loadInvoices = useCallback(async () => {
    setInvError(null);
    try {
      const r = await fetch("/api/billing/invoices", { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? `Couldn't load invoices (error ${r.status}).`);
      setInvoices(d.invoices ?? []);
    } catch (x) {
      setInvError(x instanceof Error ? x.message : "Couldn't load invoices.");
      setInvoices([]);
    }
  }, []);
  useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  async function call(key: string, url: string, body: unknown, ok: string) {
    setBusy(key);
    setMsg(null);
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? `That didn't work (error ${r.status}).`);
      setMsg({ kind: "ok", text: d.message ?? ok });
      router.refresh();
      void loadInvoices();
    } catch (x) {
      setMsg({ kind: "error", text: x instanceof Error ? x.message : "Couldn't reach the server." });
    } finally {
      setBusy(null);
    }
  }
  const change = (action: "upgrade" | "downgrade" | "cancel" | "resume", to: "basic" | "advanced" | undefined, ok: string) =>
    call(action, "/api/billing/change", { action, plan: to }, ok);
  const checkout = (to: "basic" | "advanced" | "lifetime") => call(`checkout-${to}`, "/api/billing/checkout", { plan: to }, `${plans[to].name} activated (demonstration).`);

  const eff = plan.id;
  const monthly = eff === "basic" || eff === "advanced";
  const canceling = sub.cancelAtPeriodEnd || sub.status === "canceled";
  const showUpgrade = eff === "basic";
  const showDowngrade = eff === "advanced";
  const showCancel = monthly && sub.status === "active" && !sub.cancelAtPeriodEnd;
  const showResume = canceling && (sub.plan === "basic" || sub.plan === "advanced");
  const end = formatDate(sub.periodEnd);
  const st = canceling && sub.cancelAtPeriodEnd ? { label: eff === "none" ? "Cancelled" : "Cancels at period end", tone: "chip-coral" } : (STATUS[sub.status] ?? { label: sub.status, tone: "" });

  /* ---------- data ---------- */
  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  async function exportProgress() {
    setExporting(true);
    setExportMsg(null);
    try {
      const r = await fetch("/api/progress", { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? `Export failed (error ${r.status}).`);
      const payload = { exportedAt: new Date().toISOString(), account: user.email, savedAt: d.updatedAt ? new Date(d.updatedAt).toISOString() : null, progress: d.data ?? null };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `smle-study-aid-progress-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      setExportMsg({ kind: "ok", text: d.data ? "Downloaded your saved progress." : "Downloaded. No progress has been synced to your account yet, so the file is mostly empty." });
    } catch (x) {
      setExportMsg({ kind: "error", text: x instanceof Error ? x.message : "Export failed." });
    } finally {
      setExporting(false);
    }
  }

  const [delOpen, setDelOpen] = useState(false);
  const [delText, setDelText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [delError, setDelError] = useState<string | null>(null);
  async function deleteAccount() {
    setDeleting(true);
    setDelError(null);
    try {
      const r = await fetch("/api/auth/me", { method: "DELETE" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? `Couldn't delete the account (error ${r.status}).`);
      await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
      window.location.assign("/");
    } catch (x) {
      setDelError(x instanceof Error ? x.message : "Couldn't delete the account.");
      setDeleting(false);
    }
  }

  const delId = useId();
  const NAV = [
    ["profile", "Profile"],
    ["appearance", "Appearance"],
    ["plan", "Plan & billing"],
    ["data", "Your data"],
    ...(data.isAdmin ? [["ai-control", "AI Control Centre"] as const] : []),
    ...(data.isOwner ? [["owner", "Owner controls"] as const] : []),
  ] as const;

  return (
    <div className="grid gap-6 lg:grid-cols-[200px_1fr]" data-testid="settings">
      <div className="lg:col-span-2">
        <p className="card-tab">{t("Account")}</p>
        <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-bold sm:text-4xl">{t("Settings")}</h1><LanguageSwitch /></div>
      </div>

      <nav aria-label="Settings sections" className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 lg:sticky lg:top-20 lg:mx-0 lg:flex-col lg:self-start lg:overflow-visible lg:px-0">
        {NAV.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="flex min-h-[44px] shrink-0 items-center rounded-xl border border-line bg-surface px-3.5 text-[14.5px] font-semibold hover:border-teal lg:border-transparent lg:bg-transparent lg:hover:bg-sunken">
            {t(label)}
          </a>
        ))}
      </nav>

      <div className="min-w-0 space-y-6">
        <LanguagePreferences />
        <VoiceDiagnostics />
        <DeviceDiagnostics />
        {data.isAdmin && <AIControlCentre />}
        {data.isOwner && <OwnerTools />}
        {/* ------------------------------------------------ profile */}
        <Section
          id="profile"
          kicker="01 · Profile"
          title={user.name}
          aside={
            <Link href="/onboarding" className="btn btn-ghost btn-sm" data-testid="edit-profile">
              <Pencil size={14} aria-hidden /> Edit study profile
            </Link>
          }
        >
          <dl>
            <Row k="Email" v={user.email} />
            <Row
              k="Account"
              v={
                <span className="flex flex-wrap items-center gap-2">
                  <span className="capitalize">{user.role}</span>
                  {user.demo && <span className="chip chip-saffron">Demo account</span>}
                  <span className="text-[13.5px] text-muted">since {formatDate(user.createdAt) ?? "—"}</span>
                </span>
              }
            />
            <Row k="Studying" v={[p.program, p.university, p.country].filter(Boolean).join(" · ") || <span className="text-muted">Not set yet</span>} />
            <Row k="Year / semester" v={p.year ? `Year ${p.year}${p.semester ? ` · Semester ${p.semester}` : ""}` : <span className="text-muted">Not set yet</span>} />
            <Row
              k="Subjects"
              v={
                p.subjects?.length ? (
                  <span className="flex flex-wrap gap-1.5">{p.subjects.map((s) => <span key={s} className="chip !text-[12.5px]">{s}</span>)}</span>
                ) : (
                  <span className="text-muted">None chosen</span>
                )
              }
            />
            <Row k="Exam goals" v={p.goals?.length ? p.goals.join(", ") : <span className="text-muted">None chosen</span>} />
            <Row k="Explanations" v={p.language === "ar-en" ? "Arabic explanations with English terms (preference saved; material is generated in English for now)" : "English"} />
          </dl>
          {!p.onboarded && (
            <p className="mt-4 rounded-xl bg-saffron-soft px-3.5 py-2.5 text-[14.5px]">
              You haven&apos;t finished setting up your study profile. <Link href="/onboarding" className="font-semibold text-teal underline">Finish set-up</Link>
            </p>
          )}
        </Section>

        {/* ------------------------------------------------ appearance */}
        <Section id="appearance" kicker="02 · Appearance" title="Look and feel">
          <div role="radiogroup" aria-label="Theme" className="grid max-w-sm grid-cols-2 gap-2">
            {(["light", "dark"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={theme === t}
                onClick={() => {
                  setTheme(t);
                  setPrefs({ theme: t });
                }}
                className="option !items-center"
                data-state={theme === t ? "selected" : undefined}
                data-testid={`theme-${t}`}
              >
                {t === "light" ? <Sun size={17} aria-hidden /> : <Moon size={17} aria-hidden />}
                <span className="font-semibold capitalize">{t}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 divide-y divide-line">
            <Switch
              label="Reduce motion"
              hint="Stops looping animations and transitions. Your device's reduce-motion setting is always respected too."
              checked={reduceMotion}
              onChange={(v) => {
                setReduceMotion(v);
                setPrefs({ reduceMotion: v });
              }}
              testid="pref-reduce-motion"
            />
            <Switch
              label="Sound effects"
              hint="Off by default. Saved on this device for future use; the current activities are silent."
              checked={sound}
              onChange={(v) => {
                setSound(v);
                setPrefs({ sound: v });
              }}
              testid="pref-sound"
            />
          </div>
          <p className="mt-2 text-xs text-muted">Appearance settings are saved in this browser.</p>
        </Section>

        {/* ------------------------------------------------ plan & billing */}
        <Section
          id="plan"
          kicker="03 · Plan & billing"
          title="Your plan"
          aside={<Link href="/pricing" className="btn btn-ghost btn-sm">Compare plans <ArrowRight size={14} aria-hidden /></Link>}
        >
          <div className="rounded-xl border border-saffron/40 bg-saffron-soft px-3.5 py-2.5 text-[14px]" role="note">
            <strong>Demonstration billing</strong> — no money is charged and no card details are requested.
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
            <div className="rounded-xl bg-sunken p-3.5">
              <p className="card-tab">Plan</p>
              <p className="mt-1 text-xl font-bold" data-testid="settings-plan-name">{eff === "none" ? "No active plan" : plan.name}</p>
            </div>
            <div className="rounded-xl bg-sunken p-3.5">
              <p className="card-tab">Status</p>
              <p className="mt-1.5"><span className={`chip ${st.tone} !whitespace-normal !text-[13px]`} data-testid="settings-plan-status">{st.label}</span></p>
            </div>
            <div className="col-span-2 rounded-xl bg-sunken p-3.5 sm:col-span-1">
              <p className="card-tab">{plan.billing === "one-time" ? "Renewal" : sub.cancelAtPeriodEnd ? "Access until" : "Period ends"}</p>
              <p className="mt-1 font-mono text-[15px] font-bold">
                {plan.billing === "one-time" ? "Never — one-time" : end ?? <span className="font-sans text-[14px] font-normal text-muted">No end date</span>}
              </p>
            </div>
          </div>

          {eff === "none" && sub.plan !== "none" && (sub.status === "past_due" || sub.status === "expired") && (
            <p className="mt-3 flex items-start gap-2 text-[14.5px] text-bad">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> Your {plans[sub.plan as "basic"]?.name ?? sub.plan} subscription is {sub.status === "past_due" ? "past due (simulated failed payment)" : "expired"}. Your progress is safe.
            </p>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            {showUpgrade && (
              <button type="button" className="btn btn-teal" disabled={!!busy} onClick={() => change("upgrade", "advanced", `Upgraded to ${plans.advanced.name} (demonstration).`)} data-testid="settings-upgrade">
                {busy === "upgrade" ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null} Upgrade to {plans.advanced.name}
              </button>
            )}
            {showDowngrade && (
              <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => change("downgrade", "basic", `Switched to ${plans.basic.name}. Your flashcard and QBank progress is kept.`)} data-testid="settings-downgrade">
                {busy === "downgrade" ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null} Downgrade to {plans.basic.name}
              </button>
            )}
            {showCancel && (
              <button type="button" className="btn btn-ghost text-bad" disabled={!!busy} onClick={() => change("cancel", undefined, end ? `Cancelled. You keep access until ${end}.` : "Cancelled.")} data-testid="settings-cancel">
                {busy === "cancel" ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null} Cancel at period end
              </button>
            )}
            {showResume && (
              <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => change("resume", undefined, "Subscription resumed.")} data-testid="settings-resume">
                {busy === "resume" ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null} Resume subscription
              </button>
            )}
            {eff === "none" && !showResume && (
              <>
                {(["basic", "advanced"] as const).filter((k) => plans[k].available && plans[k].priceUsd != null).map((k) => (
                  <button key={k} type="button" className={`btn ${k === "advanced" ? "btn-teal" : "btn-primary"}`} disabled={!!busy} onClick={() => checkout(k)} data-testid={`settings-checkout-${k}`}>
                    {busy === `checkout-${k}` ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
                    {sub.plan === k ? "Renew" : "Choose"} {plans[k].name} · {formatUsd(plans[k].priceUsd!)}/month
                  </button>
                ))}
              </>
            )}
          </div>
          {showCancel && !end && (
            <p className="mt-2 text-[13px] text-muted">This seeded demo subscription has no period end date, so cancelling removes access straight away. You can resume it afterwards.</p>
          )}
          {(showDowngrade || showCancel) && <p className="mt-2 text-[13px] text-muted">Downgrading or cancelling never deletes your flashcard or QBank progress.</p>}

          {msg && (
            <p role={msg.kind === "error" ? "alert" : "status"} className={`mt-4 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-[14.5px] font-semibold ${msg.kind === "ok" ? "bg-teal-soft" : "bg-coral-soft text-bad"}`} data-testid="settings-billing-msg">
              {msg.kind === "ok" ? <Check size={16} className="mt-0.5 shrink-0 text-teal" aria-hidden /> : <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />}
              {msg.text}
            </p>
          )}

          <h3 className="mt-7 flex items-center gap-2 text-lg font-bold"><Receipt size={18} aria-hidden /> Invoice history</h3>
          <p className="text-[13.5px] text-muted">Every invoice here is a demonstration invoice — no money charged.</p>
          {invoices === null ? (
            <p className="mt-3 flex items-center gap-2 text-[14.5px] text-muted"><Loader2 size={15} className="animate-spin" aria-hidden /> Loading invoices…</p>
          ) : invError ? (
            <p role="alert" className="mt-3 text-[14.5px] text-bad">{invError} <button type="button" className="font-semibold underline" onClick={() => void loadInvoices()}>Try again</button></p>
          ) : invoices.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-line px-3.5 py-3 text-[14.5px] text-muted">No invoices yet.</p>
          ) : (
            <div className="relative mt-3 overflow-x-auto rounded-xl border border-line scrollbar-thin" tabIndex={0} role="region" aria-label="Invoice history" data-testid="invoice-list">
              <table className="w-full min-w-[560px] text-left text-[14px]">
                <thead className="bg-sunken">
                  <tr>
                    {["Date", "Plan", "Amount shown", "Status", "Note"].map((h) => <th key={h} scope="col" className="px-3 py-2 font-mono text-[12.5px] uppercase tracking-[.08em] text-muted">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((i) => (
                    <tr key={i.id} className="border-t border-line align-top">
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono">{formatDate(i.createdAt)}</td>
                      <td className="px-3 py-2.5">{i.plan === "none" ? "—" : (plans[i.plan as "basic"]?.name ?? i.plan)}</td>
                      <td className="px-3 py-2.5 font-mono font-bold">{formatUsd(i.amountUsd)}</td>
                      <td className="px-3 py-2.5"><span className={`chip ${i.status === "paid-demo" ? "chip-teal" : "chip-coral"}`}>{INV_STATUS[i.status] ?? i.status}</span></td>
                      <td className="px-3 py-2.5 text-[13px] text-muted">
                        <span className="chip chip-saffron mb-1">demonstration invoice — no money charged</span>
                        <span className="block">{i.note}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        {/* ------------------------------------------------ data */}
        <Section id="data" kicker="04 · Your data" title="Export and delete">
          <div className="flex flex-col gap-3 rounded-xl border border-line p-4 sm:flex-row sm:items-center">
            <div className="flex-1">
              <p className="font-bold">Export my progress</p>
              <p className="text-[14px] text-muted">Download the progress saved to your account (scores, answers, flashcard schedule, XP) as a JSON file.</p>
            </div>
            <button type="button" className="btn btn-ghost shrink-0" onClick={exportProgress} disabled={exporting} data-testid="export-progress">
              {exporting ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Download size={16} aria-hidden />} Export JSON
            </button>
          </div>
          {exportMsg && <p role={exportMsg.kind === "error" ? "alert" : "status"} className={`mt-2 text-[14px] ${exportMsg.kind === "error" ? "text-bad" : "text-muted"}`}>{exportMsg.text}</p>}

          <div className="mt-4 rounded-xl border border-bad/35 p-4">
            <p className="flex items-center gap-2 font-bold text-bad"><Trash2 size={17} aria-hidden /> Delete account</p>
            <p className="mt-1 text-[14px] text-muted">
              Permanently removes your account, study profile, subscription record, saved progress and usage records. This can&apos;t be undone. Uploaded lecture files aren&apos;t removed
              automatically yet, so delete them first in <Link href="/lectures" className="font-semibold text-teal underline">My Lectures</Link>.
            </p>
            {user.demo ? (
              <>
                <button type="button" className="btn btn-ghost mt-3" disabled data-testid="delete-account" aria-describedby={`${delId}-demo`}>Delete account</button>
                <p id={`${delId}-demo`} className="mt-2 text-[13.5px] text-muted">
                  This is a shared demonstration account, so it can&apos;t be deleted. Create your own account to try deletion.
                </p>
              </>
            ) : !delOpen ? (
              <button type="button" className="btn btn-ghost mt-3 text-bad" onClick={() => setDelOpen(true)} data-testid="delete-account">Delete account…</button>
            ) : (
              <div className="mt-3 space-y-2">
                <label htmlFor={`${delId}-confirm`} className="block text-[14px] font-semibold">
                  Type <span className="font-mono">DELETE</span> to confirm
                </label>
                <input id={`${delId}-confirm`} className="input max-w-xs font-mono" value={delText} onChange={(e) => setDelText(e.target.value)} autoComplete="off" data-testid="delete-confirm-input" />
                {delError && <p role="alert" className="text-[14px] font-semibold text-bad">{delError}</p>}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn bg-bad text-white" disabled={delText !== "DELETE" || deleting} onClick={deleteAccount} data-testid="delete-confirm">
                    {deleting ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Trash2 size={16} aria-hidden />} Permanently delete
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => { setDelOpen(false); setDelText(""); setDelError(null); }} disabled={deleting}>Keep my account</button>
                </div>
              </div>
            )}
          </div>
          <p className="mt-3 text-[13px] text-muted">More on how your data is handled in the draft <Link href="/privacy" className="font-semibold text-teal underline">Privacy notice</Link>.</p>
        </Section>
      </div>
    </div>
  );
}
