/**
 * Marketing copy (English + Arabic). Every claim maps to verified code; see MARKETING_HANDOFF.md.
 * Quantities come from src/lib/ai/pipeline.ts (targetsFor, SECTIONS), src/lib/schema/lecture.ts and src/config/plans.ts.
 */
export type Lang = "en" | "ar";
export type T = { en: string; ar: string };
const t = (en: string, ar: string): T => ({ en, ar });

export const NAV = {
  features: t("Features", "الميزات"), demo: t("Live demo", "عرض تفاعلي"), exam: t("Exam prep", "التحضير للاختبار"), access: t("Early access", "وصول مبكر"), faq: t("FAQ", "الأسئلة"),
  login: t("Log in", "تسجيل الدخول"), signup: t("Get early access", "احصل على وصول مبكر"), dashboard: t("Open dashboard", "افتح لوحة التحكم"), lang: t("العربية", "English"), menu: t("Menu", "القائمة"),
};

export const HERO = {
  eyebrow: t("The intelligent medical study workspace", "مساحة الدراسة الطبية الذكية"),
  title: t("Your medical lectures. Reimagined.", "محاضراتك الطبية، بشكل جديد كليًا."),
  sub: t(
    "Turn complex medical lectures into clear explanations, interactive visuals, active recall exercises and exam-focused revision — all in one intelligent study workspace.",
    "حوّل المحاضرات الطبية المعقدة إلى شروح واضحة، ورسوم تفاعلية، وتمارين استرجاع نشط، ومراجعة موجّهة للاختبار — كل ذلك في مساحة دراسة ذكية واحدة.",
  ),
  primary: t("Get early access", "احصل على وصول مبكر"), secondary: t("Try the live demo", "جرّب العرض التفاعلي"),
  note: t("No card required · Built for SMLE and medical school", "لا حاجة لبطاقة دفع · مصمم لاختبار SMLE وكليات الطب"),
  preview: t("Live preview · synthetic sample lecture", "معاينة حية · محاضرة نموذجية مصطنعة"),
};

export const PILLARS = [
  [t("Understand", "افهم"), t("Every slide point explained 4–5 different ways, with the why behind it.", "كل نقطة في الشريحة مشروحة بـ٤–٥ طرق مختلفة، مع السبب وراءها.")],
  [t("Visualize", "تخيّل"), t("Pathways become animated loops, labelled diagrams and concept maps.", "تتحول المسارات إلى حلقات متحركة ورسوم موسومة وخرائط مفاهيم.")],
  [t("Practice", "تدرّب"), t("SMLE-style MCQs, clinical cases, flashcards and 25 game formats.", "أسئلة بأسلوب SMLE وحالات سريرية وبطاقات و٢٥ نوعًا من الألعاب.")],
] as const;

export const STEPS = {
  eyebrow: t("How it works", "كيف يعمل"),
  title: t("From slides to a complete study guide in three steps.", "من الشرائح إلى دليل دراسي كامل في ثلاث خطوات."),
  items: [
    [t("Upload your lecture", "ارفع محاضرتك"), t("PDF, PowerPoint, Word or slide images. Text is extracted in your browser; slide images stay attached to your private lecture.", "ملف PDF أو PowerPoint أو Word أو صور الشرائح. يُستخرج النص داخل متصفحك، وتبقى صور الشرائح مرتبطة بمحاضرتك الخاصة.")],
    [t("Med Nexus builds your guide", "يبني Med Nexus دليلك"), t("Up to 11 study sections are generated one by one. Finished sections are saved immediately, and only failed sections are retried.", "تُولَّد حتى ١١ قسمًا دراسيًا واحدًا تلو الآخر. تُحفظ الأقسام المكتملة فورًا، ولا يُعاد إلا ما فشل منها.")],
    [t("Learn, test and revise", "تعلّم واختبر وراجع"), t("Study slide by slide, practise with questions and games, and let weakness tracking show what to revisit.", "ادرس شريحة بشريحة، وتدرّب بالأسئلة والألعاب، ودع تتبّع نقاط الضعف يريك ما يجب مراجعته.")],
  ],
};

