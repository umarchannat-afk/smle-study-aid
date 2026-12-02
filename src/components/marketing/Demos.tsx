"use client";
/**
 * Public, no-login demos. They run the REAL study components (McqPlayer, FlashcardDeck, GameLab, LoopPlayer) on the
 * bundled synthetic jaundice lecture from /demo. No AI calls, no network requests, no private data.
 */
import { useState } from "react";
import { Lightbulb, BookOpen, Sparkles, ArrowRight } from "lucide-react";
import { LectureProvider } from "@/components/lecture/context";
import { LoopPlayer } from "@/components/visuals/LoopPlayer";
import { FlashcardDeck } from "@/components/flashcards/FlashcardDeck";
import { McqPlayer, type QItem } from "@/components/quiz/McqPlayer";
import { GameLab } from "@/components/lecture/tabs/GameLab";
import { games, questions, route, slides } from "@/app/demo/jaundice";
import { slideArabic, questionArabic, optionArabic, explanationArabic } from "@/app/demo/copy";
import { DEMO, SAMPLE_POINT, STYLE_NAMES, type Lang, type T } from "./copy";

const ARABIC_ROUTE = ["تكسّر الهيم", "النقل عبر الألبومين", "الاقتران في الكبد", "الإفراز في القنوات الصفراوية", "الاستقلاب في الأمعاء"];
const WRONG = [
  ["Haptoglobin binds free hemoglobin, not bilirubin.", "Transferrin carries iron, not bilirubin."],
  ["Unconjugated bilirubin is albumin-bound and cannot be filtered.", "Albumin-bound pigment is too large for glomerular filtration."],
  ["Obstruction raises the direct (conjugated) fraction.", "Isolated cholestasis does not explain reticulocytosis."],
];
const HINTS = [
  ["Think about solubility: unconjugated bilirubin cannot travel free in plasma.", "Which abundant plasma protein carries many poorly soluble molecules?"],
  ["Only water-soluble molecules pass the glomerular filter.", "Which fraction becomes water-soluble in the hepatocyte?"],
  ["Anemia plus reticulocytosis means red cells are being replaced quickly.", "Faster red cell destruction raises which bilirubin fraction?"],
];

/** Short MCQs with two progressive hints and a reason for every wrong option. */
function mcqItems(ar: boolean): QItem[] {
  return [0, 1, 2].map((i) => {
    const q = questions[i];
    let w = 0;
    const options = ar ? q.options.map((o) => optionArabic[o] ?? o) : q.options;
    return { lectureId: "public-jaundice", kind: "short" as const, q: {
      id: `mk-q${i}`, stem: ar ? String(questionArabic[i]) : q.q, options, answer: q.answer, difficulty: "medium" as const,
      topic: ar ? slideArabic[q.page - 1][0] : slides[q.page - 1][0], hints: HINTS[i], explanation: ar ? String(explanationArabic[i]) : q.explanation,
      whyWrong: options.map((_, j) => (j === q.answer ? "" : WRONG[i][w++])), takeaway: ar ? String(explanationArabic[i]) : q.explanation, pages: [q.page],
    } } as unknown as QItem;
  });
}
const CASE: QItem = (() => {
  const q = questions[6];
  const options = [...q.options, "Increased heme turnover"];
  const reasons = ["Reduced conjugation causes indirect predominance.", "Hemolysis does not explain duct dilation.", "Increased pigment production does not cause duct dilation."];
  let w = 0;
  return { lectureId: "public-jaundice", kind: "clinical", q: {
    id: "mk-case", stem: q.q, options, answer: q.answer, difficulty: "medium", topic: slides[5][0],
    vignette: "An adult with itching has a bilirubin of 8 mg/dL, predominantly direct. ALP is five times its upper limit, ALT twice. Ultrasound shows a dilated common bile duct.",
    hints: ["Which bilirubin fraction predominates?", "What does the ultrasound add to the enzyme pattern?"], explanation: q.explanation,
    whyWrong: options.map((_, j) => (j === q.answer ? "" : reasons[w++])), takeaway: q.explanation, pages: [6],
    reasoning: ["Direct predominance + cholestatic enzymes", "A dilated duct localises the problem downstream of the liver"], clues: ["predominantly direct", "dilated common bile duct"],
    pearl: "Jaundice with fever and right upper quadrant pain suggests cholangitis — an urgent assessment.",
  } } as unknown as QItem;
})();
const cards = (ar: boolean) => questions.slice(0, 6).map((q, i) => ({
  lectureId: "public-jaundice", id: `mk-card-${i}`, format: "qa" as const, front: ar ? String(questionArabic[i]) : q.q,
  back: ar ? (optionArabic[q.options[q.answer]] ?? q.options[q.answer]) : q.options[q.answer], explanation: ar ? String(explanationArabic[i]) : q.explanation,
  topic: ar ? slideArabic[q.page - 1][0] : slides[q.page - 1][0], pages: [q.page], terms: [], clinical: q.page >= 3, highlighted: false,
}));
const keywordGame = games.filter((g) => g.type === "keywordSentence");

