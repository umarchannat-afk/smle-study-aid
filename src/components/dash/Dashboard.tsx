"use client";
import Link from "next/link";
import { TwinCard } from "../twin/TwinAll";
import { ArrowRight, Flame, Layers, ListChecks, Gamepad2, Puzzle, Upload, Trophy, CalendarClock, Target } from "lucide-react";
import type { HubLecture } from "@/lib/content/hub";
import { BADGES, levelOf, today, update, useProgress } from "@/lib/progress/client";
import { isDue } from "@/lib/srs";
import { UploadOnly } from "@/components/shell/ViewerContext";

function last7() {
  return Array.from({ length: 7 }, (_, i) => new Date(Date.now() - (6 - i) * 864e5).toISOString().slice(0, 10));
}

export function Dashboard({ name, lectures, premium, plan, onboarded }: { name: string; lectures: HubLecture[]; premium: boolean; plan: string; onboarded: boolean }) {
  const p = useProgress((x) => x);
  const lvl = levelOf(p.xp);
  const mins = p.minutes[today()] ?? 0;
  const due = Object.values(p.cards).filter((c) => isDue(c)).length;
  const todayStart = new Date(today()).getTime();
  const actsToday = Object.values(p.activity).filter((a) => (a.completedAt ?? 0) >= todayStart).length;
  const mcqToday = Object.values(p.mcq).reduce((a, m) => a + m.attempts.filter((t) => t.at >= todayStart).length, 0);
  const kwToday = Object.keys(p.keywords).length;
  const quests = [
    { label: "Complete 2 interactive activities", done: actsToday >= 2, prog: `${Math.min(actsToday, 2)}/2`, href: "/games", icon: Gamepad2 },
    premium ? { label: "Answer 10 MCQs", done: mcqToday >= 10, prog: `${Math.min(mcqToday, 10)}/10`, href: "/qbank", icon: ListChecks } : { label: "Match 12 keywords", done: kwToday >= 12, prog: `${Math.min(kwToday, 12)}/12`, href: "/keywords", icon: Puzzle },
    premium ? { label: due ? `Review ${due} due flashcards` : "No flashcards due", done: due === 0, prog: `${due} due`, href: "/flashcards?mode=due", icon: Layers } : { label: `Study ${p.dailyGoal} minutes`, done: mins >= p.dailyGoal, prog: `${mins}/${p.dailyGoal}`, href: "/lectures", icon: Flame },
  ];
  const recent = Object.entries(p.lectures).filter(([id]) => lectures.some((l) => l.id === id)).sort((a, b) => (b[1].opened ?? 0) - (a[1].opened ?? 0)).slice(0, 3);
  const days = last7();
  const maxM = Math.max(30, ...days.map((d) => p.minutes[d] ?? 0));
  const exams = p.exams.filter((e) => new Date(e.date) >= new Date(today())).sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="space-y-6" data-testid="dashboard">
      <header className="flex flex-wrap items-end gap-3">
        <div className="flex-1">
          <div className="card-tab" suppressHydrationWarning>{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</div>
          <h1 className="text-3xl font-bold sm:text-4xl">Welcome back, {name}.</h1>
          <p className="text-muted">Level {lvl.level} · {p.xp} XP · {plan} plan</p>
        </div>
        <UploadOnly><Link href="/upload" className="btn btn-primary"><Upload size={16} /> Upload lecture</Link></UploadOnly>
      </header>
      {!onboarded && <Link href="/onboarding" className="block rounded-xl bg-saffron-soft px-4 py-3 text-sm font-semibold">Finish setting up your profile (university, year, subjects) → </Link>}

      <TwinCard lectureIds={lectures.map((l) => l.id)} />
      <div className="grid gap-4 md:grid-cols-3">
        <section className="card p-5">
          <div className="card-tab">Today</div>
          <div className="mt-1 flex items-end gap-2"><span className="font-display text-4xl font-bold">{mins}</span><span className="pb-1 text-muted">/ {p.dailyGoal} min goal</span></div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-sunken"><div className="h-full bg-coral" style={{ width: `${Math.min(100, (mins / p.dailyGoal) * 100)}%` }} /></div>
          <label className="mt-3 flex items-center gap-2 text-sm text-muted">Daily goal
            <select className="input !min-h-[32px] !w-auto !py-0" value={p.dailyGoal} onChange={(e) => update((x) => { x.dailyGoal = Number(e.target.value); })}>{[15, 30, 45, 60, 90].map((m) => <option key={m} value={m}>{m} min</option>)}</select>
          </label>
        </section>
        <section className="card p-5 md:col-span-2">
          <div className="card-tab">Daily quests</div>
          <ul className="mt-2 space-y-2">
            {quests.map((q) => (
              <li key={q.label}>
                <Link href={q.href} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2 hover:bg-sunken">
                  <q.icon size={18} className={q.done ? "text-ok" : "text-muted"} />
                  <span className={`flex-1 ${q.done ? "text-muted line-through" : "font-semibold"}`}>{q.label}</span>
                  <span className="chip font-mono">{q.prog}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section>
        <div className="mb-2 flex items-center justify-between"><h2 className="text-xl font-bold">Continue studying</h2><Link href="/lectures" className="text-sm font-bold text-teal">All lectures →</Link></div>
        <div className="grid gap-3 md:grid-cols-3">
          {(recent.length ? recent.map(([id]) => lectures.find((l) => l.id === id)!) : lectures.filter((l) => l.ready).slice(0, 3)).map((l) => {
            const read = p.lectures[l.id]?.pagesRead.length ?? 0;
            return (
              <Link key={l.id} href={`/lectures/${l.id}`} className="card group p-4 hover:border-ink" data-testid={`continue-${l.id}`}>
                <span className="chip chip-teal">{l.subject}</span>
                <h3 className="mt-2 font-display text-lg font-bold leading-tight">{l.title}</h3>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-sunken"><div className="h-full bg-teal" style={{ width: `${(read / l.pageCount) * 100}%` }} /></div>
                <div className="mt-1 flex justify-between text-xs text-muted"><span>{read}/{l.pageCount} slides opened</span><ArrowRight size={14} className="transition-transform group-hover:translate-x-1" /></div>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card p-5">
          <div className="card-tab">Last 7 days</div>
          <div className="mt-3 flex h-28 items-end gap-2" role="img" aria-label="Minutes studied in the last 7 days">
            {days.map((d) => (
              <div key={d} className="flex flex-1 flex-col items-center gap-1">
                <div className="w-full rounded-t-md bg-teal" style={{ height: `${((p.minutes[d] ?? 0) / maxM) * 96}px`, minHeight: 2 }} title={`${p.minutes[d] ?? 0} min`} />
                <span className="font-mono text-[10px] text-muted" suppressHydrationWarning>{new Date(d).toLocaleDateString("en-GB", { weekday: "narrow" })}</span>
              </div>
            ))}
          </div>
          <Link href="/progress" className="mt-3 inline-block text-sm font-bold text-teal">Weekly report →</Link>
        </section>
        <section className="card p-5">
          <div className="card-tab flex items-center gap-1"><CalendarClock size={12} /> Upcoming exams</div>
          {exams.length ? (
            <ul className="mt-2 space-y-2">{exams.slice(0, 3).map((e) => <li key={e.id} className="flex justify-between rounded-lg bg-sunken px-3 py-2 text-sm"><strong>{e.title}</strong><span>{Math.ceil((new Date(e.date).getTime() - Date.now()) / 864e5)} days</span></li>)}</ul>
          ) : <p className="mt-2 text-sm text-muted">No exam dates yet. Add them in Progress → Revision calendar.</p>}
          <div className="mt-4 card-tab flex items-center gap-1"><Trophy size={12} /> Badges</div>
          <div className="mt-2 flex flex-wrap gap-1.5">{BADGES.map((b) => <span key={b.id} className={`chip ${p.badges.includes(b.id) ? "chip-saffron" : "opacity-50"}`} title={b.desc}>{b.name}</span>)}</div>
        </section>
      </div>
      <Link href="/weaknesses" className="card flex items-center gap-3 p-4 hover:border-ink"><Target className="text-coral" /><span className="flex-1"><strong>My Weaknesses</strong><br /><span className="text-sm text-muted">See exactly which topics you keep getting wrong and a focused plan to fix them.</span></span><ArrowRight size={18} /></Link>
    </div>
  );
}