export type Feature = { k: string; title: T; body: T; stat?: T; beta?: boolean };
export const FEATURE_GROUPS: { title: T; items: Feature[] }[] = [
  { title: t("Understand", "الفهم"), items: [
    { k: "upload", title: t("Lecture upload & extraction", "رفع المحاضرة واستخراجها"), body: t("PDF, PowerPoint, Word and images, with the original slides kept beside every explanation.", "PDF وPowerPoint وWord والصور، مع بقاء الشرائح الأصلية بجانب كل شرح.") },
    { k: "slides", title: t("Slide-by-slide learning", "التعلم شريحة بشريحة"), body: t("One slide at a time: the real slide on one side, every point explained on the other.", "شريحة واحدة في كل مرة: الشريحة الأصلية في جانب، وكل نقطة مشروحة في الجانب الآخر."), stat: t("1 slide · every point", "شريحة واحدة · كل نقطة") },
    { k: "styles", title: t("Multiple explanation styles", "أساليب شرح متعددة"), body: t("Plain words, analogy, cause → effect, patient angle and exam lens for every point.", "كلمات بسيطة، وتشبيه، وسبب ← نتيجة، ومن منظور المريض، وبعين الاختبار لكل نقطة."), stat: t("4–5 per point", "٤–٥ لكل نقطة") },
    { k: "why", title: t("Detailed Why / How", "شرح لماذا وكيف"), body: t("A mechanism-first explanation for each point, plus a simplified version and an on-demand in-depth explanation.", "شرح يبدأ بالآلية لكل نقطة، مع نسخة مبسطة وشرح معمّق عند الطلب.") },
    { k: "tutor", title: t("AI Tutor", "المدرّس الذكي"), body: t("Ask about your lecture and get answers that cite slide numbers, with labelled diagrams drawn when they help.", "اسأل عن محاضرتك واحصل على إجابات تشير إلى أرقام الشرائح، مع رسوم موسومة عند الحاجة."), stat: t("Slide-cited", "مع أرقام الشرائح") },
  ] },
  { title: t("Visualize", "التصوّر"), items: [
    { k: "atlas", title: t("Animated Atlas", "الأطلس المتحرك"), body: t("Labelled diagrams and looping animations of pathways and mechanisms, downloadable as GIFs.", "رسوم موسومة وحلقات متحركة للمسارات والآليات، قابلة للتنزيل بصيغة GIF."), stat: t("Up to 6 diagrams · 12 loops", "حتى ٦ رسوم · ١٢ حلقة") },
    { k: "concepts", title: t("Concepts & Interlinks", "المفاهيم والروابط"), body: t("Key concepts and the links between them, drawn as an explorable concept map.", "المفاهيم الأساسية والروابط بينها، مرسومة كخريطة مفاهيم قابلة للاستكشاف.") },
    { k: "summaries", title: t("High-yield summaries", "ملخصات عالية المردود"), body: t("Master summary, 5-minute and 60-second reviews, comparison tables, flowcharts, a mind map and mnemonics.", "ملخص شامل، ومراجعة ٥ دقائق و٦٠ ثانية، وجداول مقارنة، ومخططات تدفق، وخريطة ذهنية، ووسائل تذكّر.") },
    { k: "images", title: t("Reference images", "صور مرجعية"), body: t("Openly licensed medical images matched to the exact term in each point, with attribution.", "صور طبية مرخّصة ترخيصًا مفتوحًا تطابق المصطلح الدقيق في كل نقطة، مع ذكر المصدر.") },
  ] },
  { title: t("Practise", "التدريب"), items: [
    { k: "mcq", title: t("SMLE-style MCQs", "أسئلة بأسلوب SMLE"), body: t("Scaled to your lecture, each with two progressive hints and an explanation for every wrong option.", "تتناسب مع طول محاضرتك، ولكل سؤال تلميحان متدرجان وشرح لكل خيار خاطئ."), stat: t("Up to 35 · 2 hints each", "حتى ٣٥ · تلميحان لكل سؤال") },
    { k: "clinical", title: t("Clinical scenarios", "الحالات السريرية"), body: t("Vignette-based cases with clues, reasoning and a clinical pearl, in study or timed exam mode.", "حالات مبنية على قصص سريرية مع أدلة وتعليل ولؤلؤة سريرية، في وضع الدراسة أو الاختبار المؤقت."), stat: t("Up to 8 per lecture", "حتى ٨ لكل محاضرة") },
    { k: "flash", title: t("Active-recall flashcards", "بطاقات الاسترجاع النشط"), body: t("Spaced repetition decides what you see next.", "التكرار المتباعد يحدد ما تراه لاحقًا."), stat: t("Up to 40 per lecture", "حتى ٤٠ لكل محاضرة") },
    { k: "games", title: t("Interactive Game Laboratory", "مختبر الألعاب التفاعلي"), body: t("Sequencing, labelling, decision trees, virtual labs, crosswords, escape rooms and more — all built from your lecture.", "ترتيب، وتسمية، وأشجار قرار، ومختبرات افتراضية، وكلمات متقاطعة، وغرف هروب وغيرها — كلها من محاضرتك."), stat: t("25 game formats", "٢٥ نوعًا من الألعاب") },
    { k: "keywords", title: t("Keyword Match", "مطابقة المصطلحات"), body: t("Every emphasized term on your slides becomes a keyword you can match, define and revise.", "كل مصطلح بارز في شرائحك يصبح كلمة مفتاحية تطابقها وتعرّفها وتراجعها."), stat: t("Up to 40 keywords", "حتى ٤٠ مصطلحًا") },
  ] },
  { title: t("Revise & track", "المراجعة والمتابعة"), items: [
    { k: "final", title: t("Quick & final revision", "المراجعة السريعة والنهائية"), body: t("Must-know points and last-minute facts for the night before the exam.", "نقاط لا بد من معرفتها وحقائق اللحظة الأخيرة لليلة الاختبار.") },
    { k: "weak", title: t("Weakness tracking", "تتبّع نقاط الضعف"), body: t("Wrong answers and unread slides turn into a focused list of what to revisit.", "تتحول الإجابات الخاطئة والشرائح غير المقروءة إلى قائمة مركّزة بما يجب مراجعته.") },
    { k: "smle", title: t("SMLE preparation hub", "مركز التحضير لاختبار SMLE"), body: t("Practise across all your lectures in one place, including a cross-lecture question bank.", "تدرّب على جميع محاضراتك في مكان واحد، بما في ذلك بنك أسئلة يشمل كل المحاضرات.") },
    { k: "numbers", title: t("Number summary", "ملخص الأرقام"), body: t("Every value, cut-off and percentage from the lecture collected on one page.", "كل قيمة وحد فاصل ونسبة مئوية من المحاضرة مجموعة في صفحة واحدة.") },
    { k: "progress", title: t("Saved lectures & progress", "حفظ المحاضرات والتقدم"), body: t("Your lectures, answers and progress are saved to your account.", "تُحفظ محاضراتك وإجاباتك وتقدمك في حسابك.") },
  ] },
  { title: t("Your language, your device", "لغتك وجهازك"), items: [
    { k: "arabic", title: t("Arabic translation", "الترجمة إلى العربية"), body: t("Translate a whole lecture into Arabic with a live coverage meter; medical terms stay accurate and the English is always kept.", "ترجم المحاضرة كاملة إلى العربية مع مؤشر تغطية مباشر؛ تبقى المصطلحات الطبية دقيقة والنص الإنجليزي محفوظ دائمًا."), beta: true },
    { k: "voice", title: t("Read-aloud", "القراءة الصوتية"), body: t("Listen to slides in English or Arabic using your browser's built-in voices. Voice availability depends on your device.", "استمع إلى الشرائح بالإنجليزية أو العربية باستخدام أصوات متصفحك المدمجة. يعتمد توفر الأصوات على جهازك."), beta: true },
    { k: "ipad", title: t("iPad & mobile", "iPad والجوال"), body: t("A responsive web app you can add to your Home Screen. No installation needed.", "تطبيق ويب متجاوب يمكنك إضافته إلى الشاشة الرئيسية. دون الحاجة إلى تثبيت.") },
  ] },
];
export const FEATURES_HEAD = {
  eyebrow: t("Everything in one workspace", "كل شيء في مساحة واحدة"),
  title: t("One lecture becomes a complete study system.", "محاضرة واحدة تصبح نظام دراسة متكاملًا."),
  sub: t("Quantities scale with your lecture's length; the figures shown are the maximums for a full-length lecture.", "تتناسب الكميات مع طول محاضرتك؛ والأرقام المعروضة هي الحد الأعلى لمحاضرة كاملة الطول."),
  beta: t("Beta", "تجريبي"),
};

