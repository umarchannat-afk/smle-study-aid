import { requireViewer } from "@/lib/auth/session";
import { listLectures, getReport, getStudy, getStudyPartial, isUserLecture } from "@/lib/content/store";
import { Library } from "@/components/dash/Library";
import { SectionHeader } from "@/components/ui/SectionHeader";

export const metadata = { title: "My Lectures" };
export const dynamic = "force-dynamic";

export default async function LecturesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const v = await requireViewer("/lectures");
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 120) : "";
  const items = listLectures(v).map((m) => {
    const r = getReport(m.id, v, { requirePremium: !isUserLecture(m.id) || v.features.has("qbank.generate") });
    const study = query ? getStudy(m.id, v) ?? getStudyPartial(m.id, v) : null;
    const matchedStudy = !!study && [...study.overview.topics.map((topic) => topic.name), ...study.keywords.map((keyword) => keyword.term)]
      .some((term) => term.toLowerCase().includes(query.toLowerCase()));
    return { id: m.id, title: m.title, subject: m.subject, module: m.module, year: m.year ?? null, semester: m.semester ?? null, pageCount: m.pageCount, own: isUserLecture(m.id), complete: !!r?.complete, generated: !!r?.checks.find((c) => c.id === "study-schema")?.ok, sourceFile: m.sourceFile, matchedStudy };
  });
  return (
    <div className="space-y-5">
      <SectionHeader kicker="My lectures" title="Your lecture library">Search, filter, bookmark and prioritise. Each lecture stays independent — facts are never mixed between lectures.</SectionHeader>
      <Library key={query} items={items} initialQuery={query} />
    </div>
  );
}
