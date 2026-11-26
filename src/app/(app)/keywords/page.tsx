import { getViewer } from "@/lib/auth/session";
import { hubData } from "@/lib/content/hub";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { EmptyLibrary, HubLectureProvider, LecturePicker } from "@/components/hub/Hub";
import { KeywordGame } from "@/components/lecture/tabs/KeywordCenter";

export const metadata = { title: "Keyword Match" };
export const dynamic = "force-dynamic";

export default async function KeywordsPage({ searchParams }: { searchParams: Promise<{ lecture?: string }> }) {
  const v = await getViewer();
  const { lecture } = await searchParams;
  const h = hubData(v, lecture);
  return (
    <div className="space-y-5">
      <SectionHeader kicker="Keyword match" title="Match every emphasised term">Rounds of 6–12 cards covering all of a lecture&apos;s keywords. Modes for difficult, highlighted, clinical-clue and missed keywords.</SectionHeader>
      <LecturePicker lectures={h.lectures} selected={h.selected?.id} base="/keywords" />
      {h.selected && h.study ? <HubLectureProvider lecture={h.selected} diagrams={h.study.diagrams} keywords={h.study.keywords}><KeywordGame keywords={h.study.keywords} lectureId={h.selected.id} /></HubLectureProvider> : <EmptyLibrary />}
    </div>
  );
}
