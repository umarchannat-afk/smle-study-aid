#!/usr/bin/env node
/**
 * MedNexus visual user guides — guide_en.pdf and guide_ar.pdf
 *
 * Opens the app in headless Chromium, signs in, walks through every sidebar page, the top bar and every
 * study-guide tab of ONE prepared demo lecture, captures each screen once, finds the on-screen position of
 * each button/feature, and builds two PDFs (English, Arabic RTL) from the same screenshots with numbered
 * callouts drawn on the image and a numbered explanation list underneath.
 *
 * It never changes the app: it does not click Upload, Generate, Explain-in-depth or anything that calls AI.
 *
 * Run (app already running with `npm run dev`):
 *   npx playwright install chromium        # once
 *   node scripts/generate_guides.mjs
 * Options (environment variables):
 *   MN_URL=http://localhost:3100   MN_LECTURE=micro-gastritis-viral-ge   MN_DEMO=admin
 *   MN_EMAIL=you@x.com MN_PASSWORD=...     (instead of the demo account)
 *   MN_OUT=guides
 */
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// Use the Google Chrome already installed on this Mac (no browser download); fall back to Playwright's own.
const launch = () => chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());

const BASE = (process.env.MN_URL ?? "http://localhost:3100").replace(/\/$/, "");
const LECTURE = process.env.MN_LECTURE ?? "micro-gastritis-viral-ge";
const OUT = path.resolve(process.env.MN_OUT ?? "guides");
const VIEW = { width: 1440, height: 900 };
const L = `/lectures/${LECTURE}`;

/* ---------------------------------------------------------------------------------------------
 * Screens. Each callout: s = Playwright selector (first visible match is used; missing ones are skipped),
 * en / ar = the explanation printed under the screenshot.
 * ------------------------------------------------------------------------------------------- */
const nav = (href) => `nav[aria-label="Main"] a[href="${href}"]`;
const TOPBAR = [
  { s: ".fa-btn", en: "Focus sound: turn on study music (Hyper Focus, Deep Study, ER Mode) and set the volume.", ar: "صوت التركيز: شغّل موسيقى المذاكرة (تركيز فائق، دراسة عميقة، وضع الطوارئ) واضبط مستوى الصوت." },
  { s: '[data-testid="language-switch"]', en: "Language: switch the whole interface between English and Arabic.", ar: "اللغة: بدّل واجهة الموقع كاملة بين الإنجليزية والعربية." },
  { s: '[data-testid="plan-chip"]', en: "Your plan: shows which features your account includes.", ar: "باقتك: توضح المزايا المتاحة في حسابك." },
  { s: '[data-testid="focus-toggle"]', en: "Focus mode: hides the menus so only the study content is on screen.", ar: "وضع التركيز: يخفي القوائم لتبقى المادة الدراسية فقط على الشاشة." },
  { s: '[data-testid="theme-toggle"]', en: "Dark / light mode.", ar: "الوضع الداكن أو الفاتح." },
  { s: '[data-testid="logout"]', en: "Sign out.", ar: "تسجيل الخروج." },
];
const LECTURE_BAR = [
  { s: '[role="tablist"][aria-label]', en: "Study-guide sections: every tool for this lecture, one tab each. Scroll sideways to see them all.", ar: "أقسام الدليل الدراسي: كل أداة لهذه المحاضرة في تبويب خاص. اسحب جانبيًا لرؤيتها كلها." },
  { s: '[data-testid="open-slides"]', en: "Slides: opens the original lecture slide beside the explanation.", ar: "الشرائح: تفتح الشريحة الأصلية بجانب الشرح." },
  { s: '[data-testid="open-tutor"]', en: "Ask tutor: chat with the AI tutor about this lecture; answers cite the slide numbers.", ar: "اسأل المعلم: تحدث مع المعلم الذكي عن هذه المحاضرة، وتذكر إجاباته أرقام الشرائح." },
];
const tab = (id) => `${L}?tab=${id}`;

