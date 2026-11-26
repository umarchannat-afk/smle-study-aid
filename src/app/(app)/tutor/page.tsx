import { getViewer, can } from "@/lib/auth/session";
import { hubData } from "@/lib/content/hub";
import { aiConfigured } from "@/lib/ai/provider";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { EmptyLibrary, HubLectureProvider, LecturePicker } from "@/components/hub/Hub";
import { TutorPanel } from "@/components/tutor/TutorPanel";
import { UpgradePanel } from "@/components/ui/Upgrade";

export const metadata = { title: "AI Tutor" };
export const dynamic = "force-dynamic";

export default async function TutorPage({ searchParams }: { searchParams: Promise<{ lecture?: string }> }) {
  const v = await getViewer();
  const { lecture } = await searchParams;
  const h = hubData(v, lecture);
  return (
    <div className="space-y-5">
      <SectionHeader kicker="AI tutor" title="Ask about the lecture you are studying">
        {aiConfigured() ? "Live AI tutor grounded in your lecture, with slide citations." : "Running offline: answers are assembled only from your lecture's content with slide citations (live AI is not configured on this server)."}
      </SectionHeader>
      {!can(v, "tutor") ? <UpgradePanel feature="the AI tutor (included in Basic)" /> : (
        <>
          <LecturePicker lectures={h.lectures} selected={h.selected?.id} base="/tutor" />
          {h.selected && h.study ? (
            <div className="card min-h-[60dvh] p-4"><HubLectureProvider lecture={h.selected} diagrams={h.study.diagrams} keywords={h.study.keywords}><TutorPanel lectureId={h.selected.id} /></HubLectureProvider></div>
          ) : <EmptyLibrary />}
        </>
      )}
    </div>
  );
}
