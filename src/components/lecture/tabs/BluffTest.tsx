"use client";
/** Bluff Test: a confident answer appears; the student decides to trust it or call the bluff, then opens the slide that proves it. */
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, BadgeCheck, Bot, FileSearch, RotateCcw, ShieldAlert, ThumbsUp } from "lucide-react";
import type { ClinicalMCQ, MCQ } from "@/lib/schema/lecture";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { getProgress, recordMcq } from "@/lib/progress/client";
import { bluffRound, judge, type Claim, type Verdict } from "@/lib/content/bluff";
import { UpgradePanel } from "../../ui/Upgrade";
import { useLecture } from "../context";
import { SectionTitle } from "../bits";

const SURE = ["Definitely:", "The answer is clear:", "I am 100% sure:", "Without any doubt:"];
const HEAD: Record<Verdict, string> = { caught: "You caught the bluff.", fooled: "It fooled you.", trusted: "Right to trust it. This one was true.", doubted: "This one was true." };

export function BluffTest() {
  const { lectureId, openPage, arabic, contentLang } = useLecture();
  const { t } = useLocale();
  const pool = useRef<MCQ[] | null>(null);
  const [round, setRound] = useState<Claim<MCQ>[]>([]);
  const [i, setI] = useState(0);
  const [out, setOut] = useState<Verdict[]>([]);
  const [fix, setFix] = useState<number | null>(null); // after catching a bluff: the answer the student gives instead
  const [state, setState] = useState<"intro" | "loading" | "play" | "locked" | "error" | "empty">("intro");
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { if (i > 0) top.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [i]);

  const start = useCallback(async () => {
    setState("loading");
    try {
      if (!pool.current) {
        const r = await fetch(`/api/lectures/${encodeURIComponent(lectureId)}/questions`, { cache: "no-store" });
        if (r.status === 403) return setState("locked");
        if (!r.ok) throw new Error();
        pool.current = ((await r.json()) as { mcqs?: MCQ[]; clinical?: ClinicalMCQ[] }).mcqs ?? [];
      }
      const done = getProgress().mcq, prefix = `${lectureId}:`;
      const claims = bluffRound(pool.current, new Set(Object.keys(done).filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length))));
      if (!claims.length) { pool.current = null; return setState("empty"); } // the question bank may still be generating
      setRound(claims); setI(0); setOut([]); setFix(null); setState("play");
    } catch { setState("error"); }
  }, [lectureId]);

  const c = round[i];
  const verdict = out[i];
  const call = (trust: boolean) => {
    const v = judge(c, trust);
    setOut((o) => [...o, v]);
    // what this proves about the student's knowledge goes to the Exam Twin; trusting a true claim is weak evidence, so it counts as a guess
    if (v === "fooled") recordMcq(lectureId, c.q.id, c.q.topic, { correct: false, choice: c.said, at: Date.now(), mode: "study" }, false, c.q.pages);
    if (v === "trusted") recordMcq(lectureId, c.q.id, c.q.topic, { correct: true, choice: c.said, at: Date.now(), mode: "study", confidence: "low" }, false, c.q.pages);
  };
  const repair = (o: number) => { setFix(o); recordMcq(lectureId, c.q.id, c.q.topic, { correct: o === c.q.answer, choice: o, at: Date.now(), mode: "study" }, false, c.q.pages); };
  const count = (v: Verdict) => out.filter((x) => x === v).length;
  const over = state === "play" && i >= round.length;
  const bluffs = round.filter((x) => x.bluff).length;
  const ar = c && contentLang === "ar" ? arabic?.mcqs?.find((x) => x.id === c.q.id) : undefined;
  const q = c && (ar && ar.options?.length === c.q.options.length ? { ...c.q, ...ar, answer: c.q.answer, pages: c.q.pages } : c.q);
  const shown = verdict && (verdict !== "caught" || fix !== null);

  return (
    <section data-testid="bluff-test">
      <SectionTitle kicker={t("Why not just a chatbot?")} title={t("Bluff Test")}>{t("A chatbot can sound sure even when it is wrong. Learn to catch it, with your own slide as the proof.")}</SectionTitle>
      <div ref={top} className="scroll-mt-44">
        {state === "locked" && <UpgradePanel feature="Bluff Test" />}
        {(state === "intro" || state === "loading" || state === "error" || state === "empty") && (
          <div className="bt-card bt-intro">
            <Bubble tag={t("sounds sure")}>{t("Half of my answers are wrong. Can you tell which half?")}</Bubble>
            <p className="text-muted">{t("8 confident answers about this lecture. Trust it or call the bluff. Then open the exact slide and see for yourself.")}</p>
            <button className="btn btn-primary" onClick={() => void start()} disabled={state === "loading"} data-testid="bluff-start">{state === "loading" ? t("Loading questions…") : t("Start the Bluff Test")} <ArrowRight size={16} className="rtl:rotate-180" /></button>
            {(state === "error" || state === "empty") && <p role="alert" className="text-sm text-bad">{state === "empty" ? t("No questions are ready for this yet.") : t("Could not load the questions.")}</p>}
          </div>
        )}
        {state === "play" && !over && (
          <div className="bt-card" key={i}>
            <div className="bt-top"><div className="tw-steps" aria-hidden>{round.map((_, n) => <i key={n} data-on={n < out.length || undefined} />)}</div><span className="font-mono text-sm" dir="ltr">{i + 1}/{round.length}</span></div>
            <h3 className="bt-q">{q.stem}</h3>
            <Bubble tag={t("sounds sure")} state={shown ? (c.bluff ? "bad" : "ok") : undefined}>{t(SURE[i % SURE.length])} <b>{q.options[c.said]}</b></Bubble>
            {!verdict && (
              <div className="bt-acts">
                <button className="bt-act" onClick={() => call(true)} data-testid="bluff-trust"><ThumbsUp size={20} aria-hidden /> {t("I trust it")}</button>
                <button className="bt-act bt-no" onClick={() => call(false)} data-testid="bluff-call"><ShieldAlert size={20} aria-hidden /> {t("It's bluffing")}</button>
              </div>
            )}
            {verdict === "caught" && fix === null && (
              <div className="anim-rise" role="status">
                <p className="bt-head" data-v="caught">{t("You caught the bluff.")} {t("So what is the right answer?")}</p>
                <div className="bt-opts">{q.options.map((o, n) => n !== c.said && <button key={n} onClick={() => repair(n)} data-testid={`bluff-opt-${n}`} data-right={n === c.q.answer || undefined}>{o}</button>)}</div>
              </div>
            )}
            {shown && (
              <div className="anim-rise bt-proof" role="status" data-testid="bluff-proof">
                <p className="bt-head" data-v={verdict === "doubted" || verdict === "fooled" || (fix !== null && fix !== c.q.answer) ? "fooled" : "caught"}>
                  {verdict === "caught" ? (fix === c.q.answer ? t("Caught it and fixed it.") : t("You caught the bluff, but that is not the answer either.")) : t(HEAD[verdict])}
                </p>
                <p className="bt-ans"><BadgeCheck size={20} aria-hidden /><b>{q.options[c.q.answer]}</b></p>
                {c.bluff && q.whyWrong[c.said] && <p><b>{t("Why it was a bluff:")}</b> {q.whyWrong[c.said]}</p>}
                <p>{q.explanation}</p>
                <div className="bt-slides"><span><FileSearch size={17} aria-hidden /> {t("See the proof:")}</span>{c.q.pages.slice(0, 4).map((p) => <button key={p} onClick={() => openPage(p)} data-testid="bluff-slide">{t("Slide")} {p}</button>)}</div>
                <button className="btn btn-primary" onClick={() => { setFix(null); setI(i + 1); }} data-testid="bluff-next">{i + 1 < round.length ? t("Next answer") : t("See my result")} <ArrowRight size={16} className="rtl:rotate-180" /></button>
              </div>
            )}
          </div>
        )}
        {over && (
          <div className="bt-card bt-intro anim-rise" data-testid="bluff-result">
            <p className="bt-score"><b dir="ltr">{count("caught")}/{bluffs}</b> {t("bluffs caught")}</p>
            <p className="text-lg">{count("fooled") ? <>{t("It fooled you this many times:")} <b dir="ltr">{count("fooled")}</b>. {t("In the exam, nobody will tell you. Those questions are now in your Exam Twin's rescue.")}</> : t("Nothing fooled you this time. Try again: the bluffs change every round.")}</p>
            {count("doubted") > 0 && <p className="text-muted">{t("True answers you doubted:")} <b dir="ltr">{count("doubted")}</b></p>}
            <button className="btn btn-primary" onClick={() => void start()} data-testid="bluff-again"><RotateCcw size={16} /> {t("Play another round")}</button>
          </div>
        )}
      </div>
      <p className="mt-4 text-[13px] leading-snug text-muted">{t("These answers were written by us from this lecture's question bank. They are not quotes from ChatGPT or any other product.")}</p>
    </section>
  );
}

function Bubble({ tag, state, children }: { tag: string; state?: "ok" | "bad"; children: React.ReactNode }) {
  return <div className="bt-bot" data-s={state}><span className="bt-face" aria-hidden><Bot size={24} /></span><div><em>{tag}</em><p>{children}</p></div></div>;
}
