import type { Metadata } from "next";
import { requireViewer } from "@/lib/auth/session";
import { Onboarding } from "@/components/account/Onboarding";
import { safeNext } from "@/components/public/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Set up your profile" };

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ next?: string; plan?: string }> }) {
  const v = await requireViewer("/onboarding");
  const sp = await searchParams;
  const plan = sp.plan === "basic" || sp.plan === "advanced" || sp.plan === "lifetime" ? sp.plan : null;
  const next = sp.next ? safeNext(sp.next) : null;
  return <Onboarding name={v.user.name} profile={v.user.profile ?? {}} next={next} plan={plan} />;
}
