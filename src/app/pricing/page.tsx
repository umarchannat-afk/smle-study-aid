import type { Metadata } from "next";
import Link from "next/link";
import { Check, ChevronDown, Info, Minus } from "lucide-react";
import { getViewer } from "@/lib/auth/session";
import { effectivePlans, readDB } from "@/lib/db/store";
import { FEATURES, FEATURE_LABELS } from "@/config/plans";
import { PublicHeader } from "@/components/public/PublicHeader";
import { PublicFooter } from "@/components/public/PublicFooter";
import { PricingPlans, type PricingViewer } from "@/components/public/PricingPlans";
import { formatDate, formatStorage, formatUsd, priceSuffix } from "@/components/public/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Basic $10/month, Advanced $20/month, and a Student Lifetime plan in the works. Allowances, a full feature comparison and honest answers about billing.",
};

const STATUS: Record<string, string> = {
  active: "Active",
  canceled: "Cancelled",
  past_due: "Payment failed (demo)",
  expired: "Expired",
  none: "No subscription",
};

type Sellable = "basic" | "advanced" | "lifetime";
const SELLABLE: Sellable[] = ["basic", "advanced", "lifetime"];

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ highlight?: string; plan?: string }> }) {
  const sp = await searchParams;
  const viewer = await getViewer();
  const db = readDB();
  const all = effectivePlans(db);
  const plans = { basic: all.basic, advanced: all.advanced, lifetime: all.lifetime };
  const hl = (SELLABLE as string[]).includes(sp.highlight ?? sp.plan ?? "") ? ((sp.highlight ?? sp.plan) as Sellable) : undefined;

  const pv: PricingViewer = viewer
    ? {
        email: viewer.user.email,
        planId: viewer.plan.id,
        subPlan: viewer.sub.plan,
        status: viewer.sub.status,
        periodEnd: viewer.sub.currentPeriodEnd ?? null,
        cancelAtPeriodEnd: !!viewer.sub.cancelAtPeriodEnd,
      }
    : null;

  const lifetimePrice = plans.lifetime.priceUsd;
  const end = formatDate(viewer?.sub.currentPeriodEnd);

  const FAQ: { q: string; a: React.ReactNode }[] = [
    {
      q: "Can I cancel at any time?",
      a: (
        <>
          Yes. Cancel from <Link href="/settings#plan">Settings → Plan &amp; billing</Link>. Cancellation takes effect at the <strong>end of your current billing period</strong>. You keep access until
          then, and you can resume before it ends.
        </>
      ),
    },
    {
      q: "If I downgrade from Advanced to Basic, do I lose my flashcards and QBank progress?",
      a: (
        <>
          No. Downgrading locks the Flashcards and QBank modules, but your review history, card schedules and answers stay saved. They come back as they were if you upgrade again.
        </>
      ),
    },
    {
      q: "Is Student Lifetime unlimited AI forever?",
      a: (
        <>
          No. Every AI generation and live tutor message has a real cost, so Lifetime includes <strong>fair-use monthly allowances</strong>: currently{" "}
          {plans.lifetime.allowances.lectureGenerationsPerMonth} lecture generations a month, {plans.lifetime.allowances.tutorMessagesPerDay} live tutor messages a day and{" "}
          {formatStorage(plans.lifetime.allowances.storageMb)} of storage. What you pay once is lifetime access to the Advanced <em>features</em>, within those allowances.
          {lifetimePrice == null && " Its price hasn't been set yet."}
        </>
      ),
    },
    {
      q: "What counts as a lecture generation?",
      a: (
        <>
          Turning one uploaded lecture into a full study set with live AI counts as one generation. Failed or cancelled generations don&apos;t count. When you reach your daily live
          tutor allowance, the tutor answers from the lecture&apos;s prepared material instead.
        </>
      ),
    },
    {
      q: "Are payments live? Will my card be charged?",
      a: (
        <>
          Not yet. Billing here is a <strong>demonstration</strong>: no money is charged and no card details are requested. Choosing a plan activates it instantly and records a
          demonstration invoice marked &ldquo;no money charged&rdquo;.
        </>
      ),
    },
    {
      q: "How do refunds work?",
      a: (
        <>
          Nothing is charged today, so there is nothing to refund. The proposed policy for when payments go live is on the <Link href="/refunds">Refunds page</Link>, clearly marked as a proposal.
        </>
      ),
    },
    {
      q: "Is this connected to my university or the SCFHS?",
      a: <>No. This is an independent study aid. It is not affiliated with Batterjee Medical College or the Saudi Commission for Health Specialties.</>,
    },
  ];

  return (
    <>
      <PublicHeader signedIn={!!viewer} />
      <main id="main" className="mx-auto max-w-[1200px] px-4 pb-4 pt-8 sm:px-6 sm:pt-12">
        <header className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="card-tab">Pricing · US dollars</p>
            <h1 className="mt-2 text-4xl font-extrabold sm:text-5xl">Pay for the depth you need.</h1>
            <p className="mt-3 text-[17px] leading-relaxed text-ink/85">
              Basic gives you every way to learn a lecture. Advanced adds the practice layer: spaced-repetition flashcards and a full QBank for each lecture.
            </p>
          </div>

          {viewer && (
            <div className="card w-full p-4 lg:w-auto lg:min-w-[300px]" data-testid="current-plan" aria-live="polite">
              <p className="card-tab">Your current plan</p>
              <p className="mt-1 flex flex-wrap items-center gap-2">
                <span className="text-xl font-bold" data-testid="current-plan-name">{viewer.plan.id === "none" ? "No active plan" : viewer.plan.name}</span>
                <span className={`chip ${viewer.sub.status === "active" ? "chip-teal" : viewer.sub.status === "none" ? "" : "chip-coral"}`}>
                  {viewer.sub.cancelAtPeriodEnd && viewer.sub.status === "canceled" ? "Cancels at period end" : (STATUS[viewer.sub.status] ?? viewer.sub.status)}
                </span>
              </p>
              <p className="mt-1 text-[13.5px] text-muted">
                {viewer.plan.id !== "none" && viewer.plan.billing === "one-time"
                  ? "One-time plan — nothing renews."
                  : end
                    ? `${viewer.sub.cancelAtPeriodEnd ? "Access until" : "Renews"} ${end} (demonstration)`
                    : viewer.plan.id === "none"
                      ? viewer.sub.plan !== "none"
                        ? `Previous plan: ${all[viewer.sub.plan].name}. Choose a plan below.`
                        : "Choose a plan below."
                      : "Demonstration subscription · no renewal date set"}
              </p>
            </div>
          )}
        </header>

        <div
          id="demo-billing-note"
          role="note"
          className="mt-8 overflow-hidden rounded-2xl border border-saffron/40 bg-saffron-soft"
          data-testid="demo-billing-notice"
        >
          <div className="h-1.5 bg-[repeating-linear-gradient(135deg,var(--saffron)_0_8px,transparent_8px_16px)] opacity-70" aria-hidden />
          <p className="flex items-start gap-3 px-4 py-3 text-[15px]">
            <Info size={19} className="mt-0.5 shrink-0 text-saffron" aria-hidden />
            <span>
              <strong>Demonstration billing — no money is charged and no card details are requested.</strong> Plans activate instantly so you can try every feature. Real payments
              aren&apos;t live yet.
            </span>
          </p>
        </div>

        <section aria-label="Plans" className="mt-8">
          <PricingPlans plans={plans} viewer={pv} highlight={hl} />
        </section>

        {/* ---------- comparison table ---------- */}
        <section aria-labelledby="compare-h" className="mt-16">
          <div className="max-w-2xl">
            <p className="card-tab">Side by side</p>
            <h2 id="compare-h" className="mt-2 text-3xl font-bold">Compare every feature</h2>
            <p className="mt-2 text-[15.5px] text-muted md:hidden">Swipe the table sideways to see every plan.</p>
          </div>
          <div className="card mt-6 overflow-hidden">
            <div className="relative overflow-x-auto scrollbar-thin" role="region" aria-labelledby="compare-h" tabIndex={0} data-testid="feature-table">
              <table className="w-full min-w-[620px] border-collapse text-left text-[14.5px]">
                <caption className="sr-only">Features and allowances included in Basic, Advanced and Student Lifetime</caption>
                <thead>
                  <tr className="border-b border-line bg-sunken">
                    <th scope="col" className="sticky left-0 z-10 w-[42%] bg-sunken px-4 py-3">
                      <span className="card-tab">Feature</span>
                    </th>
                    {SELLABLE.map((id) => (
                      <th key={id} scope="col" className="px-4 py-3 font-display text-[15px] font-bold">
                        {plans[id].name}
                        {plans[id].recommended && <span className="chip chip-teal ml-2 align-middle">Recommended</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-line">
                    <th scope="row" className="sticky left-0 z-10 bg-surface px-4 py-3 font-semibold">Price</th>
                    {SELLABLE.map((id) => (
                      <td key={id} className="px-4 py-3 font-mono font-bold">
                        {plans[id].priceUsd != null ? `${formatUsd(plans[id].priceUsd!)} ${priceSuffix(plans[id])}` : <span className="font-sans font-semibold text-saffron">Not set yet</span>}
                      </td>
                    ))}
                  </tr>
                  {(
                    [
                      ["Lecture generations per month", (id: Sellable) => String(plans[id].allowances.lectureGenerationsPerMonth)],
                      ["Live tutor messages per day", (id: Sellable) => String(plans[id].allowances.tutorMessagesPerDay)],
                      ["Storage for uploads", (id: Sellable) => formatStorage(plans[id].allowances.storageMb)],
                    ] as const
                  ).map(([label, fn]) => (
                    <tr key={label} className="border-b border-line">
                      <th scope="row" className="sticky left-0 z-10 bg-surface px-4 py-3 font-semibold">{label}</th>
                      {SELLABLE.map((id) => (
                        <td key={id} className="px-4 py-3 font-mono">{fn(id)}</td>
                      ))}
                    </tr>
                  ))}
                  {FEATURES.map((f) => {
                    const paused = db.featureFlags[f] === false;
                    return (
                      <tr key={f} className="border-b border-line last:border-b-0">
                        <th scope="row" className="sticky left-0 z-10 bg-surface px-4 py-3 font-normal">
                          {FEATURE_LABELS[f]}
                          {paused && <span className="chip chip-coral ml-2 align-middle">Temporarily paused</span>}
                        </th>
                        {SELLABLE.map((id) => {
                          const yes = plans[id].features.includes(f);
                          return (
                            <td key={id} className="px-4 py-3">
                              {yes ? (
                                <span className="inline-flex items-center gap-1.5 font-semibold text-ok"><Check size={17} aria-hidden /><span className="sr-only">Included</span></span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 text-muted"><Minus size={17} aria-hidden /><span className="sr-only">Not included</span></span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* ---------- FAQ ---------- */}
        <section aria-labelledby="faq-h" className="mt-16 grid gap-8 lg:grid-cols-[1fr_1.7fr]">
          <div>
            <p className="card-tab">Questions</p>
            <h2 id="faq-h" className="mt-2 text-3xl font-bold">Straight answers</h2>
            <p className="mt-2 text-[15.5px] text-muted">
              The details live in the draft <Link href="/terms" className="font-semibold text-teal hover:underline">Terms</Link>,{" "}
              <Link href="/privacy" className="font-semibold text-teal hover:underline">Privacy notice</Link> and{" "}
              <Link href="/refunds" className="font-semibold text-teal hover:underline">Refunds policy</Link>.
            </p>
          </div>
          <div className="card divide-y divide-line">
            {FAQ.map((f, i) => (
              <details key={f.q} className="group" open={i === 0}>
                <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-3 px-5 py-3 font-bold [&::-webkit-details-marker]:hidden">
                  <span className="font-mono text-[11px] text-muted">Q{String(i + 1).padStart(2, "0")}</span>
                  <span className="flex-1 text-[16px]">{f.q}</span>
                  <ChevronDown size={18} className="shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <div className="px-5 pb-5 pl-[3.25rem] text-[15.5px] leading-relaxed text-ink/85 [&_a]:font-semibold [&_a]:text-teal [&_a:hover]:underline">{f.a}</div>
              </details>
            ))}
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  );
}
