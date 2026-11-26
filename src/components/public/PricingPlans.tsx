"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { ArrowRight, Check, CircleSlash, Loader2, Minus, Sparkles } from "lucide-react";
import type { PlanConfig, PlanId } from "@/config/plans";
import { billingLabel, formatStorage, formatUsd, priceSuffix, purchasable } from "./format";
import { WaitlistForm } from "./WaitlistForm";

export type PricingViewer = {
  email: string;
  planId: PlanId; // effective (entitled) plan
  subPlan: PlanId; // plan on the subscription record, even if not currently active
  status: string;
  periodEnd: string | null;
  cancelAtPeriodEnd: boolean;
} | null;

type Sellable = "basic" | "advanced" | "lifetime";
const RANK: Record<PlanId, number> = { none: 0, basic: 1, advanced: 2, lifetime: 3 };

const HIGHLIGHTS: Record<Sellable, { yes: string[]; no?: string[] }> = {
  basic: {
    yes: [
      "Slide-by-slide explanations, each sentence paraphrased 4–5 ways",
      "10 summary formats",
      "Illustrated atlas + looping animations (GIF export)",
      "All 25 interactive activity types",
      "Keyword match from emphasised terms",
      "Lecture-aware AI tutor · coverage report · weakness analysis",
    ],
    no: ["Flashcards module", "QBank, mock exams and SMLE hub"],
  },
  advanced: {
    yes: [
      "Everything in Basic",
      "30–40 FSRS flashcards per lecture + Anki CSV export",
      "35 short + 8 clinical MCQs per lecture, 2 hints each",
      "An explanation for every option",
      "Custom timed mock exams + QBank analytics",
      "SMLE preparation hub",
    ],
  },
  lifetime: {
    yes: ["Every Advanced feature", "One payment, no renewals", "Fair-use monthly AI allowances (below)", "Student verification required"],
  },
};

type Notice = { plan: Sellable; kind: "ok" | "error"; text: string; detail?: string; signIn?: boolean };

