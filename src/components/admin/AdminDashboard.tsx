"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Loader2, RefreshCw, RotateCcw } from "lucide-react";
import type { AdminData, Act } from "./types";
import { BetaPanel, FeedbackPanel } from "./BetaPanel";
import { AnalyticsPanel } from "./AnalyticsPanel";
import { StudentsPanel } from "./StudentsPanel";
import { AiPanel, AnnouncementsPanel, ContentPanel, DiscountsPanel, FlagsPanel, OverviewPanel, PlansPanel, UsersPanel, WaitlistPanel } from "./AdminPanels";

const TABS = [
  ["overview", "Overview"],
  ["students", "Students"],
  ["beta", "Beta & trial"],
  ["feedback", "Feedback"],
  ["plans", "Plans"],
  ["flags", "Feature flags"],
  ["users", "Users & subscriptions"],
  ["ai", "AI usage & cost"],
  ["content", "Content"],
  ["waitlist", "Waitlist & verification"],
  ["discounts", "Discount codes"],
  ["announcements", "Announcements"],
] as const;
type Tab = (typeof TABS)[number][0];

export function AdminDashboard({ adminEmail, allowReset = false }: { adminEmail: string; allowReset?: boolean }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("overview");
  const [data, setData] = useState<AdminData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const r = await fetch("/api/admin/config", { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? `Couldn't load admin data (error ${r.status}).`);
      setData(d as AdminData);
    } catch (x) {
      setLoadError(x instanceof Error ? x.message : "Couldn't load admin data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("sa:admin-tab");
      if (saved && TABS.some(([k]) => k === saved)) setTab(saved as Tab);
    } catch {}
  }, []);

  const say = (kind: "ok" | "error", text: string) => {
    setFlash({ kind, text });
    if (flashTimer.current) clearTimeout(flashTimer.current);
    if (kind === "ok") flashTimer.current = setTimeout(() => setFlash(null), 5000);
  };

  const act: Act = useCallback(
    async (body, ok) => {
      try {
        const r = await fetch("/api/admin/config", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error ?? `Action failed (error ${r.status}).`);
        say("ok", ok);
        await load();
        router.refresh();
        return true;
      } catch (x) {
        say("error", x instanceof Error ? x.message : "Action failed.");
        return false;
      }
    },
    [load, router],
  );

  async function reset() {
    setResetting(true);
    const ok = await act({ type: "reset-demo" }, "Demo data reset. Seeded accounts, plans, flags and codes are back to their defaults.");
    setResetting(false);
    if (ok) setConfirmReset(false);
  }

  function choose(t: Tab) {
    setTab(t);
    try {
      sessionStorage.setItem("sa:admin-tab", t);
    } catch {}
  }

  function onTabKey(e: React.KeyboardEvent, i: number) {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const n = e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : (i + dir + TABS.length) % TABS.length;
    choose(TABS[n][0]);
    tabRefs.current[TABS[n][0]]?.focus();
  }

  const counts: Partial<Record<Tab, number>> = data
    ? {
        users: data.users.length,
        content: data.reports.filter((r) => r.status === "open").length,
        waitlist: data.waitlist.length + data.verifications.filter((v) => v.status === "pending").length,
        ai: data.usage.failed.length,
        feedback: data.feedback.filter((f) => f.status === "open").length,
      }
    : {};

  return (
    <div data-testid="admin-dashboard" className="space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="card-tab">Administrator</p>
          <h1 className="text-3xl font-bold sm:text-4xl">Admin dashboard</h1>
          <p className="mt-1 max-w-2xl text-[15px] text-muted">
            Signed in as {adminEmail}. Local prototype data: real payments are disabled and seeded demo accounts are marked DEMO.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load()} disabled={loading} aria-label="Reload admin data">
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden /> Reload
          </button>
          {allowReset && <button type="button" className="btn btn-ghost btn-sm text-bad" onClick={() => setConfirmReset(true)} disabled={confirmReset} data-testid="admin-reset">
            <RotateCcw size={14} aria-hidden /> Reset demo data
          </button>}
        </div>
      </header>

      {confirmReset && (
        <div role="alertdialog" aria-labelledby="reset-h" aria-describedby="reset-d" className="card border-bad/40 p-4 sm:p-5" data-testid="admin-reset-confirm">
          <h2 id="reset-h" className="flex items-center gap-2 text-lg font-bold text-bad"><AlertTriangle size={18} aria-hidden /> Reset all demo data?</h2>
          <p id="reset-d" className="mt-1 text-[14.5px] text-muted">
            This restores the seeded demo accounts, plans, feature flags and discount codes, and permanently removes every account created here, plus invoices, usage records,
            reports, waitlist entries, announcements and saved progress. It can&apos;t be undone.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn bg-bad text-white" onClick={reset} disabled={resetting} data-testid="admin-reset-yes">
              {resetting ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <RotateCcw size={16} aria-hidden />} Yes, reset everything
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmReset(false)} disabled={resetting}>Cancel</button>
          </div>
        </div>
      )}

      <div aria-live="polite" className="min-h-0">
        {flash && (
          <p
            role={flash.kind === "error" ? "alert" : "status"}
            className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-[14.5px] font-semibold ${flash.kind === "ok" ? "bg-teal-soft" : "bg-coral-soft text-bad"}`}
            data-testid="admin-flash"
          >
            {flash.kind === "ok" ? <Check size={16} className="mt-0.5 shrink-0 text-teal" aria-hidden /> : <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />}
            {flash.text}
          </p>
        )}
      </div>

      <div className="sticky top-14 z-20 -mx-4 border-b border-line bg-paper/90 px-4 backdrop-blur sm:-mx-6 sm:px-6">
        <div role="tablist" aria-label="Admin sections" className="no-scrollbar -mb-px flex gap-1 overflow-x-auto">
          {TABS.map(([k, label], i) => (
            <button
              key={k}
              ref={(el) => {
                tabRefs.current[k] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${k}`}
              aria-selected={tab === k}
              aria-controls={`panel-${k}`}
              tabIndex={tab === k ? 0 : -1}
              onClick={() => choose(k)}
              onKeyDown={(e) => onTabKey(e, i)}
              data-testid={`admin-tab-${k}`}
              className={`flex min-h-[46px] shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-[14px] font-semibold transition-colors ${
                tab === k ? "border-teal text-ink" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {label}
              {!!counts[k] && <span className="rounded-full bg-sunken px-1.5 font-mono text-[11px] text-muted">{counts[k]}</span>}
            </button>
          ))}
        </div>
      </div>

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} tabIndex={0} className="outline-none">
        {loadError && !data ? (
          <div className="card p-6 text-center" role="alert">
            <p className="font-bold text-bad">{loadError}</p>
            <button type="button" className="btn btn-ghost mt-3" onClick={() => void load()}>Try again</button>
          </div>
        ) : !data ? (
          <div className="card flex items-center justify-center gap-2 p-10 text-muted" role="status">
            <Loader2 size={18} className="animate-spin" aria-hidden /> Loading admin data…
          </div>
        ) : (
          <>
            {loadError && <p role="alert" className="mb-3 text-[14px] font-semibold text-bad">{loadError} Showing the last loaded data.</p>}
            {tab === "overview" && <OverviewPanel data={data} />}
            {tab === "students" && <StudentsPanel data={data} act={act} />}
            {tab === "beta" && <BetaPanel data={data} act={act} />}
            {tab === "feedback" && <FeedbackPanel data={data} act={act} />}
            {tab === "plans" && <PlansPanel data={data} act={act} />}
            {tab === "flags" && <FlagsPanel data={data} act={act} />}
            {tab === "users" && <UsersPanel data={data} act={act} />}
            {tab === "ai" && <div className="space-y-8"><AnalyticsPanel data={data} /><AiPanel data={data} /></div>}
            {tab === "content" && <ContentPanel data={data} act={act} />}
            {tab === "waitlist" && <WaitlistPanel data={data} act={act} />}
            {tab === "discounts" && <DiscountsPanel data={data} act={act} />}
            {tab === "announcements" && <AnnouncementsPanel data={data} act={act} />}
          </>
        )}
      </div>
    </div>
  );
}
