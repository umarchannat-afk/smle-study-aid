import { getViewer } from "@/lib/auth/session";
import { hubData } from "@/lib/content/hub";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { EmptyLibrary, HubLectureProvider, LecturePicker } from "@/components/hub/Hub";
import { GameLab } from "@/components/lecture/tabs/GameLab";

export const metadata = { title: "Game Laboratory" };
export const dynamic = "force-dynamic";

export default async function GamesPage({ searchParams }: { searchParams: Promise<{ lecture?: string; type?: string }> }) {
  const v = await getViewer();
  const { lecture, type } = await searchParams;
  const h = hubData(v, lecture, { activities: true });
  return (
    <div className="space-y-5">
      <SectionHeader kicker="Game laboratory" title="25 ways to learn by doing">Every lecture gets all 25 activity types, built from its own content.</SectionHeader>
      <LecturePicker lectures={h.lectures} selected={h.selected?.id} base="/games" />
      {h.selected && h.study ? <HubLectureProvider lecture={h.selected} diagrams={h.study.diagrams} keywords={h.study.keywords}><GameLab activities={h.activities} initial={type} /></HubLectureProvider> : <EmptyLibrary />}
    </div>
  );
}
