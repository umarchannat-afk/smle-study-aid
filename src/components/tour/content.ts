/** Prepared bilingual content for the landing page and first-run tour. Static: no AI calls, no login, no translation cache. */
import type { Diagram } from "@/lib/schema/lecture";
import { route, slides } from "@/app/demo/jaundice";
import { slideArabic } from "@/app/demo/copy";

export type Bi = { en: string; ar: string };
export type FeatureId = "upload" | "generate" | "slides" | "phrases" | "concepts" | "recall" | "match" | "smle" | "revision" | "atlas" | "games" | "flashcards" | "qbank" | "clinical" | "tutor" | "arabic" | "voice" | "progress" | "ipad" | "ai";
export type Tone = "teal" | "coral" | "saffron" | "plum";
export type Feature = { id: FeatureId; tone: Tone; title: Bi; blurb: Bi; states: Bi[]; href: string };

const b = (en: string, ar: string): Bi => ({ en, ar });

export const FEATURES: Feature[] = [
  { id: "upload", tone: "teal", href: "/try/", title: b("Upload a lecture", "ارفع محاضرة"), blurb: b("Text is extracted in your browser. Clear English PDF scans and images use on-device OCR; image-heavy PowerPoint/Word pages are flagged. Arabic OCR is not supported yet.", "يُستخرج النص في متصفحك. تُقرأ صور PDF والملفات المصورة الإنجليزية الواضحة بتقنية OCR على جهازك؛ وتُعلّم صفحات PowerPoint وWord التي تعتمد على الصور للمراجعة. لا يدعم OCR اللغة العربية بعد."), states: [b("Choose a file", "اختر ملفًا"), b("Read on device", "قراءة على الجهاز"), b("Review flagged pages", "راجع الصفحات المعلّمة")] },
  { id: "generate", tone: "saffron", href: "/demo/#sample-tools", title: b("A complete guide, built for you", "دليل دراسي كامل يُبنى لك"), blurb: b("Explanations, summaries, diagrams, questions and cases are generated section by section with free AI and saved as they finish.", "تُولَّد الشروح والملخصات والمخططات والأسئلة والحالات قسمًا بعد قسم بذكاء اصطناعي مجاني، وتُحفظ فور اكتمالها."), states: [b("Generating", "قيد التوليد"), b("Partly ready", "جاهز جزئيًا"), b("Complete", "مكتمل"), b("Free quota paused", "توقف الحصة المجانية")] },
  { id: "slides", tone: "teal", href: "/dashboard", title: b("Every slide explained", "شرح كل شريحة"), blurb: b("Plain-language explanations beside the original slide, with key terms and page links.", "شرح مبسّط بجانب الشريحة الأصلية مع المصطلحات الأساسية وروابط الصفحات."), states: [b("Explained", "مشروحة"), b("Key terms", "المصطلحات")] },
  { id: "phrases", tone: "coral", href: "/dashboard", title: b("Every highlighted phrase", "كل عبارة مميّزة"), blurb: b("Bold, red, underlined and highlighted phrases from your slides are each explained on their own.", "تُشرح كل عبارة بخط عريض أو ملونة أو مسطّرة أو مظللة في شرائحك على حدة."), states: [b("Detected", "مكتشفة"), b("Explained", "مشروحة")] },
  { id: "concepts", tone: "teal", href: "/dashboard", title: b("Concepts & interlinks", "المفاهيم والروابط"), blurb: b("The hardest ideas simplified, and how they connect across the lecture.", "أصعب الأفكار مبسّطة، وكيف ترتبط ببعضها في المحاضرة."), states: [b("Concept map", "خريطة المفاهيم"), b("Simplified", "مبسّط")] },
  { id: "revision", tone: "plum", href: "/revision", title: b("Revision sheets", "ملخصات المراجعة"), blurb: b("One-page summaries, mnemonics and high-yield tables for the night before the exam.", "ملخصات من صفحة واحدة ووسائل للحفظ وجداول عالية المردود لليلة الامتحان."), states: [b("Summary", "الملخص"), b("Mnemonic", "وسيلة حفظ"), b("High-yield table", "جدول عالي المردود")] },
  { id: "atlas", tone: "coral", href: "/atlas", title: b("Animated atlas", "الأطلس المتحرك"), blurb: b("Pathways become labelled diagrams and looping animations you can pause and replay.", "تتحول المسارات إلى مخططات مُعنونة ورسوم متحركة متكررة يمكنك إيقافها وإعادتها."), states: [b("Diagram", "المخطط"), b("Animation", "الرسم المتحرك")] },
  { id: "games", tone: "saffron", href: "/games", title: b("Learning games", "ألعاب تعليمية"), blurb: b("25 quick game formats — sorting, matching, clue-by-clue cases — built from your lecture.", "٢٥ نوعًا من الألعاب السريعة — فرز ومطابقة وحالات تتكشف تدريجيًا — مبنية من محاضرتك."), states: [b("Play", "العب"), b("Feedback", "النتيجة")] },
  { id: "flashcards", tone: "teal", href: "/flashcards", title: b("Smart flashcards", "بطاقات ذكية"), blurb: b("Spaced repetition (FSRS) brings each card back just before you would forget it.", "يعيد التكرار المتباعد (FSRS) كل بطاقة قبيل أن تنساها."), states: [b("Front", "الوجه"), b("Back", "الخلف"), b("Scheduled", "الجدولة")] },
  { id: "recall", tone: "saffron", href: "/revision", title: b("Smart active recall", "الاسترجاع النشط الذكي"), blurb: b("Answers hidden until you are ready, with two hints and remembered / needs-revision tracking.", "الإجابات مخفية حتى تستعد، مع تلميحين وتتبع ما حفظته وما يحتاج إلى مراجعة."), states: [b("Question", "السؤال"), b("Hint", "تلميح"), b("Answer", "الإجابة")] },
  { id: "match", tone: "plum", href: "/keywords", title: b("Keyword match", "مطابقة الكلمات"), blurb: b("Match high-yield keywords to their meanings against the clock.", "طابق الكلمات عالية المردود مع معانيها في وقت محدد."), states: [b("Match", "طابق"), b("Matched", "تمت المطابقة")] },
  { id: "qbank", tone: "coral", href: "/qbank", title: b("Question bank", "بنك الأسئلة"), blurb: b("SMLE-style MCQs that explain why each option is wrong — and when it would be right.", "أسئلة اختيار من متعدد بأسلوب SMLE توضح سبب خطأ كل خيار — ومتى يكون صحيحًا."), states: [b("Question", "السؤال"), b("Answered", "بعد الإجابة")] },
  { id: "clinical", tone: "plum", href: "/clinical", title: b("Clinical cases", "الحالات السريرية"), blurb: b("Timed mock-exam cases that reveal clues step by step.", "حالات امتحان تجريبي موقوتة تكشف الأدلة خطوة بخطوة."), states: [b("First clue", "الدليل الأول"), b("More clues", "أدلة إضافية"), b("Diagnosis", "التشخيص")] },
  { id: "smle", tone: "saffron", href: "/smle", title: b("SMLE preparation", "التحضير لاختبار SMLE"), blurb: b("Every lecture mapped to the SMLE blueprint, with timed mock exams.", "كل محاضرة مرتبطة بمخطط اختبار SMLE مع اختبارات تجريبية موقوتة."), states: [b("Blueprint", "المخطط"), b("Mock exam", "اختبار تجريبي")] },
  { id: "tutor", tone: "teal", href: "/tutor", title: b("AI tutor that draws", "مدرّس ذكي يرسم"), blurb: b("Ask anything about your lecture. Answers cite slides and come with diagrams drawn for you.", "اسأل أي شيء عن محاضرتك. تستشهد الإجابات بالشرائح وتأتي مع مخططات مرسومة لك."), states: [b("Ask", "السؤال"), b("Answer + diagram", "الإجابة والمخطط"), b("Offline", "دون اتصال")] },
  { id: "arabic", tone: "saffron", href: "/settings", title: b("Arabic & English", "العربية والإنجليزية"), blurb: b("Switch the whole app and every lecture to Arabic, or study bilingually. Answers and medical terms stay exact.", "حوّل التطبيق وكل محاضرة إلى العربية أو ادرس بلغتين. تبقى الإجابات والمصطلحات الطبية دقيقة."), states: [b("English", "English"), b("العربية", "العربية"), b("Bilingual", "ثنائي اللغة")] },
  { id: "voice", tone: "plum", href: "/settings", title: b("Voiceover", "التعليق الصوتي"), blurb: b("Listen in English or Arabic with play, pause, speed and skip — free voices on your device.", "استمع بالإنجليزية أو العربية مع التشغيل والإيقاف والسرعة والتخطي — بأصوات مجانية على جهازك."), states: [b("English voice", "صوت إنجليزي"), b("Arabic voice", "صوت عربي")] },
  { id: "progress", tone: "coral", href: "/progress", title: b("Progress & weak spots", "التقدم ونقاط الضعف"), blurb: b("See coverage, scores and the topics to revisit today.", "اطّلع على نسبة التغطية والدرجات والمواضيع التي تحتاج إلى مراجعتها اليوم."), states: [b("Coverage", "التغطية"), b("Weak topics", "نقاط الضعف"), b("Due today", "مستحق اليوم")] },
  { id: "ipad", tone: "teal", href: "/connect", title: b("Study on your iPad", "ادرس على iPad"), blurb: b("Scan a QR code to open the app on your iPad over home Wi-Fi, then add it to your Home Screen.", "امسح رمز QR لفتح التطبيق على iPad عبر شبكة المنزل، ثم أضفه إلى الشاشة الرئيسية."), states: [b("Scan", "المسح"), b("On iPad", "على iPad")] },
  { id: "ai", tone: "plum", href: "/privacy", title: b("AI with clear consent", "ذكاء اصطناعي بموافقة واضحة"), blurb: b("The free trial explains which services process lecture text and what is retained before you agree. No paid AI route is used.", "توضح التجربة المجانية الخدمات التي تعالج نص المحاضرة ومدة الاحتفاظ به قبل موافقتك. لا تستخدم مسارات ذكاء اصطناعي مدفوعة."), states: [b("Processing details", "تفاصيل المعالجة"), b("Consent", "الموافقة"), b("Retention", "مدة الاحتفاظ")] },
];

