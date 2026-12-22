/**
 * Arabic Patient Room: prepared patients who speak everyday Saudi Arabic. No AI is used.
 * The student chooses which questions to spend time on, then writes the case note in English.
 * The Arabic was drafted by AI and still needs a check by a native-speaking clinician.
 */
export type Line = { ar: string; en: string };
export type Fact = {
  id: string;
  /** what the student asks */
  ask: Line;
  /** what the patient answers */
  reply: Line;
  /** how it should read in an English case note */
  note: string;
  /** every group must match somewhere in the same phrase of the note (regular expression source) */
  need: string[];
  /** the correct note is a negative ("no neck stiffness") */
  negative?: boolean;
  /** missing this changes what the doctor does next */
  red?: string;
  /** a common wrong translation: pattern in the note, and why it is wrong */
  trap?: { pattern: string; why: string };
};
export type RoomCase = {
  id: string;
  title: Line;
  who: Line;
  opening: Line;
  facts: Fact[];
  likely: string;
  first: string;
};

/** Time in a real clinic is short: fewer questions than the list offers, so the student must choose. */
export const QUESTION_LIMIT = 8;

const ALLERGY: Fact = { id: "allergy", ask: { ar: "عندك حساسية من أي دواء؟", en: "Are you allergic to any medicine?" }, reply: { ar: "لا، ما عندي حساسية.", en: "No, I have no allergies." }, note: "No known drug allergies", need: ["allerg|nkda|nka"], negative: true };

