import { requireViewer, can } from "@/lib/auth/session";
import { listLectures } from "@/lib/content/store";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { UpgradePanel } from "@/components/ui/Upgrade";
import { TwinAll } from "@/components/twin/TwinAll";

export const metadata = { title: "Exam Twin" };
export const dynamic = "force-dynamic";

export default async function TwinPage() {
  const v = await requireViewer("/twin");
  return (
    <div className="space-y-5">
      <SectionHeader kicker="Only yours" title="Exam Twin">A copy of how you think, built from every answer you give in every lecture: what you still know, what is fading, and why you lose marks.</SectionHeader>
      {can(v, "qbank.access") ? <TwinAll lectures={listLectures(v).map((m) => ({ id: m.id, title: m.title }))} /> : <UpgradePanel feature="Exam Twin" />}
    </div>
  );
}
