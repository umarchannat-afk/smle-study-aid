"use client";
/** Four features, about three minutes, no account and no AI call: the path to show a hackathon judge. */
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { LectureProvider } from "@/components/lecture/context";
import { ErSimulator } from "@/components/lecture/tabs/ErSimulator";
import { SaudiLens } from "@/components/lecture/tabs/SaudiLens";
import { DEMO_SIM_LECTURE, DEMO_SIMS } from "@/lib/content/demo-sim";
import { DEMO_SAUDI } from "@/lib/content/demo-saudi";
import { PulseDemo } from "@/components/pulse/ClassPulse";
import { PatientRoom } from "./PatientRoom";

const STEPS = [
  { en: "Class Pulse", ar: "نبض الصف", sayEn: "What is the whole class sure about, but wrong? Every student sends one short code in the class group. The teacher pastes the chat and knows which slide to start with tomorrow. No server, no accounts, no names.", sayAr: "ما الذي يتأكد منه الصف كله وهو مخطئ؟ يرسل كل طالب رمزًا قصيرًا في مجموعة الصف، فيلصق الأستاذ المحادثة ويعرف بأي شريحة يبدأ غدًا. دون خادم ودون حسابات ودون أسماء." },
  { en: "Arabic Patient Room", ar: "غرفة المريض العربي", sayEn: "Patients here speak Arabic and notes are written in English. This shows a student exactly which danger sign was lost on the way.", sayAr: "يتحدث المرضى هنا بالعربية وتُكتب الملاحظات بالإنجليزية. تعرض هذه الأداة للطالب أي علامة خطر ضاعت في الطريق." },
  { en: "ER simulator", ar: "محاكي الطوارئ", sayEn: "A patient built from a lecture. Every choice moves the vital signs, and unsafe choices are named.", sayAr: "مريض مبني من محاضرة. كل قرار يغيّر العلامات الحيوية، والقرارات غير الآمنة تُذكر بوضوح." },
  { en: "Saudi Lens", ar: "العدسة السعودية", sayEn: "The same lecture seen through Hajj, Ramadan, ethics and the SMLE. It supports Vision 2030: better-prepared Saudi health workers.", sayAr: "المحاضرة نفسها من منظور الحج ورمضان والأخلاقيات واختبار SMLE. تدعم رؤية 2030: كوادر صحية سعودية أفضل استعدادًا." },
];

export function JudgePath() {
  const { locale } = useLocale();
  const ar = locale === "ar";
  const [step, setStep] = useState(0);
  const [slide, setSlide] = useState<number | null>(null);
  const s = STEPS[step];
  const go = (n: number) => { setStep(n); setSlide(null); window.scrollTo({ top: 0 }); };
  return (
    <LectureProvider value={{ lectureId: DEMO_SIM_LECTURE, title: "Gastritis and viral gastroenteritis", pageCount: 28, diagrams: [], keywords: [], openPage: setSlide, translateSection: async () => ({ translated: {}, status: "cached" }) }}>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label={ar ? "الخطوات" : "Steps"}>
        {STEPS.map((x, i) => (
          <li key={x.en}><button type="button" onClick={() => go(i)} aria-current={i === step ? "step" : undefined} data-testid={`judge-${i + 1}`}
            className={`h-full min-h-[56px] w-full rounded-xl border px-2 py-2 text-[14px] font-bold sm:text-[16px] ${i === step ? "border-teal bg-teal-soft" : "border-line bg-surface hover:bg-sunken"}`}>{i + 1}. {ar ? x.ar : x.en}</button></li>
        ))}
      </ol>
      <p className="rounded-xl border-s-4 border-teal bg-surface px-4 py-3 text-[16px]">{ar ? s.sayAr : s.sayEn}</p>
      {slide !== null && <p role="status" className="rounded-xl bg-saffron-soft px-4 py-3 text-[15px]">{ar ? `هذه النقطة من الشريحة ${slide} في المحاضرة. تفتح الشرائح بعد تسجيل الدخول.` : `This point comes from slide ${slide} of the lecture. Slides open after you sign in.`}</p>}
      {step === 0 && <PulseDemo />}
      {step === 1 && <PatientRoom />}
      {step === 2 && <ErSimulator preset={DEMO_SIMS} />}
      {step === 3 && <SaudiLens preset={DEMO_SAUDI} />}
      {step < STEPS.length - 1 && <button type="button" className="btn btn-primary" onClick={() => go(step + 1)} data-testid="judge-next">{ar ? "التالي" : "Next"}: {ar ? STEPS[step + 1].ar : STEPS[step + 1].en}<ArrowRight size={16} className="rtl:rotate-180" /></button>}
    </LectureProvider>
  );
}
