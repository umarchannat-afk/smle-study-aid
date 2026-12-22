import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { emailProvider } from "@/lib/email";
import { getViewer, promoPlan } from "@/lib/auth/session";
import { demoMode } from "@/lib/api";
import { effectivePlans } from "@/lib/db/store";
import { AuthShell } from "@/components/account/AuthShell";
import { DemoAccounts, LoginForm, type DemoOption } from "@/components/account/AuthForms";
import { formatUsd, safeNext } from "@/components/public/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to Med Nexus SMLE Aid, or try a demonstration account.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; expired?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const demosEnabled = demoMode();
  const viewer = await getViewer();
  const plans = effectivePlans();
  const price = (n: number | null) => (n == null ? "" : ` (${formatUsd(n)}/month)`);

  const options: DemoOption[] = [
    {
      key: "basic",
      title: `${plans.basic.name} student`,
      badge: plans.basic.name,
      tone: "chip-plum",
      includes: `${plans.basic.name} plan${price(plans.basic.priceUsd)}: explanations, 10 summaries, atlas and animations, 25 activities, keyword match and the AI tutor. Flashcards and QBank are locked.`,
    },
    {
      key: "advanced",
      title: `${plans.advanced.name} student`,
      badge: plans.advanced.name,
      tone: "chip-teal",
      includes: `${plans.advanced.name} plan${price(plans.advanced.priceUsd)}: everything in Basic plus FSRS flashcards, the QBank with clinical scenarios, mock exams and the SMLE hub.`,
    },
    {
      key: "admin",
      title: "Administrator",
      badge: "Admin",
      tone: "chip-coral",
      includes: "Advanced features plus the admin dashboard: plans, feature flags, users, AI usage, reports and demo billing tools.",
    },
    {
      key: "free",
      title: "Visitor with no plan",
      badge: "No plan",
      tone: "chip-saffron",
      includes: "Signed in without a subscription, so you can see which features are locked and how upgrading works.",
    },
  ];

  return (
    <AuthShell
      kicker="Account · Sign in"
      title="Welcome back"
      signedInAs={viewer?.user.email}
      lead={
        <>
          {promoPlan() && (
            <span className="mb-2 block rounded-xl bg-teal-soft px-3 py-2 text-sm" data-testid="promo-notice">
              Free colleague access — every new account gets full Advanced features
              {process.env.PROMO_UNTIL ? ` until ${new Date(process.env.PROMO_UNTIL).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}` : ""}.
            </span>
          )}
          {sp.expired && <span className="mb-2 block rounded-xl bg-saffron-soft px-3 py-2 text-sm" data-testid="session-expired">Your session ended, so please sign in again. Your lectures, study guides and progress are saved, and generation keeps running in the background.</span>}
          {emailProvider() !== "none" && <Link href="/forgot-password" className="mb-1 block font-semibold text-teal underline-offset-2 hover:underline" data-testid="forgot-link">Forgot your password?</Link>}
          New here? <Link href={`/signup${next !== "/dashboard" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-teal underline-offset-2 hover:underline">Create an account</Link>.
        </>
      }
      form={<LoginForm next={next} />}
      aside={
        demosEnabled ? (
          <section className="card p-5 sm:p-6" aria-labelledby="demo-h" data-testid="demo-accounts">
            <p className="card-tab"><FlaskConical size={13} aria-hidden /> Demonstration mode</p>
            <h2 id="demo-h" className="mt-2 text-2xl font-bold">Try a demo account</h2>
            <p className="mb-4 mt-1 text-[15px] text-muted">One click, no password. Each account shows what a plan includes, using the built-in example lectures.</p>
            <DemoAccounts next={next} options={options} />
          </section>
        ) : (
          <section className="card p-5 sm:p-6" aria-labelledby="new-h">
            <p className="card-tab">First time?</p>
            <h2 id="new-h" className="mt-2 text-2xl font-bold">See it before you sign up</h2>
            <p className="mt-2 text-[15px] text-muted">Open the public demo lecture to try the explanations, summaries and activities.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/demo" className="btn btn-teal">Open the demo lecture</Link>
              <Link href="/pricing" className="btn btn-ghost">See pricing</Link>
            </div>
          </section>
        )
      }
    />
  );
}
