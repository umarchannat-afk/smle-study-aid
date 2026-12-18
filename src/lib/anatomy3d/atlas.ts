// The 3D anatomy explorer: one viewer, one model file per body system, each loaded only when chosen.
// All meshes come from BodyParts3D 3.0 (CC BY-SA 2.1 JP), grouped and simplified by scripts/models3d.
// These systems are not matched to lectures (empty strong/weak terms); only the skull is, via models.ts.
import { SKULL, type AnatomyModel, type Bi, type Part } from "./models";

const credit = SKULL.credit;
const p = (en: string, ar: string, factEn: string, factAr: string, quiz = true): Part => ({ name: { en, ar }, fact: { en: factEn, ar: factAr }, quiz });
const model = (id: string, title: Bi, parts: Record<string, Part>): AnatomyModel => ({ id, src: `/models3d/${id}.glb`, title, credit, parts, strong: [], weak: [] });

const diaphragm = p("Diaphragm", "الحجاب الحاجز", "The main muscle of breathing; supplied by the phrenic nerve (C3–C5).", "العضلة الرئيسية للتنفس، يعصّبها العصب الحجابي (C3–C5).");

export const SKELETON = model("skeleton", { en: "Skeleton", ar: "الهيكل العظمي" }, {
  skull: p("Skull (cranium and facial bones)", "الجمجمة (القحف وعظام الوجه)", "Joined by immovable sutures. Open the Skull system to explore each bone.", "عظامها متصلة بدروز غير متحركة. افتح نظام الجمجمة لاستكشاف كل عظم.", false),
  mandible: p("Mandible", "الفك السفلي", "The only movable skull bone; it meets the temporal bone at the temporomandibular joint.", "العظم المتحرك الوحيد في الجمجمة، ويتمفصل مع العظم الصدغي في المفصل الصدغي الفكي."),
  teeth: p("Teeth", "الأسنان", "Adults have 32 permanent teeth: in each quadrant 2 incisors, 1 canine, 2 premolars and 3 molars.", "للبالغ 32 سنًا دائمة: في كل ربع قاطعان ونابٌ وضاحكان وثلاثة أضراس.", false),
  hyoid: p("Hyoid bone", "العظم اللامي", "Lies at the level of C3 and articulates with no other bone; it anchors tongue and neck muscles.", "يقع بمستوى الفقرة C3 ولا يتمفصل مع أي عظم آخر، وتتصل به عضلات اللسان والعنق.", false),
  cervical: p("Cervical vertebrae", "الفقرات العنقية", "Seven vertebrae (C1–C7) with transverse foramina, which carry the vertebral arteries (usually not through C7).", "سبع فقرات (C1–C7) لها ثقوب مستعرضة يمر فيها الشريانان الفقريان (عادةً لا يمران عبر C7)."),
  thoracicV: p("Thoracic vertebrae", "الفقرات الصدرية", "Twelve vertebrae (T1–T12) with costal facets that articulate with the ribs.", "اثنتا عشرة فقرة (T1–T12) لها وجيهات ضلعية تتمفصل مع الأضلاع."),
  lumbar: p("Lumbar vertebrae", "الفقرات القطنية", "Five large vertebrae. The spinal cord usually ends at L1–L2, so lumbar puncture is done at L3–L4 or L4–L5.", "خمس فقرات كبيرة. ينتهي الحبل الشوكي عادةً عند L1–L2، لذا يُجرى البزل القطني عند L3–L4 أو L4–L5."),
  sacrum: p("Sacrum", "العجز", "Five fused vertebrae forming the back of the pelvis; it joins the hip bones at the sacroiliac joints.", "خمس فقرات ملتحمة تشكّل الجزء الخلفي من الحوض، وتتصل بعظمي الورك في المفصلين العجزيين الحرقفيين."),
  discs: p("Intervertebral discs", "الأقراص بين الفقرات", "A nucleus pulposus inside an annulus fibrosus; herniation is most common at L4–L5 and L5–S1.", "نواة لبية داخل حلقة ليفية، والانزلاق أكثر شيوعًا عند L4–L5 وL5–S1."),
  ribs: p("Ribs", "الأضلاع", "Twelve pairs: 1–7 are true ribs, 8–10 false ribs and 11–12 floating ribs.", "اثنا عشر زوجًا: 1–7 أضلاع حقيقية، و8–10 كاذبة، و11–12 عائمة."),
  costal: p("Costal cartilages", "الغضاريف الضلعية", "Hyaline cartilage joining the ribs to the sternum, which lets the chest wall move with breathing.", "غضروف زجاجي يصل الأضلاع بالقص، ويسمح لجدار الصدر بالحركة مع التنفس."),
  sternum: p("Sternum", "عظم القص", "Manubrium, body and xiphoid process; the sternal angle marks the 2nd rib and the T4–T5 level.", "القبضة والجسم والناتئ الخنجري، وتحدد الزاوية القصية مستوى الضلع الثاني والفقرتين T4–T5."),
  clavicle: p("Clavicle", "الترقوة", "The most commonly fractured bone, usually in its middle third.", "أكثر العظام تعرضًا للكسر، وغالبًا في ثلثها الأوسط."),
  scapula: p("Scapula", "لوح الكتف", "Its glenoid cavity forms the shoulder joint; it joins the trunk only through the clavicle and muscles.", "يشكّل تجويفه الحقاني مفصل الكتف، ولا يتصل بالجذع إلا عبر الترقوة والعضلات."),
  humerus: p("Humerus", "عظم العضد", "A mid-shaft fracture can injure the radial nerve in the spiral groove, causing wrist drop.", "قد يصيب كسر منتصف جسمه العصب الكعبري في الميزاب الحلزوني فيسبب تدلي الرسغ."),
  radius: p("Radius", "الكعبرة", "The lateral forearm bone; a distal fracture after a fall on an outstretched hand is a Colles fracture.", "العظم الوحشي في الساعد، وكسر نهايته البعيدة بعد السقوط على اليد الممدودة هو كسر كوليس."),
  ulna: p("Ulna", "الزند", "The medial forearm bone; its olecranon forms the point of the elbow.", "العظم الإنسي في الساعد، ويشكّل ناتئه المرفقي رأس المرفق."),
  carpals: p("Carpal bones", "عظام الرسغ", "Eight wrist bones; the scaphoid is fractured most often and can develop avascular necrosis.", "ثمانية عظام، والزورقي أكثرها كسرًا وقد يصاب بالنخر اللاوعائي."),
  metacarpals: p("Metacarpals", "عظام مشط اليد", "Five bones of the palm; a fracture of the fifth metacarpal neck is a boxer's fracture.", "خمسة عظام في راحة اليد، وكسر عنق المشط الخامس يسمى كسر الملاكم."),
  handPhalanges: p("Finger bones (phalanges)", "سلاميات أصابع اليد", "Fourteen in each hand: three in each finger and two in the thumb.", "أربع عشرة في كل يد: ثلاث في كل إصبع واثنتان في الإبهام."),
  hip: p("Hip bone", "عظم الورك", "The fused ilium, ischium and pubis, which meet at the acetabulum.", "الحرقفة والإسك والعانة ملتحمة، وتلتقي في الحُق."),
  femur: p("Femur", "عظم الفخذ", "The longest, strongest bone; a femoral neck fracture can cut the blood supply to the head (avascular necrosis).", "أطول العظام وأقواها، وقد يقطع كسر العنق التروية عن رأسه فيسبب النخر اللاوعائي."),
  patella: p("Patella", "الرضفة", "The largest sesamoid bone, lying within the quadriceps tendon.", "أكبر العظام السمسمانية، وتقع داخل وتر العضلة رباعية الرؤوس."),
  tibia: p("Tibia", "الظنبوب", "The weight-bearing leg bone; its medial surface lies just under the skin, so open fractures are common.", "عظم الساق الحامل للوزن، وسطحه الإنسي تحت الجلد مباشرة فتكثر كسوره المفتوحة."),
  fibula: p("Fibula", "الشظية", "Bears little weight; the common fibular nerve winds around its neck and injury there causes foot drop.", "لا تحمل وزنًا يُذكر، ويلتف العصب الشظوي المشترك حول عنقها وإصابته هناك تسبب تدلي القدم."),
  tarsals: p("Tarsal bones", "عظام الرصغ", "Seven bones; the talus takes body weight from the tibia and the calcaneus forms the heel.", "سبعة عظام، ينقل الكاحل الوزن من الظنبوب ويشكّل العقب الكعب."),
  metatarsals: p("Metatarsals", "عظام مشط القدم", "Five forefoot bones; the base of the fifth is often fractured in an inversion injury.", "خمسة عظام، وكثيرًا ما تنكسر قاعدة الخامس في إصابات انقلاب القدم للداخل."),
  footPhalanges: p("Toe bones (phalanges)", "سلاميات أصابع القدم", "Fourteen in each foot: two in the big toe and three in each other toe.", "أربع عشرة في كل قدم: اثنتان في الإبهام وثلاث في كل إصبع آخر."),
});

