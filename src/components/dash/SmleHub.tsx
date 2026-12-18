"use client";
import { useState } from "react";
import { CalendarPlus, Trash2 } from "lucide-react";
import { update, useProgress } from "@/lib/progress/client";

export function SmleHub({ lectures }: { lectures: { id: string; title: string; subject: string }[] }) {
  const p = useProgress((x) => x);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const answered = Object.values(p.mcq).filter((m) => m.attempts.length);
  const acc = answered.length ? Math.round((answered.filter((m) => m.attempts.at(-1)!.correct).length / answered.length) * 100) : null;
  const clin = answered.filter((m) => m.clinical);
  const clinAcc = clin.length ? Math.round((clin.filter((m) => m.attempts.at(-1)!.correct).length / clin.length) * 100) : null;
  return (
    <div className="grid gap-4 lg:grid-cols-2" data-testid="smle-hub">
      <section className="card p-5">
        <div className="card-tab">Readiness snapshot (estimate)</div>
        <div className="mt-2 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-sunken p-3"><div className="font-display text-2xl font-bold">{acc ?? "—"}{acc != null && "%"}</div><div className="text-xs text-muted">MCQ accuracy</div></div>
          <div className="rounded-xl bg-sunken p-3"><div className="font-display text-2xl font-bold">{clinAcc ?? "—"}{clinAcc != null && "%"}</div><div className="text-xs text-muted">Clinical accuracy</div></div>
          <div className="rounded-xl bg-sunken p-3"><div className="font-display text-2xl font-bold">{p.mockHistory.length}</div><div className="text-xs text-muted">Mocks taken</div></div>
        </div>
        <p className="mt-3 text-xs text-muted">This is a study indicator from your practice on your own lectures — not a prediction of your SMLE score.</p>
      </section>
      <section className="card p-5">
        <div className="card-tab">AI study calendar · exam dates</div>
        <form className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto]" onSubmit={(e) => { e.preventDefault(); if (!title || !date) return; update((x) => { x.exams.push({ id: `ex-${Date.now()}`, title, date, lectureIds: sel }); }); setTitle(""); setDate(""); setSel([]); }}>
          <input className="input" placeholder="Exam name (e.g. D&D block exam)" value={title} onChange={(e) => setTitle(e.target.value)} data-testid="exam-title" />
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} data-testid="exam-date" />
          <div className="flex min-w-0 flex-wrap gap-1 sm:col-span-2">{lectures.map((l) => <button type="button" key={l.id} onClick={() => setSel((s) => (s.includes(l.id) ? s.filter((x) => x !== l.id) : [...s, l.id]))} className={`chip !text-[13.5px] max-w-full truncate ${sel.includes(l.id) ? "chip-teal" : ""}`} title={l.title}>{l.title}</button>)}</div>
          <button className="btn btn-primary btn-sm sm:col-span-2" data-testid="exam-add"><CalendarPlus size={14} /> Add exam</button>
        </form>
        <ul className="mt-3 space-y-2">
          {p.exams.sort((a, b) => a.date.localeCompare(b.date)).map((e) => {
            const days = Math.ceil((new Date(e.date).getTime() - Date.now()) / 864e5);
            const perDay = e.lectureIds.length && days > 0 ? Math.ceil(e.lectureIds.length / Math.max(1, days - 1)) : 0;
            return (
              <li key={e.id} className="rounded-xl border border-line p-3 text-sm">
                <div className="flex items-center gap-2"><strong className="flex-1">{e.title}</strong><span className="chip">{days >= 0 ? `${days} days` : "past"}</span><button className="btn btn-ghost btn-sm" aria-label="Remove exam" onClick={() => update((x) => { x.exams = x.exams.filter((y) => y.id !== e.id); })}><Trash2 size={13} /></button></div>
                {e.lectureIds.length > 0 && days > 0 && <p className="mt-1 text-muted">Plan: study ~{perDay} lecture(s) per day, keep the last day for the 60-second sheets and a timed mock.</p>}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
