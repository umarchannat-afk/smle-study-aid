import { requireViewer, can } from "@/lib/auth/session";
import { getStudy, listLectures } from "@/lib/content/store";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Weaknesses } from "@/components/dash/Weaknesses";

export const metadata = { title: "My Weaknesses" };
export const dynamic = "force-dynamic";

export default async function WeaknessesPage() {
  const v = await requireViewer("/weaknesses");
  const lectures = listLectures(v).map((m) => ({ id: m.id, title: m.title, study: getStudy(m.id, v) })).filter((l) => l.study).map((l) => ({ id: l.id, title: l.title, topics: l.study!.overview.topics, keywords: l.study!.keywords.map((k) => ({ id: k.id, term: k.term, definition: k.definition, pages: k.pages })) }));
  return (
    <div className="space-y-5">
      <SectionHeader kicker="My weaknesses" title="What you keep getting wrong — and how to fix it">Built automatically from your answers, flashcard ratings, activity scores and keyword matches.</SectionHeader>
      <Weaknesses lectures={lectures} premium={can(v, "qbank.access")} />
    </div>
  );
}
