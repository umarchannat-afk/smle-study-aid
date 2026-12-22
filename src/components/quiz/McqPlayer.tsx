"use client";
import { studyHints } from "@/lib/content/study-hints";
import { informativeWhenCorrect } from "@/lib/content/medical-checks";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { NarrationPlayer } from "@/components/speech/NarrationPlayer";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Lightbulb, Flag, Bookmark, BookmarkCheck, CheckCircle2, XCircle, Timer, Send, Stethoscope, ListOrdered, Gem, Sparkles, Info, TriangleAlert, RotateCcw } from "lucide-react";
import type { ClinicalMCQ, MCQ } from "@/lib/schema/lecture";
import { recordMcq, setMissReason, update, useProgress, type MissReason } from "@/lib/progress/client";
import { suggestFocus } from "@/lib/audio/focus";
import { StudyTranslationButton } from "../lecture/StudyTranslationButton";
import { keep, recall } from "@/lib/place";
import { alignMcqNotes } from "@/lib/content/mcq-align";
import { SourcePages } from "../lecture/SourcePages";
import { OPEN_EDITION } from "@/lib/edition";

type Place = { ids: string[]; mode: "study" | "exam"; i: number; answers: Record<number, number>; conf: Record<number, Conf>; hints: Record<number, number>; submitted: boolean; flags: number[] };
const idOf = (x: QItem) => `${x.lectureId}:${x.q.id}`;
export type QItem = { lectureId: string; lectureTitle?: string; kind: "short" | "clinical"; q: MCQ | ClinicalMCQ };
type Conf = "low" | "med" | "high";
const WHY: [MissReason, string][] = [["gap", "Didn't know it"], ["misread", "Misread the question"], ["mixed", "Mixed up two things"], ["rushed", "Answered too fast"], ["changed", "Changed a right answer"]];
/** Time needed just to read the question, at a fast 400 words a minute. */
const readMs = (q: MCQ | ClinicalMCQ) => Math.max(3000, [isClinical(q) ? q.vignette : "", q.stem, ...q.options].join(" ").split(/\s+/).length * 150);
const isClinical = (q: MCQ | ClinicalMCQ): q is ClinicalMCQ => "vignette" in q;

function Highlight({ text, clues, on }: { text: string; clues: string[]; on: boolean }) {
  if (!on || !clues.length) return <>{text}</>;
  const parts: { s: string; hit: boolean }[] = [];
  let rest = text;
  while (rest) {
    let best = -1, clue = "";
    for (const c of clues) {
      const i = rest.indexOf(c);
      if (i >= 0 && (best < 0 || i < best)) { best = i; clue = c; }
    }
    if (best < 0) { parts.push({ s: rest, hit: false }); break; }
    if (best > 0) parts.push({ s: rest.slice(0, best), hit: false });
    parts.push({ s: clue, hit: true });
    rest = rest.slice(best + clue.length);
  }
  return <>{parts.map((p, i) => (p.hit ? <mark key={i} className="rounded bg-saffron-soft px-0.5 font-semibold text-ink" data-testid="clue">{p.s}</mark> : <span key={i}>{p.s}</span>))}</>;
}

