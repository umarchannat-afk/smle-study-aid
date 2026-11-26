import Link from "next/link";
import { getViewer, can } from "@/lib/auth/session";
import { listLectures } from "@/lib/content/store";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { UpgradePanel } from "@/components/ui/Upgrade";
import { SmleHub } from "@/components/dash/SmleHub";

export const metadata = { title: "SMLE Preparation" };
export const dynamic = "force-dynamic";

export default async function SmlePage() {
  const v = await getViewer();
  if (!can(v, "smle.prep")) return <div className="space-y-5"><SectionHeader kicker="SMLE preparation" title="SMLE preparation hub" /><UpgradePanel feature="SMLE preparation" /></div>;
  const lectures = listLectures(v).map((m) => ({ id: m.id, title: m.title, subject: m.subject }));
  return (
    <div className="space-y-5">
      <SectionHeader kicker="SMLE preparation" title="Prepare across all your lectures">
        Cumulative timed mocks, clinical reasoning practice and an exam calendar. Questions are original practice items generated from your lectures; they are not official SCFHS questions. Use the official SCFHS SMLE blueprint for topic weighting.
      </SectionHeader>
      <SmleHub lectures={lectures} />
      <div className="flex flex-wrap gap-2"><Link className="btn btn-primary" href="/qbank?mock=1">Build a cumulative mock exam</Link><Link className="btn btn-ghost" href="/clinical">Clinical reasoning practice</Link><Link className="btn btn-ghost" href="/flashcards?mode=tomorrow">Exam-tomorrow flashcards</Link></div>
    </div>
  );
}