/** Sample content (synthetic jaundice lecture shared with /demo). */
export const GAME_TYPES = ["mechanism", "hotspots", "causeEffect", "timeline", "pathway", "beforeAfter", "labeling", "keywordSentence", "memoryPairs", "sequence", "sorting", "decisionTree", "virtualLab", "identification", "buildDiagram", "clinicalDetective", "rapidFire", "crossword", "wordReconstruct", "fillBlank", "trueFalse", "spotDifference", "variableExplorer", "escapeRoom", "bossBattle"].map((t) => t.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()));
export const DEMO = {
  phrases: [{ t: b("Conjugated bilirubin", "البيليروبين المقترن"), k: "bold" }, { t: b("UGT1A1", "UGT1A1"), k: "red" }, { t: b("pale stools", "براز شاحب"), k: "underline" }],
  phraseExplain: b("Conjugated = joined to glucuronic acid by UGT1A1 in the liver. Bilirubin = yellow pigment from heme. Together: the water-soluble form that enters bile and can appear in urine [Slide 2].", "مقترن = مرتبط بحمض الغلوكورونيك بواسطة UGT1A1 في الكبد. بيليروبين = صباغ أصفر من الهيم. معًا: الشكل الذائب في الماء الذي يدخل الصفراء وقد يظهر في البول [الشريحة 2]."),
  links: [[b("Hemolysis", "انحلال الدم"), b("raises", "يرفع"), b("Unconjugated bilirubin", "البيليروبين غير المقترن")], [b("Bile duct obstruction", "انسداد القناة الصفراوية"), b("causes", "يسبب"), b("Pale stools + dark urine", "براز شاحب + بول داكن")], [b("Gilbert syndrome", "متلازمة جيلبرت"), b("reduces", "يقلل"), b("UGT1A1 activity", "نشاط UGT1A1")]] as Bi[][],
  concept: b("Think of the liver as a packing station: it wraps bilirubin (conjugation) so it can be shipped out in bile. Block the exit and the packages spill back into the blood.", "تخيّل الكبد محطة تغليف: يغلّف البيليروبين (الاقتران) لشحنه في الصفراء. إذا انسدّ المخرج ترتد الطرود إلى الدم."),
  recall: { q: b("Which bilirubin fraction appears in urine?", "أي جزء من البيليروبين يظهر في البول؟"), hint: b("It must be water-soluble…", "يجب أن يكون ذائبًا في الماء…"), a: b("Conjugated (direct) bilirubin", "البيليروبين المقترن (المباشر)") },
  pairs: [[b("UGT1A1", "UGT1A1"), b("Conjugates bilirubin", "يقرن البيليروبين")], [b("Haptoglobin", "الهابتوغلوبين"), b("Low in hemolysis", "منخفض في انحلال الدم")], [b("ALP", "الفوسفاتاز القلوية (ALP)"), b("High in cholestasis", "مرتفع في الركود الصفراوي")]] as Bi[][],
  blueprint: [{ l: b("Gastroenterology & hepatology", "الجهاز الهضمي والكبد"), v: 82 }, { l: b("Hematology", "أمراض الدم"), v: 64 }, { l: b("Clinical biochemistry", "الكيمياء الحيوية السريرية"), v: 71 }],
  mock: b("Mock exam · 40 questions · 48 min · SMLE style", "اختبار تجريبي · ٤٠ سؤالًا · ٤٨ دقيقة · بأسلوب SMLE"),
  file: "Jaundice-lecture.pdf",
  fileMeta: b("7 slides · 2 pages flagged for review", "٧ شرائح · صفحتان معلّمتان للمراجعة"),
  drop: b("Choose a PDF, PowerPoint, Word file, or image", "اختر ملف PDF أو PowerPoint أو Word أو صورة"),
  dropHint: b("Clear English PDF scans use on-device OCR · unreadable pages are flagged", "تُقرأ صور PDF الإنجليزية الواضحة على جهازك · وتُعلّم الصفحات غير المقروءة للمراجعة"),
  readDone: b("Ready to generate your study guide", "جاهز لتوليد دليلك الدراسي"),
  steps: [b("Reading slides", "قراءة الشرائح"), b("Slide explanations", "شرح الشرائح"), b("Summaries & keywords", "الملخصات والكلمات المفتاحية"), b("Diagrams & animations", "المخططات والرسوم المتحركة"), b("Questions & flashcards", "الأسئلة والبطاقات"), b("Clinical cases", "الحالات السريرية")],
  paused: b("Free daily quota reached. Generation continues on this Mac or resumes tomorrow — nothing is ever charged.", "انتهت الحصة اليومية المجانية. يستمر التوليد على جهاز Mac هذا أو يُستأنف غدًا — دون أي رسوم إطلاقًا."),
  slideTitle: b(slides[1][0], slideArabic[1][0]),
  slideText: b(slides[1][1], slideArabic[1][1]),
  explain: b("The liver makes bilirubin water-soluble by attaching glucuronic acid (UGT1A1). It then leaves in bile, and gut bacteria turn it into urobilinogen, which colours stool.", "يجعل الكبد البيليروبين ذائبًا في الماء بإضافة حمض الغلوكورونيك (UGT1A1). ثم يخرج مع الصفراء، وتحوّله بكتيريا الأمعاء إلى يوروبيلينوجين الذي يمنح البراز لونه."),
  terms: [b("UGT1A1", "UGT1A1"), b("Conjugated bilirubin", "البيليروبين المقترن"), b("Urobilinogen", "اليوروبيلينوجين")],
  termDefs: [b("Liver enzyme that conjugates bilirubin; reduced in Gilbert syndrome.", "إنزيم كبدي يقرن البيليروبين، وينخفض في متلازمة جيلبرت."), b("Water-soluble form that enters bile and can appear in urine.", "الشكل الذائب في الماء الذي يدخل الصفراء وقد يظهر في البول."), b("Made by gut bacteria; gives stool its colour.", "تصنعه بكتيريا الأمعاء، ويمنح البراز لونه.")],
  summary: [b("Heme → biliverdin → unconjugated bilirubin (bound to albumin)", "الهيم ← بيلفيردين ← بيليروبين غير مقترن (مرتبط بالألبومين)"), b("Liver: UGT1A1 conjugates it → water-soluble, enters bile", "الكبد: يقرنه إنزيم UGT1A1 ← يصبح ذائبًا في الماء ويدخل الصفراء"), b("Gut bacteria → urobilinogen → stool colour; a little reaches urine", "بكتيريا الأمعاء ← يوروبيلينوجين ← لون البراز، ويصل قليل منه إلى البول")],
  mnemonic: b("Hemolysis: LDH goes up, haptoglobin goes down — the two H-markers move in opposite directions.", "انحلال الدم: يرتفع LDH وينخفض الهابتوغلوبين — مؤشران يتحركان في اتجاهين متعاكسين."),
  table: {
    head: [b("Type", "النوع"), b("Urine bilirubin", "بيليروبين البول"), b("Stool", "البراز")],
    rows: [[b("Pre-hepatic (hemolysis)", "قبل كبدي (انحلال الدم)"), b("Absent", "غائب"), b("Normal or dark", "طبيعي أو داكن")], [b("Hepatic", "كبدي"), b("Present", "موجود"), b("Normal to pale", "طبيعي إلى شاحب")], [b("Post-hepatic (obstruction)", "بعد كبدي (انسداد)"), b("Present", "موجود"), b("Pale", "شاحب")]],
  },
  loop: { en: route, ar: ["تكسّر الهيم", "النقل بالألبومين", "الاقتران", "الإفراز الصفراوي", "الاستقلاب المعوي"] },
  game: {
    clue: b("Pale stools, dark urine and ALP five times normal. Where is the problem?", "براز شاحب وبول داكن وALP خمسة أضعاف الطبيعي. أين المشكلة؟"),
    options: [b("Pre-hepatic", "قبل كبدي"), b("Hepatic", "كبدي"), b("Post-hepatic", "بعد كبدي")],
    answer: 2,
    feedback: b("Post-hepatic (obstruction): conjugated bilirubin cannot reach the gut, so stools turn pale and it spills into urine.", "بعد كبدي (انسداد): لا يصل البيليروبين المقترن إلى الأمعاء، فيصبح البراز شاحبًا ويظهر في البول."),
  },
  card: { front: b("Which enzyme conjugates bilirubin?", "ما الإنزيم الذي يقرن البيليروبين؟"), back: b("UGT1A1 in hepatocytes (reduced in Gilbert syndrome)", "UGT1A1 في الخلايا الكبدية (ينخفض في متلازمة جيلبرت)") },
  grades: [b("Again · 1 min", "مجددًا · ١ د"), b("Hard · 6 min", "صعب · ٦ د"), b("Good · 1 day", "جيد · يوم"), b("Easy · 4 days", "سهل · ٤ أيام")],
  mcq: {
    stem: b("A urine dipstick is positive for bilirubin. Which fraction is it detecting?", "شريط فحص البول إيجابي للبيليروبين. أي جزء يكشفه؟"),
    options: [b("Conjugated bilirubin", "البيليروبين المقترن"), b("Unconjugated bilirubin", "البيليروبين غير المقترن"), b("Urobilinogen", "اليوروبيلينوجين"), b("Biliverdin", "البيلفيردين")],
    answer: 0,
    explanation: b("Only water-soluble conjugated bilirubin is filtered by the kidney.", "لا تُرشّح الكلية إلا البيليروبين المقترن الذائب في الماء."),
    whyWrong: [b("", ""), b("It is bound to albumin, so it is not filtered into urine.", "يرتبط بالألبومين فلا يُرشَّح إلى البول."), b("Dipsticks report it on a separate pad; it is not bilirubin.", "يظهر في خانة مستقلة على الشريط، وهو ليس بيليروبين."), b("It is an intermediate inside macrophages and is not measured in urine.", "مادة وسيطة داخل البلاعم ولا تُقاس في البول.")],
    whenCorrect: [b("", ""), b("If the question asked which fraction rises first in hemolysis, unconjugated bilirubin would be correct.", "لو سأل السؤال عن الجزء الذي يرتفع أولًا في انحلال الدم، لكان البيليروبين غير المقترن هو الصحيح."), b("If the question asked which pigment disappears from urine in complete bile-duct obstruction, urobilinogen would be correct.", "لو سأل السؤال عن الصباغ الذي يختفي من البول في الانسداد الكامل للقناة الصفراوية، لكان اليوروبيلينوجين هو الصحيح."), b("If the question asked which green pigment heme oxygenase forms first, biliverdin would be correct.", "لو سأل السؤال عن الصباغ الأخضر الذي يكوّنه إنزيم أكسجيناز الهيم أولًا، لكان البيلفيردين هو الصحيح.")],
  },
  clues: [b("An adult has itching, pale stools and dark urine.", "بالغ يعاني حكة وبرازًا شاحبًا وبولًا داكنًا."), b("ALP is 5× its upper limit, ALT 2×. Urine bilirubin is positive.", "ALP خمسة أضعاف الحد الأعلى وALT ضعفاه، وبيليروبين البول إيجابي."), b("Ultrasound shows a dilated common bile duct.", "تُظهر الموجات فوق الصوتية توسّع القناة الصفراوية المشتركة.")],
  diagnosis: b("Extrahepatic biliary obstruction — the cause still needs imaging such as MRCP.", "انسداد صفراوي خارج الكبد — ويحتاج السبب إلى تصوير إضافي مثل MRCP."),
  ask: b("Draw how bilirubin ends up in urine", "ارسم كيف يصل البيليروبين إلى البول"),
  answer: b("Conjugated bilirubin is water-soluble. When bile cannot drain, it backs up into the blood and is filtered into urine.", "البيليروبين المقترن ذائب في الماء. وعندما يتعذر تصريف الصفراء يرتد إلى الدم ويُرشَّح إلى البول."),
  drew: b("Here is a diagram I drew from your lecture", "رسمتُ لك هذا المخطط من محاضرتك"),
  offline: b("No AI available? The tutor still answers from your lecture and links the source slide.", "لا يتوفر ذكاء اصطناعي؟ يجيب المدرّس من محاضرتك ويربطك بالشريحة المصدر."),
  bilingual: b("Unconjugated bilirubin is bound to albumin, so it does not appear in urine.", "يرتبط البيليروبين غير المقترن بالألبومين، لذلك لا يظهر في البول."),
  translateNote: b("Whole lectures — slides, questions, flashcards and cases — translate with answers unchanged.", "تُترجم المحاضرات كاملة — الشرائح والأسئلة والبطاقات والحالات — مع بقاء الإجابات كما هي."),
  arabicVoice: b("Arabic uses the Mac's free built-in Arabic voice after you sign in — no paid speech service.", "يستخدم الصوت العربي صوت Mac العربي المجاني المدمج بعد تسجيل الدخول — دون أي خدمة صوتية مدفوعة."),
  coverage: [{ l: b("Slides studied", "الشرائح المدروسة"), v: 5, of: 7 }, { l: b("Questions correct", "الأسئلة الصحيحة"), v: 18, of: 24 }, { l: b("Flashcards learned", "البطاقات المحفوظة"), v: 32, of: 40 }],
  weak: [{ l: b("Gilbert syndrome vs hemolysis", "متلازمة جيلبرت مقابل انحلال الدم"), v: 45 }, { l: b("ALT vs ALP patterns", "أنماط ALT مقابل ALP"), v: 58 }, { l: b("Cholangitis red flags", "علامات الخطر في التهاب الأقنية الصفراوية"), v: 66 }],
  due: [b("12 flashcards due", "١٢ بطاقة مستحقة"), b("3 questions to retry", "٣ أسئلة لإعادة المحاولة"), b("1 weak topic to revisit", "موضوع ضعيف واحد للمراجعة")],
  ipadSteps: [b("Start Med Nexus on your Mac", "شغّل Med Nexus على جهاز Mac"), b("Open /connect and scan the QR code", "افتح صفحة ‎/connect وامسح رمز QR"), b("Share → Add to Home Screen", "مشاركة ← إضافة إلى الشاشة الرئيسية")],
  ipadOn: b("Same account and progress on your iPad, with Arabic audio and touch-friendly games.", "الحساب نفسه والتقدم نفسه على iPad، مع الصوت العربي وألعاب مناسبة للمس."),
  providers: [b("Free hosted AI", "ذكاء اصطناعي سحابي مجاني"), b("Consent required", "الموافقة مطلوبة"), b("No paid AI routes", "لا توجد مسارات مدفوعة")],
  noPaid: b("Paid routes are blocked — nothing can be charged.", "المسارات المدفوعة محظورة — لا يمكن فرض أي رسوم."),
  consent: b("Send my lecture text only to the providers I tick. I will not upload patient-identifiable information.", "أرسل نص محاضرتي إلى المزوّدين الذين أختارهم فقط، ولن أرفع أي معلومات تعرّف بالمرضى."),
  local: b("Cloud busy or out of free quota → generation continues privately on this Mac.", "السحابة مشغولة أو انتهت الحصة المجانية ← يستمر التوليد بخصوصية على جهاز Mac هذا."),
};