const SCREENS = [
  // ---------------- sidebar pages
  { id: "dashboard", url: "/dashboard", en: ["Dashboard", "Your home screen: today's study time, level and what to revise next."], ar: ["لوحة التحكم", "شاشتك الرئيسية: وقت المذاكرة اليوم ومستواك وما يجب مراجعته بعد ذلك."],
    callouts: [
      { s: nav("/dashboard"), en: "Sidebar: every part of the app. The highlighted item is the page you are on.", ar: "القائمة الجانبية: كل أقسام التطبيق، والعنصر المظلل هو الصفحة الحالية." },
      { s: nav("/lectures"), en: "My Lectures: all your lectures and their study guides.", ar: "محاضراتي: كل محاضراتك وأدلتها الدراسية." },
      { s: nav("/upload"), en: "Upload Lecture: turn a PDF, PowerPoint or Word file into a full study guide.", ar: "رفع محاضرة: حوّل ملف PDF أو PowerPoint أو Word إلى دليل دراسي كامل." },
      { s: nav("/revision"), en: "Quick Revision: short revision sheets for every lecture.", ar: "مراجعة سريعة: أوراق مراجعة قصيرة لكل محاضرة." },
      { s: nav("/flashcards"), en: "Flashcards: spaced-repetition cards from all lectures.", ar: "البطاقات: بطاقات بالتكرار المتباعد من جميع المحاضرات." },
      { s: nav("/qbank"), en: "QBank: every MCQ from every lecture, with filters.", ar: "بنك الأسئلة: كل أسئلة الاختيار من متعدد من كل المحاضرات مع فلاتر." },
      { s: nav("/twin"), en: "Exam Twin: a mock exam built like your real exam.", ar: "توأم الاختبار: اختبار تجريبي مبني مثل اختبارك الحقيقي." },
      { s: "main h1, main h2", en: "Today: your progress, streak and suggested next step.", ar: "اليوم: تقدمك وسلسلة أيامك والخطوة المقترحة التالية." },
      ...TOPBAR,
    ] },
  { id: "lectures", url: "/lectures", en: ["My Lectures", "Your lecture library. Open a lecture to see its complete study guide."], ar: ["محاضراتي", "مكتبة محاضراتك. افتح أي محاضرة لترى دليلها الدراسي الكامل."],
    callouts: [
      { s: 'main input', en: "Search your lectures by name or topic.", ar: "ابحث في محاضراتك بالاسم أو الموضوع." },
      { s: 'main select', en: "Sort: recently opened, revision priority or title.", ar: "الترتيب: الأحدث فتحًا أو أولوية المراجعة أو العنوان." },
      { s: 'main button:has-text("Bookmarked")', en: "Show only bookmarked lectures.", ar: "اعرض المحاضرات المحفوظة فقط." },
      { s: `main a[href^="/lectures/"]`, en: "A lecture card: tap to open its study guide.", ar: "بطاقة محاضرة: اضغط لفتح دليلها الدراسي." },
    ] },
  { id: "upload", url: "/upload", en: ["Upload Lecture", "Add a new lecture. The app reads every page, then builds the study guide."], ar: ["رفع محاضرة", "أضف محاضرة جديدة. يقرأ التطبيق كل صفحة ثم يبني الدليل الدراسي."],
    callouts: [
      { s: 'main h1, main h2', en: "What the upload does: reads text, tables, diagram labels and highlighted words with their slide numbers.", ar: "ماذا يفعل الرفع: يقرأ النصوص والجداول وعناوين الرسومات والكلمات المميزة مع أرقام الشرائح." },
      { s: 'main input[type="file"] >> xpath=..', en: "Choose your lecture file (PDF, PPTX, DOCX or images).", ar: "اختر ملف المحاضرة (PDF أو PPTX أو DOCX أو صور)." },
    ] },
  { id: "revision", url: "/revision", en: ["Quick Revision", "Fast revision sheets: the essentials of each lecture on one screen."], ar: ["مراجعة سريعة", "أوراق مراجعة سريعة: أساسيات كل محاضرة في شاشة واحدة."],
    callouts: [{ s: nav("/revision"), en: "Quick Revision in the sidebar.", ar: "المراجعة السريعة في القائمة الجانبية." }, { s: "main h1, main h2", en: "Pick a lecture and read its high-yield points.", ar: "اختر محاضرة واقرأ أهم نقاطها." }] },
  { id: "atlas", url: "/atlas", en: ["Animated Atlas", "Diagrams and looping animations of mechanisms from your lectures."], ar: ["الأطلس المتحرك", "رسومات ورسوم متحركة للآليات من محاضراتك."],
    callouts: [{ s: nav("/atlas"), en: "Animated Atlas in the sidebar.", ar: "الأطلس المتحرك في القائمة الجانبية." }, { s: "main h1, main h2", en: "Each animation shows a process step by step, with its source slide.", ar: "كل رسم متحرك يعرض العملية خطوة بخطوة مع شريحتها المصدر." }] },
  { id: "games", url: "/games", en: ["Game Laboratory", "Learning games made from your lectures: matching, sequences, crosswords and more."], ar: ["مختبر الألعاب", "ألعاب تعليمية من محاضراتك: توصيل وترتيب وكلمات متقاطعة وغيرها."],
    callouts: [{ s: nav("/games"), en: "Game Laboratory in the sidebar.", ar: "مختبر الألعاب في القائمة الجانبية." }, { s: "main h1, main h2", en: "Choose a game; every answer links back to its slide.", ar: "اختر لعبة، وكل إجابة مرتبطة بشريحتها." }] },
  { id: "keywords", url: "/keywords", en: ["Keyword Match", "Match high-yield keywords to their meanings, against the clock."], ar: ["مطابقة الكلمات", "طابق الكلمات المهمة مع معانيها في وقت محدد."],
    callouts: [{ s: nav("/keywords"), en: "Keyword Match in the sidebar.", ar: "مطابقة الكلمات في القائمة الجانبية." }, { s: "main h1, main h2", en: "Your score and rounds are saved.", ar: "تُحفظ نتيجتك وجولاتك." }] },
  { id: "flashcards-hub", url: "/flashcards", en: ["Flashcards", "All your flashcards in one deck, scheduled with spaced repetition."], ar: ["البطاقات", "كل بطاقاتك في مجموعة واحدة مجدولة بالتكرار المتباعد."],
    callouts: [
      { s: '[data-testid="flashcard"]', en: "The card: question on the front; tap to see the answer.", ar: "البطاقة: السؤال في الوجه الأمامي، اضغط لرؤية الإجابة." },
      { s: '[data-testid="card-hint"]', en: "Hints: two indirect hints before you reveal the answer.", ar: "التلميحات: تلميحان غير مباشرين قبل كشف الإجابة." },
      { s: '[data-testid="card-flip"]', en: "Reveal answer / show question.", ar: "اكشف الإجابة / اعرض السؤال." },
      { s: '[data-testid="deck-counter"]', en: "Where you are in the deck.", ar: "موقعك في مجموعة البطاقات." },
      { s: '[data-testid="deck-export"]', en: "Export to Anki (CSV).", ar: "تصدير إلى Anki بصيغة CSV." },
    ] },
  { id: "qbank", url: "/qbank", en: ["QBank · MCQs", "Every question from every lecture, with filters and analytics."], ar: ["بنك الأسئلة", "كل الأسئلة من كل المحاضرات مع فلاتر وتحليلات."],
    callouts: [
      { s: '[data-testid="qf-lecture"]', en: "Filter by lecture.", ar: "التصفية حسب المحاضرة." },
      { s: '[data-testid="qf-kind"]', en: "Short MCQs or clinical cases.", ar: "أسئلة قصيرة أو حالات سريرية." },
      { s: '[data-testid="qf-status"]', en: "New, wrong, bookmarked or all questions.", ar: "أسئلة جديدة أو خاطئة أو محفوظة أو الكل." },
      { s: '[data-testid="qbank-analytics"]', en: "Your accuracy by topic.", ar: "دقتك حسب الموضوع." },
      { s: '[data-testid="mcq-player"]', en: "The question player (see the MCQ page below).", ar: "مشغل الأسئلة (انظر صفحة الأسئلة أدناه)." },
    ] },
  { id: "clinical-hub", url: "/clinical", en: ["Clinical Scenarios", "SMLE-style patient vignettes from all your lectures."], ar: ["الحالات السريرية", "حالات مرضى بأسلوب اختبار الهيئة من كل محاضراتك."],
    callouts: [{ s: nav("/clinical"), en: "Clinical Scenarios in the sidebar.", ar: "الحالات السريرية في القائمة الجانبية." }, { s: '[data-testid="vignette"]', en: "The patient story: read it, then choose the best answer.", ar: "قصة المريض: اقرأها ثم اختر أفضل إجابة." }] },
  { id: "tutor-page", url: "/tutor", en: ["AI Tutor", "Ask any question about your lectures. Answers come from your slides and cite them."], ar: ["المعلم الذكي", "اسأل أي سؤال عن محاضراتك. الإجابات من شرائحك مع ذكر أرقامها."],
    callouts: [{ s: '[data-testid="tutor-input"]', en: "Type your question here.", ar: "اكتب سؤالك هنا." }, { s: '[data-testid="tutor-send"]', en: "Send.", ar: "إرسال." }, { s: '[data-testid="tutor-panel"]', en: "The conversation, with slide references.", ar: "المحادثة مع مراجع الشرائح." }] },
  { id: "twin-page", url: "/twin", en: ["Exam Twin", "A timed mock exam that copies the style and weight of your real exam."], ar: ["توأم الاختبار", "اختبار تجريبي بوقت محدد يحاكي أسلوب ووزن اختبارك الحقيقي."],
    callouts: [{ s: nav("/twin"), en: "Exam Twin in the sidebar.", ar: "توأم الاختبار في القائمة الجانبية." }, { s: '[data-testid="exam-twin"], main h1', en: "Start a mock exam and get a score report.", ar: "ابدأ اختبارًا تجريبيًا واحصل على تقرير بالنتيجة." }] },
  { id: "weaknesses-page", url: "/weaknesses", en: ["My Weaknesses", "Topics you get wrong most, so you revise the right things first."], ar: ["نقاط ضعفي", "المواضيع التي تخطئ فيها أكثر، لتراجع الأهم أولًا."],
    callouts: [{ s: nav("/weaknesses"), en: "My Weaknesses in the sidebar.", ar: "نقاط ضعفي في القائمة الجانبية." }, { s: '[data-testid="weaknesses"], main h1', en: "Weak topics ranked, each linked to its slides.", ar: "المواضيع الضعيفة مرتبة، وكل منها مرتبط بشرائحه." }] },
  { id: "smle", url: "/smle", en: ["SMLE Preparation", "Your SMLE hub: blueprint, practice and readiness."], ar: ["التحضير لاختبار الهيئة", "مركز اختبار الهيئة: المخطط والتدريب ومستوى الجاهزية."],
    callouts: [{ s: '[data-testid="smle-hub"], main h1', en: "SMLE blueprint areas and your readiness in each.", ar: "مجالات مخطط اختبار الهيئة وجاهزيتك في كل منها." }] },
  { id: "progress", url: "/progress", en: ["Progress", "Study time, mastery and streaks over time."], ar: ["التقدم", "وقت المذاكرة والإتقان وسلسلة الأيام مع الوقت."],
    callouts: [{ s: '[data-testid="progress-view"], main h1', en: "Your charts: minutes studied, questions answered and mastery per lecture.", ar: "رسومك البيانية: دقائق المذاكرة والأسئلة المجابة والإتقان لكل محاضرة." }] },
  { id: "settings", url: "/settings", en: ["Settings", "Language, voice, AI provider and account options."], ar: ["الإعدادات", "اللغة والصوت ومزود الذكاء الاصطناعي وخيارات الحساب."],
    callouts: [{ s: nav("/settings"), en: "Settings in the sidebar.", ar: "الإعدادات في القائمة الجانبية." }, { s: "main h1, main h2", en: "Choose study language, read-aloud voice and test your device.", ar: "اختر لغة المذاكرة وصوت القراءة واختبر جهازك." }] },
  { id: "focus-music", url: "/dashboard", prepare: async (p) => { await p.click(".fa-btn"); await p.waitForTimeout(600); }, en: ["Focus sound", "Background sound that helps you concentrate. It never plays by itself."], ar: ["صوت التركيز", "صوت خلفية يساعدك على التركيز، ولا يعمل إلا عندما تشغله."],
    callouts: [{ s: '[data-testid="focus-panel"]', en: "Choose a sound: Hyper Focus, Deep Study or ER Mode.", ar: "اختر الصوت: تركيز فائق أو دراسة عميقة أو وضع الطوارئ." }, { s: '[data-testid="focus-switch"]', en: "Turn the sound on or off.", ar: "شغّل الصوت أو أوقفه." }, { s: '[data-testid="focus-panel"] input[type="range"]', en: "Volume.", ar: "مستوى الصوت." }] },

  // ---------------- one lecture, every study-guide tab
  { id: "lec-overview", url: tab("overview"), en: ["Lecture: Overview", "The lecture at a glance: topics, high-yield points and where to start."], ar: ["المحاضرة: نظرة عامة", "المحاضرة بلمحة: المواضيع وأهم النقاط ومن أين تبدأ."],
    callouts: [...LECTURE_BAR, { s: '[data-testid="completion-chip"]', en: "Completion: which parts of the study guide are ready.", ar: "الاكتمال: أي أجزاء الدليل الدراسي جاهزة." }, { s: '[role="tabpanel"] h2, [role="tabpanel"] h3', en: "Overview of the lecture's topics.", ar: "نظرة عامة على مواضيع المحاضرة." }] },
  { id: "lec-radar", url: tab("radar"), en: ["Exam Radar", "Reads the professor's signals (coloured words, repeats, summaries) and tells you what to study first."], ar: ["رادار الاختبار", "يقرأ إشارات الأستاذ (الكلمات الملونة والتكرار والملخصات) ويخبرك بما تذاكره أولًا."],
    callouts: [{ s: '[data-testid="exam-radar"]', en: "Slides ranked by how likely they are to be examined.", ar: "الشرائح مرتبة حسب احتمال ورودها في الاختبار." }, { s: '[data-testid="radar-slide"]', en: "A hot slide: tap to see why it matters.", ar: "شريحة مهمة: اضغط لترى سبب أهميتها." }, { s: '[data-testid="radar-test"]', en: "Test yourself on the hottest slides.", ar: "اختبر نفسك في أهم الشرائح." }] },
  { id: "lec-slides", url: tab("slides"), en: ["Slide-by-slide", "Every slide explained: essentials, a one-paragraph summary and each sentence in 4–5 simple ways."], ar: ["شريحة بشريحة", "شرح كل شريحة: الأساسيات وملخص في فقرة وكل جملة بأربع أو خمس طرق بسيطة."],
    callouts: [
      { s: '[data-testid="slide-nav"]', en: "Move between slides, auto-advance, or show all slides.", ar: "تنقل بين الشرائح أو فعّل التقدم التلقائي أو اعرض كل الشرائح." },
      { s: '[data-testid="lecture-listen"]', en: "Listen to the whole lecture read aloud.", ar: "استمع إلى المحاضرة كاملة بصوت مسموع." },
      { s: '[data-testid="sentence"]', en: "One lecture sentence with its explanations.", ar: "جملة من المحاضرة مع شروحاتها." },
      { s: '[data-testid="sentence"] [role="tablist"]', en: "Five ways to understand it: plain words, analogy, cause → effect, patient angle, exam lens.", ar: "خمس طرق للفهم: كلمات بسيطة، تشبيه، سبب ونتيجة، من زاوية المريض، زاوية الاختبار." },
      { s: '[data-testid="why-deep"]', en: "Explain why in depth: the mechanism, with reference images and textbook links.", ar: "اشرح السبب بعمق: الآلية مع صور مرجعية وروابط للكتب." },
      { s: '[data-testid="simplify"]', en: "Simplified explanation: key words and a step-by-step chain.", ar: "شرح مبسط: الكلمات المهمة وسلسلة خطوات." },
      { s: '.page-ref', en: "Page buttons: open the original slide.", ar: "أزرار الصفحات: تفتح الشريحة الأصلية." },
      { s: '[data-testid="recall-hint"]', en: "Quick recall: answer from memory, with two hints if you are stuck.", ar: "تذكر سريع: أجب من ذاكرتك مع تلميحين إذا احتجت." },
    ] },
  { id: "lec-slide-viewer", url: tab("slides"), prepare: async (p) => { await p.click('[data-testid="open-slides"]'); await p.waitForTimeout(1500); }, en: ["Original slide viewer", "The real slide from your lecture, beside its explanation."], ar: ["عارض الشرائح الأصلية", "الشريحة الحقيقية من محاضرتك بجانب شرحها."],
    callouts: [{ s: '[data-testid="slide-viewer"] img, [data-testid="slide-viewer"] canvas', en: "The original slide picture.", ar: "صورة الشريحة الأصلية." }, { s: '[data-testid="slide-viewer"] [aria-label="Next slide"]', en: "Previous / next slide.", ar: "الشريحة السابقة / التالية." }, { s: '[data-testid="slide-viewer"] button:has-text("Explain this slide")', en: "Explain this slide: jumps to its explanation.", ar: "اشرح هذه الشريحة: ينقلك إلى شرحها." }, { s: '[data-testid="slide-viewer"] [aria-label="Close slide viewer"]', en: "Close the viewer.", ar: "إغلاق العارض." }] },
  { id: "lec-summaries", url: tab("summaries"), en: ["Summaries", "The lecture summarised in several formats: short, detailed, tables and comparisons."], ar: ["الملخصات", "ملخص المحاضرة بعدة أشكال: قصير ومفصل وجداول ومقارنات."],
    callouts: [{ s: '[data-testid="summary-panel"], [role="tabpanel"]', en: "Choose a summary style and read it.", ar: "اختر نوع الملخص واقرأه." }] },
  { id: "lec-concepts", url: tab("concepts"), en: ["Concepts & Interlinks", "Key concepts and how they connect to each other."], ar: ["المفاهيم والروابط", "المفاهيم الأساسية وكيف ترتبط ببعضها."], callouts: [{ s: '[role="tabpanel"]', en: "Each concept explained simply, with links to related ones.", ar: "شرح مبسط لكل مفهوم مع روابط للمفاهيم المرتبطة." }] },
  { id: "lec-atlas", url: tab("atlas"), en: ["Atlas & Loops", "Diagrams and looping animations for this lecture."], ar: ["الأطلس والرسوم المتحركة", "رسومات ورسوم متحركة لهذه المحاضرة."], callouts: [{ s: '[role="tabpanel"]', en: "Play an animation; each step is labelled with its slide.", ar: "شغّل الرسم المتحرك، وكل خطوة مرقمة بشريحتها." }] },
  { id: "lec-games", url: tab("games"), en: ["Game Lab", "25 learning games built from this lecture."], ar: ["مختبر الألعاب", "25 لعبة تعليمية من هذه المحاضرة."], callouts: [{ s: '[data-testid="games-grid-toggle"]', en: "Show all games as a grid.", ar: "اعرض كل الألعاب في شبكة." }, { s: '[role="tabpanel"]', en: "Play a game; answers link back to their slides.", ar: "العب، والإجابات مرتبطة بشرائحها." }] },
  { id: "lec-keywords", url: tab("keywords"), en: ["Keyword Match", "Every highlighted keyword of the lecture, as a timed matching game."], ar: ["مطابقة الكلمات", "كل الكلمات المميزة في المحاضرة كلعبة مطابقة بوقت محدد."], callouts: [{ s: '[data-testid="keyword-game"]', en: "Match each keyword with its meaning.", ar: "طابق كل كلمة مع معناها." }, { s: '[data-testid="kw-score"]', en: "Your score.", ar: "نتيجتك." }] },
  { id: "lec-flashcards", url: tab("flashcards"), en: ["Flashcards", "40 spaced-repetition cards for this lecture."], ar: ["البطاقات", "40 بطاقة بالتكرار المتباعد لهذه المحاضرة."],
    callouts: [
      { s: '[data-testid="flashcard"]', en: "The card.", ar: "البطاقة." },
      { s: '[data-testid="card-hint"]', en: "Two indirect hints.", ar: "تلميحان غير مباشرين." },
      { s: '[data-testid="card-flip"]', en: "Reveal the answer. The answer side has Page buttons that open the source slide.", ar: "اكشف الإجابة. في جهة الإجابة أزرار صفحات تفتح الشريحة المصدر." },
      { s: '[data-testid="card-prev"]', en: "Previous card.", ar: "البطاقة السابقة." },
      { s: '[data-testid="card-next"]', en: "Next card.", ar: "البطاقة التالية." },
      { s: '[data-testid="card-bookmark"]', en: "Bookmark this card.", ar: "احفظ هذه البطاقة." },
      { s: '[data-testid="deck-shuffle"]', en: "Shuffle the deck.", ar: "اخلط البطاقات." },
      { s: '[data-testid="custom-cards"]', en: "Write your own personal cards.", ar: "اكتب بطاقاتك الخاصة." },
    ] },
  { id: "lec-mcq", url: tab("mcq"), prepare: async (p) => { const o = p.locator('[data-testid="mcq-player"] .option').first(); if (await o.isVisible().catch(() => false)) { await o.click(); await p.waitForTimeout(800); } }, en: ["35 MCQs", "One-best-answer questions. After you answer, every option is explained."], ar: ["35 سؤال اختيار من متعدد", "أسئلة بإجابة واحدة صحيحة. بعد الإجابة يُشرح كل خيار."],
    callouts: [
      { s: '[data-testid="mcq-counter"]', en: "Question number and progress.", ar: "رقم السؤال والتقدم." },
      { s: '[data-testid="mcq-question"]', en: "The question.", ar: "السؤال." },
      { s: '[data-testid="mcq-player"] .option', en: "Options: green = correct, red = your wrong choice, with why each is right or wrong.", ar: "الخيارات: الأخضر صحيح والأحمر اختيارك الخاطئ، مع سبب صحة أو خطأ كل خيار." },
      { s: '[data-testid="mcq-player"] .page-ref', en: "Source slides: each question links to the slide it came from.", ar: "الشرائح المصدر: كل سؤال مرتبط بالشريحة التي جاء منها." },
      { s: '[data-testid="miss-why"]', en: "Why did you miss it? Tag the reason to track your mistakes.", ar: "لماذا أخطأت؟ حدد السبب لتتبع أخطائك." },
      { s: '[data-testid="q-bookmark"]', en: "Bookmark the question.", ar: "احفظ السؤال." },
      { s: '[data-testid="report-question"]', en: "Report a problem with the question.", ar: "أبلغ عن مشكلة في السؤال." },
      { s: '[data-testid="q-next"]', en: "Next question.", ar: "السؤال التالي." },
    ] },
  { id: "lec-clinical", url: tab("clinical"), en: ["8 Clinical cases", "Patient vignettes in SMLE style, with step-by-step reasoning after you answer."], ar: ["8 حالات سريرية", "حالات مرضى بأسلوب اختبار الهيئة مع تفكير سريري خطوة بخطوة بعد الإجابة."],
    callouts: [{ s: '[data-testid="vignette"]', en: "The patient story.", ar: "قصة المريض." }, { s: '[data-testid="mcq-question"]', en: "The question about this patient.", ar: "السؤال عن هذا المريض." }, { s: '[data-testid="mcq-player"] .option', en: "Choose the best answer.", ar: "اختر أفضل إجابة." }] },
  { id: "lec-sim", url: tab("sim"), prepare: async (p) => { const a = p.locator('[data-testid="sim-stage"] button').first(); if (await a.isVisible().catch(() => false)) { await a.click(); await p.waitForTimeout(800); } }, en: ["ER Simulator", "Manage a live patient. Every decision changes the vital signs."], ar: ["محاكي الطوارئ", "تعامل مع مريض حي، وكل قرار يغيّر العلامات الحيوية."],
    callouts: [
      { s: '[data-testid="sim-monitor"]', en: "Vitals monitor: heart rate, blood pressure, SpO₂, breathing and temperature update after each choice.", ar: "شاشة العلامات الحيوية: النبض وضغط الدم والأكسجين والتنفس والحرارة تتغير بعد كل اختيار." },
      { s: '[data-testid="sim-stage"]', en: "The stage: what is happening now and what you can do.", ar: "المرحلة: ما يحدث الآن وما يمكنك فعله." },
      { s: '[data-testid="sim-feedback"]', en: "Feedback: best step, reasonable, or critical error, with the reason.", ar: "التقييم: أفضل خطوة أو مقبولة أو خطأ خطير، مع السبب." },
      { s: '[data-testid="sim-runner"] .page-ref', en: "Why, in your lecture: page buttons open the slides behind the decision.", ar: "السبب في محاضرتك: أزرار الصفحات تفتح الشرائح المرتبطة بالقرار." },
      { s: '[data-testid="sim-next"]', en: "Next stage.", ar: "المرحلة التالية." },
    ] },
  { id: "lec-osce", url: tab("osce"), en: ["History taking (OSCE)", "Practise taking a history from a virtual patient, like an OSCE station."], ar: ["أخذ التاريخ المرضي (OSCE)", "تدرب على أخذ التاريخ المرضي من مريض افتراضي مثل محطة OSCE."], callouts: [{ s: '[data-testid="history-taking"]', en: "Pick a station and ask the patient questions.", ar: "اختر محطة واسأل المريض." }, { s: '[data-testid="osce-station"]', en: "The station brief.", ar: "وصف المحطة." }] },
  { id: "lec-saudi", url: tab("saudi"), en: ["Saudi Lens (SMLE)", "How this lecture is tested in Saudi practice and the SMLE."], ar: ["العدسة السعودية", "كيف تُختبر هذه المحاضرة في الممارسة السعودية واختبار الهيئة."], callouts: [{ s: '[data-testid="saudi-lens"]', en: "Saudi guidelines, local epidemiology and exam focus.", ar: "الإرشادات السعودية والوبائيات المحلية وتركيز الاختبار." }] },
  { id: "lec-bluff", url: tab("bluff"), en: ["Bluff Test", "Spot the fake statement hidden among true ones."], ar: ["اختبار الخدعة", "اكتشف العبارة الخاطئة المخبأة بين العبارات الصحيحة."], callouts: [{ s: '[data-testid="bluff-test"]', en: "Read the statements and call the bluff.", ar: "اقرأ العبارات واكشف الخدعة." }, { s: '[data-testid="bluff-start"]', en: "Start a round.", ar: "ابدأ جولة." }] },
  { id: "lec-twin", url: tab("twin"), en: ["Exam Twin", "A mock exam for this lecture, timed like the real one."], ar: ["توأم الاختبار", "اختبار تجريبي لهذه المحاضرة بوقت مثل الاختبار الحقيقي."], callouts: [{ s: '[data-testid="exam-twin"]', en: "Start the mock exam.", ar: "ابدأ الاختبار التجريبي." }] },
  { id: "lec-weakness", url: tab("weakness"), en: ["Weaknesses", "Your weak points in this lecture and a wrong-answer notebook."], ar: ["نقاط الضعف", "نقاط ضعفك في هذه المحاضرة ودفتر الأخطاء."], callouts: [{ s: '[data-testid="weaknesses"], [role="tabpanel"]', en: "Topics to revise, ranked.", ar: "مواضيع للمراجعة مرتبة." }, { s: '[data-testid="wrong-notebook"]', en: "Wrong-answer notebook.", ar: "دفتر الإجابات الخاطئة." }] },
  { id: "lec-final", url: tab("final"), en: ["Final Revision", "Everything you must remember the night before the exam."], ar: ["المراجعة النهائية", "كل ما يجب تذكره ليلة الاختبار."], callouts: [{ s: '[role="tabpanel"]', en: "High-yield list, traps and memory tips.", ar: "قائمة أهم النقاط والفخاخ وطرق الحفظ." }] },
  { id: "lec-numbers", url: tab("numbers"), en: ["Number Summary", "Every number in the lecture (doses, values, percentages) in one table."], ar: ["ملخص الأرقام", "كل أرقام المحاضرة (الجرعات والقيم والنسب) في جدول واحد."], callouts: [{ s: '[role="tabpanel"]', en: "Numbers with their meaning and slide.", ar: "الأرقام مع معناها وشريحتها." }] },
  { id: "lec-related", url: tab("related"), en: ["Related Lectures", "Other lectures that share topics with this one."], ar: ["محاضرات مرتبطة", "محاضرات أخرى تشترك في المواضيع مع هذه المحاضرة."], callouts: [{ s: '[role="tabpanel"]', en: "Open a related lecture.", ar: "افتح محاضرة مرتبطة." }] },
  { id: "lec-coverage", url: tab("coverage"), en: ["Coverage", "Proof that every slide and keyword is covered by the study guide."], ar: ["التغطية", "دليل على أن كل شريحة وكل كلمة مغطاة في الدليل الدراسي."], callouts: [{ s: '[data-testid="coverage-table"]', en: "Each slide and which tools cover it.", ar: "كل شريحة والأدوات التي تغطيها." }] },
  { id: "lec-tutor", url: tab("overview"), prepare: async (p) => { await p.click('[data-testid="open-tutor"]'); await p.waitForTimeout(800); }, en: ["Ask tutor (inside a lecture)", "The AI tutor knows this lecture and cites its slides."], ar: ["اسأل المعلم (داخل المحاضرة)", "المعلم الذكي يعرف هذه المحاضرة ويذكر شرائحها."],
    callouts: [{ s: '[data-testid="tutor-panel"]', en: "Tutor panel with quick actions (simpler, why, compare, draw a diagram).", ar: "لوحة المعلم مع أزرار سريعة (أبسط، لماذا، قارن، ارسم مخططًا)." }, { s: '[data-testid="tutor-input"]', en: "Type a question.", ar: "اكتب سؤالًا." }, { s: '[data-testid="tutor-send"]', en: "Send.", ar: "إرسال." }] },
  { id: "arabic-ui", url: "/dashboard", prepare: async (p) => { await p.click('[data-testid="language-switch"]'); await p.waitForTimeout(1200); }, cleanup: async (p) => { await p.click('[data-testid="language-switch"]').catch(() => {}); }, en: ["Arabic interface", "The whole app in Arabic, right to left. Study content can also be translated."], ar: ["الواجهة العربية", "التطبيق كاملًا بالعربية من اليمين إلى اليسار، ويمكن ترجمة المحتوى الدراسي أيضًا."],
    callouts: [{ s: '[data-testid="language-switch"]', en: "Tap again to return to English.", ar: "اضغط مرة أخرى للعودة إلى الإنجليزية." }, { s: 'nav[aria-label="Main"]', en: "Menu in Arabic.", ar: "القائمة بالعربية." }] },
];

