import type { Metadata } from "next";
import { isOwnerUser, requireViewer } from "@/lib/auth/session";
import { effectivePlans } from "@/lib/db/store";
import { Settings, type SettingsData } from "@/components/account/Settings";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const v = await requireViewer("/settings");
  const plans = effectivePlans();
  const pick = (id: "basic" | "advanced" | "lifetime") => ({ name: plans[id].name, priceUsd: plans[id].priceUsd, available: plans[id].available });
  const data: SettingsData = {
    isOwner: isOwnerUser(v.user),
    isAdmin: isOwnerUser(v.user) || v.user.role === "admin",
    user: {
      name: v.user.name,
      email: v.user.email,
      role: v.user.role,
      demo: !!v.user.demo,
      createdAt: v.user.createdAt,
      profile: v.user.profile ?? {},
    },
    sub: {
      plan: v.sub.plan,
      status: v.sub.status,
      periodEnd: v.sub.currentPeriodEnd ?? null,
      cancelAtPeriodEnd: !!v.sub.cancelAtPeriodEnd,
    },
    plan: { id: v.plan.id, name: v.plan.name, billing: v.plan.billing },
    plans: { basic: pick("basic"), advanced: pick("advanced"), lifetime: pick("lifetime") },
  };
  return <Settings data={data} />;
}