export const MUSCLES = model("muscles", { en: "Muscles", ar: "العضلات" }, {
  temporalis: p("Temporalis", "العضلة الصدغية", "Elevates and retracts the mandible; supplied by the mandibular nerve (V3).", "ترفع الفك السفلي وتسحبه للخلف، يعصّبها العصب الفكي السفلي (V3)."),
  masseter: p("Masseter", "العضلة الماضغة", "The main chewing muscle; it elevates the mandible and is supplied by V3.", "عضلة المضغ الرئيسية، ترفع الفك السفلي ويعصّبها V3."),
  sternocleidomastoid: p("Sternocleidomastoid", "العضلة القصية الترقوية الخشائية", "Turns the head to the opposite side; supplied by the accessory nerve (CN XI).", "تدير الرأس إلى الجهة المقابلة، يعصّبها العصب الإضافي (XI)."),
  trapezius: p("Trapezius", "العضلة شبه المنحرفة", "Elevates, retracts and rotates the scapula; supplied by the accessory nerve (CN XI).", "ترفع لوح الكتف وتسحبه وتدوّره، يعصّبها العصب الإضافي (XI)."),
  deltoid: p("Deltoid", "العضلة الدالية", "Abducts the arm after the first 15°; supplied by the axillary nerve, at risk in surgical neck fractures of the humerus.", "تبعّد الذراع بعد أول 15°، ويعصّبها العصب الإبطي المعرّض للإصابة في كسور العنق الجراحي للعضد."),
  pectoralisMajor: p("Pectoralis major", "العضلة الصدرية الكبرى", "Adducts and medially rotates the arm; supplied by the medial and lateral pectoral nerves.", "تقرّب الذراع وتدوّره للداخل، يعصّبها العصبان الصدريان الإنسي والوحشي."),
  serratusAnterior: p("Serratus anterior", "العضلة المنشارية الأمامية", "Holds the scapula against the chest wall; long thoracic nerve injury causes a winged scapula.", "تثبّت لوح الكتف على جدار الصدر، وإصابة العصب الصدري الطويل تسبب لوح الكتف المجنّح."),
  latissimus: p("Latissimus dorsi", "العضلة الظهرية العريضة", "Extends, adducts and medially rotates the arm; supplied by the thoracodorsal nerve.", "تبسط الذراع وتقرّبه وتدوّره للداخل، يعصّبها العصب الصدري الظهري."),
  rectusAbdominis: p("Rectus abdominis", "العضلة المستقيمة البطنية", "Flexes the trunk; tendinous intersections divide it into the 'six-pack' segments.", "تثني الجذع، وتقسمها التقاطعات الوترية إلى المقاطع الظاهرة."),
  externalOblique: p("External oblique", "العضلة المائلة الخارجية", "The outermost flat abdominal muscle; the lower edge of its aponeurosis forms the inguinal ligament.", "أكثر عضلات البطن المسطحة سطحية، والحافة السفلية لصفاقها تشكّل الرباط الإربي."),
  biceps: p("Biceps brachii", "العضلة ذات الرأسين العضدية", "The main supinator of the forearm and an elbow flexor; supplied by the musculocutaneous nerve.", "المستلقية الرئيسية للساعد وتثني المرفق، يعصّبها العصب العضلي الجلدي."),
  triceps: p("Triceps brachii", "العضلة ثلاثية الرؤوس العضدية", "The main extensor of the elbow; supplied by the radial nerve.", "الباسطة الرئيسية للمرفق، يعصّبها العصب الكعبري."),
  brachialis: p("Brachialis", "العضلة العضدية", "The main flexor of the elbow; supplied mainly by the musculocutaneous nerve.", "المثنية الرئيسية للمرفق، يعصّبها أساسًا العصب العضلي الجلدي."),
  brachioradialis: p("Brachioradialis", "العضلة العضدية الكعبرية", "Flexes the elbow when the forearm is half-pronated; supplied by the radial nerve.", "تثني المرفق والساعد في وضع نصف الكب، يعصّبها العصب الكعبري."),
  forearmFlexors: p("Forearm flexors", "عضلات الساعد المثنية", "Arise mainly from the medial epicondyle; most are supplied by the median nerve.", "تنشأ أساسًا من اللقيمة الإنسية، ويعصّب معظمها العصب المتوسط."),
  forearmExtensors: p("Forearm extensors", "عضلات الساعد الباسطة", "Arise mainly from the lateral epicondyle (overuse causes tennis elbow); supplied by the radial nerve and its deep branch.", "تنشأ أساسًا من اللقيمة الوحشية (إجهادها يسبب مرفق لاعب التنس)، يعصّبها العصب الكعبري وفرعه العميق."),
  gluteusMaximus: p("Gluteus maximus", "العضلة الألوية الكبرى", "The main extensor of the hip, used in climbing and rising from a chair; supplied by the inferior gluteal nerve.", "الباسطة الرئيسية للورك عند الصعود والنهوض من الجلوس، يعصّبها العصب الألوي السفلي."),
  gluteusMedius: p("Gluteus medius", "العضلة الألوية الوسطى", "Abducts the hip and keeps the pelvis level in walking; weakness gives a positive Trendelenburg sign.", "تبعّد الورك وتحفظ توازن الحوض أثناء المشي، وضعفها يعطي علامة ترندلنبرغ إيجابية."),
  tensorFasciaeLatae: p("Tensor fasciae latae", "العضلة الموترة للفافة العريضة", "Tenses the iliotibial tract and helps abduct the hip; supplied by the superior gluteal nerve.", "تشدّ السبيل الحرقفي الظنبوبي وتساعد في تبعيد الورك، يعصّبها العصب الألوي العلوي."),
  sartorius: p("Sartorius", "العضلة الخياطية", "The longest muscle in the body; it forms the lateral border of the femoral triangle.", "أطول عضلة في الجسم، وتشكّل الحد الوحشي للمثلث الفخذي."),
  quadriceps: p("Quadriceps femoris", "العضلة رباعية الرؤوس الفخذية", "Four heads that extend the knee through the patellar ligament; supplied by the femoral nerve.", "أربعة رؤوس تبسط الركبة عبر الرباط الرضفي، يعصّبها العصب الفخذي."),
  adductors: p("Thigh adductors", "العضلات المقرِّبة للفخذ", "Adduct the thigh; supplied mainly by the obturator nerve.", "تقرّب الفخذ، يعصّبها أساسًا العصب السدادي."),
  hamstrings: p("Hamstrings", "عضلات الفخذ الخلفية", "Extend the hip and flex the knee; supplied by the sciatic nerve.", "تبسط الورك وتثني الركبة، يعصّبها العصب الوركي."),
  gastrocnemius: p("Gastrocnemius", "العضلة التوأمية الساقية", "Plantarflexes the foot and flexes the knee; it joins the soleus in the Achilles tendon.", "تثني القدم أخمصيًا وتثني الركبة، وتشترك مع النعلية في وتر أخيل."),
  soleus: p("Soleus", "العضلة النعلية", "A key postural plantarflexor and a major part of the calf muscle pump for venous return.", "مثنية أخمصية مهمة لوضعية الجسم، وجزء أساسي من مضخة عضلات الساق للعود الوريدي."),
  tibialisAnterior: p("Tibialis anterior", "العضلة الظنبوبية الأمامية", "Dorsiflexes and inverts the foot; supplied by the deep fibular nerve, whose injury causes foot drop.", "تثني القدم ظهريًا وتقلبها للداخل، يعصّبها العصب الشظوي العميق وإصابته تسبب تدلي القدم."),
  fibularis: p("Fibularis longus and brevis", "العضلتان الشظويتان الطويلة والقصيرة", "Evert the foot; supplied by the superficial fibular nerve.", "تقلبان القدم للخارج، يعصّبهما العصب الشظوي السطحي."),
  diaphragm,
});

