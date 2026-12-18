"use client";
/** Exam Radar: which slides and points the professor signals most, a plan for the time left, and a test on exactly those points. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, Clock3, Eye, Radar as RadarIcon, Target } from "lucide-react";
import type { ClinicalMCQ, MCQ, StudyContent } from "@/lib/schema/lecture";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { getProgress, useProgress } from "@/lib/progress/client";
import { buildRadar, planFor, questionsFor, type Signal } from "@/lib/content/radar";
import { McqPlayer, type QItem } from "../../quiz/McqPlayer";
import { UpgradePanel } from "../../ui/Upgrade";
import { useLecture } from "../context";
import { SectionTitle } from "../bits";

const TIMES = [15, 30, 60];
const TOP = 10;

export function ExamRadar({ study, pageText }: { study: StudyContent; pageText: { n: number; text: string }[] }) {
  const { lectureId, openPage } = useLecture();
  const { t } = useLocale();
  const radar = useMemo(() => buildRadar({ keywords: study.keywords, pages: study.pages, pageText }), [study, pageText]);
  const [minutes, setMinutes] = useState(30);
  const [shown, setShown] = useState<Set<string>>(new Set());
  const [bank, setBank] = useState<QItem[] | "locked" | null>(null);
  const [quiz, setQuiz] = useState<QItem[] | null>(null);
  const [note, setNote] = useState("");
  const mcq = useProgress((p) => p.mcq);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/lectures/${encodeURIComponent(lectureId)}/questions`, { cache: "no-store" }).then(async (r) => {
      if (!alive) return;
      if (r.status === 403) return setBank("locked");
      const j = r.ok ? ((await r.json()) as { mcqs?: MCQ[]; clinical?: ClinicalMCQ[] }) : {};
      if (alive) setBank([...(j.mcqs ?? []).map((q): QItem => ({ lectureId, kind: "short", q })), ...(j.clinical ?? []).map((q): QItem => ({ lectureId, kind: "clinical", q }))]);
    }).catch(() => { if (alive) setBank([]); });
    return () => { alive = false; };
  }, [lectureId]);

  const plan = useMemo(() => planFor(radar.slides, minutes), [radar, minutes]);
  const points = radar.points.slice(0, TOP);
  const items = Array.isArray(bank) ? bank : [];
  const links = useMemo(() => new Map(radar.points.slice(0, TOP).map((p) => [p.id, new Set(questionsFor(p, (Array.isArray(bank) ? bank : []).map((x) => x.q)).map((q) => q.id))])), [radar, bank]);
  const last = (id: string) => mcq[`${lectureId}:${id}`]?.attempts.at(-1);
  const status = (id: string) => {
    const ids = [...(links.get(id) ?? [])], a = ids.map(last).filter((x) => !!x);
    if (a.some((x) => !x.correct)) return "weak";
    return a.length && a.length >= Math.min(2, ids.length) ? "ok" : "new"; // one question often touches several points, so two are needed
  };
  const secured = points.filter((p) => status(p.id) === "ok").length;
  const max = Math.max(1, ...radar.slides.map((s) => s.heat));

  const test = useCallback(() => {
    if (bank === "locked") return setNote("locked");
    // one question per point in rank order, then a second round, skipping what was already answered right
    const done = getProgress().mcq, want: QItem[] = [], lists = points.map((p) => [...(links.get(p.id) ?? [])]);
    for (let r = 0; r < 4 && want.length < TOP; r++) for (const l of lists) {
      const x = items.find((i) => i.q.id === l[r]);
      if (x && want.length < TOP && !want.includes(x) && !done[`${lectureId}:${x.q.id}`]?.attempts.at(-1)?.correct) want.push(x);
    }
    if (!want.length) return setNote(items.length ? "You have already answered every radar question correctly." : "No questions are ready for this yet.");
    setNote(""); setQuiz(want);
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  }, [bank, items, points, links, lectureId]);

  const say = (s: Signal) => s.kind === "style" ? `${t("Marked by your professor")}: ${s.text!.split(" + ").map((x) => t(x)).join(" + ")}` : s.kind === "repeat" ? `${t("Comes back on")} ${s.n} ${t("slides")}` : s.kind === "word" ? `“${s.text}”` : t(s.kind === "summary" ? "In the summary, objectives or a case" : s.kind === "title" ? "Has its own slide title" : "A number to know");

  return (
    <section data-testid="exam-radar">
      <SectionTitle kicker={t("What will my professor ask?")} title={t("Exam Radar")}>{t("Your professor leaves signals in the slides: coloured words, repeated ideas, \"gold standard\", the summary. The radar reads them all and tells you what to study first.")}</SectionTitle>
      <div ref={top} className="scroll-mt-44 space-y-5">
        {quiz ? (
          <>
            <button className="btn btn-ghost btn-sm" onClick={() => setQuiz(null)} data-testid="radar-back"><ArrowLeft size={15} className="rtl:rotate-180" /> {t("Back to my radar")}</button>
            <McqPlayer items={quiz} title={t("Radar test")} />
          </>
        ) : !points.length ? <p className="card p-5 text-muted">{t("No clear signals were found in this lecture.")}</p> : (
          <>
            <div className="rd-card">
              <div className="rd-head"><h3><Clock3 size={20} aria-hidden /> {t("How much time do you have?")}</h3><div role="group" aria-label={t("How much time do you have?")} className="rd-times">{TIMES.map((m) => <button key={m} aria-pressed={minutes === m} onClick={() => setMinutes(m)} data-testid={`radar-${m}`}><b dir="ltr">{m}</b> {t("min")}</button>)}</div></div>
              <p className="rd-big" aria-live="polite" data-testid="radar-share">{t("Study these")} <b>{plan.slides.length}</b> {t("of")} {radar.slides.length} {t("slides. They carry")} <b dir="ltr">{plan.share}%</b> {t("of the exam signals.")}</p>
              <div className="rd-strip" dir="ltr">{radar.slides.map((s) => <button key={s.n} data-on={plan.slides.includes(s.n) || undefined} onClick={() => openPage(s.n)} title={`${t("Slide")} ${s.n}: ${s.title}`} aria-label={`${t("Slide")} ${s.n}`}><i style={{ height: `${Math.max(4, (100 * s.heat) / max)}%` }} /></button>)}</div>
              <p className="rd-axis" dir="ltr"><span>{t("Slide")} 1</span><span>{t("taller = more signals")}</span><span>{radar.slides.length}</span></p>
              <ol className="rd-slides">{plan.slides.map((n) => <li key={n}><button onClick={() => openPage(n)} data-testid="radar-slide"><b dir="ltr">{n}</b><span dir="auto">{radar.slides.find((s) => s.n === n)?.title}</span></button></li>)}</ol>
            </div>

            <div className="rd-card">
              <div className="rd-head"><h3><RadarIcon size={20} aria-hidden /> {t("Most signalled points")}</h3><span className="rd-sec"><CheckCircle2 size={17} aria-hidden /> <b dir="ltr">{secured}/{points.length}</b> {t("proved by you")}</span></div>
              <p className="text-muted">{t("Say the answer in your head first, then tap to check.")}</p>
              <ol className="rd-points">
                {points.map((p, i) => {
                  const st = status(p.id), open = shown.has(p.id);
                  return (
                    <li key={p.id} data-st={st}>
                      <button className="rd-term" aria-expanded={open} onClick={() => setShown((s) => { const x = new Set(s); if (!x.delete(p.id)) x.add(p.id); return x; })} data-testid={`radar-point-${i}`}>
                        <span className="rd-rank" dir="ltr">{i + 1}</span><b dir="auto">{p.term}</b><em>{st === "ok" ? t("proved") : st === "weak" ? t("got it wrong") : <><Eye size={15} aria-hidden /> {t("check")}</>}</em>
                      </button>
                      {open && <p className="rd-def anim-rise" dir="auto">{p.definition}</p>}
                      <div className="rd-why">{p.signals.map((s, n) => <span key={n}>{say(s)}</span>)}{p.pages.slice(0, 3).map((n) => <button key={`p${n}`} onClick={() => openPage(n)}>{t("Slide")} {n}</button>)}</div>
                    </li>
                  );
                })}
              </ol>
              <button className="btn btn-primary" onClick={test} disabled={bank === null} data-testid="radar-test"><Target size={17} /> {bank === null ? t("Loading questions…") : t("Test me on these points")}</button>
              {note && note !== "locked" && <p role="status" className="text-sm text-muted">{t(note)}</p>}
              {note === "locked" && <UpgradePanel feature="Exam Radar" />}
            </div>
          </>
        )}
        <p className="text-[13px] leading-snug text-muted">{t("The radar ranks what your slides emphasise. It has not seen your exam and cannot promise what will be asked. Use it to decide what comes first, not what to skip.")}</p>
      </div>
    </section>
  );
}
