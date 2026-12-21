import type { Metadata } from "next";
import Link from "next/link";
import { getViewer, promoPlan } from "@/lib/auth/session";
import { effectivePlans } from "@/lib/db/store";
import { AuthShell } from "@/components/account/AuthShell";
import { SignupForm } from "@/components/account/AuthForms";
import { formatUsd, priceSuffix, safeNext } from "@/components/public/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Create an account",
  description: "Create an account for Med Nexus SMLE Aid. No payment details needed.",
};

const NEXT_STEPS = [
  ["Create your account", "Name, email and a password. No card needed."],
  ["Tell us what you study", "University, year and subjects. Takes about a minute."],
  ["Pick a plan", "Billing is a demonstration right now, so nothing is charged."],
  ["Upload your first lecture", "PDF, PowerPoint, Word or slide photos. It stays private to your account."],
] as const;

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ plan?: string; next?: string }> }) {
  const sp = await searchParams;
  const viewer = await getViewer();
  const plans = effectivePlans();
  const plan = sp.plan === "basic" || sp.plan === "advanced" || sp.plan === "lifetime" ? sp.plan : null;
  const next = sp.next ? safeNext(sp.next) : null;
  const chosen = plan ? plans[plan] : null;

  return (
    <AuthShell
      kicker="Account · Sign up"
      title="Create your account"
      signedInAs={viewer?.user.email}
      lead={
        <>
          {promoPlan() && (
            <span className="mb-2 block rounded-xl bg-teal-soft px-3 py-2 text-sm" data-testid="promo-notice">
              Free colleague access — every new account gets full Advanced features
              {process.env.PROMO_UNTIL ? ` until ${new Date(process.env.PROMO_UNTIL).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}` : ""}.
            </span>
          )}
          Already have one? <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-teal underline-offset-2 hover:underline">Sign in</Link>.
        </>
      }
      form={
        <>
          {chosen && (
            <div className="mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-teal/50 bg-teal-soft/50 px-4 py-3 text-[14.5px]" data-testid="signup-plan">
              <span className="chip chip-teal">Plan chosen</span>
              <span>
                <strong>{chosen.name}</strong>
                {chosen.priceUsd != null ? ` · ${formatUsd(chosen.priceUsd)} ${priceSuffix(chosen)}` : " · price not set yet"}. You&apos;ll confirm it after setting up your profile.
              </span>
            </div>
          )}
          <SignupForm next={next} plan={plan} />
        </>
      }
      aside={
        <section className="card p-5 sm:p-6" aria-labelledby="next-h">
          <p className="card-tab">What happens next</p>
          <h2 id="next-h" className="mt-2 text-2xl font-bold">Four short steps</h2>
          <ol className="mt-5 space-y-4">
            {NEXT_STEPS.map(([t, d], i) => (
              <li key={t} className="flex gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-line bg-paper font-mono text-[13px] font-bold text-teal">{String(i + 1).padStart(2, "0")}</span>
                <span>
                  <span className="block font-bold">{t}</span>
                  <span className="block text-[14.5px] text-muted">{d}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-6 rounded-xl bg-sunken p-4 text-[14px] text-muted">
            Independent study aid. Not affiliated with Batterjee Medical College or the SCFHS. Want to look around first?{" "}
            <Link href="/demo" className="font-semibold text-teal hover:underline">Open the demo lecture</Link>.
          </div>
        </section>
      }
    />
  );
}