export const DEMO = {
  eyebrow: t("Try it now · no sign-up", "جرّبه الآن · دون تسجيل"),
  title: t("Study a real sample lecture, right here.", "ادرس محاضرة نموذجية حقيقية، هنا مباشرة."),
  sub: t("A synthetic teaching lecture on adult jaundice, running in the same study components students use. No AI is called and no private data is involved.", "محاضرة تعليمية مصطنعة عن اليرقان لدى البالغين، تعمل بنفس أدوات الدراسة التي يستخدمها الطلاب. لا يُستدعى أي ذكاء اصطناعي ولا تُستخدم أي بيانات خاصة."),
  tabs: {
    explain: t("Explanation styles", "أساليب الشرح"), flash: t("Flashcards", "البطاقات"), mcq: t("MCQs & hints", "الأسئلة والتلميحات"), clinical: t("Clinical case", "حالة سريرية"),
    anim: t("Animation", "الرسوم المتحركة"), match: t("Keyword match", "مطابقة المصطلحات"), summary: t("Summaries", "الملخصات"), arabic: t("Arabic", "العربية"),
  },
  disclaimer: t("Synthetic sample for demonstration. AI-generated study material can contain errors — always verify against your lecture and trusted references.", "عينة مصطنعة للعرض. قد تحتوي المواد الدراسية المولّدة بالذكاء الاصطناعي على أخطاء — تحقّق دائمًا من محاضرتك ومن المراجع الموثوقة."),
  more: t("Open the full sample lecture", "افتح المحاضرة النموذجية كاملة"),
};