export const BRAIN = model("brain", { en: "Brain", ar: "الدماغ" }, {
  precentral: p("Precentral gyrus", "التلفيف أمام المركزي", "The primary motor cortex; the body is mapped along it as the motor homunculus.", "القشرة الحركية الأولية، ويُمثَّل الجسم على طولها بما يسمى القزم الحركي."),
  postcentral: p("Postcentral gyrus", "التلفيف خلف المركزي", "The primary somatosensory cortex for touch, pain and position sense.", "القشرة الحسية الجسدية الأولية للمس والألم وحس الوضع."),
  frontalGyri: p("Superior and middle frontal gyri", "التلفيفان الجبهيان العلوي والأوسط", "Frontal lobe cortex for planning and attention; the frontal eye field lies in the middle frontal gyrus.", "قشرة الفص الجبهي للتخطيط والانتباه، ويقع الحقل البصري الجبهي في التلفيف الجبهي الأوسط."),
  temporalGyri: p("Temporal gyri", "التلافيف الصدغية", "The superior temporal gyrus holds the auditory cortex and, at its back on the dominant side, Wernicke's area for understanding language.", "يضم التلفيف الصدغي العلوي القشرة السمعية، وفي مؤخرته في الجهة السائدة منطقة فيرنيكه لفهم اللغة."),
  parietalGyri: p("Angular and supramarginal gyri", "التلفيفان الزاوي وفوق الحافي", "Inferior parietal lobule; a dominant angular gyrus lesion can cause Gerstmann syndrome.", "الفصيص الجداري السفلي، وآفة التلفيف الزاوي في الجهة السائدة قد تسبب متلازمة غيرستمان."),
  occipital: p("Occipital lobe", "الفص القذالي", "Contains the primary visual cortex; a lesion causes a contralateral homonymous hemianopia.", "يحتوي القشرة البصرية الأولية، وآفته تسبب عمى شقيًا متماثلًا في الجهة المقابلة."),
  insula: p("Insula", "الفص الجزيري", "Cortex hidden deep in the lateral sulcus, involved in taste, body awareness and emotion.", "قشرة مخفية في عمق الثلم الوحشي، لها دور في التذوق والإحساس الداخلي والعاطفة."),
  cingulate: p("Cingulate gyrus", "التلفيف الحزامي", "Part of the limbic system, involved in emotion, motivation and pain.", "جزء من الجهاز الحوفي، له دور في العاطفة والدافعية والألم."),
  fusiform: p("Fusiform and parahippocampal gyri", "التلفيفان المغزلي وجانب الحُصين", "The fusiform gyrus helps recognise faces; the parahippocampal gyrus supports memory.", "يساعد التلفيف المغزلي على تمييز الوجوه، ويدعم التلفيف جانب الحُصين الذاكرة."),
  corpusCallosum: p("Corpus callosum", "الجسم الثفني", "The largest commissure, linking the two cerebral hemispheres.", "أكبر حزمة ألياف تربط نصفي الكرة المخيين."),
  ventricles: p("Ventricles", "البطينات الدماغية", "The lateral, third and fourth ventricles hold cerebrospinal fluid, made mainly by the choroid plexus.", "تحتوي البطينات الجانبية والثالث والرابع السائل الدماغي الشوكي الذي تفرزه الضفيرة المشيمية أساسًا."),
  caudate: p("Caudate nucleus", "النواة المذنَّبة", "Part of the basal ganglia; its head shrinks in Huntington disease.", "جزء من العقد القاعدية، ويضمر رأسها في داء هنتنغتون."),
  lentiform: p("Putamen and globus pallidus", "البطامة والكرة الشاحبة", "Basal ganglia nuclei that help control movement.", "نوى من العقد القاعدية تساعد في التحكم بالحركة."),
  thalamus: p("Thalamus", "المهاد", "The relay station for nearly all sensory input to the cortex, except smell.", "محطة ترحيل لمعظم المدخلات الحسية إلى القشرة، عدا الشم."),
  hypothalamus: p("Hypothalamus and mammillary bodies", "الوطاء والجسمان الحلميان", "The hypothalamus controls the pituitary, temperature, hunger and thirst.", "يتحكم الوطاء بالغدة النخامية والحرارة والجوع والعطش."),
  hippocampus: p("Hippocampus", "الحُصين", "Essential for forming new memories; affected early in Alzheimer disease.", "أساسي لتكوين الذكريات الجديدة، ويتأثر مبكرًا في داء ألزهايمر."),
  amygdala: p("Amygdala", "اللوزة الدماغية", "Processes fear and emotional memory.", "تعالج الخوف والذاكرة العاطفية."),
  fornix: p("Fornix", "القبو (الفورنكس)", "The main output pathway of the hippocampus, running to the mammillary bodies.", "المسار الصادر الرئيسي من الحُصين، ويتجه إلى الجسمين الحلميين."),
  midbrain: p("Midbrain", "الدماغ المتوسط", "Holds the nuclei of cranial nerves III and IV; the superior colliculi serve vision and the inferior colliculi hearing.", "يضم نوى العصبين القحفيين الثالث والرابع، والأكيمتان العلويتان للرؤية والسفليتان للسمع."),
  pons: p("Pons", "الجسر", "Holds the nuclei of cranial nerves V, VI and VII and links the cerebrum with the cerebellum.", "يضم نوى الأعصاب القحفية الخامس والسادس والسابع، ويصل المخ بالمخيخ."),
  medulla: p("Medulla oblongata", "النخاع المستطيل", "Contains the breathing and cardiovascular centres and the nuclei of cranial nerves IX to XII.", "يحتوي مراكز التنفس والقلب والأوعية ونوى الأعصاب القحفية من التاسع إلى الثاني عشر."),
  cerebellum: p("Cerebellum", "المخيخ", "Coordinates movement and balance; a lesion causes ataxia on the same side.", "ينسّق الحركة والتوازن، وآفته تسبب ترنحًا في الجهة نفسها."),
  pituitary: p("Pituitary gland", "الغدة النخامية", "Sits in the sella turcica; a tumour pressing on the optic chiasm causes bitemporal hemianopia.", "تقع في السرج التركي، والورم الضاغط على التصالب البصري يسبب عمى شقيًا صدغيًا مزدوجًا."),
  pineal: p("Pineal gland", "الغدة الصنوبرية", "Secretes melatonin, which helps regulate the sleep–wake cycle.", "تفرز الميلاتونين الذي ينظم دورة النوم واليقظة."),
  optic: p("Optic nerves, chiasm and tracts", "الأعصاب والتصالب والسبل البصرية", "At the chiasm, fibres from the nasal half of each retina cross to the other side.", "في التصالب تعبر ألياف النصف الأنفي من كل شبكية إلى الجهة الأخرى."),
});

