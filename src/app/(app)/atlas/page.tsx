import { getViewer } from "@/lib/auth/session";
import { hubData } from "@/lib/content/hub";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { EmptyLibrary, HubLectureProvider, LecturePicker } from "@/components/hub/Hub";
import { Atlas } from "@/components/lecture/tabs/Atlas";

export const metadata = { title: "Animated Atlas" };
export const dynamic = "force-dynamic";

export default async function AtlasPage({ searchParams }: { searchParams: Promise<{ lecture?: string }> }) {
  const v = await getViewer();
  const { lecture } = await searchParams;
  const h = hubData(v, lecture);
  return (
    <div className="space-y-5">
      <SectionHeader kicker="Animated atlas" title="Diagrams and looping animations">Labelled schematic diagrams with recall mode, plus looping animations you can download as GIFs.</SectionHeader>
      <LecturePicker lectures={h.lectures} selected={h.selected?.id} base="/atlas" />
      {h.selected && h.study ? <HubLectureProvider lecture={h.selected} diagrams={h.study.diagrams} keywords={h.study.keywords}><Atlas study={h.study} /></HubLectureProvider> : <EmptyLibrary />}
    </div>
  );
}
