"use client";
import { useId, useState } from "react";
import { Check, CircleAlert, Loader2, Megaphone, Plus, RotateCcw, Save } from "lucide-react";
import { FEATURE_LABELS, type Feature, type PlanId } from "@/config/plans";
import { formatDate, formatStorage, formatUsd } from "@/components/public/format";
import type { Act, AdminData } from "./types";

/* ------------------------------------------------------------------ bits */

export function Panel({ kicker, title, note, children, actions }: { kicker: string; title: string; note?: React.ReactNode; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <section className="card p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="card-tab">{kicker}</p>
          <h2 className="mt-1 text-xl font-bold sm:text-2xl">{title}</h2>
          {note && <p className="mt-1 max-w-3xl text-[14px] text-muted">{note}</p>}
        </div>
        {actions}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Table({ label, head, children, min = 640 }: { label: string; head: string[]; children: React.ReactNode; min?: number }) {
  return (
    <div className="relative overflow-x-auto rounded-xl border border-line scrollbar-thin" role="region" aria-label={label} tabIndex={0}>
      <table className="w-full text-left text-[14px]" style={{ minWidth: min }}>
        <thead className="bg-sunken">
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="whitespace-nowrap px-3 py-2 font-mono text-[12.5px] font-semibold uppercase tracking-[.08em] text-muted">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr]:border-t [&>tr]:border-line [&_td]:px-3 [&_td]:py-2.5 [&_td]:align-top">{children}</tbody>
      </table>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-line px-4 py-5 text-center text-[14.5px] text-muted">{children}</p>;
}

function DemoTag() {
  return <span className="chip chip-saffron !px-1.5 !text-[12px]">DEMO</span>;
}

function Stat({ n, label, sub }: { n: React.ReactNode; label: string; sub?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-paper/60 p-3.5">
      <div className="font-mono text-[26px] font-bold leading-none">{n}</div>
      <div className="mt-1.5 text-[13.5px] font-semibold">{label}</div>
      {sub && <div className="mt-0.5 text-[12.5px] text-muted">{sub}</div>}
    </div>
  );
}

function useBusy() {
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}

const Spin = () => <Loader2 size={14} className="animate-spin" aria-hidden />;
const when = (iso?: string) => (iso ? `${formatDate(iso)} ${new Date(iso).toISOString().slice(11, 16)} UTC` : "—");
const usd4 = (n: number) => `$${n.toFixed(n < 1 ? 4 : 2)}`;
const SUB_TONE: Record<string, string> = { active: "chip-teal", canceled: "chip-coral", past_due: "chip-coral", expired: "chip-coral", none: "" };

/* -------------------------------------------------------------- overview */

export function OverviewPanel({ data }: { data: AdminData }) {
  const demoUsers = data.users.filter((u) => u.demo).length;
  const active = data.users.filter((u) => u.sub?.status === "active");
  const byPlan = (p: PlanId) => active.filter((u) => u.sub?.plan === p).length;
  const demoSum = data.invoices.filter((i) => i.status === "paid-demo").reduce((a, i) => a + i.amountUsd, 0);
  const openReports = data.reports.filter((r) => r.status === "open").length;
  const pct = data.usage.capUsd > 0 ? Math.min(100, (data.usage.monthSpendUsd / data.usage.capUsd) * 100) : 0;

  return (
    <div className="space-y-5">
      <Panel kicker="Overview" title="At a glance" note={<>Local prototype data — seeded demo accounts are marked <DemoTag />. Nothing here is real customer or revenue data.</>}>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Stat n={data.users.length} label="Accounts" sub={`${demoUsers} demo · ${data.users.length - demoUsers} created`} />
          <Stat n={active.length} label="Active subscriptions" sub={`${byPlan("basic")} Basic · ${byPlan("advanced")} Adv · ${byPlan("lifetime")} Life`} />
          <Stat n={data.lectures.length} label="Lectures visible" sub="Demo + this account" />
          <Stat n={openReports} label="Open reports" sub={`${data.reports.length} total`} />
          <Stat n={data.waitlist.length} label="Waitlist sign-ups" sub="Student Lifetime" />
          <Stat n={usd4(data.usage.monthSpendUsd)} label="AI spend this month" sub={`${pct.toFixed(0)}% of ${formatUsd(data.usage.capUsd)} cap`} />
        </div>
      </Panel>

      <section className="card overflow-hidden" aria-labelledby="rev-h">
        <div className="h-1.5 bg-[repeating-linear-gradient(135deg,var(--saffron)_0_8px,transparent_8px_16px)] opacity-70" aria-hidden />
        <div className="grid gap-4 p-4 sm:p-6 md:grid-cols-[1fr_1.2fr]">
          <div>
            <p className="card-tab">Revenue</p>
            <h2 id="rev-h" className="mt-1 text-xl font-bold sm:text-2xl">Real payments are disabled</h2>
            <p className="mt-1 text-[14px] text-muted">{data.revenue.note}</p>
          </div>
          <dl className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-sunken p-3.5">
              <dt className="text-[13px] text-muted">Money collected</dt>
              <dd className="font-mono text-2xl font-bold">$0.00</dd>
            </div>
            <div className="rounded-xl bg-sunken p-3.5">
              <dt className="text-[13px] text-muted">Demonstration invoices</dt>
              <dd className="font-mono text-2xl font-bold">{data.invoices.length}</dd>
              <dd className="text-[13.5px] text-muted">would total {formatUsd(Math.round(demoSum * 100) / 100)} — not revenue</dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  );
}

/* ----------------------------------------------------------------- plans */

function PlanEditor({ id, data, act }: { id: "basic" | "advanced" | "lifetime"; data: AdminData; act: Act }) {
  const p = data.plans[id];
  const fid = useId();
  const [name, setName] = useState(p.name);
  const [tagline, setTagline] = useState(p.tagline);
  const [noPrice, setNoPrice] = useState(p.priceUsd == null);
  const [price, setPrice] = useState(p.priceUsd == null ? "" : String(p.priceUsd));
  const [available, setAvailable] = useState(p.available);
  const [gen, setGen] = useState(String(p.allowances.lectureGenerationsPerMonth));
  const [tutor, setTutor] = useState(String(p.allowances.tutorMessagesPerDay));
  const [storage, setStorage] = useState(String(p.allowances.storageMb));
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setSaved(false);
    const num = (s: string, min: number, max: number, label: string, int = true) => {
      const n = Number(s);
      if (s.trim() === "" || !Number.isFinite(n) || n < min || n > max || (int && !Number.isInteger(n))) throw new Error(`${label} must be ${int ? "a whole number" : "a number"} from ${min} to ${max}.`);
      return n;
    };
    let patch;
    try {
      if (name.trim().length < 2 || name.trim().length > 40) throw new Error("Name must be 2–40 characters.");
      if (id !== "lifetime" && noPrice) throw new Error("Monthly plans need a price.");
      patch = {
        name: name.trim(),
        tagline: tagline.trim().slice(0, 140),
        priceUsd: noPrice ? null : num(price, 0, 5000, "Price", false),
        available,
        allowances: {
          lectureGenerationsPerMonth: num(gen, 0, 500, "Lecture generations"),
          tutorMessagesPerDay: num(tutor, 0, 5000, "Tutor messages"),
          storageMb: num(storage, 0, 100000, "Storage"),
        },
      };
    } catch (x) {
      setErr((x as Error).message);
      return;
    }
    setSaving(true);
    const ok = await act({ type: "plan", id, patch }, `${patch.name} saved.`);
    setSaving(false);
    if (ok) setSaved(true);
  }

  const field = "mb-1 block text-[13px] font-semibold";
  return (
    <form onSubmit={save} className="rounded-2xl border border-line bg-paper/40 p-4" aria-label={`Edit ${p.name}`} data-testid={`admin-plan-${id}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="card-tab">{id} · {p.billing}</span>
        <span className={`chip ${available ? "chip-teal" : "chip-saffron"}`}>{available ? "Available" : "Coming soon"}</span>
      </div>
      <div className="mt-3 space-y-3">
        <div>
          <label htmlFor={`${fid}-n`} className={field}>Display name</label>
          <input id={`${fid}-n`} className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        </div>
        <div>
          <label htmlFor={`${fid}-t`} className={field}>Tagline</label>
          <input id={`${fid}-t`} className="input" value={tagline} onChange={(e) => setTagline(e.target.value)} maxLength={140} />
        </div>
        <div>
          <label htmlFor={`${fid}-p`} className={field}>Price (USD{p.billing === "monthly" ? " per month" : ", one-time"})</label>
          <input id={`${fid}-p`} className="input font-mono" inputMode="decimal" value={noPrice ? "" : price} onChange={(e) => setPrice(e.target.value)} disabled={noPrice} placeholder={noPrice ? "Not set" : "e.g. 20"} data-testid={`admin-price-${id}`} />
          {id === "lifetime" && (
            <label className="mt-2 flex min-h-[36px] items-center gap-2 text-[14px]">
              <input type="checkbox" className="size-4 accent-[var(--teal)]" checked={noPrice} onChange={(e) => setNoPrice(e.target.checked)} /> Price not set yet
            </label>
          )}
        </div>
        <label className="flex min-h-[40px] items-center gap-2 text-[14px] font-semibold">
          <input type="checkbox" className="size-4 accent-[var(--teal)]" checked={available} onChange={(e) => setAvailable(e.target.checked)} data-testid={`admin-available-${id}`} /> Available to buy
        </label>
        <fieldset className="grid grid-cols-3 gap-2">
          <legend className="mb-1 text-[13px] font-semibold">Allowances</legend>
          <div>
            <label htmlFor={`${fid}-g`} className="mb-1 block text-[13px] text-muted">Generations / mo</label>
            <input id={`${fid}-g`} className="input !px-2 font-mono" inputMode="numeric" value={gen} onChange={(e) => setGen(e.target.value)} />
          </div>
          <div>
            <label htmlFor={`${fid}-u`} className="mb-1 block text-[13px] text-muted">Tutor msgs / day</label>
            <input id={`${fid}-u`} className="input !px-2 font-mono" inputMode="numeric" value={tutor} onChange={(e) => setTutor(e.target.value)} />
          </div>
          <div>
            <label htmlFor={`${fid}-s`} className="mb-1 block text-[13px] text-muted">Storage (MB)</label>
            <input id={`${fid}-s`} className="input !px-2 font-mono" inputMode="numeric" value={storage} onChange={(e) => setStorage(e.target.value)} />
          </div>
        </fieldset>
        <p className="text-[13.5px] text-muted">Currently {formatStorage(p.allowances.storageMb)} storage.</p>
      </div>
      {err && <p role="alert" className="mt-3 text-[13.5px] font-semibold text-bad">{err}</p>}
      <div className="mt-4 flex items-center gap-2">
        <button type="submit" className="btn btn-primary btn-sm" disabled={saving} data-testid={`admin-save-${id}`}>
          {saving ? <Spin /> : <Save size={14} aria-hidden />} Save {id}
        </button>
        {saved && <span className="flex items-center gap-1 text-[13px] font-semibold text-ok" role="status"><Check size={14} aria-hidden /> Saved</span>}
      </div>
    </form>
  );
}

export function PlansPanel({ data, act }: { data: AdminData; act: Act }) {
  return (
    <Panel kicker="Plans" title="Prices, availability and allowances" note="Changes apply immediately to the pricing page, checkout and allowance checks. Billing stays in demonstration mode whatever you set here.">
      <div className="grid gap-4 lg:grid-cols-3">
        {(["basic", "advanced", "lifetime"] as const).map((id) => (
          <PlanEditor key={`${id}-${JSON.stringify(data.plans[id])}`} id={id} data={data} act={act} />
        ))}
      </div>
    </Panel>
  );
}

/* ----------------------------------------------------------------- flags */

export function FlagsPanel({ data, act }: { data: AdminData; act: Act }) {
  const { busy, run } = useBusy();
  return (
    <Panel kicker="Feature flags" title="Turn features on or off for everyone" note="A disabled feature is removed from every plan straight away, and the pricing page marks it as paused. Students keep their saved progress.">
      <ul className="divide-y divide-line rounded-xl border border-line">
        {data.features.map((f: Feature) => {
          const on = data.featureFlags[f] !== false;
          const inPlans = (["basic", "advanced", "lifetime"] as const).filter((p) => data.plans[p].features.includes(f));
          return (
            <li key={f} className="flex items-center gap-3 px-3.5 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{FEATURE_LABELS[f]}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted">
                  <code className="font-mono">{f}</code>
                  {inPlans.map((p) => <span key={p} className="chip !px-1.5 !text-[12px]">{data.plans[p].name}</span>)}
                </p>
              </div>
              <span className={`hidden text-[12.5px] font-bold sm:inline ${on ? "text-ok" : "text-bad"}`}>{on ? "On" : "Off"}</span>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={`${FEATURE_LABELS[f]}: ${on ? "on" : "off"}`}
                disabled={busy !== null}
                onClick={() => run(f, () => act({ type: "flag", feature: f, enabled: !on }, `${FEATURE_LABELS[f]} ${on ? "disabled" : "enabled"}.`))}
                className="relative inline-flex h-11 w-[60px] shrink-0 items-center rounded-full disabled:opacity-50"
                data-testid={`admin-flag-${f}`}
              >
                <span className={`absolute inset-x-0 top-1/2 h-7 -translate-y-1/2 rounded-full border-[1.5px] transition-colors ${on ? "border-teal bg-teal" : "border-line bg-sunken"}`} />
                <span className={`relative ml-1 grid size-5 place-items-center rounded-full bg-surface shadow transition-transform ${on ? "translate-x-[30px]" : ""}`}>{busy === f && <Spin />}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/* ----------------------------------------------------------------- users */

export function UsersPanel({ data, act }: { data: AdminData; act: Act }) {
  const { busy, run } = useBusy();
  const [q, setQ] = useState("");
  const rows = data.users.filter((u) => !q || `${u.email} ${u.name}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Panel
      kicker="Users & subscriptions"
      title={`${data.users.length} accounts`}
      note={<>Changing a plan or simulating an event affects the local prototype only — no payment provider is contacted. Seeded accounts are marked <DemoTag />.</>}
      actions={
        <div className="w-full sm:w-64">
          <label htmlFor="admin-user-q" className="sr-only">Search users</label>
          <input id="admin-user-q" className="input" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      }
    >
      {rows.length === 0 ? (
        <Empty>No accounts match “{q}”.</Empty>
      ) : (
        <Table label="Users and subscriptions" head={["Account", "Plan", "Status", "Period end", "Simulate (demo)"]} min={860}>
          {rows.map((u) => {
            const s = u.sub;
            return (
              <tr key={u.id} data-testid={`admin-user-${u.id}`}>
                <td>
                  <p className="flex flex-wrap items-center gap-1.5 font-semibold">{u.name} {u.demo && <DemoTag />} {u.role === "admin" && <span className="chip chip-coral !px-1.5 !text-[12px]">ADMIN</span>}</p>
                  <p className="text-[13px] text-muted">{u.email}</p>
                </td>
                <td>
                  <label className="sr-only" htmlFor={`plan-${u.id}`}>Plan for {u.email}</label>
                  <select
                    id={`plan-${u.id}`}
                    className="input !min-h-[40px] !w-auto !py-1 text-[14px]"
                    value={s?.plan ?? "none"}
                    disabled={busy !== null}
                    onChange={(e) => {
                      const plan = e.target.value;
                      void run(`${u.id}-plan`, () => act({ type: "user-plan", userId: u.id, plan }, `${u.email} moved to ${plan === "none" ? "no plan" : data.plans[plan as PlanId].name}.`));
                    }}
                    data-testid={`admin-user-plan-${u.id}`}
                  >
                    {(["none", "basic", "advanced", "lifetime"] as const).map((p) => <option key={p} value={p}>{p === "none" ? "No plan" : data.plans[p].name}</option>)}
                  </select>
                </td>
                <td>
                  <span className={`chip ${SUB_TONE[s?.status ?? "none"] ?? ""}`}>{(s?.status ?? "none").replace("_", " ")}</span>
                  {s?.cancelAtPeriodEnd && <p className="mt-1 text-[13.5px] text-muted">cancels at period end</p>}
                </td>
                <td className="whitespace-nowrap font-mono text-[13px]">{formatDate(s?.currentPeriodEnd) ?? "—"}</td>
                <td>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ["renew", "Renew"],
                        ["fail", "Payment failure"],
                        ["expire", "Expire"],
                      ] as const
                    ).map(([ev, label]) => (
                      <button
                        key={ev}
                        type="button"
                        className={`btn btn-ghost btn-sm ${ev !== "renew" ? "text-bad" : ""}`}
                        disabled={busy !== null}
                        onClick={() => run(`${u.id}-${ev}`, () => act({ type: "sub-event", userId: u.id, event: ev }, `Simulated “${label.toLowerCase()}” for ${u.email}.`))}
                        data-testid={`admin-sub-${ev}-${u.id}`}
                      >
                        {busy === `${u.id}-${ev}` && <Spin />} {label}
                      </button>
                    ))}
                    {busy === `${u.id}-plan` && <span className="flex items-center text-muted"><Spin /></span>}
                  </div>
                </td>
              </tr>
            );
          })}
        </Table>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------- AI usage */

export function AiPanel({ data }: { data: AdminData }) {
  const u = data.usage;
  const pct = u.capUsd > 0 ? Math.min(100, (u.monthSpendUsd / u.capUsd) * 100) : 0;
  const email = (id: string) => data.users.find((x) => x.id === id)?.email ?? id;
  return (
    <div className="space-y-5">
      <Panel kicker="AI usage & cost" title="This month" note="Spend is estimated from token counts recorded for each live generation and tutor message. Generation stops when the monthly cap is reached.">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`chip ${u.aiConfigured ? "chip-teal" : "chip-saffron"}`}>{u.aiConfigured ? "Live AI configured" : "Live AI not configured — prepared content only"}</span>
        </div>
        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-bold">{usd4(u.monthSpendUsd)}</span>
            <span className="font-mono text-[13px] text-muted">cap {formatUsd(u.capUsd)}</span>
          </div>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-sunken" role="meter" aria-valuemin={0} aria-valuemax={u.capUsd} aria-valuenow={u.monthSpendUsd} aria-label="Monthly AI spend against cap">
            <div className={`h-full rounded-full ${pct >= 90 ? "bg-bad" : pct >= 70 ? "bg-saffron" : "bg-teal"}`} style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1 text-[12.5px] text-muted">{pct.toFixed(1)}% of the monthly budget used</p>
        </div>
      </Panel>

      <Panel kicker="Failures" title={`Failed generations (${u.failed.length})`}>
        {u.failed.length === 0 ? (
          <Empty>No failed AI calls recorded.</Empty>
        ) : (
          <ul className="space-y-2">
            {u.failed.map((f) => (
              <li key={f.id} className="rounded-xl border border-bad/30 bg-coral-soft/40 px-3.5 py-2.5 text-[14px]">
                <p className="flex flex-wrap items-center gap-2 font-semibold"><CircleAlert size={15} className="text-bad" aria-hidden /> {f.kind} · {f.lectureId ?? "no lecture"} <span className="font-mono text-[13.5px] font-normal text-muted">{when(f.createdAt)}</span></p>
                <p className="mt-0.5 text-muted">{f.error ?? "No error message recorded."}</p>
                <p className="text-[13.5px] text-muted">{email(f.userId)}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel kicker="Events" title="Recent usage (last 100)">
        {u.events.length === 0 ? (
          <Empty>No AI usage recorded yet. Usage appears here when live generation or the live tutor runs.</Empty>
        ) : (
          <Table label="Recent AI usage events" head={["When", "Kind", "Account", "Lecture", "Model", "Tokens in / out", "Cost", "Result"]} min={900}>
            {u.events.map((e) => (
              <tr key={e.id}>
                <td className="whitespace-nowrap font-mono text-[12.5px]">{when(e.createdAt)}</td>
                <td>{e.kind}</td>
                <td className="text-[13px]">{email(e.userId)}</td>
                <td className="font-mono text-[12.5px]">{e.lectureId ?? "—"}</td>
                <td className="font-mono text-[12.5px]">{e.model}</td>
                <td className="whitespace-nowrap font-mono text-[12.5px]">{e.inputTokens.toLocaleString()} / {e.outputTokens.toLocaleString()}</td>
                <td className="font-mono text-[12.5px]">{usd4(e.costUsd)}</td>
                <td>{e.ok ? <span className="chip chip-teal">ok</span> : <span className="chip chip-coral">failed</span>}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}

/* --------------------------------------------------------------- content */

export function ContentPanel({ data, act }: { data: AdminData; act: Act }) {
  const { busy, run } = useBusy();
  const [show, setShow] = useState<"open" | "all">("open");
  const reports = data.reports.filter((r) => show === "all" || r.status === "open");
  const email = (id: string) => data.users.find((x) => x.id === id)?.email ?? id;
  return (
    <div className="space-y-5">
      <Panel kicker="Content" title="Lectures" note="Demo lectures plus any uploaded by this admin account. Students' own uploads are private and are not listed here.">
        {data.lectures.length === 0 ? (
          <Empty>No lectures found.</Empty>
        ) : (
          <Table label="Lectures" head={["Lecture", "Subject", "Generation", "Review", "Completion check"]} min={680}>
            {data.lectures.map((l) => (
              <tr key={l.id}>
                <td>
                  <p className="font-semibold">{l.title}</p>
                  <p className="font-mono text-[13.5px] text-muted">{l.id}</p>
                </td>
                <td>{l.subject}</td>
                <td><span className={`chip ${l.mode === "live" ? "chip-plum" : ""}`}>{l.mode === "demo" ? "prepared (demo)" : l.mode}</span></td>
                <td><span className={`chip ${l.review === "reviewed" ? "chip-teal" : l.review === "needs-review" ? "chip-coral" : "chip-saffron"}`}>{l.review.replace("-", " ")}</span></td>
                <td>{l.complete ? <span className="flex items-center gap-1 font-semibold text-ok"><Check size={15} aria-hidden /> All criteria met</span> : <span className="text-muted">Incomplete</span>}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel
        kicker="Correction reports"
        title={`${data.reports.filter((r) => r.status === "open").length} open from students`}
        actions={
          <div className="flex rounded-xl border border-line p-0.5" role="group" aria-label="Filter reports">
            {(["open", "all"] as const).map((k) => (
              <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)} className={`min-h-[40px] rounded-lg px-3 text-[13.5px] font-semibold ${show === k ? "bg-ink text-paper" : "text-muted"}`}>
                {k === "open" ? "Open" : "All"}
              </button>
            ))}
          </div>
        }
      >
        {reports.length === 0 ? (
          <Empty>{show === "open" ? "No open reports. Nice." : "No reports yet."}</Empty>
        ) : (
          <ul className="space-y-2.5">
            {reports.map((r) => (
              <li key={r.id} className="rounded-xl border border-line p-3.5" data-testid={`admin-report-${r.id}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="chip">{r.kind}</span>
                  <span className={`chip ${r.status === "open" ? "chip-coral" : "chip-teal"}`}>{r.status}</span>
                  <span className="font-mono text-[13.5px] text-muted">{r.lectureId} · {r.itemId}</span>
                  <span className="ml-auto font-mono text-[13.5px] text-muted">{when(r.createdAt)}</span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-[14.5px]">{r.message}</p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12.5px] text-muted">{email(r.userId)}</span>
                  <button
                    type="button"
                    className={`btn btn-sm ${r.status === "open" ? "btn-teal" : "btn-ghost"}`}
                    disabled={busy !== null}
                    onClick={() => run(r.id, () => act({ type: "report", id: r.id, status: r.status === "open" ? "resolved" : "open" }, r.status === "open" ? "Report resolved." : "Report reopened."))}
                    data-testid={`admin-report-toggle-${r.id}`}
                  >
                    {busy === r.id ? <Spin /> : r.status === "open" ? <Check size={14} aria-hidden /> : <RotateCcw size={14} aria-hidden />}
                    {r.status === "open" ? "Mark resolved" : "Reopen"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {data.edits.length > 0 && (
        <Panel kicker="Audit" title="Recent content edits">
          <Table label="Recent content edits" head={["When", "Lecture / item", "Field", "By"]} min={560}>
            {data.edits.map((e) => (
              <tr key={e.id}>
                <td className="whitespace-nowrap font-mono text-[12.5px]">{when(e.createdAt)}</td>
                <td className="font-mono text-[12.5px]">{e.lectureId} · {e.itemId}</td>
                <td>{e.field}</td>
                <td className="text-[13px]">{email(e.by)}</td>
              </tr>
            ))}
          </Table>
        </Panel>
      )}
    </div>
  );
}

/* ------------------------------------------------------ waitlist + verify */

export function WaitlistPanel({ data, act }: { data: AdminData; act: Act }) {
  const { busy, run } = useBusy();
  const email = (id: string) => data.users.find((x) => x.id === id)?.email ?? id;
  return (
    <div className="space-y-5">
      <Panel kicker="Waitlist" title={`Student Lifetime waitlist (${data.waitlist.length})`} note="People who asked to hear when Student Lifetime opens. No payment was taken.">
        {data.waitlist.length === 0 ? (
          <Empty>No one has joined the waitlist yet.</Empty>
        ) : (
          <Table label="Waitlist" head={["Email", "Joined", "Student note"]} min={520}>
            {data.waitlist.map((w) => (
              <tr key={w.email}>
                <td className="font-semibold">{w.email}</td>
                <td className="whitespace-nowrap font-mono text-[12.5px]">{when(w.createdAt)}</td>
                <td className="text-[13.5px] text-muted">{w.studentProof || "—"}</td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>

      <Panel kicker="Student verification" title={`Verification requests (${data.verifications.filter((v) => v.status === "pending").length} pending)`}>
        {data.verifications.length === 0 ? (
          <Empty>No verification requests yet.</Empty>
        ) : (
          <Table label="Student verification requests" head={["Account", "Note", "Status", "Decision"]} min={620}>
            {data.verifications.map((v) => (
              <tr key={v.userId}>
                <td>
                  <p className="font-semibold">{email(v.userId)}</p>
                  <p className="font-mono text-[13.5px] text-muted">{when(v.createdAt)}</p>
                </td>
                <td className="text-[13.5px]">{v.note || "—"}</td>
                <td><span className={`chip ${v.status === "approved" ? "chip-teal" : v.status === "rejected" ? "chip-coral" : "chip-saffron"}`}>{v.status}</span></td>
                <td>
                  <div className="flex flex-wrap gap-1.5">
                    {(["approved", "rejected"] as const).map((s) => (
                      <button key={s} type="button" className={`btn btn-sm ${s === "approved" ? "btn-teal" : "btn-ghost text-bad"}`} disabled={busy !== null || v.status === s} onClick={() => run(`${v.userId}-${s}`, () => act({ type: "verification", userId: v.userId, status: s }, `Verification ${s}.`))}>
                        {busy === `${v.userId}-${s}` && <Spin />} {s === "approved" ? "Approve" : "Reject"}
                      </button>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Panel>
    </div>
  );
}

/* ------------------------------------------------------------- discounts */

export function DiscountsPanel({ data, act }: { data: AdminData; act: Act }) {
  const { busy, run } = useBusy();
  const fid = useId();
  const [code, setCode] = useState("");
  const [pct, setPct] = useState("10");
  const [active, setActive] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const c = code.trim().toUpperCase();
    const n = Number(pct);
    if (!/^[A-Z0-9]{3,20}$/.test(c)) return setErr("Codes are 3–20 letters or numbers, no spaces.");
    if (!Number.isInteger(n) || n < 1 || n > 100) return setErr("Percent off must be a whole number from 1 to 100.");
    await run("create", async () => {
      const ok = await act({ type: "discount", code: c, percentOff: n, active }, `Code ${c} saved.`);
      if (ok) setCode("");
    });
  }

  return (
    <Panel kicker="Discount codes" title="Codes for demo checkout" note="Codes only change the amount on demonstration invoices. Saving an existing code replaces it.">
      <form onSubmit={create} className="grid gap-3 rounded-2xl border border-dashed border-line p-4 sm:grid-cols-[1fr_140px_auto_auto] sm:items-end" aria-label="Create a discount code">
        <div>
          <label htmlFor={`${fid}-c`} className="mb-1 block text-[13px] font-semibold">Code</label>
          <input id={`${fid}-c`} className="input font-mono uppercase" value={code} onChange={(e) => setCode(e.target.value.replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 20))} placeholder="e.g. BMC2026" data-testid="admin-discount-code" />
        </div>
        <div>
          <label htmlFor={`${fid}-p`} className="mb-1 block text-[13px] font-semibold">Percent off</label>
          <input id={`${fid}-p`} className="input font-mono" inputMode="numeric" value={pct} onChange={(e) => setPct(e.target.value)} data-testid="admin-discount-pct" />
        </div>
        <label className="flex min-h-[44px] items-center gap-2 text-[14px] font-semibold">
          <input type="checkbox" className="size-4 accent-[var(--teal)]" checked={active} onChange={(e) => setActive(e.target.checked)} /> Active
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy !== null} data-testid="admin-discount-create">
          {busy === "create" ? <Spin /> : <Plus size={15} aria-hidden />} Save code
        </button>
        {err && <p role="alert" className="text-[13.5px] font-semibold text-bad sm:col-span-4">{err}</p>}
      </form>

      <div className="mt-4">
        {data.discounts.length === 0 ? (
          <Empty>No discount codes.</Empty>
        ) : (
          <Table label="Discount codes" head={["Code", "Off", "Status", "Note", ""]} min={600}>
            {data.discounts.map((d) => (
              <tr key={d.code}>
                <td className="font-mono font-bold">{d.code}</td>
                <td className="font-mono">{d.percentOff}%</td>
                <td><span className={`chip ${d.active ? "chip-teal" : ""}`}>{d.active ? "active" : "inactive"}</span></td>
                <td className="text-[13px] text-muted">{d.note}</td>
                <td className="text-right">
                  <button type="button" className="btn btn-ghost btn-sm" disabled={busy !== null} onClick={() => run(d.code, () => act({ type: "discount", code: d.code, percentOff: d.percentOff, active: !d.active }, `Code ${d.code} ${d.active ? "deactivated" : "activated"}.`))}>
                    {busy === d.code && <Spin />} {d.active ? "Deactivate" : "Activate"}
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </div>
    </Panel>
  );
}

/* --------------------------------------------------------- announcements */

export function AnnouncementsPanel({ data, act }: { data: AdminData; act: Act }) {
  const { busy, run } = useBusy();
  const fid = useId();
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const list = data.announcements.slice().reverse();
  const shown = data.announcements.filter((a) => a.active).slice(-1)[0];

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const t = text.trim();
    if (t.length < 3 || t.length > 300) return setErr("Announcements are 3–300 characters.");
    await run("create", async () => {
      const ok = await act({ type: "announcement", text: t }, "Announcement published to signed-in pages.");
      if (ok) setText("");
    });
  }

  return (
    <Panel kicker="Announcements" title="Banner for signed-in students" note="The most recent active announcement shows at the top of every signed-in page.">
      <form onSubmit={create} className="rounded-2xl border border-dashed border-line p-4" aria-label="Create an announcement">
        <label htmlFor={`${fid}-t`} className="mb-1 block text-[13px] font-semibold">New announcement</label>
        <textarea id={`${fid}-t`} rows={2} className="input resize-y" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. New Pathology lecture added to the demo library." data-testid="admin-announcement-text" />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[13.5px] text-muted">{text.length}/300</span>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy !== null} data-testid="admin-announcement-create">
            {busy === "create" ? <Spin /> : <Megaphone size={14} aria-hidden />} Publish
          </button>
        </div>
        {err && <p role="alert" className="mt-2 text-[13.5px] font-semibold text-bad">{err}</p>}
      </form>

      <div className="mt-4">
        {list.length === 0 ? (
          <Empty>No announcements yet.</Empty>
        ) : (
          <ul className="space-y-2">
            {list.map((a) => (
              <li key={a.id} className="flex flex-col gap-2 rounded-xl border border-line p-3.5 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px]">{a.text}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-[13.5px] text-muted">
                    <span className="font-mono">{when(a.createdAt)}</span>
                    {shown?.id === a.id && <span className="chip chip-teal">showing now</span>}
                    {a.active && shown?.id !== a.id && <span className="chip">active, hidden by a newer one</span>}
                  </p>
                </div>
                <button type="button" className="btn btn-ghost btn-sm shrink-0" disabled={busy !== null} onClick={() => run(a.id, () => act({ type: "announcement-toggle", id: a.id, active: !a.active }, a.active ? "Announcement hidden." : "Announcement shown."))}>
                  {busy === a.id && <Spin />} {a.active ? "Turn off" : "Turn on"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}