export function PricingPlans({
  plans,
  viewer,
  highlight,
}: {
  plans: Record<Sellable, PlanConfig>;
  viewer: PricingViewer;
  highlight?: Sellable;
}) {
  const router = useRouter();
  const codeId = useId();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<Sellable | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    if (!highlight) return;
    const el = document.querySelector(`[data-testid="plan-card-${highlight}"]`);
    if (el && window.matchMedia("(max-width: 767px)").matches) el.scrollIntoView({ block: "center" });
  }, [highlight]);

  async function checkout(plan: Sellable) {
    setBusy(plan);
    setNotice(null);
    const typed = code.trim().toUpperCase();
    try {
      const r = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ plan, discountCode: typed || undefined }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setNotice({ plan, kind: "error", text: d.error ?? `Checkout failed (error ${r.status}).`, signIn: r.status === 401 });
        return;
      }
      // Read back the demonstration invoice so the student sees exactly what was "charged" (always $0 real money).
      let detail: string | undefined;
      try {
        const inv = await fetch("/api/billing/invoices", { cache: "no-store" }).then((x) => x.json());
        const row = (inv.invoices as { id: string; amountUsd: number; note: string }[] | undefined)?.find((i) => i.id === d.invoiceId);
        if (row) {
          const applied = typed && row.note.includes(`code ${typed}`);
          detail = `Demonstration invoice ${row.id}: ${formatUsd(row.amountUsd)} shown, $0 actually charged.`;
          if (typed) detail += applied ? ` Code ${typed} applied.` : ` Code “${typed}” wasn't recognised, so no discount was applied.`;
        }
      } catch {
        /* invoice lookup is informational only */
      }
      setNotice({ plan, kind: "ok", text: d.message ?? "Plan activated (demonstration).", detail });
      router.refresh();
    } catch {
      setNotice({ plan, kind: "error", text: "Couldn't reach the server. Check your connection and try again." });
    } finally {
      setBusy(null);
    }
  }

  const ids: Sellable[] = ["basic", "advanced", "lifetime"];

  return (
    <div>
      {viewer && (
        <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <p className="text-[15px] text-muted">
            Signed in as <strong className="text-ink">{viewer.email}</strong>. Choosing a plan below activates it instantly in demonstration mode.
          </p>
          <div className="w-full sm:w-64">
            <label htmlFor={codeId} className="mb-1 block text-sm font-semibold">
              Discount code <span className="font-normal text-muted">(optional)</span>
            </label>
            <input
              id={codeId}
              className="input font-mono uppercase placeholder:normal-case"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^a-z0-9]/gi, "").slice(0, 20))}
              placeholder="e.g. DEMO10"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              data-testid="discount-code"
            />
          </div>
        </div>
      )}

      <ul className="grid gap-5 md:grid-cols-3 md:items-stretch">
        {ids.map((id, i) => {
          const p = plans[id];
          const h = HIGHLIGHTS[id];
          const isCurrent = !!viewer && viewer.planId === id;
          const included = !!viewer && !isCurrent && viewer.planId === "lifetime" && id !== "lifetime";
          const canBuy = purchasable(p);
          const ring = p.recommended ? "ring-2 ring-teal" : highlight === id ? "ring-2 ring-saffron" : "";
          const myNotice = notice?.plan === id ? notice : null;
          const label =
            !viewer ? (canBuy ? `Get ${p.name}` : "") : RANK[id] > RANK[viewer.planId] ? (viewer.planId === "none" ? `Choose ${p.name}` : `Upgrade to ${p.name}`) : `Switch to ${p.name}`;

          return (
            <li
              key={id}
              data-testid={`plan-card-${id}`}
              className={`card relative flex flex-col p-5 sm:p-6 ${ring} ${highlight === id ? "anim-pop" : ""}`}
              aria-labelledby={`plan-${id}-name`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="card-tab">
                  <span className="font-bold text-ink">{String.fromCharCode(65 + i)}</span> · {p.billing === "monthly" ? "Monthly plan" : "One-time"}
                </span>
                {p.recommended && <span className="chip chip-teal" data-testid="recommended-badge"><Sparkles size={12} aria-hidden /> Recommended</span>}
              </div>

              <h2 id={`plan-${id}-name`} className="mt-3 flex flex-wrap items-center gap-2 text-2xl font-extrabold">
                {p.name}
                {isCurrent && <span className="chip chip-saffron !text-[12px]">Your plan</span>}
              </h2>
              <p className="mt-1 text-[15px] text-muted">{p.tagline}</p>

              <div className="mt-5 border-y border-dashed border-line py-4">
                {p.priceUsd != null ? (
                  <p className="flex items-baseline gap-1.5">
                    <span className="font-mono text-[2.6rem] font-bold leading-none tracking-tight" data-testid={`price-${id}`}>{formatUsd(p.priceUsd)}</span>
                    <span className="text-[15px] font-semibold text-muted">{priceSuffix(p)}</span>
                  </p>
                ) : (
                  <p className="font-mono text-[1.3rem] font-bold leading-tight" data-testid={`price-${id}`}>
                    Price not set yet<span className="text-muted"> · </span><span className="text-saffron">Coming soon</span>
                  </p>
                )}
                <p className="mt-1.5 text-[13.5px] text-muted">
                  {billingLabel(p)}
                  {p.billing === "monthly" && " · cancel anytime, effective at period end"}
                  {p.billing === "one-time" && " · no renewals"}
                </p>
                {!canBuy && p.priceUsd != null && <p className="mt-2 inline-flex rounded-full bg-saffron-soft px-2.5 py-0.5 text-[13px] font-bold text-saffron">Coming soon · waitlist open</p>}
              </div>

              <dl className="mt-4 grid grid-cols-3 gap-2" aria-label={`${p.name} allowances`}>
                {[
                  [String(p.allowances.lectureGenerationsPerMonth), "lecture generations / month"],
                  [String(p.allowances.tutorMessagesPerDay), "live tutor messages / day"],
                  [formatStorage(p.allowances.storageMb), "storage"],
                ].map(([n, l]) => (
                  <div key={l} className="flex flex-col rounded-xl bg-sunken px-2.5 py-2">
                    <dt className="order-2 mt-0.5 text-[11.5px] leading-snug text-muted">{l}</dt>
                    <dd className="order-1 font-mono text-[17px] font-bold leading-tight">{n}</dd>
                  </div>
                ))}
              </dl>

              <ul className="mt-5 flex-1 space-y-2 text-[14.5px]">
                {h.yes.map((t) => (
                  <li key={t} className="flex items-start gap-2"><Check size={16} className="mt-0.5 shrink-0 text-ok" aria-hidden /> <span>{t}</span></li>
                ))}
                {h.no?.map((t) => (
                  <li key={t} className="flex items-start gap-2 text-muted">
                    <Minus size={16} className="mt-0.5 shrink-0" aria-hidden /> <span><span className="sr-only">Not included: </span>{t}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-6">
                {isCurrent ? (
                  <div className="space-y-2">
                    <button className="btn btn-ghost w-full" disabled>
                      <Check size={16} aria-hidden /> Your current plan
                    </button>
                    <Link href="/settings#plan" className="flex min-h-[40px] items-center justify-center text-sm font-semibold text-teal hover:underline">Manage in Settings</Link>
                  </div>
                ) : included ? (
                  <button className="btn btn-ghost w-full" disabled>Included in your Student Lifetime plan</button>
                ) : !canBuy ? (
                  <WaitlistForm defaultEmail={viewer?.email ?? ""} />
                ) : !viewer ? (
                  <Link href={`/signup?plan=${id}`} className={`btn w-full ${p.recommended ? "btn-teal" : "btn-primary"}`} data-testid={`cta-${id}`}>
                    {label} <ArrowRight size={16} aria-hidden />
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={`btn w-full ${p.recommended ? "btn-teal" : "btn-primary"}`}
                    onClick={() => checkout(id)}
                    disabled={busy !== null}
                    aria-describedby="demo-billing-note"
                    data-testid={`cta-${id}`}
                  >
                    {busy === id ? <><Loader2 size={16} className="animate-spin" aria-hidden /> Activating…</> : <>{label} <span className="font-normal opacity-80">(demo)</span></>}
                  </button>
                )}
                {!viewer && canBuy && <p className="mt-2 text-center text-xs text-muted">Create an account first. Nothing is charged.</p>}
                {myNotice && (
                  <div
                    role={myNotice.kind === "error" ? "alert" : "status"}
                    className={`mt-3 rounded-xl px-3 py-2.5 text-[14px] ${myNotice.kind === "ok" ? "bg-teal-soft" : "bg-coral-soft text-bad"}`}
                    data-testid={myNotice.kind === "ok" ? "checkout-success" : "checkout-error"}
                  >
                    <p className="flex items-start gap-2 font-semibold">
                      {myNotice.kind === "ok" ? <Check size={16} className="mt-0.5 shrink-0 text-teal" aria-hidden /> : <CircleSlash size={16} className="mt-0.5 shrink-0" aria-hidden />}
                      {myNotice.text}
                    </p>
                    {myNotice.detail && <p className="mt-1 text-[13px] text-muted">{myNotice.detail}</p>}
                    {myNotice.signIn && <Link href="/login?next=/pricing" className="mt-1 inline-flex min-h-[36px] items-center font-semibold underline">Sign in again</Link>}
                    {myNotice.kind === "ok" && <Link href="/dashboard" className="mt-1 inline-flex min-h-[36px] items-center font-semibold text-teal underline">Go to your dashboard</Link>}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