/* --------------------------------------------------------------------------------------------- capture */
async function signIn(ctx) {
  const data = process.env.MN_EMAIL ? { email: process.env.MN_EMAIL, password: process.env.MN_PASSWORD ?? "" } : { demo: process.env.MN_DEMO ?? "admin" };
  const r = await ctx.request.post(`${BASE}/api/auth/login`, { data });
  if (!r.ok()) throw new Error(`Sign-in failed (${r.status()}): ${await r.text()}\nStart the app with "npm run dev" (demo accounts work only in development) or set MN_EMAIL / MN_PASSWORD.`);
}

async function settle(page) {
  await page.waitForLoadState("domcontentloaded");
  await page.waitForTimeout(1800); // lazy tabs, fonts and images
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);
}

async function boxes(page, callouts) {
  const out = [];
  for (const c of callouts) {
    const loc = page.locator(c.s);
    const n = await loc.count().catch(() => 0);
    let box = null;
    for (let i = 0; i < Math.min(n, 8) && !box; i++) {
      const el = loc.nth(i);
      if (!(await el.isVisible().catch(() => false))) continue;
      const b = await el.boundingBox().catch(() => null);
      if (b && b.width > 4 && b.height > 4 && b.y < VIEW.height - 10 && b.y + b.height > 0) box = b;
    }
    if (!box) { console.log(`   · skipped (not on screen): ${c.s}`); continue; }
    const x = Math.max(0, box.x), y = Math.max(0, box.y);
    out.push({ ...c, box: { x, y, w: Math.min(box.width, VIEW.width - x), h: Math.min(box.height, VIEW.height - y) } });
  }
  return out;
}

