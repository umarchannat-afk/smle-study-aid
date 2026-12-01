import { getViewer } from "@/lib/auth/session";
import { hubData } from "@/lib/content/hub";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { EmptyLibrary, HubLectureProvider, LecturePicker } from "@/components/hub/Hub";
import { Summaries } from "@/components/lecture/tabs/Summaries";
import { FinalRevision } from "@/components/lecture/tabs/FinalRevision";

export const metadata = { title: "Quick Revision" };
export const dynamic = "force-dynamic";

export default async function RevisionPage({ searchParams }: { searchParams: Promise<{ lecture?: string }> }) {
  const v = await getViewer();
  const { lecture } = await searchParams;
  const h = hubData(v, lecture);
  return (
    <div className="space-y-5">
      <SectionHeader kicker="Quick revision" title="Revise fast, from 60 seconds to the full summary">Pick a lecture, then choose the summary format that fits your time.</SectionHeader>
      <LecturePicker lectures={h.lectures} selected={h.selected?.id} base="/revision" />
      {h.selected && h.study ? (
        <HubLectureProvider lecture={h.selected} diagrams={h.study.diagrams} keywords={h.study.keywords}>
          <Summaries pages={h.study.pages} s={h.study.summaries} />
          <div className="mt-8"><FinalRevision study={h.study} /></div>
        </HubLectureProvider>
      ) : <EmptyLibrary />}
    </div>
  );
}