export function McqPlayer({ items, initialMode = "study", timedSeconds, title, onExamDone, remember }: { /** A name for this set: its answers are kept for this tab, so a reload or a way back continues. */ remember?: string; items: QItem[]; initialMode?: "study" | "exam"; timedSeconds?: number; title?: string; onExamDone?: (score: number, total: number, seconds: number) => void }) {
  const [mode, setMode] = useState<"study" | "exam">(initialMode);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [conf, setConf] = useState<Record<number, Conf>>({});
  const [hints, setHints] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [flags, setFlags] = useState<Set<number>>(new Set());
  const [left, setLeft] = useState(timedSeconds ?? 0);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportMsg, setReportMsg] = useState("");
  const [reportDone, setReportDone] = useState(false);
  const [arabicQuestion, setArabicQuestion] = useState<{ id: string; value: Record<string, unknown> } | null>(null);
  const marks = useProgress((p) => p.qBookmarks);
  const startedAt = useMemo(() => Date.now(), []);
  const shown = useRef(0); // when this question appeared
  const first = useRef<Record<number, { c: number; fast: boolean }>>({}); // first choice: spots rushed answers and right answers that were changed

  const [ready, setReady] = useState(false);
  useEffect(() => {
    const was = remember ? recall<Place>(`mcq:${remember}`) : null;
    // the same questions in the same order; more may have been added at the end
    if (was?.ids?.length && was.ids.every((id, j) => items[j] && idOf(items[j]) === id)) {
      setMode(was.mode ?? initialMode); setI(Math.min(was.i ?? 0, items.length - 1)); setAnswers(was.answers ?? {}); setConf(was.conf ?? {});
      setHints(was.hints ?? {}); setSubmitted(!!was.submitted); setFlags(new Set(was.flags ?? []));
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (ready && remember) keep(`mcq:${remember}`, { ids: items.map(idOf), mode, i, answers, conf, hints, submitted, flags: [...flags] } satisfies Place);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, remember, items.length, mode, i, answers, conf, hints, submitted, flags]);
  const restart = (m: "study" | "exam") => { setMode(m); setAnswers({}); setSubmitted(false); setI(0); setLeft(timedSeconds ?? 0); };

  const it = items[i];
  // per-option notes re-matched to their options (AI sometimes lists them in the wrong order)
  const q = useMemo(() => (it?.q ? alignMcqNotes(it.q) : it?.q), [it?.q]);
  const chosen = answers[i];
  const { t: tr } = useLocale();
  const revealed = mode === "study" ? chosen !== undefined : submitted;
  const k = it ? `${it.lectureId}:${q.id}` : "";
  const why = useProgress((p) => p.mcq[k]?.attempts.at(-1)?.why);

  useEffect(() => { shown.current = Date.now(); }, [i, mode]);
  useEffect(() => { first.current = {}; }, [mode]);
  useEffect(() => (mode === "exam" && timedSeconds && !submitted ? suggestFocus("hyper") : undefined), [mode, timedSeconds, submitted]);

  useEffect(() => {
    if (mode !== "exam" || !timedSeconds || submitted) return;
    const t = setInterval(() => setLeft((s) => (s <= 1 ? (clearInterval(t), 0) : s - 1)), 1000);
    return () => clearInterval(t);
  }, [mode, timedSeconds, submitted]);
  useEffect(() => {
    if (mode === "exam" && timedSeconds && left === 0 && !submitted) submitExam();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left]);

  if (!it) return <div className="card p-6 text-muted" data-testid="mcq-empty">No questions match these filters.</div>;

  const displayHints = studyHints(q);
  const choose = (c: number) => {
    if (revealed) return;
    first.current[i] ??= { c, fast: Date.now() - shown.current < readMs(q) };
    setAnswers((a) => ({ ...a, [i]: c }));
    if (mode === "study") recordMcq(it.lectureId, q.id, q.topic, { correct: c === q.answer, choice: c, at: Date.now(), confidence: conf[i], mode: "study", fast: first.current[i].fast }, it.kind === "clinical", q.pages);
  };

  function submitExam() {
    setSubmitted(true);
    let score = 0;
    items.forEach((x, j) => {
      const a = answers[j];
      if (a === undefined) return;
      if (a === x.q.answer) score++;
      recordMcq(x.lectureId, x.q.id, x.q.topic, { correct: a === x.q.answer, choice: a, at: Date.now(), confidence: conf[j], mode: "exam", fast: first.current[j]?.fast, dropped: a !== x.q.answer && first.current[j]?.c === x.q.answer }, x.kind === "clinical", x.q.pages);
    });
    onExamDone?.(score, items.length, Math.round((Date.now() - startedAt) / 1000));
  }

  const examScore = items.reduce((a, x, j) => a + (answers[j] === x.q.answer ? 1 : 0), 0);
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  return (
    <div className="space-y-4" data-testid="mcq-player" data-mode={mode}>
      <div className="flex flex-wrap items-center gap-2">
        {title && <h3 className="mr-2 text-lg font-bold">{title}</h3>}
        <div className="flex rounded-xl bg-sunken p-1" role="radiogroup" aria-label="Mode">
          {(["study", "exam"] as const).map((m) => (
            <button key={m} role="radio" aria-checked={mode === m} data-testid={`mode-${m}`} disabled={submitted} onClick={() => restart(m)} className={`rounded-lg px-3 py-1.5 text-sm font-bold ${mode === m ? "bg-surface shadow" : "text-muted"}`}>
              {m === "study" ? "Study mode" : "Exam mode"}
            </button>
          ))}
        </div>
        {mode === "exam" && timedSeconds ? <span className={`chip px-2.5 py-1 text-[13px] ${left < 60 ? "chip-coral" : ""}`} data-testid="exam-timer"><Timer size={14} /> {fmt(left)}</span> : null}
        {remember && (mode === "study" || submitted) && Object.keys(answers).length > 0 && <button className="btn btn-ghost btn-sm" onClick={() => { restart(mode); setConf({}); setHints({}); first.current = {}; }} data-testid="mcq-restart"><RotateCcw size={14} /> {tr("Start again")}</button>}
        <span className="ml-auto font-mono text-base font-semibold" data-testid="mcq-counter">{i + 1}/{items.length}</span>
      </div>

      <div className="no-scrollbar flex gap-1 overflow-x-auto pb-1" aria-label="Question palette">
        {items.map((x, j) => {
          const a = answers[j];
          const st = a === undefined ? "" : (mode === "study" || submitted) ? (a === x.q.answer ? "bg-ok text-white" : "bg-bad text-white") : "bg-ink text-paper";
          return (
            <button key={j} onClick={() => setI(j)} aria-label={`Question ${j + 1}`} className={`relative grid size-10 shrink-0 place-items-center rounded-lg font-mono text-sm font-bold ${st || "bg-sunken"} ${j === i ? "ring-2 ring-teal ring-offset-1" : ""}`}>
              {j + 1}
              {flags.has(j) && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-saffron" />}
            </button>
          );
        })}
      </div>

      {submitted && mode === "exam" && (
        <div className="anim-rise card flex flex-wrap items-center gap-3 p-4" data-testid="exam-result">
          <div className="font-display text-3xl font-bold">{examScore}/{items.length}</div>
          <div className="text-muted">{Math.round((examScore / items.length) * 100)}% · {Object.keys(answers).length} answered · review every explanation below</div>
        </div>
      )}

      <article className="card p-4 sm:p-6" data-testid="mcq-question" data-qid={q.id}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className={`chip px-2.5 py-1 text-[13px] capitalize ${q.difficulty === "hard" ? "chip-coral" : q.difficulty === "medium" ? "chip-saffron" : "chip-teal"}`}>{q.difficulty}</span>
          <span className="chip px-2.5 py-1 text-[13px]">{q.topic}</span>
          {it.kind === "clinical" && <span className="chip chip-plum px-2.5 py-1 text-[13px]"><Stethoscope size={14} /> Clinical scenario</span>}
          {it.lectureTitle && <span className="chip px-2.5 py-1 text-[13px]">{it.lectureTitle}</span>}
          <div className="ml-auto flex gap-1">
            <button className="btn btn-ghost btn-sm" aria-label="Flag for review" onClick={() => setFlags((f) => { const n = new Set(f); n.has(i) ? n.delete(i) : n.add(i); return n; })}><Flag size={14} className={flags.has(i) ? "text-saffron" : ""} /></button>
            <button className="btn btn-ghost btn-sm" aria-label="Bookmark question" data-testid="q-bookmark" onClick={() => update((p) => { if (p.qBookmarks[k]) delete p.qBookmarks[k]; else p.qBookmarks[k] = true; })}>{marks[k] ? <BookmarkCheck size={14} className="text-saffron" /> : <Bookmark size={14} />}</button>
          </div>
        </div>
        <div className="mb-3">
          <StudyTranslationButton section={it.kind === "clinical" ? "clinical" : "mcq"} itemId={q.id} lectureId={it.lectureId} onTranslated={(value) => setArabicQuestion({ id: q.id, value: value as Record<string, unknown> })} />
          {arabicQuestion?.id === q.id && <div className="mt-2 space-y-2 rounded-xl bg-sunken p-3 text-right" dir="rtl" lang="ar">
            {typeof arabicQuestion.value.vignette === "string" && <p>{arabicQuestion.value.vignette}</p>}
            {typeof arabicQuestion.value.stem === "string" && <p className="font-bold">{arabicQuestion.value.stem}</p>}
            {Array.isArray(arabicQuestion.value.options) && <ol className="list-[upper-alpha] space-y-1 pr-6">{arabicQuestion.value.options.map((option, index) => <li key={index}>{String(option)}</li>)}</ol>}
            {typeof arabicQuestion.value.explanation === "string" && <p><strong>التفسير:</strong> {arabicQuestion.value.explanation}</p>}
            {typeof arabicQuestion.value.pearl === "string" && <p><strong>الفائدة السريرية:</strong> {arabicQuestion.value.pearl}</p>}
          </div>}
        </div>
        {isClinical(q) && (
          <p className="mb-4 rounded-xl border-s-4 border-plum bg-sunken px-4 py-3.5 text-[17px] leading-[1.7]" data-testid="vignette">
            <Highlight text={q.vignette} clues={q.clues} on={revealed} />
          </p>
        )}
        <p className="font-display text-lg font-bold leading-snug sm:text-xl">{q.stem}</p>
        <div className="mt-2"><NarrationPlayer compact label="Read question" texts={["vignette" in q ? (q as { vignette?: string }).vignette : undefined, q.stem, ...q.options.map((o, j) => `${"ABCD"[j]}. ${o}`)]} testid="mcq-narration" /></div>
        {revealed && <div className="mt-1"><NarrationPlayer compact label="Read explanation" texts={[`${"ABCD"[q.answer]}. ${q.options[q.answer]}`, q.explanation, ...q.whyWrong.map((w, j) => (j !== q.answer && w ? `${"ABCD"[j]}: ${w}` : undefined))]} testid="mcq-explanation-narration" /></div>}

        {!revealed && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {[0, 1].map((h) => (hints[i] ?? 0) > h ? (
              <p key={h} className="anim-rise flex w-full gap-2.5 rounded-xl border-s-4 border-saffron bg-saffron-soft px-4 py-2.5 text-[16px] leading-relaxed text-ink" data-testid={`hint-text-${h + 1}`}><Lightbulb size={18} className="mt-1 shrink-0 text-saffron" aria-hidden /><span><strong className="text-saffron">Hint {h + 1}:</strong> {displayHints[h]}</span></p>
            ) : (hints[i] ?? 0) === h ? (
              <button key={h} className="btn btn-ghost btn-sm" onClick={() => setHints((x) => ({ ...x, [i]: h + 1 }))} data-testid={`hint-${h + 1}`}><Lightbulb size={14} /> Hint {h + 1}</button>
            ) : null)}
          </div>
        )}

        <div className="mt-4 space-y-2">
          {q.options.map((o, j) => {
            const st = !revealed ? (chosen === j ? "selected" : undefined) : j === q.answer ? "correct" : j === chosen ? "wrong" : "dim";
            return (
              <div key={j}>
                <button className="option" data-state={st} data-testid={`opt-${j}`} data-correct={j === q.answer ? "true" : undefined} onClick={() => choose(j)} disabled={revealed}>
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-sunken font-mono text-sm font-bold">{String.fromCharCode(65 + j)}</span>
                  <span className="flex-1">{o}</span>
                  {revealed && j === q.answer && <CheckCircle2 size={18} className="shrink-0 text-ok" />}
                  {revealed && j === chosen && j !== q.answer && <XCircle size={18} className="shrink-0 text-bad" />}
                </button>
                {revealed && (
                  <div className={`anim-rise ms-3 mt-1.5 space-y-1.5 rounded-xl border-s-4 px-4 py-2.5 text-[16px] leading-relaxed sm:ms-11 ${j === q.answer ? "border-ok bg-ok/10" : j === chosen ? "border-bad bg-bad/10" : "border-line bg-sunken/60"}`} data-testid={`expl-${j}`}>
                    {j === q.answer ? <p dir="auto"><strong className="text-ok">{tr("Correct:")}</strong> {q.explanation}</p> : <p dir="auto"><strong className="text-bad">{tr("Why not:")}</strong> {q.whyWrong[j]}</p>}
                    {j !== q.answer && informativeWhenCorrect(q.whenCorrect?.[j], q.whyWrong[j]) && <p className="text-[15px] text-muted" dir="auto"><strong>{tr("When this answer would be correct:")}</strong> {q.whenCorrect![j]}</p>}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {!revealed && (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-[15px]">
            <span className="font-semibold text-muted">How sure are you?</span>
            {(["low", "med", "high"] as Conf[]).map((c) => (
              <button key={c} onClick={() => setConf((x) => ({ ...x, [i]: c }))} className={`min-h-10 rounded-full px-4 py-1.5 font-bold transition-colors ${conf[i] === c ? "bg-ink text-paper" : "bg-sunken hover:bg-line"}`} data-testid={`conf-${c}`}>
                {c === "low" ? "Guessing" : c === "med" ? "Fairly sure" : "Certain"}
              </button>
            ))}
          </div>
        )}

        {revealed && (
          <div className="anim-rise mt-5 space-y-3">
            {isClinical(q) && (
              <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <p className="flex items-center gap-2 font-display text-lg font-bold"><ListOrdered size={20} className="text-teal" aria-hidden /> Step-by-step clinical reasoning</p>
                <ol className="mt-3 space-y-2.5">{q.reasoning.map((r, j) => (
                  <li key={j} className="flex gap-3 text-[16px] leading-relaxed">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-teal-soft font-mono text-sm font-bold text-teal" aria-hidden>{j + 1}</span>
                    <span className="pt-0.5">{r}</span>
                  </li>
                ))}</ol>
                <p className="mt-4 flex gap-2.5 rounded-xl border-s-4 border-teal bg-teal-soft px-4 py-3 text-[16px] leading-relaxed"><Gem size={18} className="mt-1 shrink-0 text-teal" aria-hidden /><span><strong className="text-teal">Clinical pearl:</strong> {q.pearl}</span></p>
                {q.supplementary && <p className="mt-3 flex gap-2.5 rounded-xl border-s-4 border-saffron bg-saffron-soft px-4 py-3 text-[16px] leading-relaxed"><Info size={18} className="mt-1 shrink-0 text-saffron" aria-hidden /><span><strong className="text-saffron">Supplementary (not in your lecture):</strong> {q.supplementary}</span></p>}
              </div>
            )}
            <p className="flex gap-2.5 rounded-xl border-s-4 border-plum bg-plum-soft px-4 py-3 text-[16px] leading-relaxed"><Sparkles size={18} className="mt-1 shrink-0 text-plum" aria-hidden /><span><strong className="text-plum">Take-away:</strong> {q.takeaway}</span></p>
            {chosen !== undefined && chosen !== q.answer && conf[i] === "high" && <p className="flex gap-2.5 rounded-xl border-s-4 border-bad bg-coral-soft px-4 py-3 text-[16px] leading-relaxed text-bad"><TriangleAlert size={18} className="mt-1 shrink-0" aria-hidden /><span>You were certain but wrong — this is a misconception worth fixing. It has been added to My Weaknesses.</span></p>}
            {chosen !== undefined && chosen !== q.answer && (
              <div className="tw-why" role="group" aria-label={tr("Why did you miss it?")} data-testid="miss-why">
                <span>{tr("Why did you miss it?")}</span>
                {WHY.map(([id, name]) => <button key={id} type="button" aria-pressed={why === id} onClick={() => setMissReason(k, id)} data-testid={`why-${id}`}>{tr(name)}</button>)}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 text-[13.5px] text-muted">
              <span className="text-[15px] font-semibold text-ink">Source slides:</span> <SourcePages pages={q.pages} lectureId={it.lectureId} /> <span>Original BMC-style practice question — not a past-paper question.</span>
              {!OPEN_EDITION && <button className="btn btn-ghost btn-sm ml-auto" onClick={() => setReportOpen((o) => !o)} data-testid="report-question">Report a problem</button>}
            </div>
            {reportOpen && (
              reportDone ? <p className="text-[15px] text-ok">Thanks — an educator will review this question.</p> : (
                <div className="flex gap-2">
                  <input className="input" placeholder="What's wrong with this question?" value={reportMsg} onChange={(e) => setReportMsg(e.target.value)} />
                  <button className="btn btn-primary btn-sm" onClick={async () => { const r = await fetch("/api/report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lectureId: it.lectureId, itemId: q.id, kind: "question", message: reportMsg }) }); if (r.ok) setReportDone(true); }}>Send</button>
                </div>
              )
            )}
          </div>
        )}
      </article>

      <div className="flex items-center gap-2">
        <button className="btn btn-ghost" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0} data-testid="q-prev"><ChevronLeft size={16} /> Previous</button>
        {mode === "exam" && !submitted && <button className="btn btn-teal" onClick={submitExam} data-testid="exam-submit"><Send size={15} /> Submit exam</button>}
        <button className="btn btn-primary ml-auto" onClick={() => setI(Math.min(items.length - 1, i + 1))} disabled={i === items.length - 1} data-testid="q-next">Next <ChevronRight size={16} /></button>
      </div>
    </div>
  );
}