async function capture() {
  fs.mkdirSync(path.join(OUT, "shots"), { recursive: true });
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1.5, locale: "en-US", colorScheme: "dark" });
  await signIn(ctx);
  const page = await ctx.newPage();
  const shots = [];
  for (const s of SCREENS) {
    process.stdout.write(`• ${s.id}\n`);
    try {
      await page.goto(BASE + s.url, { waitUntil: "domcontentloaded", timeout: 45000 });
      await settle(page);
      if (s.prepare) { await s.prepare(page).catch((e) => console.log(`   · prepare step skipped: ${e.message.split("\n")[0]}`)); }
      const marks = await boxes(page, s.callouts);
      const file = path.join(OUT, "shots", `${s.id}.png`);
      await page.screenshot({ path: file });
      shots.push({ ...s, file, marks });
      if (s.cleanup) await s.cleanup(page);
    } catch (e) {
      console.log(`   ! ${s.id} failed: ${e.message.split("\n")[0]}`);
    }
  }
  await browser.close();
  return shots;
}

/* --------------------------------------------------------------------------------------------- PDF */
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const UI = {
  en: { dir: "ltr", title: "MedNexus SMLE Study Aid", sub: "Visual user guide — every feature, step by step", how: "How to read this guide: each screenshot has numbered boxes; the same numbers are explained underneath.", lecture: "Demo lecture used throughout", page: "Screen" },
  ar: { dir: "rtl", title: "ميدنكسس — مساعد مذاكرة الهيئة", sub: "دليل المستخدم المصور — كل ميزة خطوة بخطوة", how: "طريقة القراءة: في كل صورة مربعات مرقمة، وتجد شرح الأرقام نفسها تحت الصورة.", lecture: "المحاضرة التجريبية المستخدمة في الدليل", page: "الشاشة" },
};

