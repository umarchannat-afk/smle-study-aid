"use client";
import { useState } from "react";
import { LectureProvider } from "@/components/lecture/context";
import { LoopPlayer } from "@/components/visuals/LoopPlayer";
import { FlashcardDeck } from "@/components/flashcards/FlashcardDeck";
import { McqPlayer, type QItem } from "@/components/quiz/McqPlayer";
import { GameLab } from "@/components/lecture/tabs/GameLab";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { games, questions, route, slides } from "./jaundice";
import { demoArabic, slideArabic, questionArabic, optionArabic, explanationArabic } from "./copy";

const sections = ["Case & slides", "Revision sheets", "Animated atlas", "25 games", "Flashcards", "Question bank", "Clinical mock exam", "Tutor preview", "Coverage & progress"] as const;
type Section = typeof sections[number];
const tutor = [
  ["Why can dark urine precede obvious jaundice?", "Conjugated pigment can enter urine before tissue discoloration is easy to see. Check urine bilirubin because color alone cannot identify the pigment.",4],
  ["How do I separate hemolysis from Gilbert syndrome?", "Both can give indirect predominance. Ask whether red cells are being destroyed: anemia with reticulocytosis and low haptoglobin supports hemolysis. Fasting-related episodes with otherwise normal results favor Gilbert syndrome.",3],
  ["Does direct predominance prove a stone?", "No. It describes the fraction. Hepatocellular dysfunction can also impair excretion. In the case, the enzyme pattern and dilated duct provide additional evidence for obstruction, but do not identify its cause.",6],
  ["Which finding changes the urgency?", "Fever and right upper quadrant pain accompanying jaundice raise concern for cholangitis. That constellation needs urgent clinical assessment.",7],
] as const;
const revisionArabic = [
  ["الملخص الرئيسي", "ينتج تكسّر الهيم البيليروبين غير المقترن، وينقله الألبومين إلى الكبد. يقترن داخل الخلايا الكبدية ثم يُطرح مع الصفراء. تساعد الكسور ونمط الإنزيمات والتصوير على تحديد موضع الخلل."],
  ["مراجعة خمس دقائق", "الارتفاع غير المباشر: افحص دلائل انحلال الدم، ثم فكّر في ضعف الاقتران إذا كانت طبيعية. الارتفاع المباشر أو المختلط: قارن ALT وALP، ثم قيّم تدفق الصفراء وتشريح القنوات."],
  ["مراجعة في 60 ثانية", "حدّد الكسر → قيّم نمط الإنزيمات → اربط النتائج بالأعراض والتصوير. لا يثبت نمط المختبر وحده سببًا محددًا."],
  ["كلمات الشرائح", slideArabic.map((s,i)=>`${i+1}. ${s[0]}`).join(" · ")],
  ["مقارنة", "انحلال الدم: ارتفاع غير مباشر مع مؤشرات دوران كريات الدم. جيلبرت: ارتفاع غير مباشر متقطع مع تعداد طبيعي. انسداد القنوات: ارتفاع مباشر ونمط ركودي."],
  ["مخطط التدفق", "تكسّر الهيم ← نقل الألبومين ← الاقتران الكبدي ← إفراز الصفراء ← الاستقلاب المعوي"],
  ["خريطة القرار", "غير مباشر ← افحص مؤشرات انحلال الدم ← فكّر في ضعف الاقتران إذا كانت طبيعية. مباشر أو مختلط ← قارن ALT وALP ← افحص تشريح القنوات عند وجود نمط ركودي."],
  ["مفتاح للتذكر", "الكسر، والإنزيم، والتدفق: حدّد كسر البيليروبين، وقيّم نمط الإصابة، ثم تحقّق من تدفق الصفراء."],
  ["فخاخ الاختبار", slideArabic[6][1]],
  ["المحرّك إلى الإجابة", "الصيام مع ارتفاع غير مباشر معزول قد يلائم جيلبرت. ارتفاع مباشر مع براز شاحب وتوسّع القناة يرجّح الانسداد."],
];
const arabicRoute = ["تكسّر الهيم", "النقل عبر الألبومين", "الاقتران في الكبد", "الإفراز في القنوات الصفراوية", "الاستقلاب في الأمعاء"];
const cards = (ar:boolean) => questions.map((q,i)=>({lectureId:"public-jaundice",id:"recall-"+i,format:"qa" as const,front:ar?questionArabic[i]:q.q,back:ar?optionArabic[q.options[q.answer]]:q.options[q.answer],explanation:ar?explanationArabic[i]:q.explanation,topic:ar?slideArabic[q.page-1][0]:slides[q.page-1][0],pages:[q.page],terms:[],clinical:q.page>=3,highlighted:false}));
const exam: QItem[] = [
  [2,"A student assesses a patient with fatigue and yellow sclerae. Hemoglobin is low, reticulocytes are elevated and the indirect bilirubin fraction predominates.","reticulocytes are elevated","indirect bilirubin fraction predominates","Impaired bile delivery"],
  [4,"A healthy student has mild scleral icterus during a fast. The bilirubin elevation is indirect, and blood counts and liver enzymes are normal.","during a fast","blood counts and liver enzymes are normal","Brisk intravascular hemolysis"],
  [6,"An adult with itching has a bilirubin of 8 mg/dL, predominantly direct. ALP is five times its upper limit. Ultrasound shows a dilated common bile duct.","predominantly direct","dilated common bile duct","Increased heme turnover"]
].map(([index,vignette,first,second,extra],i)=>{
  const q=questions[Number(index)];
  const wrongReasons=[
    ["Duct obstruction typically produces a conjugated component.","Cholestasis does not explain the red cell turnover markers.","Impaired bile flow does not explain the red cell findings."],
    ["The vignette lacks fever, pain or a cholestatic pattern.","Duct obstruction usually raises direct bilirubin.","Brisk hemolysis would usually leave evidence in the blood count or turnover markers."],
    ["Reduced conjugation causes indirect predominance.","Hemolysis does not explain duct dilation.","Increased pigment production does not cause duct dilation."]
  ][i];
  const options=[...q.options,String(extra)];
  let wrong=0;
  return {lectureId:"public-jaundice",kind:"clinical",q:{id:"case-"+i,stem:q.q,options,answer:q.answer,difficulty:"medium",topic:slides[q.page-1][0],hints:[String(first),String(second)],explanation:q.explanation,whyWrong:options.map((_,j)=>j===q.answer?"":wrongReasons[wrong++]),takeaway:q.explanation,pages:[q.page],vignette:String(vignette),reasoning:[String(first),q.explanation],clues:[String(first),String(second)],pearl:q.explanation}};
});
export function SampleLecture() {
  const { locale } = useLocale();
  const ar = locale === "ar";
  const label = (section: Section) => ar ? demoArabic.labels[section] : section;
  const shownQuestions = ar ? questions.map((q,i)=>({...q,q:questionArabic[i],options:q.options.map(o=>optionArabic[o] ?? o),explanation:explanationArabic[i]})) : questions;
  const shownCards = cards(ar);
  const [section,setSection] = useState<Section>("Case & slides");
  const [slide,setSlide] = useState(5);
  const [answers,setAnswers] = useState<Record<number,number>>({});
  const [visited,setVisited] = useState<number[]>([5]);
  const [gameAnswer,setGameAnswer] = useState<number|null>(null);
  function openPage(n:number) {
    setSlide(n-1); setSection("Case & slides");
    setVisited(old=>old.includes(n-1)?old:[...old,n-1]);
  }
  const source = (n:number) => <button className="page-ref" onClick={()=>openPage(n)}>{ar ? `${demoArabic.sourceSlide} ${n}` : `Slide ${n}`}</button>;
  const errors = questions.filter((q,i)=>i in answers && answers[i]!==q.answer);
  return <LectureProvider value={{lectureId:"public-jaundice",title:"Adult jaundice",pageCount:slides.length,diagrams:[],keywords:[],openPage,translateSection:async(sectionName,itemId)=>{
    const page = Number(itemId ?? slide + 1) - 1;
    if (sectionName === "pages" && slideArabic[page]) return {translated:{title:slideArabic[page][0],text:slideArabic[page][1]},status:"cached"};
    if (sectionName === "flashcard") { const i=Number(itemId?.replace("recall-","")); const q=questions[i]; if(q) return {translated:{...shownCards[i],lectureId:"public-jaundice"},status:"cached"}; }
    if (sectionName === "mcq" || sectionName === "clinical") { const i=Number(itemId?.replace("q-","").replace("case-","")); const q=questions[i]; if(q) return {translated:{...q,q:questionArabic[i],options:q.options.map(o=>optionArabic[o]??o),explanation:explanationArabic[i]},status:"cached"}; }
    return {translated:{},status:"cached",note:"This prepared sample uses its bundled bilingual preview."};
  }}}>
    <section className="card overflow-hidden p-5 sm:p-7" aria-labelledby="demo-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl"><span className="chip chip-teal">{ar ? demoArabic.sample : "Free interactive preview"}</span>
          <h2 id="demo-heading" className="mt-3 text-2xl font-bold sm:text-3xl" dir={ar?"rtl":"ltr"}>{ar ? demoArabic.overviewTitle : "See one lecture become a complete study session."}</h2>
          <p className="mt-2 text-muted" dir={ar?"rtl":"ltr"}>{ar ? demoArabic.overviewDescription : "This synthetic case works without an account. Explore the slides, ask the sample tutor, and try the study tools."}</p>
        </div>
        <a className="btn btn-primary" href="/signup">{ar ? "ابدأ بحسابك" : "Build a set from your lecture"}</a>
      </div>
      <div className="mt-5 grid gap-2 sm:grid-cols-3">
        {[["01", ar ? "افهم" : "Understand", ar ? "شرح مرتبط بكل شريحة" : "Slide-linked explanations"], ["02", ar ? "تدرّب" : "Practice", ar ? "أسئلة وبطاقات تفاعلية" : "Questions and flashcards"], ["03", ar ? "اسأل" : "Ask", ar ? "مدرّس يجيب من محتوى المحاضرة" : "A tutor grounded in the lecture"]].map(([n, title, text])=><div key={n} className="flex items-center gap-3 rounded-xl bg-sunken p-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-teal-soft text-sm font-bold text-teal">{n}</span><span><strong className="block">{title}</strong><span className="text-sm text-muted">{text}</span></span></div>)}
      </div>
    </section>
    <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-bold">{ar ? "استكشف أدوات العينة" : "Choose what to explore"}</h2><span className="chip">{ar ? "١–٣ دقائق" : "1–3 min"}</span></div>
    <label className="sr-only" htmlFor="demo-section">{ar ? "استكشف أدوات العينة" : "Choose a demo feature"}</label>
    <select id="demo-section" className="min-h-12 w-full rounded-xl border border-line bg-surface px-4 text-base font-semibold md:hidden" value={section} onChange={e=>setSection(e.target.value as Section)}>
      {sections.map(s=><option key={s} value={s}>{label(s)}</option>)}
    </select>
    <nav aria-label="Lecture tools" className="hidden gap-2 overflow-x-auto pb-2 md:flex">{sections.map(s=><button key={s} className={s===section?"btn btn-primary shrink-0":"btn btn-ghost shrink-0"} aria-pressed={s===section} onClick={()=>setSection(s)}>{label(s)}</button>)}</nav>
    {section==="Case & slides" && <div className="grid gap-4 lg:grid-cols-[.82fr_1.6fr]"><div className="grid content-start gap-1">{slides.map((_,i)=><button key={i} className="btn btn-ghost min-h-12 justify-start text-start" aria-pressed={slide===i} onClick={()=>openPage(i+1)}><span className="me-2 grid size-7 shrink-0 place-items-center rounded-lg bg-sunken text-xs font-bold">{i+1}</span>{ar ? slideArabic[i][0] : slides[i][0]}</button>)}</div>
      <article className="card flex flex-col justify-between gap-5 p-5 sm:p-7"><div><p className="card-tab">{ar ? `${demoArabic.sourceSlide} ${slide+1} ${demoArabic.of} ${slides.length}` : `Source slide ${slide+1} of ${slides.length}`}</p><h2 className="mt-3 text-2xl font-bold">{ar ? slideArabic[slide][0] : slides[slide][0]}</h2><p className="mt-4 text-base leading-relaxed sm:text-lg" dir={ar?"rtl":"ltr"}>{ar ? slideArabic[slide][1] : slides[slide][1]}</p></div><div className="flex flex-wrap gap-2"><button className="btn btn-ghost" disabled={slide===0} onClick={()=>openPage(slide===0?1:slide)}>{ar?demoArabic.previousSlide:"Previous slide"}</button><button className="btn btn-teal" onClick={()=>openPage((slide+1)%slides.length+1)}>{ar?demoArabic.nextSlide:"Next slide"}</button><span className="chip self-center">{ar?demoArabic.synthetic:"Synthetic teaching case"}</span></div></article></div>}
    {section==="Revision sheets" && (ar ? <div className="grid gap-3 sm:grid-cols-2" dir="rtl">{revisionArabic.map(([title,body])=><details key={title} className="card p-4"><summary className="cursor-pointer font-bold">{title}</summary><p className="mt-3 leading-relaxed">{body}</p></details>)}</div> : <div className="grid gap-3 sm:grid-cols-2">{[
      ["Master summary",slides.map(s=>s[1]).join(" ")],["Five-minute review",slides.slice(2,6).map(s=>s[1]).join(" ")],
      ["60-second review","Fraction → enzyme pattern → anatomy. Indirect? Compare hemolysis with reduced conjugation. Direct? Assess hepatocellular injury and impaired bile flow."],
      ["Slide keywords",slides.map((s,i)=>(i+1)+". "+s[0]).join(" · ")],["Comparison","Hemolysis: indirect pigment with red cell turnover. Gilbert: intermittent indirect pigment with normal counts. Obstruction: direct pigment with a cholestatic pattern."],
      ["Flowchart",route.join(" → ")],["Decision map","Indirect → check hemolysis markers → consider impaired conjugation if normal. Direct or mixed → compare ALT and ALP → assess duct anatomy if cholestatic."],
      ["Memory cue","Fraction, factory, flow: identify the fraction, assess hepatocyte injury, then investigate bile flow."],["Exam traps",slides[6][1]],["Trigger → answer","Fasting + isolated indirect rise → consider Gilbert. Direct rise + pale stool + duct dilation → suspect obstruction."]
    ].map(([title,body])=><details key={title} className="card p-4"><summary className="cursor-pointer font-bold">{title}</summary><p className="mt-3">{body}</p></details>)}</div>)}
    {section==="Animated atlas" && (ar ? <section className="card p-5 sm:p-7" dir="rtl"><p className="card-tab">{demoArabic.labels["Animated atlas"]}</p><h2 className="mt-2 text-2xl font-bold">مسار البيليروبين</h2><p className="mt-2 text-muted">تتبّع المسار من إنتاج الصباغ إلى طرحه. تختلف العلامات السريرية بحسب موضع الخلل.</p><ol className="mt-5 grid gap-3 sm:grid-cols-5">{arabicRoute.map((stage,i)=><li key={stage} className="relative rounded-xl bg-sunken p-4"><span className="grid size-8 place-items-center rounded-full bg-teal-soft font-bold text-teal">{i+1}</span><strong className="mt-3 block">{stage}</strong>{i<arabicRoute.length-1&&<span className="mt-2 block text-teal" aria-hidden>↓</span>}</li>)}</ol><p className="mt-4 text-sm text-muted">المصطلحات الطبية مثل UGT1A1 وbilirubin معروضة كما هي في المصادر العلمية.</p></section> : <LoopPlayer loop={{id:"bilirubin-pathway",title:"From heme to intestinal pigment",template:"conveyor",stages:route,caption:"Trace where increased production, impaired conjugation and reduced bile delivery interrupt the pathway.",pages:[1,2]}} />)}
    {section==="25 games" && (ar ? <ArabicGamePreview answer={gameAnswer} onAnswer={setGameAnswer} /> : <GameLab activities={games} />)}
    {section==="Flashcards" && <FlashcardDeck cards={shownCards} diagrams={[]} />}
    {section==="Clinical mock exam" && (ar ? <div className="grid gap-3" dir="rtl">{shownQuestions.slice(0,3).map((q,i)=><article key={q.q} className="card space-y-3 p-5"><p className="card-tab">الحالة السريرية {i+1}</p><h2 className="font-bold">{q.q}</h2><div className="flex flex-wrap gap-2">{q.options.map((o,j)=><button key={o} className="btn btn-ghost whitespace-normal" aria-pressed={answers[i]===j} onClick={()=>setAnswers(old=>({...old,[i]:j}))}>{o}</button>)}</div>{i in answers&&<p role="status">{answers[i]===q.answer?"إجابة صحيحة.":"راجع هذه النقطة."} {q.explanation} {source(q.page)}</p>}</article>)}</div> : <McqPlayer items={exam} initialMode="exam" timedSeconds={180} title="Jaundice case round" />)}
    {section==="Question bank" && shownQuestions.map((q,i)=><article key={q.q} className="card space-y-3 p-5" dir={ar?"rtl":"ltr"}><h2 className="font-bold">{i+1}. {q.q}</h2><div className="flex flex-wrap gap-2">{q.options.map((o,j)=><button key={o} className="btn btn-ghost min-h-11 whitespace-normal" aria-pressed={answers[i]===j} onClick={()=>setAnswers(old=>({...old,[i]:j}))}>{o}</button>)}</div>{i in answers && <p role="status">{ar?(answers[i]===q.answer?"إجابة صحيحة.":"راجع هذه النقطة."):(answers[i]===q.answer?"Correct.":"Review this one.")} {q.explanation} {source(q.page)}</p>}</article>)}
    {section==="Tutor preview" && <TutorPreview ar={ar} source={source} />}
    {section==="Coverage & progress" && <article className="card space-y-3 p-5" dir={ar?"rtl":"ltr"}><h2 className="text-xl font-bold">{ar?"مراجعة تقدمك":"Your case review"}</h2><p>{ar?`فتحت ${visited.length} من 7 شرائح · أجبت عن ${Object.keys(answers).length} من 8 أسئلة · ${Object.keys(answers).length-errors.length} إجابات صحيحة في المحاولة الأخيرة.`:`${visited.length} of 7 slides opened · ${Object.keys(answers).length} of 8 questions answered · ${Object.keys(answers).length-errors.length} correct on latest attempt.`}</p>{errors.map(q=><p key={q.q}>{ar?"راجع السؤال":"Revisit"} {q.q} {source(q.page)}</p>)}<h3 className="font-bold">{ar?"تغطية المحاضرة":"Lecture coverage"}</h3>{slides.map(([title],i)=><p key={title}>{source(i+1)} {ar?slideArabic[i][0]:title} · {games.filter(g=>g.pages.includes(i+1)).length} {ar?"نشاط مرتبط":"linked activities"}</p>)}</article>}
    <p className="rounded-xl border border-saffron/40 bg-saffron-soft/30 p-4 text-sm text-muted" dir={ar?"rtl":"ltr"}>{ar ? demoArabic.verify : "Study with confidence, verify with your slides. AI-generated material can contain errors. Check your original PDFs, faculty guidance and trusted references. Educational use only; not for clinical decisions."}</p>
  </LectureProvider>;
}

