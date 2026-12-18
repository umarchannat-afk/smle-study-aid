"use client";
/** Landing section for the Exam Radar. The bars are the radar's real result for the 30-slide demo lecture (see lib/content/radar.ts). */
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { planFor } from "@/lib/content/radar";
import { useBi } from "./FeatureTour";
import type { Bi } from "./content";

const b = (en: string, ar: string): Bi => ({ en, ar });
const HEAT = [0, 2.1, 0, 12.7, 7.9, 8.5, 8.7, 4.7, 6.9, 3.7, 5.3, 7.1, 2.2, 5.1, 7.5, 3.4, 7, 4.7, 4.2, 7.6, 1.1, 7.9, 7.9, 3.2, 2.7, 36.1, 8.1, 7.1, 0, 0];
const SLIDES = HEAT.map((heat, i) => ({ n: i + 1, heat }));
const MAX = Math.max(...HEAT);
const POINTS: [Bi, Bi][] = [
  [b("Urea breath test", "اختبار نفس اليوريا"), b("underlined, and in the summary", "تحته خط وفي الملخص")],
  [b("Histology of a gastric biopsy", "الفحص النسيجي لخزعة المعدة"), b("“gold standard”", "«المعيار الذهبي»")],
  [b("Peptic ulcer", "القرحة الهضمية"), b("comes back on 4 slides", "يتكرر في ٤ شرائح")],
];

export function RadarStory() {
  const { L } = useBi();
  const [min, setMin] = useState(30);
  const plan = planFor(SLIDES, min);
  return (
    <section className="tws rds" aria-labelledby="rds-title" data-testid="radar-story">
      <div className="tws-in">
        <div>
          <p className="tws-kick">{L(b("New · Exam Radar", "جديد · رادار الاختبار"))}</p>
          <h2 id="rds-title">{L(b("Your professor already told you", "أستاذك أخبرك مسبقًا"))} <em>{L(b("what matters.", "بما يهم."))}</em></h2>
          <p className="tws-sub">{L(b("It is in the red words, the underlines, the ideas that keep coming back. Exam Radar reads those signals and tells you what to study first, even if you only have 15 minutes.", "إنه في الكلمات الحمراء وما تحته خط والأفكار التي تتكرر. يقرأ رادار الاختبار هذه الإشارات ويخبرك بما تذاكره أولًا، حتى لو كان لديك ١٥ دقيقة فقط."))}</p>
          <Link href="/demo/?tab=radar" className="tws-go">{L(b("Open the Exam Radar", "افتح رادار الاختبار"))}<ArrowUpRight size={20} className="rtl:-scale-x-100" /></Link>
        </div>
        <div className="tws-card">
          <div className="rd-head"><p className="tws-eg">{L(b("Exam in the morning. You have:", "الاختبار صباحًا. لديك:"))}</p><div className="rd-times" role="group" aria-label={L(b("Time left", "الوقت المتبقي"))}>{[15, 30, 60].map((m) => <button key={m} aria-pressed={min === m} onClick={() => setMin(m)} data-testid={`radar-story-${m}`}>{m} {L(b("min", "دقيقة"))}</button>)}</div></div>
          <p className="rd-big" aria-live="polite">{L(b("Study", "ذاكر"))} <b>{plan.slides.length}</b> {L(b("of 30 slides and cover", "من ٣٠ شريحة لتغطي"))} <b dir="ltr">{plan.share}%</b> {L(b("of the exam signals.", "من إشارات الاختبار."))}</p>
          <div><div className="rd-strip" dir="ltr" role="img" aria-label={`${L(b("Slides to study first", "الشرائح الأولى بالمذاكرة"))}: ${plan.slides.join(", ")}`}>{SLIDES.map((s) => <span key={s.n} data-on={plan.slides.includes(s.n) || undefined} title={`${L(b("Slide", "الشريحة"))} ${s.n}`}><i style={{ height: `${Math.max(4, (100 * s.heat) / MAX)}%` }} /></span>)}</div></div>
          <ul className="rds-pts">{POINTS.map(([x, y], i) => <li key={i}><b>{L(x)}</b><span>{L(y)}</span></li>)}</ul>
          <p className="bts-note">{L(b("Real result from our 30-slide demo lecture. It ranks what the slides emphasise; nobody can promise what the exam will ask.", "نتيجة حقيقية من محاضرة العرض ذات ٣٠ شريحة. يرتب ما تركز عليه الشرائح، ولا أحد يضمن ما سيأتي في الاختبار."))}</p>
        </div>
      </div>
    </section>
  );
}
