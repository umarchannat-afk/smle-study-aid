/** What leaves the browser, and what does not. Keep in step with the page's security policy in ../../index.html. */
import { SectionHeader } from "@/components/ui/SectionHeader";
import { useSay } from "../say";

export default function Privacy() {
  const say = useSay();
  const parts = [
    { title: say("What stays in your browser", "ما يبقى في متصفحك"), items: [
      say("Your files, guides, answers, name and settings. Med Nexus has no server and no accounts, so nobody running it can see them.", "ملفاتك وأدلتك وإجاباتك واسمك وإعداداتك. لا يملك Med Nexus خادمًا ولا حسابات، فلا يستطيع القائمون عليه رؤيتها."),
      say("Your Google key. It is sent only to Google. Other people who use this browser profile can use it too, so remove it on a shared computer.", "مفتاح Google الخاص بك، ولا يُرسل إلا إلى Google. يستطيع من يستخدم المتصفح نفسه استخدامه أيضًا، فأزله من الأجهزة المشتركة."),
      say("There is no advertising, no tracking and no cookies.", "لا إعلانات ولا تتبّع ولا ملفات تعريف ارتباط."),
    ] },
    { title: say("What is sent, and to whom", "ما يُرسل وإلى من"), items: [
      say("Google (the AI): the text of your lecture, pictures of slides that have little text, and your questions to the tutor. On the free plan Google may use them to improve its products, and trained people may read them. Never upload information that identifies a patient, and only upload lectures you are allowed to use.", "Google (الذكاء الاصطناعي): نص محاضرتك وصور الشرائح قليلة النص وأسئلتك للمعلّم. قد تستخدمها Google في الخطة المجانية لتحسين منتجاتها، وقد يطّلع عليها مراجعون. لا ترفع أبدًا معلومات تدل على مريض، وارفع فقط ما يحق لك استخدامه."),
      say("Wikimedia, Openverse and the US National Library of Medicine: only a few search words, when a guide looks for a free picture or a reference.", "Wikimedia وOpenverse والمكتبة الوطنية الأمريكية للطب: كلمات بحث قليلة فقط، عندما يبحث الدليل عن صورة مجانية أو مرجع."),
      say("Your browser's own speech service (for example Google's or Apple's), only when you use the microphone.", "خدمة الصوت في متصفحك (من Google أو Apple مثلًا)، فقط عند استخدام الميكروفون."),
      say("The website host: like every website, it sees that your browser loaded the page.", "مستضيف الموقع: مثل أي موقع، يرى أن متصفحك فتح الصفحة."),
      say("Links to textbooks and libraries open those websites, which have their own rules.", "تفتح روابط الكتب والمكتبات مواقعها، ولكل منها قواعده."),
    ] },
    { title: say("Sharing and deleting", "المشاركة والحذف"), items: [
      say("\"Share with classmates\" makes a file with the guide and the lecture's text. You decide who gets it. Your key, your answers and the original slides are not in it.", "ينشئ زر \"شارك مع زملائك\" ملفًا فيه الدليل ونص المحاضرة، وأنت تقرر من يحصل عليه. لا يضم مفتاحك ولا إجاباتك ولا الشرائح الأصلية."),
      say("Settings → Delete everything removes it all from this browser at once.", "الإعدادات ← احذف كل شيء: يزيل كل شيء من هذا المتصفح فورًا."),
    ] },
  ];
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <SectionHeader kicker={say("Privacy", "الخصوصية")} title={say("Your lectures are yours", "محاضراتك ملكك")} />
      {parts.map((p) => <section key={p.title} className="card p-5"><h2 className="font-display text-xl font-bold">{p.title}</h2><ul className="mt-3 list-disc space-y-2 ps-5">{p.items.map((x) => <li key={x}>{x}</li>)}</ul></section>)}
    </div>
  );
}