const diagram = (id: string, title: Bi, caption: Bi, nodes: [Bi, Bi?][], edges: (Bi | undefined)[], ar: boolean): Diagram => ({
  id, kind: "flow", title: ar ? title.ar : title.en, caption: ar ? caption.ar : caption.en, legend: [], pages: [2],
  nodes: nodes.map(([l, d], i) => ({ id: `n${i}`, label: ar ? l.ar : l.en, ...(d ? { detail: ar ? d.ar : d.en } : {}) })),
  edges: edges.map((e, i) => ({ from: `n${i}`, to: `n${i + 1}`, ...(e ? { label: ar ? e.ar : e.en } : {}) })),
});

export const pathwayDiagram = (ar: boolean) => diagram("tour-pathway", b("Bilirubin pathway", "مسار البيليروبين"), b("From red-cell breakdown to stool colour.", "من تكسّر كريات الدم الحمراء إلى لون البراز."),
  [[b("Heme", "الهيم"), b("Red-cell breakdown", "تكسّر كريات الدم الحمراء")], [b("Unconjugated bilirubin", "بيليروبين غير مقترن"), b("Albumin-bound", "مرتبط بالألبومين")], [b("Liver · UGT1A1", "الكبد · UGT1A1"), b("Conjugation", "الاقتران")], [b("Bile", "الصفراء"), b("Water-soluble", "ذائب في الماء")], [b("Gut · urobilinogen", "الأمعاء · يوروبيلينوجين"), b("Stool colour", "لون البراز")]],
  [b("macrophages", "البلاعم"), b("albumin", "الألبومين"), b("conjugated", "مقترن"), b("bacteria", "البكتيريا")], ar);