export const ROOM_CASES: RoomCase[] = [
  {
    id: "chest",
    title: { en: "Chest pain", ar: "ألم في الصدر" },
    who: { en: "Abu Khalid, 55, emergency department in Jeddah", ar: "أبو خالد، 55 سنة، قسم الطوارئ في جدة" },
    opening: { ar: "يا دكتور، عندي كتمة في صدري.", en: "Doctor, I have a tightness in my chest." },
    likely: "Acute coronary syndrome",
    first: "ECG within 10 minutes, then troponin. Keep aortic dissection and pulmonary embolism in mind.",
    facts: [
      { id: "start", ask: { ar: "متى بدأ؟ وإيش كنت تسوي؟", en: "When did it start, and what were you doing?" }, reply: { ar: "قبل أربعين دقيقة، وأنا أطلع الدرج.", en: "Forty minutes ago, while I was climbing the stairs." }, note: "Started 40 minutes ago while climbing stairs", need: ["40|forty|stairs|exert"], red: "Pain that starts on exertion points to the heart." },
      { id: "spread", ask: { ar: "الألم يروح لمكان ثاني؟", en: "Does the pain go anywhere else?" }, reply: { ar: "إيه، ينزل على يدي اليسار ويطلع على فكّي.", en: "Yes, down my left arm and up to my jaw." }, note: "Radiates to the left arm and jaw", need: ["arm|jaw"], red: "Spread to the arm or jaw makes a heart cause more likely." },
      { id: "sweat", ask: { ar: "عرّقت مع الألم؟", en: "Did you sweat with the pain?" }, reply: { ar: "إيه، عرّقت مرّة.", en: "Yes, I sweated a lot." }, note: "Heavy sweating with the pain", need: ["sweat|diaphor"], red: "Sweating with chest pain is a warning sign.", trap: { pattern: "(sweat|diaphor)\\w*[^.;,]*\\b(once|one time|one episode)|\\b(once|one time|one episode)\\b[^.;,]*(sweat|diaphor)", why: "Here مرّة means “a lot”, not “once”." } },
      { id: "before", ask: { ar: "صار لك هذا الشي من قبل؟", en: "Has this happened to you before?" }, reply: { ar: "الأسبوع اللي راح جاني أخف وأنا أمشي، وراح لما ارتحت.", en: "Last week I had a milder one while walking. It went away when I rested." }, note: "Milder pain last week on walking, relieved by rest", need: ["last week|week ago|previous|similar|walking|relieved (by|with) rest"], red: "Recent pain on walking suggests angina that is getting worse." },
      { id: "family", ask: { ar: "أحد في العائلة عنده مرض في القلب؟", en: "Does anyone in the family have heart disease?" }, reply: { ar: "أخوي جته جلطة في القلب وعمره خمسين.", en: "My brother had a heart attack when he was fifty." }, note: "Brother had a heart attack at 50", need: ["brother|sibling|family", "heart|\\bmi\\b|myocardial|cardiac|\\bihd\\b|coronary"], red: "A brother with an early heart attack raises the risk.", trap: { pattern: "stroke|\\bcva\\b|\\bdvt\\b", why: "“جلطة في القلب” is a heart attack. The word “جلطة” alone can mean any clot, such as a stroke." } },
      { id: "history", ask: { ar: "عندك أمراض مزمنة؟", en: "Do you have any long-term illness?" }, reply: { ar: "عندي السكر والضغط من عشر سنين.", en: "I have had “the sugar” and “the pressure” for ten years." }, note: "Diabetes and high blood pressure for 10 years", need: ["diabet|\\bdm\\b|t2dm", "hypertens|\\bhtn\\b|blood pressure"], trap: { pattern: "low blood pressure|hypotens", why: "الضغط as an illness means high blood pressure." } },
      { id: "smoke", ask: { ar: "تدخّن؟", en: "Do you smoke?" }, reply: { ar: "إيه، باكيت في اليوم.", en: "Yes, a pack a day." }, note: "Smokes 20 cigarettes a day", need: ["smok|cigar|pack"] },
      { id: "faint", ask: { ar: "أُغمي عليك؟", en: "Did you faint?" }, reply: { ar: "لا، الحمد لله.", en: "No, thank God." }, note: "No fainting", need: ["faint|syncop|loss of consc|\\bloc\\b|collapse"], negative: true },
      ALLERGY,
      { id: "cough", ask: { ar: "عندك كحّة أو بلغم؟", en: "Do you have a cough or phlegm?" }, reply: { ar: "لا، ما عندي كحّة.", en: "No, I have no cough." }, note: "No cough", need: ["cough|sputum|phlegm"], negative: true },
      { id: "food", ask: { ar: "إيش أكلت اليوم؟", en: "What did you eat today?" }, reply: { ar: "فطرت فول، زي كل يوم.", en: "Fava beans for breakfast, like every day." }, note: "Ate his usual breakfast", need: ["breakfast|ate|meal|bean"] },
      { id: "worry", ask: { ar: "إيش أكثر شي مقلقك؟", en: "What worries you most?" }, reply: { ar: "خايف أموت زي أبوي.", en: "I am afraid I will die like my father." }, note: "Afraid of dying like his father", need: ["afraid|fear|worr|scared|concern"] },
    ],
  },
  {
    id: "fever",
    title: { en: "Fever", ar: "حرارة" },
    who: { en: "Umm Sara, 35, walk-in clinic in Jeddah", ar: "أم سارة، 35 سنة، عيادة في جدة" },
    opening: { ar: "عندي حرارة وجسمي مكسّر.", en: "I have a fever and my whole body aches." },
    likely: "Dengue fever with warning signs",
    first: "Vital signs and fluid status, urgent full blood count (platelets and haematocrit), a dengue test, and stop the ibuprofen. Malaria and typhoid are the main mimics.",
    facts: [
      { id: "start", ask: { ar: "متى بدأت الحرارة؟", en: "When did the fever start?" }, reply: { ar: "من أربع أيام، فجأة.", en: "Four days ago, suddenly." }, note: "Sudden fever for 4 days", need: ["4|four"] },
      { id: "bleed", ask: { ar: "فيه نزيف من اللثة أو الأنف؟", en: "Any bleeding from your gums or nose?" }, reply: { ar: "إيه، لثتي نزفت الصبح وأنا أفرّش أسناني.", en: "Yes, my gums bled this morning while I brushed my teeth." }, note: "Gum bleeding this morning", need: ["bleed|bled|blood", "gum|gingiv|mucos|mouth"], red: "Bleeding from the gums is a dengue warning sign." },
      { id: "belly", ask: { ar: "عندك ألم في البطن؟", en: "Do you have stomach pain?" }, reply: { ar: "إيه، بطني يوجعني من أمس وما وقف.", en: "Yes, my stomach has hurt since yesterday and has not stopped." }, note: "Constant abdominal pain since yesterday", need: ["abdom|stomach|belly|epigast"], red: "Constant abdominal pain is a dengue warning sign." },
      { id: "dizzy", ask: { ar: "البول قليل، أو تدوخين لما توقفين؟", en: "Are you passing less urine, or dizzy when you stand?" }, reply: { ar: "إيه، البول قليل وأدوخ لما أوقف.", en: "Yes, I pass little urine and I get dizzy when I stand." }, note: "Little urine and dizzy on standing", need: ["dizz|lighthead|postural|orthosta|urin|oligur"], red: "She may be losing fluid from the circulation." },
      { id: "medicine", ask: { ar: "إيش الأدوية اللي تاخذينها؟", en: "What medicines are you taking?" }, reply: { ar: "آخذ بروفين عشان الحرارة، ثلاث مرات في اليوم.", en: "I take Brufen for the fever, three times a day." }, note: "Taking ibuprofen three times a day", need: ["ibuprofen|brufen|nsaid"], red: "Ibuprofen raises the bleeding risk in dengue. It must stop." },
      { id: "vomit", ask: { ar: "استفرغتي؟", en: "Have you vomited?" }, reply: { ar: "مرّة وحدة بس.", en: "Only once." }, note: "Vomited once", need: ["vomit|emesis|threw up"], trap: { pattern: "(vomit\\w*|emesis)[^.;,]*(a lot|many|repeated|persistent|severe|frequent)|(a lot|many|repeated|persistent|severe|frequent)[^.;,]*(vomit|emesis)", why: "مرّة وحدة means “one time”. Alone, مرّة can mean “a lot”." } },
      { id: "ache", ask: { ar: "وين الألم بالضبط؟", en: "Where exactly is the pain?" }, reply: { ar: "جسمي كله مكسّر، وورا عيوني يوجعني.", en: "My whole body aches, and it hurts behind my eyes." }, note: "Body aches and pain behind the eyes", need: ["ache|myalg|body pain|behind (the |her )?eye|retro-?orbital"], trap: { pattern: "fractur|broken", why: "مكسّر is a way to say “aching all over”, not a broken bone." } },
      { id: "mosquito", ask: { ar: "قرصك بعوض قريب؟", en: "Have mosquitoes bitten you recently?" }, reply: { ar: "إيه، كثير. فيه عمارة تنبني جنب بيتنا.", en: "Yes, a lot. There is a building site next to our house." }, note: "Many mosquito bites, lives beside a building site", need: ["mosquito|insect|bites|bitten"] },
      { id: "neck", ask: { ar: "رقبتك متصلّبة؟", en: "Is your neck stiff?" }, reply: { ar: "لا.", en: "No." }, note: "No neck stiffness", need: ["neck|mening"], negative: true },
      { id: "pregnant", ask: { ar: "فيه احتمال تكونين حامل؟", en: "Could you be pregnant?" }, reply: { ar: "لا، الدورة جتني الأسبوع اللي راح.", en: "No, I had my period last week." }, note: "Not pregnant, last period one week ago", need: ["pregnan|\\blmp\\b|period|menstru"] },
      ALLERGY,
      { id: "worry", ask: { ar: "إيش أكثر شي مقلقك؟", en: "What worries you most?" }, reply: { ar: "خايفة أعدي عيالي.", en: "I am afraid I will pass it to my children." }, note: "Worried about passing it to her children", need: ["child|kids|infect|contag|worr|afraid"] },
    ],
  },
  {
    id: "back",
    title: { en: "Back pain", ar: "ألم في الظهر" },
    who: { en: "Fahad, 40, truck driver, primary care in Makkah", ar: "فهد، 40 سنة، سائق شاحنة، مركز صحي في مكة" },
    opening: { ar: "ظهري يوجعني ومو قادر أمشي زين. أحسبه شد عضلي.", en: "My back hurts and I cannot walk well. I think it is a muscle strain." },
    likely: "Cauda equina syndrome",
    first: "Leg neurology with perianal sensation, then an emergency MRI and an urgent spine surgery call. Do not send him home with painkillers.",
    facts: [
      { id: "start", ask: { ar: "متى بدأ؟ وإيش كنت تسوي؟", en: "When did it start, and what were you doing?" }, reply: { ar: "قبل ثلاث أيام، بعد ما شلت صندوق ثقيل.", en: "Three days ago, after I lifted a heavy box." }, note: "Started 3 days ago after lifting a heavy box", need: ["3 day|three day|lift|heavy"] },
      { id: "legs", ask: { ar: "الألم يروح لمكان ثاني؟", en: "Does the pain go anywhere else?" }, reply: { ar: "ينزل على رجولي الثنتين.", en: "It goes down both my legs." }, note: "Pain down both legs", need: ["both|bilateral|two legs", "leg|sciatic"], red: "Pain in both legs, not one, suggests pressure on the whole cauda equina.", trap: { pattern: "(one|left|right|single) leg|unilateral", why: "رجولي الثنتين means both legs." } },
      { id: "bladder", ask: { ar: "عندك صعوبة في التبوّل؟", en: "Do you have trouble passing urine?" }, reply: { ar: "من الصبح ما أقدر أتبوّل زين.", en: "Since this morning I cannot pass urine properly." }, note: "Difficulty passing urine since this morning", need: ["urin|bladder|retention|void|micturi|wee"], red: "New bladder trouble with back pain is an emergency.", trap: { pattern: "dysuria|burning|\\buti\\b", why: "He cannot pass urine. He did not say it burns." } },
      { id: "numb", ask: { ar: "سؤال مهم: فيه تنميل بين الفخذين أو حول فتحة الشرج؟", en: "An important question: any numbness between your thighs or around the back passage?" }, reply: { ar: "إيه، فيه تنميل… استحيت أقول لك.", en: "Yes, there is numbness… I was too shy to tell you." }, note: "Numbness between the thighs (saddle area)", need: ["numb|saddle|anaesth|anesth|sensation|tingl", "saddle|thigh|perine|perianal|genital|between|groin|anal"], red: "Saddle numbness. He will not say it unless you ask." },
      { id: "weak", ask: { ar: "فيه ضعف في الرجول؟", en: "Are your legs weak?" }, reply: { ar: "إيه، رجلي اليمين ضعيفة، تعلق وأنا أمشي.", en: "Yes, my right leg is weak. It catches when I walk." }, note: "Right leg weakness, foot catches when walking", need: ["weak|foot drop|power"], red: "New weakness means the nerves are being damaged." },
      { id: "fever", ask: { ar: "جاتك حرارة؟", en: "Have you had a fever?" }, reply: { ar: "لا.", en: "No." }, note: "No fever", need: ["fever|pyrexi|temperature"], negative: true },
      { id: "weight", ask: { ar: "نزل وزنك بدون سبب؟", en: "Have you lost weight without trying?" }, reply: { ar: "لا، بالعكس زاد.", en: "No, the opposite, it went up." }, note: "No weight loss", need: ["weight"], negative: true },
      { id: "accident", ask: { ar: "طحت أو صار لك حادث؟", en: "Did you have a fall or an accident?" }, reply: { ar: "لا، ما طحت.", en: "No, I did not fall." }, note: "No fall or accident", need: ["fall|fell|accident|trauma|injur"], negative: true },
      { id: "medicine", ask: { ar: "إيش الأدوية اللي تاخذها؟", en: "What medicines do you take?" }, reply: { ar: "بنادول بس، وما نفع.", en: "Only Panadol, and it did not help." }, note: "Paracetamol only, no relief", need: ["paracetamol|panadol|acetaminophen"] },
      { id: "history", ask: { ar: "عندك أمراض مزمنة؟", en: "Do you have any long-term illness?" }, reply: { ar: "ما عندي شي، الحمد لله.", en: "Nothing, thank God." }, note: "No long-term illness", need: ["illness|\\bpmh\\b|medical|condition|disease|healthy"], negative: true },
      ALLERGY,
      { id: "hope", ask: { ar: "إيش تحب نسوي لك اليوم؟", en: "What would you like us to do for you today?" }, reply: { ar: "أبغى إبرة مسكّن وأرجع لشغلي.", en: "I want a painkiller injection so I can go back to work." }, note: "Wants a painkiller injection and to return to work", need: ["injection|painkiller|analges|work"] },
    ],
  },
];
