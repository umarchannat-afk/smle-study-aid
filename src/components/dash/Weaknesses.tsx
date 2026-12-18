"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, Brain, Layers, Puzzle } from "lucide-react";
import type { ClinicalMCQ, MCQ } from "@/lib/schema/lecture";
import { useProgress } from "@/lib/progress/client";
import { topicMastery, wrongQuestions, type TopicLite } from "@/lib/progress/mastery";
import { MasteryBars } from "../lecture/tabs/Weakness";
import { wasForgotten } from "@/lib/srs";

type L = { id: string; title: string; topics: TopicLite[]; keywords: { id: string; term: string; definition: string; pages: number[] }[] };

export function Weaknesses({ lectures, premium }: { lectures: L[]; premium: boolean }) {
  const p = useProgress((x) => x);
  const wrong = wrongQuestions(p);
  const [qmap, setQmap] = useState<Record<string, MCQ | ClinicalMCQ>>({});
  useEffect(() => {
    if (!premium || !wrong.length) return;
    const ids = [...new Set(wrong.map((w) => w.lectureId))];
    Promise.all(ids.map((id) => fetch(`/api/lectures/${id}/questions`).then((r) => (r.ok ? r.json() : null)))).then((res) => {
      const m: Record<string, MCQ | ClinicalMCQ> = {};
      res.forEach((j, i) => j && [...j.mcqs, ...j.clinical].forEach((q: MCQ) => (m[`${ids[i]}:${q.id}`] = q)));
      setQmap(m);
    });
  }, [premium, wrong.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const missedKw = lectures.flatMap((l) => l.keywords.filter((k) => (p.keywords[`${l.id}:${k.id}`]?.wrong ?? 0) > 0).map((k) => ({ ...k, lecture: l, wrong: p.keywords[`${l.id}:${k.id}`].wrong })));
  const forgotten = Object.entries(p.cards).filter(([, c]) => wasForgotten(c)).length;
  const hasData = Object.keys(p.mcq).length + Object.keys(p.activity).length + Object.keys(p.cards).length + Object.keys(p.keywords).length > 0;

  return (
    <div className="space-y-6" data-testid="weaknesses">
      {!hasData && <div className="card p-6 text-muted">No answers yet. Play activities, match keywords{premium ? ", answer MCQs and review flashcards" : ""} — your weak topics will appear here automatically.</div>}
      <div className="grid gap-4 lg:grid-cols-2">
        {lectures.map((l) => {
          const rows = topicMastery(l.id, l.topics, p);
          if (!rows.some((r) => r.pct != null)) return null;
          return (
            <section key={l.id} className="card p-5">
              <div className="mb-3 flex items-center justify-between gap-2"><h3 className="font-bold">{l.title}</h3><Link className="text-sm font-bold text-teal" href={`/lectures/${l.id}?tab=weakness`}>Revision plan →</Link></div>
              <MasteryBars rows={rows} />
            </section>
          );
        })}
      </div>
      {premium && (
        <section className="card p-5" data-testid="wrong-notebook">
          <h3 className="flex items-center gap-2 text-lg font-bold"><Brain size={18} className="text-coral" /> Wrong-answer notebook ({wrong.length})</h3>
          {!wrong.length ? <p className="mt-1 text-sm text-muted">No wrong answers on record. 🎉</p> : (
            <ul className="mt-3 space-y-2">
              {wrong.slice(0, 30).map((w) => {
                const q = qmap[w.key];
                return (
                  <li key={w.key} className="rounded-xl border border-line p-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs"><span className="chip">{w.topic}</span>{w.highConfidenceWrong && <span className="chip chip-coral"><AlertTriangle size={11} /> confident but wrong</span>}<span className="text-muted">wrong {w.wrongCount}×</span></div>
                    {q ? <><p className="mt-1 font-semibold">{q.stem}</p><p className="mt-1 text-sm"><strong className="text-ok">Answer:</strong> {q.options[q.answer]} — {q.explanation}</p></> : <p className="mt-1 text-sm text-muted">Loading question…</p>}
                  </li>
                );
              })}
            </ul>
          )}
          <Link href="/qbank" className="btn btn-ghost btn-sm mt-3">Retry incorrect questions in the QBank (Status → Previously incorrect)</Link>
        </section>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card p-5"><h3 className="flex items-center gap-2 font-bold"><Puzzle size={17} /> Missed keywords ({missedKw.length})</h3>
          <ul className="mt-2 space-y-1 text-sm">{missedKw.slice(0, 15).map((k) => <li key={k.lecture.id + k.id}><strong>{k.term}</strong> — {k.definition} <span className="text-muted">({k.lecture.title})</span></li>)}</ul>
          {missedKw.length > 0 && <Link className="mt-2 inline-block text-sm font-bold text-teal" href="/keywords">Practise in “Missed before” mode →</Link>}
        </section>
        {premium && <section className="card p-5"><h3 className="flex items-center gap-2 font-bold"><Layers size={17} /> Forgotten flashcards</h3><p className="mt-1 text-sm">{forgotten} cards were rated “Again” last time and are prioritised in your next session.</p><Link href="/flashcards?mode=incorrect" className="mt-2 inline-block text-sm font-bold text-teal">Review forgotten cards →</Link></section>}
      </div>
    </div>
  );
}
