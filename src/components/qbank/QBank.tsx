"use client";
import { useEffect, useMemo, useState } from "react";
import { Filter, Timer, BarChart3, Play } from "lucide-react";
import type { ClinicalMCQ, MCQ } from "@/lib/schema/lecture";
import { McqPlayer, type QItem } from "../quiz/McqPlayer";
import { update, useProgress } from "@/lib/progress/client";
import { shuffle } from "../activities/engine";

type Row = { lectureId: string; lectureTitle: string; subject: string; module: string; university: string; year: number | null; kind: "short" | "clinical"; q: MCQ | ClinicalMCQ };

export function QBank({ initialKind = "all", openMock }: { initialKind?: "all" | "short" | "clinical"; openMock?: boolean }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");
  const p = useProgress((x) => x);
  const [f, setF] = useState({ lecture: "all", subject: "all", module: "all", university: "all", year: "all", difficulty: "all", kind: initialKind as string, status: "all", topic: "all" });
  const [tab, setTab] = useState<"practice" | "mock" | "analytics">(openMock ? "mock" : "practice");
  const [mock, setMock] = useState<{ lectures: string[]; count: number; minutes: number; kind: string }>({ lectures: [], count: 20, minutes: 30, kind: "all" });
  const [mockRun, setMockRun] = useState<{ items: QItem[]; seconds: number; key: number } | null>(null);
  const [seed, setSeed] = useState(1);

  useEffect(() => {
    fetch("/api/qbank", { cache: "no-store" }).then(async (r) => (r.ok ? setRows((await r.json()).items) : setErr((await r.json()).error))).catch(() => setErr("Network error"));
  }, []);

  const opts = (k: keyof Row) => [...new Set((rows ?? []).map((r) => String(r[k] ?? "—")))];
  const filtered = useMemo(() => {
    if (!rows) return [];
    return rows.filter((r) => {
      const key = `${r.lectureId}:${r.q.id}`;
      const m = p.mcq[key];
      const last = m?.attempts.at(-1);
      if (f.lecture !== "all" && r.lectureId !== f.lecture) return false;
      if (f.subject !== "all" && r.subject !== f.subject) return false;
      if (f.module !== "all" && r.module !== f.module) return false;
      if (f.university !== "all" && r.university !== f.university) return false;
      if (f.year !== "all" && String(r.year ?? "—") !== f.year) return false;
      if (f.difficulty !== "all" && r.q.difficulty !== f.difficulty) return false;
      if (f.kind !== "all" && r.kind !== f.kind) return false;
      if (f.status === "incorrect" && !(last && !last.correct)) return false;
      if (f.status === "unanswered" && m?.attempts.length) return false;
      if (f.status === "bookmarked" && !p.qBookmarks[key]) return false;
      if (f.topic === "weak") {
        const topicRows = Object.entries(p.mcq).filter(([k, x]) => k.startsWith(r.lectureId) && x.topic === r.q.topic && x.attempts.length);
        const acc = topicRows.length ? topicRows.filter(([, x]) => x.attempts.at(-1)!.correct).length / topicRows.length : 1;
        if (acc >= 0.6) return false;
      }
      return true;
    });
  }, [rows, f, p]);

  if (err) return <p className="text-bad">{err}</p>;
  if (!rows) return <p className="text-muted">Loading question bank…</p>;

  const answered = Object.entries(p.mcq).filter(([, m]) => m.attempts.length);
  const correct = answered.filter(([, m]) => m.attempts.at(-1)!.correct).length;
  const byLecture = [...new Set(rows.map((r) => r.lectureId))].map((id) => {
    const a = answered.filter(([k]) => k.startsWith(id + ":"));
    return { id, title: rows.find((r) => r.lectureId === id)!.lectureTitle, n: a.length, acc: a.length ? Math.round((a.filter(([, m]) => m.attempts.at(-1)!.correct).length / a.length) * 100) : null, total: rows.filter((r) => r.lectureId === id).length };
  });
  const byTopic = Object.entries(answered.reduce<Record<string, [number, number]>>((acc, [, m]) => { const t = acc[m.topic] ?? [0, 0]; t[0]++; if (m.attempts.at(-1)!.correct) t[1]++; acc[m.topic] = t; return acc; }, {})).map(([t, [n, c]]) => ({ t, n, acc: Math.round((c / n) * 100) })).sort((a, b) => a.acc - b.acc);
  const sel = (k: keyof typeof f, label: string, values: string[]) => (
    <label className="text-xs font-bold text-muted">{label}
      <select className="input !min-h-[38px]" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} data-testid={`qf-${k}`}>
        <option value="all">All</option>{values.map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
    </label>
  );
  const lectureList = [...new Map(rows.map((r) => [r.lectureId, r.lectureTitle])).entries()];

  return (
    <div className="space-y-4" data-testid="qbank">
      <div className="flex gap-1 rounded-xl bg-sunken p-1">
        {([["practice", "Practice", Filter], ["mock", "Mock exam", Timer], ["analytics", "Analytics", BarChart3]] as const).map(([id, l, I]) => (
          <button key={id} onClick={() => setTab(id)} className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold ${tab === id ? "bg-surface shadow" : "text-muted"}`} data-testid={`qtab-${id}`}><I size={15} /> {l}</button>
        ))}
      </div>

      {tab === "practice" && (
        <>
          <details className="card p-4" open>
            <summary className="cursor-pointer font-bold">Filters · {filtered.length} of {rows.length} questions</summary>
            <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-5">
              <label className="text-xs font-bold text-muted">Lecture<select className="input !min-h-[38px]" value={f.lecture} onChange={(e) => setF({ ...f, lecture: e.target.value })} data-testid="qf-lecture"><option value="all">All</option>{lectureList.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select></label>
              {sel("university", "University", opts("university"))}
              {sel("year", "Academic year", opts("year"))}
              {sel("subject", "Subject", opts("subject"))}
              {sel("module", "System / module", opts("module"))}
              {sel("difficulty", "Difficulty", ["easy", "medium", "hard"])}
              <label className="text-xs font-bold text-muted">Type<select className="input !min-h-[38px]" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} data-testid="qf-kind"><option value="all">All</option><option value="short">Short MCQs</option><option value="clinical">Clinical scenarios</option></select></label>
              <label className="text-xs font-bold text-muted">Status<select className="input !min-h-[38px]" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} data-testid="qf-status"><option value="all">All</option><option value="incorrect">Previously incorrect</option><option value="unanswered">Unanswered</option><option value="bookmarked">Bookmarked</option></select></label>
              <label className="text-xs font-bold text-muted">Topic mastery<select className="input !min-h-[38px]" value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })}><option value="all">All topics</option><option value="weak">Weak topics (&lt;60%)</option></select></label>
              <button className="btn btn-ghost btn-sm self-end" onClick={() => setSeed((s) => s + 1)}>Shuffle</button>
            </div>
          </details>
          <McqPlayer key={JSON.stringify(f) + seed} items={shuffle(filtered, seed).map((r) => ({ lectureId: r.lectureId, lectureTitle: r.lectureTitle, kind: r.kind, q: r.q }))} remember={`bank:${JSON.stringify(f)}:${seed}`} />
        </>
      )}

      {tab === "mock" && (mockRun ? (
        <div className="space-y-3">
          <button className="btn btn-ghost btn-sm" onClick={() => setMockRun(null)}>← Back to exam builder</button>
          <McqPlayer key={mockRun.key} items={mockRun.items} initialMode="exam" timedSeconds={mockRun.seconds} title="Mock examination" onExamDone={(score, total, seconds) => update((x) => { x.mockHistory.push({ id: `mock-${Date.now()}`, at: Date.now(), score, total, seconds, lectureIds: mock.lectures }); })} />
        </div>
      ) : (
        <div className="card space-y-4 p-5" data-testid="mock-builder">
          <h3 className="text-lg font-bold">Build a custom mock examination</h3>
          <div className="flex flex-wrap gap-2">
            {lectureList.map(([id, t]) => (
              <label key={id} className={`tile flex items-center gap-2 !text-left ${mock.lectures.includes(id) ? "!border-teal" : ""}`}>
                <input type="checkbox" checked={mock.lectures.includes(id)} onChange={(e) => setMock({ ...mock, lectures: e.target.checked ? [...mock.lectures, id] : mock.lectures.filter((x) => x !== id) })} /> {t}
              </label>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm font-bold">Questions<input type="number" min={5} max={200} className="input" value={mock.count} onChange={(e) => setMock({ ...mock, count: Number(e.target.value) })} data-testid="mock-count" /></label>
            <label className="text-sm font-bold">Time limit (minutes, 0 = untimed)<input type="number" min={0} max={300} className="input" value={mock.minutes} onChange={(e) => setMock({ ...mock, minutes: Number(e.target.value) })} /></label>
            <label className="text-sm font-bold">Question type<select className="input" value={mock.kind} onChange={(e) => setMock({ ...mock, kind: e.target.value })}><option value="all">Mixed</option><option value="short">Short only</option><option value="clinical">Clinical only</option></select></label>
          </div>
          <button className="btn btn-primary" data-testid="mock-start" disabled={!mock.lectures.length} onClick={() => {
            const pool = rows.filter((r) => mock.lectures.includes(r.lectureId) && (mock.kind === "all" || r.kind === mock.kind));
            const items = shuffle(pool, Date.now() % 1000).slice(0, Math.max(1, mock.count)).map((r) => ({ lectureId: r.lectureId, lectureTitle: r.lectureTitle, kind: r.kind, q: r.q }));
            setMockRun({ items, seconds: mock.minutes * 60, key: Date.now() });
          }}><Play size={15} /> Start mock exam</button>
          {!mock.lectures.length && <p className="text-xs text-muted">Select at least one lecture.</p>}
        </div>
      ))}

      {tab === "analytics" && (
        <div className="grid gap-4 md:grid-cols-2" data-testid="qbank-analytics">
          <section className="card p-5"><div className="card-tab">Overall</div><div className="font-display text-4xl font-bold">{answered.length ? Math.round((correct / answered.length) * 100) : 0}%</div><p className="text-sm text-muted">{correct}/{answered.length} correct on latest attempt · {rows.length} questions available</p>
            <h4 className="mt-4 font-bold">By lecture</h4>
            <ul className="mt-1 space-y-1 text-sm">{byLecture.map((l) => <li key={l.id} className="flex justify-between gap-2"><span className="truncate">{l.title}</span><span className="font-mono">{l.acc == null ? "—" : `${l.acc}%`} · {l.n}/{l.total}</span></li>)}</ul>
          </section>
          <section className="card p-5"><div className="card-tab">Weakest topics</div>
            {byTopic.length ? <ul className="mt-2 space-y-2">{byTopic.slice(0, 8).map((t) => <li key={t.t}><div className="flex justify-between text-sm"><span>{t.t}</span><span className="font-mono">{t.acc}% ({t.n})</span></div><div className="mt-1 h-2 rounded-full bg-sunken"><div className="h-full rounded-full" style={{ width: `${t.acc}%`, background: t.acc < 50 ? "var(--bad)" : t.acc < 75 ? "var(--saffron)" : "var(--ok)" }} /></div></li>)}</ul> : <p className="mt-2 text-sm text-muted">Answer questions to see analytics.</p>}
            <h4 className="mt-4 font-bold">Mock exam history</h4>
            {p.mockHistory.length ? <ul className="mt-1 space-y-1 text-sm">{p.mockHistory.slice(-6).reverse().map((m) => <li key={m.id} className="flex justify-between"><span>{new Date(m.at).toLocaleDateString()}</span><span className="font-mono">{m.score}/{m.total} · {Math.round(m.seconds / 60)} min</span></li>)}</ul> : <p className="text-sm text-muted">No mock exams yet.</p>}
          </section>
        </div>
      )}
    </div>
  );
}
