import { requireViewer } from "@/lib/auth/session";
import { listLectures } from "@/lib/content/store";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { ProgressView } from "@/components/dash/ProgressView";

export const metadata = { title: "Progress" };
export const dynamic = "force-dynamic";

export default async function ProgressPage() {
  const v = await requireViewer("/progress");
  return (
    <div className="space-y-5">
      <SectionHeader kicker="Progress" title="Your study progress and weekly report" />
      <ProgressView lectures={listLectures(v).map((m) => ({ id: m.id, title: m.title }))} />
    </div>
  );
}