export const THORAX = model("thorax", { en: "Heart & lungs", ar: "القلب والرئتان" }, {
  heart: p("Heart", "القلب", "Shown as its outer wall (chambers are not modelled). Its apex lies at the left 5th intercostal space, midclavicular line.", "يظهر هنا جداره الخارجي فقط (دون الحجرات). تقع قمته في المسافة الوربية الخامسة اليسرى على خط منتصف الترقوة."),
  coronaries: p("Coronary arteries and cardiac veins", "الشرايين التاجية والأوردة القلبية", "The left anterior descending artery is the most commonly blocked coronary artery.", "الشريان الأمامي النازل الأيسر أكثر الشرايين التاجية انسدادًا."),
  upperLobeR: p("Right upper lobe", "الفص العلوي للرئة اليمنى", "The right lung has three lobes, separated by the oblique and horizontal fissures.", "للرئة اليمنى ثلاثة فصوص يفصلها الشقان المائل والأفقي."),
  middleLobeR: p("Right middle lobe", "الفص الأوسط للرئة اليمنى", "Only the right lung has a middle lobe; the horizontal fissure separates it from the upper lobe.", "الرئة اليمنى وحدها لها فص أوسط، ويفصله الشق الأفقي عن الفص العلوي."),
  lowerLobeR: p("Right lower lobe", "الفص السفلي للرئة اليمنى", "Aspirated material most often reaches it, because the right main bronchus is wider, shorter and more vertical.", "تصل إليه المواد المستنشقة غالبًا لأن القصبة الرئيسية اليمنى أعرض وأقصر وأكثر عمودية."),
  upperLobeL: p("Left upper lobe", "الفص العلوي للرئة اليسرى", "Includes the lingula, the left counterpart of the right middle lobe.", "يضم اللسين، وهو المقابل الأيسر للفص الأوسط الأيمن."),
  lowerLobeL: p("Left lower lobe", "الفص السفلي للرئة اليسرى", "The left lung has only two lobes, separated by the oblique fissure.", "للرئة اليسرى فصان فقط يفصلهما الشق المائل."),
  trachea: p("Trachea", "الرغامى", "Held open by C-shaped cartilage rings; it divides into the main bronchi at the carina, about T4–T5.", "تبقيها حلقات غضروفية على شكل C مفتوحة، وتتفرع إلى القصبتين الرئيسيتين عند الجؤجؤ بمستوى T4–T5 تقريبًا."),
  bronchi: p("Bronchi", "القصبات الهوائية", "The right main bronchus is wider, shorter and more vertical than the left, so inhaled objects usually go right.", "القصبة الرئيسية اليمنى أعرض وأقصر وأكثر عمودية من اليسرى، لذا تتجه الأجسام المستنشقة غالبًا إلى اليمين."),
  aorta: p("Aorta", "الأبهر", "Ascending aorta, arch and descending aorta; the arch gives off the brachiocephalic trunk, left common carotid and left subclavian arteries.", "الأبهر الصاعد والقوس والنازل، ويتفرع من القوس الجذع العضدي الرأسي والسباتي المشترك الأيسر وتحت الترقوة الأيسر."),
  pulmonaryArtery: p("Pulmonary arteries", "الشرايين الرئوية", "Carry deoxygenated blood from the right ventricle to the lungs.", "تنقل الدم غير المؤكسج من البطين الأيمن إلى الرئتين."),
  pulmonaryVeins: p("Pulmonary veins", "الأوردة الرئوية", "Carry oxygenated blood from the lungs to the left atrium; usually four veins.", "تنقل الدم المؤكسج من الرئتين إلى الأذين الأيسر، وهي عادةً أربعة أوردة."),
  svc: p("Superior vena cava", "الوريد الأجوف العلوي", "Returns blood from the head, neck and arms to the right atrium; a lung tumour can compress it (SVC syndrome).", "يعيد الدم من الرأس والعنق والذراعين إلى الأذين الأيمن، وقد يضغطه ورم رئوي (متلازمة الوريد الأجوف العلوي)."),
  ivc: p("Inferior vena cava", "الوريد الأجوف السفلي", "Returns blood from the lower body to the right atrium, passing through the diaphragm at T8.", "يعيد الدم من أسفل الجسم إلى الأذين الأيمن، ويعبر الحجاب الحاجز بمستوى T8."),
  esophagus: p("Esophagus", "المريء", "Passes through the diaphragm at T10; swallowed objects tend to lodge at its natural narrowings.", "يعبر الحجاب الحاجز بمستوى T10، وتميل الأجسام المبتلعة إلى الانحشار في تضيقاته الطبيعية."),
  diaphragm,
});

