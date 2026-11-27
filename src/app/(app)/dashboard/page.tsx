import { requireViewer } from "@/lib/auth/session";
import { hubData } from "@/lib/content/hub";
import { Dashboard } from "@/components/dash/Dashboard";
import { FirstRunTour } from "@/components/tour/FirstRunTour";

export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const v = await requireViewer("/dashboard");
  const h = hubData(v);
  return <><div className="mb-3 flex justify-end"><FirstRunTour /></div><Dashboard name={v.user.name.split(" ")[0]} lectures={h.lectures} premium={v.features.has("qbank.access")} plan={v.plan.name} onboarded={!!v.user.profile?.onboarded} /></>;
}