export const STYLE_NAMES = [t("Plain words", "كلمات بسيطة"), t("Analogy", "تشبيه"), t("Cause → effect", "سبب ← نتيجة"), t("Patient angle", "منظور المريض"), t("Exam lens", "بعين الاختبار")];
export const SAMPLE_POINT = {
  slide: t("Slide 4 · A direct-predominant result", "الشريحة ٤ · ارتفاع مباشر غالب"),
  quote: t("“Conjugated pigment can reach urine when excretion fails.”", "«يمكن للصباغ المقترن أن يصل إلى البول عندما يفشل الإطراح.»"),
  styles: [
    t("When the liver cannot push processed bilirubin into bile, it backs up into the blood and spills into urine.", "عندما لا يستطيع الكبد دفع البيليروبين المعالَج إلى الصفراء، يتراكم في الدم ويتسرب إلى البول."),
    t("Like a sorted parcel that cannot leave a blocked post office — it ends up going out by another route.", "مثل طرد مُعَدّ لا يستطيع مغادرة مكتب بريد مسدود — فيخرج في النهاية من طريق آخر."),
    t("Blocked excretion → conjugated bilirubin rises in blood → it is water-soluble → kidneys filter it → dark urine.", "انسداد الإطراح ← يرتفع البيليروبين المقترن في الدم ← وهو ذائب في الماء ← تصفّيه الكليتان ← بول داكن."),
    t("A patient may notice tea-coloured urine before anyone sees yellow eyes.", "قد يلاحظ المريض بولًا بلون الشاي قبل أن يلاحظ أحد اصفرار العينين."),
    t("Positive urine bilirubin = conjugated fraction. Unconjugated bilirubin is albumin-bound and does not appear in urine.", "بيليروبين البول الإيجابي = الجزء المقترن. أما غير المقترن فمرتبط بالألبومين ولا يظهر في البول."),
  ],
  why: t("Conjugation makes bilirubin water-soluble. If it cannot leave through bile, the soluble form returns to plasma, is filtered by the glomerulus and darkens the urine — the albumin-bound form cannot.", "الاقتران يجعل البيليروبين ذائبًا في الماء. إذا تعذّر خروجه عبر الصفراء، يعود الشكل الذائب إلى البلازما، فتصفّيه الكبيبة ويصبغ البول بلون داكن — أما الشكل المرتبط بالألبومين فلا يستطيع ذلك."),
  whyLabel: t("Why / how", "لماذا / كيف"),
  simple: t("Simplified explanation", "شرح مبسّط"), simpleText: t("The liver normally sends bilirubin out in bile. Block that exit and the bilirubin leaks into urine instead, turning it dark.", "يرسل الكبد البيليروبين عادةً مع الصفراء. إذا انسد هذا المخرج يتسرب البيليروبين إلى البول ويجعله داكنًا."),
  deep: t("Explain in depth", "اشرح بالتفصيل"), deepNote: t("In the app, this opens a detailed AI explanation with diagrams for your own lecture.", "في التطبيق، يفتح هذا شرحًا مفصلًا بالذكاء الاصطناعي مع رسوم لمحاضرتك."),
};

