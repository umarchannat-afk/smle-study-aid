import { getViewer, can } from "@/lib/auth/session";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { UpgradePanel } from "@/components/ui/Upgrade";
import { QBank } from "@/components/qbank/QBank";

export const metadata = { title: "QBank" };
export const dynamic = "force-dynamic";

export default async function QBankPage({ searchParams }: { searchParams: Promise<{ kind?: string; mock?: string }> }) {
  const v = await getViewer();
  const sp = await searchParams;
  if (!can(v, "qbank.access")) return <div className="space-y-5"><SectionHeader kicker="QBank" title="Question bank" /><UpgradePanel feature="the QBank" /></div>;
  return (
    <div className="space-y-5">
      <SectionHeader kicker="QBank" title="Question bank">35 short MCQs + 8 clinical scenarios from every lecture you can access. Original BMC-style practice questions — not past papers and not official SCFHS questions.</SectionHeader>
      <QBank initialKind={sp.kind === "clinical" ? "clinical" : "all"} openMock={sp.mock === "1"} />
    </div>
  );
}
