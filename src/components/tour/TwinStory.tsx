"use client";
/** Landing section for the Exam Twin: drag the days and watch an example student's marks slip away (same memory curve as the app). */
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { GUESS, recall } from "@/lib/progress/twin-math";
import { useBi } from "./FeatureTour";
import type { Bi } from "./content";

const b = (en: string, ar: string): Bi => ({ en, ar });
// [topic, marks out of 100, memory stability in days]; stability 0 = never learned (a guess)
const TOPICS: [Bi, number, number][] = [
  [b("Urea breath test timing", "توقيت اختبار نفس اليوريا"), 14, 3],
  [b("Norovirus or rotavirus", "نوروفيروس أم روتا"), 18, 6],
  [b("Type A or type B gastritis", "التهاب المعدة أ أم ب"), 20, 11],
  [b("H. pylori virulence", "ضراوة الجرثومة الملوية"), 22, 24],
  [b("Biopsy findings", "نتائج الخزعة"), 18, 60],
  [b("MALT lymphoma", "ليمفوما مالت"), 8, 0],
];
const DNA: [Bi, number][] = [[b("Sure, but wrong", "واثق لكن مخطئ"), 41], [b("Knew it, then forgot", "عرفها ثم نسيها"), 33], [b("Misread the question", "أخطأ قراءة السؤال"), 26]];
const keep = (d: number, s: number) => (s ? GUESS + (1 - GUESS) * recall(d, s) : GUESS);

export function TwinStory() {
  const { L } = useBi();
  const [day, setDay] = useState(0);
  const score = Math.round(TOPICS.reduce((a, [, w, s]) => a + w * keep(day, s), 0));
  const c = 2 * Math.PI * 52;
  return (
    <section className="tws" aria-labelledby="tws-title" data-testid="twin-story">
      <div className="tws-in">
        <div>
          <p className="tws-kick">{L(b("New · Exam Twin", "جديد · توأم الاختبار"))}</p>
          <h2 id="tws-title">{L(b("AI can explain a slide. Only your twin knows what you will forget.", "الذكاء الاصطناعي يشرح الشريحة. توأمك وحده يعرف ما ستنساه."))}</h2>
          <p className="tws-sub">{L(b("Exam Twin is a copy of how you think, built from every answer you give. It shows what is fading, why you lose marks, and the 10 questions worth doing today.", "توأم الاختبار نسخة من طريقة تفكيرك، تُبنى من كل إجابة تقدمها. يريك ما يتلاشى، ولماذا تخسر الدرجات، والأسئلة العشرة التي تستحق وقتك اليوم."))}</p>
          <Link href="/demo/?tab=twin" className="tws-go">{L(b("Wake up my twin: 5 questions", "أيقظ توأمي: ٥ أسئلة"))}<ArrowUpRight size={20} className="rtl:-scale-x-100" /></Link>
        </div>
        <div className="tws-card">
          <div className="tws-top">
            <div className="tw-ring"><svg viewBox="0 0 120 120" aria-hidden><circle cx="60" cy="60" r="52" /><circle cx="60" cy="60" r="52" className="tw-ring-v" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} /></svg><p><b dir="ltr">{score}</b><small>{L(b("of 100", "من ١٠٠"))}</small></p></div>
            <div className="min-w-0 flex-1">
              <p className="tws-eg">{L(b("Example student", "طالب كمثال"))}</p>
              <label htmlFor="tws-day">{day === 0 ? L(b("Just finished studying", "أنهى المذاكرة الآن")) : L(b(`${day} ${day === 1 ? "day" : "days"} without review`, `${day} يومًا دون مراجعة`))}</label>
              <input id="tws-day" type="range" min={0} max={60} value={day} onChange={(e) => setDay(Number(e.target.value))} style={{ ["--v" as string]: `${(day / 60) * 100}%` }} className="fa-range" dir="ltr" data-testid="twin-story-days" />
              <p className="tws-hint">{L(b("Drag the days", "اسحب الأيام"))}</p>
            </div>
          </div>
          <ul className="tws-topics">
            {TOPICS.map(([name, , s], i) => {
              const st = !s ? "gap" : recall(day, s) < 0.85 ? "slip" : "ok";
              return <li key={i} data-st={st}><span>{L(name)}</span><em>{L(st === "ok" ? b("solid", "ثابت") : st === "slip" ? b("slipping", "يتلاشى") : b("not learned", "لم يُتعلّم"))}</em></li>;
            })}
          </ul>
          <div className="tws-dna">
            <p>{L(b("Why this student loses marks", "لماذا يخسر هذا الطالب الدرجات"))}</p>
            {DNA.map(([n, v], i) => <div key={i} className="tw-bar"><span>{L(n)}</span><b dir="ltr">{v}%</b><i><u style={{ width: `${(100 * v) / DNA[0][1]}%` }} /></i></div>)}
          </div>
        </div>
      </div>
    </section>
  );
}