function TutorPreview({ ar, source }: { ar: boolean; source: (n:number)=>React.ReactNode }) {
  const [query,setQuery] = useState("");
  const [selected,setSelected] = useState<number | null>(null);
  const handleAsk = (value:string) => {
    setQuery(value);
    const text = value.toLowerCase();
    const i = text.includes("dark") || text.includes("urine") || text.includes("بول") ? 0 : text.includes("gilbert") || text.includes("hemol") || text.includes("انحلال") ? 1 : text.includes("stone") || text.includes("direct") || text.includes("حصاة") ? 2 : text.includes("urgent") || text.includes("fever") || text.includes("عاجل") || text.includes("حمى") ? 3 : -1;
    setSelected(i);
  };
  const prompts = ar ? demoArabic.sampleQuestions : tutor.map(([q])=>q);
  return <section className="grid gap-4 lg:grid-cols-[.9fr_1.1fr]">
    <div className="card p-5 sm:p-6"><span className="card-tab">{ar?"مدرّس المحاضرة":"LECTURE TUTOR · SAMPLE MODE"}</span><h2 className="mt-2 text-2xl font-bold">{ar?demoArabic.askTutor:"Ask a question. Get a slide-grounded explanation."}</h2><p className="mt-2 text-sm text-muted">{ar?demoArabic.tutorHint:"Pick a suggested question or type a topic. This preview matches your question to prepared teaching notes; it does not call an AI service."}</p>
      <div className="mt-4 flex flex-wrap gap-2">{prompts.map((q,i)=><button key={q} className="btn btn-ghost btn-sm !h-auto min-h-10 whitespace-normal text-start" onClick={()=>{setQuery(q);setSelected(i)}}>{q}</button>)}</div>
      <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={e=>{e.preventDefault();handleAsk(query)}}><input className="min-h-12 min-w-0 flex-1 rounded-xl border border-line bg-paper px-4" placeholder={ar?"اكتب سؤالك هنا":"Ask about bilirubin, urine, obstruction…"} value={query} onChange={e=>setQuery(e.target.value)} dir={ar?"rtl":"auto"}/><button className="btn btn-primary" type="submit">{ar?"اسأل":"Ask tutor"}</button></form>
    </div>
    <article className="card flex flex-col justify-between gap-5 bg-teal-soft/30 p-5 sm:p-6" aria-live="polite"><div><span className="chip chip-teal">{ar?"إجابة من العينة":"Prepared sample answer"}</span>{selected==null||selected<0?<><h3 className="mt-4 text-xl font-bold">{ar?"جرّب سؤالًا مقترحًا":"Try one of the suggested questions"}</h3><p className="mt-2 text-muted">{ar?"ستظهر هنا إجابة تعليمية مرتبطة بشرائح العينة.":"The preview uses prepared answers linked to this sample lecture."}</p></>:<><h3 className="mt-4 text-xl font-bold" dir={ar?"rtl":"auto"}>{prompts[selected]}</h3><p className="mt-2 leading-relaxed" dir={ar?"rtl":"auto"}>{ar?demoArabic.answers[selected]:tutor[selected][1]}</p><p className="mt-3 text-xs text-muted">{ar?"مرجع المحاضرة":"Lecture reference"} · {source(Number(tutor[selected][2]))}</p></>}</div><p className="border-t border-line pt-3 text-xs text-muted" dir={ar?"rtl":"auto"}>{ar?demoArabic.tutorDisclaimer:"Sample mode: answers come from a fixed set of prepared teaching notes. Sign in to use the lecture-aware tutor with your own material."}</p></article>
  </section>;
}