/** The slide-by-slide point card, reproduced with the same structure as the app's Slides tab. */
export function ExplainCard({ lang, compact = false }: { lang: Lang; compact?: boolean }) {
  const L = (x: T) => x[lang];
  const [k, setK] = useState(0);
  const [simple, setSimple] = useState(false);
  const [deep, setDeep] = useState(false);
  return <div className={`mk-point ${compact ? "mk-point-compact" : ""}`}>
    <div className="flex items-start justify-between gap-3">
      <p className="mk-quote">{L(SAMPLE_POINT.quote)}</p>
      <span className="mk-tag shrink-0">{lang === "ar" ? "المحاضرة" : "Lecture"}</span>
    </div>
    <div className="mk-styles" role="tablist" aria-label={lang === "ar" ? "أساليب الشرح" : "Explanation styles"}>
      {STYLE_NAMES.map((s, i) => <button key={i} type="button" role="tab" aria-selected={k === i} className="mk-style" data-on={k === i ? "" : undefined} onClick={() => setK(i)}>{i + 1}. {L(s)}</button>)}
    </div>
    <p className="mk-explain" aria-live="polite">{L(SAMPLE_POINT.styles[k])}</p>
    <div className="mk-why"><Lightbulb size={18} className="mt-0.5 shrink-0 text-[#f5c451]" aria-hidden /><p><strong>{L(SAMPLE_POINT.whyLabel)}:</strong> {L(SAMPLE_POINT.why)}</p></div>
    {!compact && <>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="mk-btn mk-btn-primary mk-btn-sm" aria-expanded={deep} onClick={() => setDeep((v) => !v)}><BookOpen size={15} aria-hidden />{L(SAMPLE_POINT.deep)}</button>
        <button type="button" className="mk-btn mk-btn-ghost mk-btn-sm" aria-expanded={simple} onClick={() => setSimple((v) => !v)}><Sparkles size={15} aria-hidden />{L(SAMPLE_POINT.simple)}</button>
      </div>
      {simple && <p className="mk-note mt-3">{L(SAMPLE_POINT.simpleText)}</p>}
      {deep && <p className="mk-note mt-3">{L(SAMPLE_POINT.deepNote)}</p>}
    </>}
  </div>;
}

function SummaryDemo({ lang }: { lang: Lang }) {
  const ar = lang === "ar";
  const steps = ar ? ARABIC_ROUTE : route;
  return <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
    <div className="mk-panel">
      <p className="mk-kicker">{ar ? "مخطط تدفق" : "Flowchart"}</p>
      <h3 className="mk-h3">{ar ? "من الهيم إلى صباغ الأمعاء" : "From heme to intestinal pigment"}</h3>
      <ol className="mk-flow">{steps.map((s, i) => <li key={s}><span className="mk-flow-n">{i + 1}</span><span>{s}</span></li>)}</ol>
      <p className="mt-3 text-sm text-[var(--mk-muted)]">{ar ? "انحلال الدم يزيد الخطوة ١ · جيلبرت يُضعف الخطوة ٣ · الانسداد يوقف الخطوة ٤" : "Hemolysis overloads step 1 · Gilbert weakens step 3 · Obstruction blocks step 4"}</p>
    </div>
    <div className="grid content-start gap-4">
      <div className="mk-panel">
        <p className="mk-kicker">{ar ? "جدول مقارنة" : "Comparison table"}</p>
        <div className="overflow-x-auto"><table className="mk-table">
          <thead><tr><th></th><th>{ar ? "انحلال الدم" : "Hemolysis"}</th><th>{ar ? "الانسداد" : "Obstruction"}</th></tr></thead>
          <tbody>
            <tr><th>{ar ? "الكسر الغالب" : "Fraction"}</th><td>{ar ? "غير مباشر" : "Indirect"}</td><td>{ar ? "مباشر" : "Direct"}</td></tr>
            <tr><th>{ar ? "بيليروبين البول" : "Urine bilirubin"}</th><td>{ar ? "غائب" : "Absent"}</td><td>{ar ? "موجود غالبًا" : "Often present"}</td></tr>
            <tr><th>{ar ? "لون البراز" : "Stool"}</th><td>{ar ? "طبيعي" : "Normal"}</td><td>{ar ? "شاحب" : "Pale"}</td></tr>
          </tbody>
        </table></div>
      </div>
      <div className="mk-panel">
        <p className="mk-kicker">{ar ? "وسيلة تذكّر" : "Mnemonic"}</p>
        <p className="mk-h3">{ar ? "الكسر، المصنع، التدفق" : "Fraction, factory, flow"}</p>
        <p className="mt-1 text-sm text-[var(--mk-muted)]">{ar ? "حدّد الكسر ← قيّم الخلايا الكبدية ← تحقّق من تدفق الصفراء." : "Identify the fraction → assess the hepatocyte → check bile flow."}</p>
      </div>
    </div>
  </div>;
}

