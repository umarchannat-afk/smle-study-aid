"use client";
import { CheckCircle2, Circle, Target, ShieldAlert } from "lucide-react";
import type { LectureMeta, StudyContent } from "@/lib/schema/lecture";
import type { ValidationReport } from "@/lib/content/validate";
import { ProvLegend, Refs, SectionTitle } from "../bits";
import { setLectureFlag, useProgress } from "@/lib/progress/client";

const PATH = [
  ["slides", "Learn every slide", "Plain-English explanation of each slide"],
  ["summaries", "Revise with 10 summaries", "From master summary to the 60-second sheet"],
  ["atlas", "See it animated", "Diagrams and looping animations"],
  ["games", "Play the 25 activities", "Active learning, not re-reading"],
  ["keywords", "Match every keyword", "All emphasised lecture terms"],
  ["flashcards", "Flashcards", "Spaced repetition (Advanced)"],
  ["mcq", "35 MCQs + 8 clinical", "Exam practice (Advanced)"],
  ["final", "Final revision", "Night-before checklist"],
] as const;

export function Overview({ meta, study, report, onTab, activityCount }: { meta: LectureMeta; study: StudyContent; report: ValidationReport | null; onTab: (t: string) => void; activityCount: number }) {
  const done = useProgress((p) => p.lectures[meta.id]?.sectionsDone ?? []);
  const read = useProgress((p) => p.lectures[meta.id]?.pagesRead.length ?? 0);
  const toggle = (id: string) => setLectureFlag(meta.id, { sectionsDone: done.includes(id) ? done.filter((x) => x !== id) : [...done, id] });
  const stats = [
    [meta.pageCount, "slides explained"],
    [study.pages.reduce((a, p) => a + p.sentences.length, 0), "sentences × 4–5 ways"],
    [study.keywords.length, "keywords"],
    [activityCount, "activities"],
    [study.loops.length, "looping animations"],
    [study.diagrams.length, "diagrams"],
  ];
  return (
    <div className="space-y-6">
      <section className="card p-5 sm:p-6">
        <SectionTitle kicker="Lecture overview" title="What this lecture is about" />
        <p className="text-[16.5px] leading-relaxed">{study.overview.summary}</p>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {stats.map(([n, l]) => (
            <div key={l as string} className="rounded-xl bg-sunken p-3">
              <div className="font-display text-2xl font-bold">{n}</div>
              <div className="text-xs text-muted">{l}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <section className="card p-5">
          <SectionTitle kicker="Learning objectives" title="By the end you should be able to…" />
          <ol className="space-y-2">
            {study.overview.objectives.map((o, i) => (
              <li key={i} className="flex gap-3">
                <Target size={18} className="mt-0.5 shrink-0 text-coral" />
                <span className="flex-1">{o.text} <Refs pages={o.pages} /></span>
              </li>
            ))}
          </ol>
          <h3 className="mt-6 text-lg font-bold">Topics in this lecture</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {study.overview.topics.map((t) => (
              <span key={t.id} className="chip !py-1 !text-[13px]">
                {t.name} <Refs pages={[t.pages[0]]} />
              </span>
            ))}
          </div>
        </section>

        <section className="card p-5">
          <SectionTitle kicker="Your study path" title={`${done.length}/${PATH.length} steps · ${read}/${meta.pageCount} slides opened`} />
          <ul className="space-y-1.5">
            {PATH.map(([id, label, sub]) => (
              <li key={id} className="flex items-center gap-2">
                <button onClick={() => toggle(id)} aria-label={`Mark ${label} ${done.includes(id) ? "not done" : "done"}`} className="grid size-9 place-items-center rounded-lg hover:bg-sunken">
                  {done.includes(id) ? <CheckCircle2 size={20} className="text-ok" /> : <Circle size={20} className="text-muted" />}
                </button>
                <button onClick={() => onTab(id)} className="flex-1 rounded-lg px-2 py-1 text-left hover:bg-sunken">
                  <div className="font-bold">{label}</div>
                  <div className="text-xs text-muted">{sub}</div>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card p-5">
        <h3 className="mb-2 font-display text-lg font-bold">How to read the labels</h3>
        <ProvLegend />
        {report && !report.complete && (
          <p className="mt-3 rounded-lg bg-coral-soft px-3 py-2 text-sm text-bad">This lecture has not passed every completion check yet. Open the Coverage tab to see exactly what is missing.</p>
        )}
        <p className="mt-3 flex items-start gap-2 text-sm text-muted">
          <ShieldAlert size={16} className="mt-0.5 shrink-0" /> Educational study aid only — not for clinical decisions. Content is AI-generated from your lecture and has not been verified by an educator unless marked “Educator reviewed”. Questions are original practice items, not past papers.
        </p>
      </section>
    </div>
  );
}
