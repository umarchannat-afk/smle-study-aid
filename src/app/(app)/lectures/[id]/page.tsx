import { notFound } from "next/navigation";
import { getViewer, can } from "@/lib/auth/session";
import { getActivities, getExtraction, getFlashcards, getLectureSource, getMeta, getQuestions, getReport, getStudy, getStudyPartial, getProgress, slideImage, isUserLecture } from "@/lib/content/store";
import { coverage } from "@/lib/content/coverage";
import { keywordAudit } from "@/lib/content/validate";
import { LectureView } from "@/components/lecture/LectureView";
import { PendingLecture } from "@/components/lecture/PendingLecture";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await getViewer();
  return { title: getMeta(id, v)?.title ?? "Lecture" };
}

export default async function LecturePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; page?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const v = await getViewer();
  const meta = getMeta(id, v);
  if (!meta) notFound();
  const strict = getStudy(id, v);
  // progressive display: show validated sections while generation continues
  const study = strict ?? getStudyPartial(id, v);
  const extraction = getExtraction(id, v);
  if (!study) return <PendingLecture meta={meta} extraction={extraction} report={getReport(id, v, { requirePremium: false })} />;

  const activities = getActivities(id, v);
  // counts for the coverage report are computed server-side; premium CONTENT is never sent here
  const flashcards = getFlashcards(id, v);
  const questions = getQuestions(id, v);
  const cov = coverage(study, activities, flashcards, questions, extraction, meta.pageCount);
  const audit = extraction ? keywordAudit(extraction, study.keywords.map((k) => [k.term, k.answer, k.definition, k.sentence].join(" "))) : null;
  const report = getReport(id, v);
  const slides = Array.from({ length: meta.pageCount }, (_, i) => slideImage(id, i + 1));
  const original = getLectureSource(id, v);
  const pageText = extraction?.pages.map((p) => ({ n: p.n, text: p.text, needsReview: p.needsReview })) ?? [];

  return (
    <LectureView
      meta={meta}
      study={study}
      activities={activities}
      slides={slides}
      originalKind={original?.kind}
      pageText={pageText}
      coverage={cov}
      counts={{ flashcards: flashcards.length, mcqs: questions.mcqs.length, clinical: questions.clinical.length }}
      audit={audit ? { total: audit.total, matched: audit.matched, rows: audit.rows.map((r) => ({ text: r.text, pages: [...new Set(r.pages)], kinds: [...r.kinds], matched: r.matched, excluded: r.excluded })) } : null}
      report={report}
      initialTab={sp.tab}
      initialPage={sp.page ? Number(sp.page) : undefined}
      premium={{ flashcards: can(v, "flashcards.review"), qbank: can(v, "qbank.access"), tutor: can(v, "tutor") }}
      userLecture={isUserLecture(id)}
      generation={isUserLecture(id) ? { partial: !strict, progress: getProgress(id, v) } : undefined}
    />
  );
}