export const VISUAL = {
  eyebrow: t("Visual learning", "التعلم البصري"),
  title: t("See the mechanism, not just the words.", "شاهد الآلية، لا الكلمات فقط."),
  sub: t("Pathways from your slides become animations you can play, pause and step through — and flowcharts that show where each disease interrupts the chain.", "تتحول المسارات في شرائحك إلى رسوم متحركة يمكنك تشغيلها وإيقافها والتنقل بين خطواتها — ومخططات تدفق تُظهر أين يقطع كل مرض السلسلة."),
  points: [t("Labelled diagrams linked to slide numbers", "رسوم موسومة مرتبطة بأرقام الشرائح"), t("Looping animations, downloadable as GIFs", "حلقات متحركة قابلة للتنزيل بصيغة GIF"), t("Concept maps of how ideas connect", "خرائط مفاهيم تُظهر ترابط الأفكار")],
};
export const EXAM = {
  eyebrow: t("Exam preparation", "التحضير للاختبار"),
  title: t("Practise like the exam. Learn from every mistake.", "تدرّب كما في الاختبار. وتعلّم من كل خطأ."),
  sub: t("Every question is tied to the slide it came from, so a wrong answer always leads back to the source.", "كل سؤال مرتبط بالشريحة التي جاء منها، لذا يعيدك أي خطأ دائمًا إلى المصدر."),
  points: [
    [t("Two hints, then the answer", "تلميحان، ثم الإجابة"), t("Nudge your reasoning before revealing anything.", "حفّز تفكيرك قبل كشف أي شيء.")],
    [t("Why each wrong option is wrong", "لماذا كل خيار خاطئ خاطئ"), t("Explanations for every distractor, not just the key.", "شرح لكل خيار مُضلِّل، لا للإجابة الصحيحة فقط.")],
    [t("Study or timed exam mode", "وضع الدراسة أو الاختبار المؤقت"), t("Learn at your pace, then test under time pressure.", "تعلّم بالسرعة التي تناسبك، ثم اختبر نفسك تحت ضغط الوقت.")],
    [t("Weak spots, surfaced", "نقاط الضعف، بوضوح"), t("Missed topics are collected for focused review.", "تُجمع المواضيع التي أخطأت فيها لمراجعة مركّزة.")],
  ],
};
export const LANGS = {
  eyebrow: t("English and Arabic", "الإنجليزية والعربية"),
  title: t("Learn in the language you think in.", "تعلّم باللغة التي تفكر بها."),
  sub: t("Switch any translated section between English and Arabic. Medical terms stay precise, and the original English is always one tap away.", "بدّل أي قسم مترجم بين الإنجليزية والعربية. تبقى المصطلحات الطبية دقيقة، والنص الإنجليزي الأصلي على بُعد نقرة واحدة."),
  toggleEn: t("English", "الإنجليزية"), toggleAr: t("العربية", "العربية"),
  beta: t("Arabic translation and read-aloud are in beta. Right-to-left layout and voices can vary between devices.", "الترجمة العربية والقراءة الصوتية في مرحلة تجريبية. قد يختلف التخطيط من اليمين إلى اليسار والأصوات بين الأجهزة."),
};
export const DEVICES = {
  eyebrow: t("Desktop, iPad and phone", "الحاسوب وiPad والجوال"),
  title: t("Your study desk, wherever you are.", "مكتب دراستك، أينما كنت."),
  sub: t("The same workspace adapts to a laptop, an iPad on the library desk or a phone on the bus.", "تتكيّف مساحة العمل نفسها مع الحاسوب المحمول، أو iPad على طاولة المكتبة، أو الجوال في الحافلة."),
  desk: t("Desktop · slide by slide", "الحاسوب · شريحة بشريحة"), pad: t("iPad · flashcards", "iPad · البطاقات"),
};
export const ACCESS = {
  eyebrow: t("Early access", "الوصول المبكر"),
  title: t("Join the private beta.", "انضم إلى النسخة التجريبية الخاصة."),
  sub: t("Med Nexus is opening to a small group of students first. Create your account now; generation is enabled for beta members as places open. No payment is taken during the beta.", "يُفتح Med Nexus لمجموعة صغيرة من الطلاب أولًا. أنشئ حسابك الآن؛ ويُفعَّل توليد المحتوى لأعضاء النسخة التجريبية مع توفر الأماكن. لا يُطلب أي دفع خلال الفترة التجريبية."),
  cta: t("Create your account", "أنشئ حسابك"),
  trialEyebrow: t("Free trial open", "التجربة المجانية متاحة"),
  trialTitle: t("Try one complete lecture free.", "جرّب محاضرة كاملة مجانًا."),
  trialSub: t("Create an account and generate one complete study pack from your own lecture (up to {pages} pages), including flashcards, the question bank and clinical cases. No payment details. Places and budget are limited, and what you generate stays in your account.", "أنشئ حسابًا وولّد حزمة دراسية كاملة واحدة من محاضرتك (حتى {pages} صفحة)، تشمل البطاقات التعليمية وبنك الأسئلة والحالات السريرية. لا حاجة لبيانات الدفع. الأماكن والميزانية محدودة، ويبقى ما تولّده في حسابك."),
  trialCta: t("Start your free lecture", "ابدأ محاضرتك المجانية"),
  planned: t("Planned plans after the beta", "الخطط المخطط لها بعد الفترة التجريبية"),
  plannedNote: t("Indicative prices. Payments are not open yet and nothing is charged.", "أسعار تقريبية. الدفع غير متاح بعد ولا يُخصم أي مبلغ."),
  perMonth: t("/ month", "/ شهريًا"),
  gen: t("lecture generations / month", "توليد محاضرات / شهريًا"), tutor: t("tutor messages / day", "رسائل للمدرّس / يوميًا"), storage: t("GB storage", "غيغابايت تخزين"),
};
export const FAQ: [T, T][] = [
  [t("Is Med Nexus free?", "هل Med Nexus مجاني؟"), t("During the private beta, no payment is taken. Paid plans are planned for later and prices may change before launch.", "لا يُطلب أي دفع خلال الفترة التجريبية الخاصة. الخطط المدفوعة مخطط لها لاحقًا وقد تتغير الأسعار قبل الإطلاق.")],
  [t("Which files can I upload?", "ما الملفات التي يمكنني رفعها؟"), t("PDF, PowerPoint (.pptx/.ppt), Word (.docx/.doc) and slide images (PNG, JPEG, WebP).", "ملفات PDF وPowerPoint (.pptx/.ppt) وWord (.docx/.doc) وصور الشرائح (PNG وJPEG وWebP).")],
  [t("Who can see my lectures?", "من يمكنه رؤية محاضراتي؟"), t("Only you. Uploaded lectures are stored privately in your account and are never shown to other users.", "أنت فقط. تُخزَّن المحاضرات المرفوعة بشكل خاص في حسابك ولا تُعرض أبدًا لمستخدمين آخرين.")],
  [t("Does my lecture go to an AI provider?", "هل تُرسل محاضرتي إلى مزوّد ذكاء اصطناعي؟"), t("To generate your guide, lecture text is sent to a free-tier AI provider only after you give consent in settings. API keys stay on the server.", "لتوليد دليلك، يُرسل نص المحاضرة إلى مزوّد ذكاء اصطناعي بفئة مجانية فقط بعد موافقتك في الإعدادات. تبقى مفاتيح الواجهة البرمجية على الخادم.")],
  [t("How accurate is the content?", "ما مدى دقة المحتوى؟"), t("Everything is grounded in your slides and cites slide numbers, but AI can make mistakes. Always check against your lecture and trusted references.", "كل شيء مبني على شرائحك ويشير إلى أرقامها، لكن الذكاء الاصطناعي قد يخطئ. تحقّق دائمًا من محاضرتك ومن المراجع الموثوقة.")],
  [t("Does it work on iPad and phones?", "هل يعمل على iPad والجوال؟"), t("Yes — it is a responsive web app. Read-aloud uses your device's voices, so availability varies, especially for Arabic.", "نعم — إنه تطبيق ويب متجاوب. تستخدم القراءة الصوتية أصوات جهازك، لذا يختلف توفرها، خاصة للعربية.")],
  [t("Is generation unlimited?", "هل التوليد غير محدود؟"), t("No. Each plan has a monthly lecture-generation allowance and daily tutor limit, and server-side spending caps protect the service.", "لا. لكل خطة حد شهري لتوليد المحاضرات وحد يومي للمدرّس، وتحمي حدود الإنفاق على الخادم الخدمة.")],
];
export const TRUST = {
  title: t("Privacy & responsible use", "الخصوصية والاستخدام المسؤول"),
  items: [
    [t("Private by default", "خاص افتراضيًا"), t("Your lectures are visible only to your account.", "محاضراتك مرئية لحسابك فقط.")],
    [t("Consent before AI", "الموافقة قبل الذكاء الاصطناعي"), t("Lecture text is processed by AI only after you opt in.", "لا يُعالَج نص المحاضرة بالذكاء الاصطناعي إلا بعد موافقتك.")],
    [t("Educational use only", "للاستخدام التعليمي فقط"), t("Med Nexus is an AI-assisted study tool — not a clinical decision-making tool and not medical advice.", "Med Nexus أداة دراسة مدعومة بالذكاء الاصطناعي — وليست أداة لاتخاذ القرارات السريرية ولا استشارة طبية.")],
  ],
};
export const CTA = {
  title: t("Stop just reading. Start understanding.", "توقف عن القراءة فقط. ابدأ بالفهم."),
  sub: t("Bring your next lecture and see it become a complete study guide.", "أحضر محاضرتك القادمة وشاهدها تتحول إلى دليل دراسي متكامل."),
};
export const FOOTER = {
  tagline: t("The intelligent medical study workspace.", "مساحة الدراسة الطبية الذكية."),
  product: t("Product", "المنتج"), legal: t("Legal", "قانوني"), account: t("Account", "الحساب"),
  privacy: t("Privacy", "الخصوصية"), terms: t("Terms", "الشروط"), refunds: t("Refunds", "الاسترداد"), pricing: t("Pricing", "الأسعار"),
  rights: t("Med Nexus. For educational use only.", "Med Nexus. للاستخدام التعليمي فقط."),
};