function ArabicGamePreview({ answer, onAnswer }: { answer:number|null; onAnswer:(value:number)=>void }) {
  const options = ["ارتفاع الخلايا الشبكية مع انخفاض الهابتوغلوبين", "توسّع القناة الصفراوية مع ارتفاع ALP", "ارتفاع غير مباشر معزول بعد الصيام"];
  return <section className="card p-5 sm:p-7" dir="rtl"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="card-tab">معاينة تفاعلية · من أصل 25 نوعًا</p><h2 className="mt-2 text-2xl font-bold">حدّد النمط السريري</h2><p className="mt-2 text-muted">أي نتيجة تدعم زيادة تكسّر كريات الدم الحمراء؟</p></div><span className="chip chip-teal">تدريب سريع</span></div><div className="mt-5 grid gap-2">{options.map((option,i)=><button key={option} className="btn btn-ghost min-h-12 justify-start whitespace-normal text-start" aria-pressed={answer===i} onClick={()=>onAnswer(i)}><span className="grid size-7 shrink-0 place-items-center rounded-full bg-sunken text-sm">{String.fromCharCode(65+i)}</span>{option}</button>)}</div>{answer!==null&&<p className={`mt-4 rounded-xl p-4 ${answer===0?"bg-teal-soft":"bg-saffron-soft"}`} role="status">{answer===0?"صحيح. ارتفاع الخلايا الشبكية مع انخفاض الهابتوغلوبين يدعم انحلال الدم.":"ليس هذا هو الدليل الأقوى على انحلال الدم. راجع مؤشرات تكسّر كريات الدم الحمراء."} {answer!==0&&<button className="me-2 underline" onClick={()=>onAnswer(0)}>عرض التلميح</button>}</p>}<p className="mt-4 text-sm text-muted">تتضمن النسخة الكاملة ألعابًا للتسلسل والتسمية والمقارنة والحالات السريرية، إضافةً إلى هذا النوع من الاسترجاع.</p></section>;
}
