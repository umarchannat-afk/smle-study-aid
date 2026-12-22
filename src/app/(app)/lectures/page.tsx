import { requireViewer } from "@/lib/auth/session";
import { listLectures, getReport, isUserLecture } from "@/lib/content/store";
import { FinishAll } from "@/components/dash/FinishAll";
import { Library } from "@/components/dash/Library";
import { OpenGuide } from "@/components/lecture/ShareGuide";
import { UploadOnly } from "@/components/shell/ViewerContext";
import { SectionHeader } from "@/components/ui/SectionHeader";

export const metadata = { title: "My Lectures" };
export const dynamic = "force-dynamic";

export default async function LecturesPage() {
  const v = await requireViewer("/lectures");
  const items = listLectures(v).map((m) => {
    const r = getReport(m.id, v, { requirePremium: !isUserLecture(m.id) || v.features.has("qbank.generate") });
    return { id: m.id, title: m.title, subject: m.subject, module: m.module, year: m.year ?? null, semester: m.semester ?? null, pageCount: m.pageCount, own: isUserLecture(m.id), complete: !!r?.complete, generated: !!r?.checks.find((c) => c.id === "study-schema")?.ok, sourceFile: m.sourceFile };
  });
  return (
    <div className="space-y-5">
      <SectionHeader kicker="My lectures" title="Your lecture library">Search, filter, bookmark and prioritise. Each lecture stays independent — facts are never mixed between lectures.</SectionHeader>
      <FinishAll />
      <UploadOnly><OpenGuide /></UploadOnly>
      <Library items={items} />
    </div>
  );
}
