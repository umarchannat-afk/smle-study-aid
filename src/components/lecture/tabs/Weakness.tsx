"use client";
import { Microscope, Stethoscope, Clock } from "lucide-react";
import type { Activity, StudyContent } from "@/lib/schema/lecture";
import { useProgress } from "@/lib/progress/client";
import { topicMastery } from "@/lib/progress/mastery";
import { useLecture } from "../context";
import { Refs, SectionTitle } from "../bits";
import { ACTIVITY_META } from "../../activities/meta";

export function MasteryBars({ rows }: { rows: ReturnType<typeof topicMastery> }) {
  return (
    <ul className="space-y-3" data-testid="mastery-bars">
      {rows.map((r) => {
        const c = r.pct == null ? "var(--line)" : r.pct >= 75 ? "var(--ok)" : r.pct >= 50 ? "var(--saffron)" : "var(--bad)";
        return (
          <li key={r.topic.id}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="font-semibold">{r.topic.name}</span>
              <span className="font-mono font-bold">{r.pct == null ? "not assessed" : `${r.pct}%`}</span>
            </div>
            <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-sunken">
              <div className="h-full rounded-full transition-all duration-700" style={{ width: `${r.pct ?? 0}%`, background: c }} />
            </div>
            {r.evidence > 0 && <div className="mt-0.5 text-[12.5px] text-muted">based on {r.parts.mcq} MCQs · {r.parts.cards} flashcards · {r.parts.acts} activities · {r.parts.kw} keywords</div>}
          </li>
        );
      })}
    </ul>
  );
}

export function Weakness({ study, activities }: { study: StudyContent; activities: Activity[] }) {
  const { lectureId } = useLecture();
  const p = useProgress((x) => x);
  const rows = topicMastery(lectureId, study.overview.topics, p);
  const weak = rows.filter((r) => r.pct != null && r.pct < 70).sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0)).slice(0, 3);
  const untested = rows.filter((r) => r.pct == null);
  const plan = (weak.length ? weak : untested.slice(0, 3)).map((r) => {
    const lo = Math.min(...r.topic.pages), hi = Math.max(...r.topic.pages);
    const acts = activities.filter((a) => a.pages.some((x) => x >= lo && x <= hi)).slice(0, 3);
    const minutes = 4 + acts.length * 3 + (hi - lo + 1) * 1;
    return { r, acts, minutes, pages: Array.from({ length: hi - lo + 1 }, (_, i) => lo + i) };
  });
  return (
    <div className="space-y-6">
      <SectionTitle kicker="Section 11" title="Personalised weakness analysis">Mastery comes from answers, delayed flashcard recall and activity scores — not from clicks.</SectionTitle>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5"><h3 className="mb-3 text-lg font-bold">Topic mastery</h3><MasteryBars rows={rows} /></section>
        <section className="card p-5">
          <h3 className="mb-3 text-lg font-bold">Your revision plan</h3>
          {!plan.length && <p className="text-muted">Answer some questions or play activities to unlock your personalised plan.</p>}
          <ul className="space-y-3">
            {plan.map(({ r, acts, minutes, pages }) => (
              <li key={r.topic.id} className="rounded-xl border border-line p-3">
                <div className="flex items-center gap-2">
                  {r.pct == null ? <Stethoscope size={18} className="text-plum" /> : <Microscope size={18} className="text-coral" />}
                  <strong className="flex-1">{r.topic.name}</strong>
                  <span className="chip"><Clock size={12} /> {minutes} min</span>
                </div>
                <p className="mt-1 text-sm text-muted">{r.pct == null ? "Not assessed yet — start here." : `Mastery ${r.pct}% — needs focused review.`}</p>
                <div className="mt-2 text-sm">Re-read slides <Refs pages={pages.slice(0, 6)} /></div>
                {acts.length > 0 && <div className="mt-1 text-sm">Then play: {acts.map((a) => ACTIVITY_META[a.type].label).join(" · ")}</div>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