export const ABDOMEN = model("abdomen", { en: "Abdominal organs", ar: "أعضاء البطن" }, {
  liver: p("Liver", "الكبد", "The largest internal organ, with a dual blood supply from the hepatic artery and the portal vein.", "أكبر الأعضاء الداخلية، وله تروية مزدوجة من الشريان الكبدي والوريد البابي."),
  gallbladder: p("Gallbladder", "المرارة", "Stores and concentrates bile; its fundus lies at the tip of the right 9th costal cartilage (Murphy's sign).", "تخزن الصفراء وتركّزها، ويقع قاعها عند طرف الغضروف الضلعي التاسع الأيمن (علامة مورفي)."),
  stomach: p("Stomach", "المعدة", "Parietal cells secrete acid and intrinsic factor; gastric ulcers are common on the lesser curvature.", "تفرز الخلايا الجدارية الحمض والعامل الداخلي، وتكثر القرحات على الانحناء الأصغر."),
  spleen: p("Spleen", "الطحال", "Lies under the left 9th to 11th ribs; it is often injured in blunt trauma, especially with left lower rib fractures.", "يقع تحت الأضلاع اليسرى من التاسع إلى الحادي عشر، ويُصاب كثيرًا في الرضوض، خاصة مع كسور الأضلاع السفلية اليسرى."),
  pancreas: p("Pancreas", "البنكرياس", "Mostly retroperitoneal; it makes digestive enzymes and, in its islets, insulin and glucagon. Shown with its main duct.", "معظمه خلف الصفاق، يفرز الإنزيمات الهاضمة، وتفرز جزره الإنسولين والغلوكاغون. يظهر مع قناته الرئيسية."),
  duodenum: p("Duodenum", "الاثنا عشري", "The C-shaped first part of the small intestine; the bile and pancreatic ducts open into its second part.", "الجزء الأول من الأمعاء الدقيقة على شكل C، وتنفتح القناتان الصفراوية والبنكرياسية في جزئه الثاني."),
  jejunum: p("Jejunum", "الصائم", "Where most nutrients are absorbed; it has a thicker wall and longer vasa recta than the ileum.", "يُمتص فيه معظم الغذاء، وجداره أسمك وأوعيته المستقيمة أطول من اللفائفي."),
  ileum: p("Ileum", "اللفائفي", "Its terminal part absorbs vitamin B12 and bile salts and is often affected in Crohn disease.", "يمتص جزؤه الأخير فيتامين B12 والأملاح الصفراوية، ويتأثر كثيرًا في داء كرون."),
  colon: p("Colon", "القولون", "Absorbs water and salts; three bands of longitudinal muscle (taeniae coli) run along it.", "يمتص الماء والأملاح، وتمتد على طوله ثلاثة أشرطة عضلية طولية (الشرائط القولونية)."),
  appendix: p("Appendix", "الزائدة الدودية", "Its base lies at McBurney's point, one-third of the way from the anterior superior iliac spine to the umbilicus.", "تقع قاعدتها عند نقطة ماكبرني، على ثلث المسافة من الشوكة الحرقفية الأمامية العلوية إلى السرة."),
  rectum: p("Rectum", "المستقيم", "Stores faeces before defecation; unlike the colon it has no taeniae coli or haustra.", "يخزن البراز قبل التغوط، وعلى خلاف القولون ليس له شرائط ولا جيوب قولونية."),
  kidneyR: p("Right kidney", "الكلية اليمنى", "Sits slightly lower than the left because the liver lies above it.", "تقع أخفض قليلًا من اليسرى لأن الكبد فوقها."),
  kidneyL: p("Left kidney", "الكلية اليسرى", "Its longer renal vein crosses in front of the aorta, so it is preferred for living donor nephrectomy.", "وريدها الكلوي أطول ويعبر أمام الأبهر، لذا تُفضَّل في استئصال الكلية من متبرع حي."),
  adrenals: p("Adrenal glands", "الغدتان الكظريتان", "The cortex makes cortisol, aldosterone and androgens; the medulla makes adrenaline.", "تفرز القشرة الكورتيزول والألدوستيرون والأندروجينات، ويفرز اللب الأدرينالين."),
  ureters: p("Ureters", "الحالبان", "Stones lodge at the pelviureteric junction, the pelvic brim and the entry into the bladder.", "تنحشر الحصيات عند الوصل الحويضي الحالبي وحافة الحوض ومدخل المثانة."),
  bladder: p("Urinary bladder", "المثانة البولية", "A muscular urine reservoir; its trigone is the smooth area between the ureteric openings and the urethra.", "مستودع عضلي للبول، ومثلثها هو المنطقة الملساء بين فتحتي الحالبين والإحليل."),
});