function html(shots, lang) {
  const u = UI[lang];
  const pages = shots.map((s, i) => {
    const img = fs.readFileSync(s.file).toString("base64");
    const marks = s.marks.map((m, k) => {
      const L = (m.box.x / VIEW.width) * 100, T = (m.box.y / VIEW.height) * 100, W = (m.box.w / VIEW.width) * 100, H = (m.box.h / VIEW.height) * 100;
      return `<div class="mk" style="left:${L}%;top:${T}%;width:${W}%;height:${H}%"><span class="n">${k + 1}</span></div>`;
    }).join("");
    const list = s.marks.map((m, k) => `<li><span class="n">${k + 1}</span><span>${esc(m[lang])}</span></li>`).join("");
    return `<section class="pg"><p class="kick">${u.page} ${i + 1} / ${shots.length}</p><h2>${esc(s[lang][0])}</h2><p class="lead">${esc(s[lang][1])}</p>
      <div class="shot"><img src="data:image/png;base64,${img}">${marks}</div><ol>${list}</ol></section>`;
  }).join("");
  return `<!doctype html><html lang="${lang}" dir="${u.dir}"><head><meta charset="utf-8"><style>
  @page { size: A4; margin: 14mm 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; color: #13202b; font: 11.5pt/1.55 ${lang === "ar" ? '"Geeza Pro","Noto Naskh Arabic","Noto Sans Arabic","Arial"' : '"Helvetica Neue","Segoe UI",Arial'}, sans-serif; }
  .cover { height: 250mm; display: flex; flex-direction: column; justify-content: center; page-break-after: always; }
  .cover h1 { font-size: 30pt; margin: 0 0 6mm; color: #0a7a6f; } .cover p { font-size: 14pt; margin: 0 0 4mm; }
  .cover .box { margin-top: 10mm; padding: 5mm 6mm; border-radius: 4mm; background: #eef8f6; border: 1px solid #bfe6df; font-size: 12pt; }
  .pg { page-break-before: always; } .pg:first-of-type { page-break-before: auto; }
  .kick { margin: 0; color: #e8735a; font-size: 9pt; letter-spacing: .08em; text-transform: uppercase; font-weight: 700; }
  h2 { margin: 1mm 0 1mm; font-size: 18pt; color: #0b1a24; } .lead { margin: 0 0 4mm; color: #45535e; }
  .shot { position: relative; border-radius: 3mm; overflow: hidden; border: 1px solid #c9d3da; direction: ltr; }
  .shot img { display: block; width: 100%; }
  .mk { position: absolute; border: 2.5px solid #ff5a36; border-radius: 6px; box-shadow: 0 0 0 2px rgba(255,255,255,.75); }
  .mk .n { position: absolute; top: -11px; left: -11px; }
  .n { display: inline-grid; place-items: center; min-width: 22px; height: 22px; padding: 0 5px; border-radius: 11px; background: #ff5a36; color: #fff; font: 700 10.5pt/1 Arial, sans-serif; box-shadow: 0 1px 3px rgba(0,0,0,.35); }
  ol { list-style: none; padding: 0; margin: 4mm 0 0; display: grid; gap: 2mm; }
  li { display: flex; gap: 3mm; align-items: flex-start; page-break-inside: avoid; } li .n { flex: none; margin-top: 1px; }
  </style></head><body>
  <section class="cover"><h1>${esc(u.title)}</h1><p>${esc(u.sub)}</p><p>${esc(u.lecture)}: <b>${esc(LECTURE)}</b></p><div class="box">${esc(u.how)}</div></section>
  ${pages}</body></html>`;
}

async function pdfs(shots) {
  const browser = await launch();
  const page = await browser.newPage();
  for (const lang of ["en", "ar"]) {
    await page.setContent(html(shots, lang), { waitUntil: "load" });
    const file = path.join(OUT, `guide_${lang}.pdf`);
    await page.pdf({ path: file, format: "A4", printBackground: true });
    console.log(`✓ ${file}`);
  }
  await browser.close();
}

const shots = await capture();
fs.writeFileSync(path.join(OUT, "shots", "callouts.json"), JSON.stringify(shots.map(({ id, marks }) => ({ id, marks })), null, 1));
if (!shots.length) { console.error("No screens were captured."); process.exit(1); }
await pdfs(shots);
console.log(`Done: ${shots.length} screens. Screenshots and callout positions are in ${path.join(OUT, "shots")}.`);