export const tutorDiagram = (ar: boolean) => diagram("tour-tutor", b("How bilirubin reaches urine", "كيف يصل البيليروبين إلى البول"), b("Drawn from slides 2 and 4.", "مرسوم من الشريحتين ٢ و٤."),
  [[b("Conjugated bilirubin", "بيليروبين مقترن")], [b("Blocked bile duct", "انسداد القناة الصفراوية")], [b("Back-flow into blood", "ارتداد إلى الدم")], [b("Filtered into urine", "يُرشَّح إلى البول")]], [undefined, undefined, undefined], ar);

export const UI = {
  dark: b("Dark mode", "الوضع الداكن"), open: b("Open in the app", "افتحها في التطبيق"), step: b("Step", "الخطوة"), of: b("of", "من"),
  back: b("Back", "السابق"), next: b("Next", "التالي"), skip: b("Skip tour", "تخطَّ الجولة"), finish: b("Finish", "إنهاء"),
  welcome: b("Welcome to Med Nexus", "مرحبًا بك في Med Nexus"), welcomeSub: b("A two-minute tour of every tool, with sample content. You can replay it any time.", "جولة لمدة دقيقتين في كل الأدوات بمحتوى نموذجي. يمكنك إعادتها في أي وقت."),
  done: b("You're all set", "أنت جاهز تمامًا"), doneSub: b("Upload a lecture and every tool you just saw is built from it.", "ارفع محاضرة، وستُبنى منها كل الأدوات التي شاهدتها للتو."),
  upload: b("Upload your first lecture", "ارفع أول محاضرة"), demo: b("Explore the demo lecture", "استكشف المحاضرة التجريبية"), replay: b("Replay the feature tour", "أعد جولة الميزات"),
  states: b("States", "الحالات"), tap: b("Tap an option", "اختر إجابة"), whyNot: b("Why not:", "لماذا لا:"), whenRight: b("When this answer would be correct:", "متى تكون هذه الإجابة صحيحة:"),
  flip: b("Tap to flip", "اضغط للقلب"), nextClue: b("Next clue", "الدليل التالي"), reveal: b("Reveal diagnosis", "اكشف التشخيص"), timer: b("Mock exam · 90 s per case", "اختبار تجريبي · ٩٠ ثانية لكل حالة"),
  you: b("You", "أنت"), tutor: b("Tutor", "المدرّس"), slide: b("Slide", "الشريحة"), listen: b("Listen", "استمع"), signInVoice: b("Sign in to hear it", "سجّل الدخول للاستماع"),
};