export type AtlasSystem = { model: AnatomyModel; poster: string; mb: number; note: Bi };
/** The explorer's systems, in display order. `note` says honestly what the model does and does not include. */
export const ATLAS: AtlasSystem[] = [
  { model: SKELETON, poster: "/models3d/posters/skeleton.webp", mb: 1.9, note: { en: "Full skeleton, grouped into 28 bone groups.", ar: "الهيكل الكامل مقسّمًا إلى 28 مجموعة عظمية." } },
  { model: SKULL, poster: "/models3d/skull-poster.webp", mb: 1.3, note: { en: "23 individual skull bones.", ar: "23 عظمًا مستقلًا في الجمجمة." } },
  { model: MUSCLES, poster: "/models3d/posters/muscles.webp", mb: 1.9, note: { en: "28 major muscles and muscle groups, not every muscle.", ar: "28 عضلة ومجموعة عضلية رئيسية، وليس كل العضلات." } },
  { model: BRAIN, poster: "/models3d/posters/brain.webp", mb: 1.3, note: { en: "Selected gyri and deep structures, not the whole cortex.", ar: "تلافيف وبنى عميقة مختارة، وليس القشرة كلها." } },
  { model: THORAX, poster: "/models3d/posters/thorax.webp", mb: 1.1, note: { en: "Lungs by lobe, airways, great vessels; heart as outer wall only.", ar: "الرئتان بفصوصهما والمسالك الهوائية والأوعية الكبرى، والقلب بجداره الخارجي فقط." } },
  { model: ABDOMEN, poster: "/models3d/posters/abdomen.webp", mb: 1.1, note: { en: "Digestive organs, kidneys, adrenals, ureters and bladder.", ar: "أعضاء الهضم والكليتان والكظريتان والحالبان والمثانة." } },
];
