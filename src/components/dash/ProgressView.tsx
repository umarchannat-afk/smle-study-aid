"use client";
import { BADGES, levelOf, useProgress } from "@/lib/progress/client";

export function ProgressView({ lectures }: { lectures: { id: string; title: string }[] }) {
  const p = useProgress((x) => x);
  const lvl = levelOf(p.xp);
  const days = Array.from({ length: 14 }, (_, i) => new Date(Date.now() - (13 - i) * 864e5).toISOString().slice(0, 10));
  const max = Math.max(30, ...days.map((d) => p.minutes[d] ?? 0));
  const week = days.slice(7).reduce((a, d) => a + (p.minutes[d] ?? 0), 0);
  const prevWeek = days.slice(0, 7).reduce((a, d) => a + (p.minutes[d] ?? 0), 0);
  const attempts = Object.values(p.mcq).flatMap((m) => m.attempts);
  const reviews = Object.values(p.cards).reduce((a, c) => a + c.history.length, 0);
  let streak = 0;
  for (let i = days.length - 1; i >= 0 && (p.minutes[days[i]] ?? 0) > 0; i--) streak++;
  return (
    <div className="space-y-5" data-testid="progress-view">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[[`Level ${lvl.level}`, `${p.xp} XP · ${lvl.span - lvl.into} to next`], [`${week} min`, `this week (${week >= prevWeek ? "+" : ""}${week - prevWeek} vs last)`], [`${attempts.length}`, `MCQ answers · ${attempts.length ? Math.round((attempts.filter((a) => a.correct).length / attempts.length) * 100) : 0}% correct`], [`${reviews}`, "flashcard reviews"]].map(([a, b]) => (
          <div key={b} className="card p-4"><div className="font-display text-2xl font-bold">{a}</div><div className="text-xs text-muted">{b}</div></div>
        ))}
      </div>
      <section className="card p-5">
        <div className="flex items-center justify-between"><div className="card-tab">Minutes studied · last 14 days</div><span className="chip">{streak}-day streak (optional)</span></div>
        <div className="mt-3 flex h-36 items-end gap-1.5">{days.map((d) => <div key={d} className="flex flex-1 flex-col items-center gap-1"><div className="w-full rounded-t bg-teal" style={{ height: `${((p.minutes[d] ?? 0) / max) * 120}px`, minHeight: 2 }} title={`${d}: ${p.minutes[d] ?? 0} min`} /><span className="font-mono text-[11px] text-muted">{d.slice(8)}</span></div>)}</div>
      </section>
      <section className="card p-5">
        <div className="card-tab">Lecture completion</div>
        <ul className="mt-2 space-y-2">{lectures.map((l) => {
          const acts = Object.entries(p.activity).filter(([k, a]) => k.startsWith(l.id + ":") && a.completedAt).length;
          const read = p.lectures[l.id]?.pagesRead.length ?? 0;
          return <li key={l.id} className="text-sm"><div className="flex justify-between"><span className="font-semibold">{l.title}</span><span className="font-mono text-muted">{acts}/25 activities · {read} slides</span></div><div className="mt-1 h-2 rounded-full bg-sunken"><div className="h-full rounded-full bg-plum" style={{ width: `${(acts / 25) * 100}%` }} /></div></li>;
        })}</ul>
      </section>
      <section className="card p-5">
        <div className="card-tab">Achievements</div>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{BADGES.map((b) => <div key={b.id} className={`rounded-xl border p-3 ${p.badges.includes(b.id) ? "border-saffron bg-saffron-soft" : "border-line opacity-60"}`}><strong>{b.name}</strong><p className="text-xs">{b.desc}</p></div>)}</div>
        <p className="mt-3 text-xs text-muted">Personal bests are kept per game (e.g. rapid-fire streaks). Streaks and XP are optional motivation — no forced timers or notifications.</p>
      </section>
    </div>
  );
}