function ArabicDemo() {
  const [ar, setAr] = useState(true);
  const i = 3;
  return <div className="mk-panel">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="mk-kicker">{ar ? "معاينة الترجمة العربية" : "Arabic translation preview"}</p>
      <div className="mk-seg" role="group" aria-label="Language">
        <button type="button" aria-pressed={!ar} onClick={() => setAr(false)}>English</button>
        <button type="button" aria-pressed={ar} onClick={() => setAr(true)}>العربية</button>
      </div>
    </div>
    <div dir={ar ? "rtl" : "ltr"} lang={ar ? "ar" : "en"} className="mt-4">
      <h3 className="mk-h3">{ar ? slideArabic[i][0] : slides[i][0]}</h3>
      <p className="mt-2 text-lg leading-relaxed">{ar ? slideArabic[i][1] : slides[i][1]}</p>
    </div>
    <p className="mt-4 text-xs text-[var(--mk-muted)]">{ar ? "تبقى المصطلحات الطبية مثل UGT1A1 كما هي. الترجمة العربية في مرحلة تجريبية." : "Medical terms such as UGT1A1 are kept as-is. Arabic translation is in beta."}</p>
  </div>;
}

type Tab = keyof typeof DEMO.tabs;
const TABS: Tab[] = ["explain", "flash", "mcq", "clinical", "anim", "match", "summary", "arabic"];

export function DemoStudio({ lang }: { lang: Lang }) {
  const L = (x: T) => x[lang];
  const ar = lang === "ar";
  const [tab, setTab] = useState<Tab>("explain");
  return <LectureProvider value={{ lectureId: "public-jaundice", title: "Adult jaundice", pageCount: slides.length, diagrams: [], keywords: [], openPage: () => {}, translateSection: async () => ({ translated: {}, status: "cached", note: "Prepared sample." }) }}>
    <div className="mk-studio">
      <div className="mk-studio-tabs" role="tablist" aria-label={L(DEMO.eyebrow)}>
        {TABS.map((id) => <button key={id} type="button" role="tab" id={`demo-tab-${id}`} aria-selected={tab === id} aria-controls="demo-panel" data-on={tab === id ? "" : undefined} onClick={() => setTab(id)}>{L(DEMO.tabs[id])}</button>)}
      </div>
      <div id="demo-panel" role="tabpanel" aria-labelledby={`demo-tab-${tab}`} className="mk-studio-body" data-testid={`demo-${tab}`}>
        {tab === "explain" && <ExplainCard lang={lang} />}
        {tab === "flash" && <FlashcardDeck cards={cards(ar)} diagrams={[]} />}
        {tab === "mcq" && <McqPlayer key={lang} items={mcqItems(ar)} title={ar ? "أسئلة اليرقان" : "Jaundice MCQs"} />}
        {tab === "clinical" && <div dir="ltr" lang="en"><McqPlayer items={[CASE]} title="Clinical case: the missing pigment" />{ar && <p className="mt-2 text-sm text-[var(--mk-muted)]" dir="rtl">تُعرض هذه الحالة بالإنجليزية في العرض التجريبي.</p>}</div>}
        {tab === "anim" && (ar
          ? <div className="mk-panel"><p className="mk-kicker">الأطلس المتحرك</p><ol className="mk-flow mt-3">{ARABIC_ROUTE.map((s, i) => <li key={s}><span className="mk-flow-n">{i + 1}</span><span>{s}</span></li>)}</ol><div className="mt-4" dir="ltr"><LoopPlayer loop={{ id: "mk-loop", title: "From heme to intestinal pigment", template: "conveyor", stages: route, caption: "Play the loop to trace bilirubin through the body.", pages: [1, 2] }} /></div></div>
          : <LoopPlayer loop={{ id: "mk-loop", title: "From heme to intestinal pigment", template: "conveyor", stages: route, caption: "Play the loop and trace where hemolysis, impaired conjugation and obstruction interrupt the pathway.", pages: [1, 2] }} />)}
        {tab === "match" && <div dir="ltr" lang="en"><GameLab activities={keywordGame} /></div>}
        {tab === "summary" && <SummaryDemo lang={lang} />}
        {tab === "arabic" && <ArabicDemo />}
      </div>
      <div className="mk-studio-foot">
        <p>{L(DEMO.disclaimer)}</p>
        <a href="/demo" className="mk-link">{L(DEMO.more)} <ArrowRight size={15} className="rtl:rotate-180" aria-hidden /></a>
      </div>
    </div>
  </LectureProvider>;
}
