import Link from "next/link";
import { requireViewer, isOwnerUser } from "@/lib/auth/session";
import { VerifyEmailBanner } from "@/components/account/AccountEmailForms";
import { hubData } from "@/lib/content/hub";
import { Dashboard } from "@/components/dash/Dashboard";
import { FirstRunTour } from "@/components/tour/FirstRunTour";

export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const v = await requireViewer("/dashboard");
  const h = hubData(v);
  const t = v.trial;
  const trialBanner = t ? (
    <div className="mb-4 rounded-xl border border-teal/40 bg-teal-soft/40 px-4 py-3 text-[14.5px]" data-testid="trial-banner" role="status">
      <strong>Free trial · </strong>
      {t.canGenerate && t.remaining > 0 ? <>You can generate {t.remaining} complete lecture study pack{t.remaining > 1 ? "s" : ""} (up to {t.limits.maxPages} pages). <Link href="/upload" className="font-semibold text-teal hover:underline">Upload your lecture</Link>.</>
        : t.canGenerate ? <>Your trial lecture is in progress. Interrupted or failed sections can be retried at no extra allowance.</>
        : <>{t.reason} Everything you generated stays available.</>}
    </div>
  ) : null;
  const verifyBanner = !v.user.emailVerifiedAt && !v.user.demo && !isOwnerUser(v.user) ? <VerifyEmailBanner email={v.user.email} /> : null;
  return <><div className="mb-3 flex justify-end"><FirstRunTour /></div>{verifyBanner}{trialBanner}<Dashboard name={v.user.name.split(" ")[0]} lectures={h.lectures} premium={v.features.has("qbank.access")} plan={v.plan.name} onboarded={!!v.user.profile?.onboarded} /></>;
}
