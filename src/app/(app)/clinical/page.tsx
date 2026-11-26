import { getViewer, can } from "@/lib/auth/session";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { UpgradePanel } from "@/components/ui/Upgrade";
import { QBank } from "@/components/qbank/QBank";

export const metadata = { title: "Clinical Scenarios" };
export const dynamic = "force-dynamic";

export default async function ClinicalPage() {
  const v = await getViewer();
  if (!can(v, "qbank.access")) return <div className="space-y-5"><SectionHeader kicker="Clinical scenarios" title="SMLE-style clinical vignettes" /><UpgradePanel feature="clinical scenarios" /></div>;
  return (
    <div className="space-y-5">
      <SectionHeader kicker="Clinical scenarios" title="SMLE-style clinical vignettes">Eight fictional cases per lecture with progressive hints, step-by-step reasoning and highlighted clues after you answer.</SectionHeader>
      <QBank initialKind="clinical" />
    </div>
  );
}
