/** First page of the open edition. A student who already has a key or a guide goes straight to the dashboard. */
import Link from "next/link";
import { BookOpenCheck, Brain, Gamepad2, HeartHandshake, KeyRound, Languages, ListChecks, Lock, PlayCircle, Sparkles, Stethoscope, Wallet } from "lucide-react";
import { LanguageSwitch } from "@/components/i18n/LanguageSwitch";
import { OpenGuide } from "@/components/lecture/ShareGuide";
import { BrandMark } from "@/components/shell/AppShell";
import { useSay } from "../say";

export default function Welcome() {
  const say = useSay();
  const why = [
    { icon: Wallet, title: say("Really free", "مجاني فعلًا"), text: say("Your lectures are read by Google's free AI models with your own free key. No account here, no card, no subscription.", "تُقرأ محاضراتك بنماذج Google المجانية وبمفتاحك المجاني. لا حساب هنا ولا بطاقة ولا اشتراك.") },
    { icon: KeyRound, title: say("Nobody can use up your allowance", "لا أحد يستهلك رصيدك"), text: say("Every student has their own daily allowance. If yours is used up one day, the guide waits and continues by itself the next.", "لكل طالب رصيده اليومي الخاص. وإذا انتهى رصيدك في يوم، ينتظر الدليل ثم يكتمل وحده في اليوم التالي.") },
    { icon: HeartHandshake, title: say("One guide for the whole class", "دليل واحد للدفعة كلها"), text: say("Send a finished guide to your classmates as one file. Opening it uses no AI at all.", "أرسل الدليل الجاهز إلى زملائك في ملف واحد. فتحه لا يستخدم الذكاء الاصطناعي إطلاقًا.") },
    { icon: Lock, title: say("Your slides stay with you", "شرائحك تبقى عندك"), text: say("Files, guides and answers are saved in your browser. There is no server that could keep them.", "تُحفظ الملفات والأدلة والإجابات في متصفحك. لا يوجد خادم يحتفظ بها.") },
  ];
  const what = [
    { icon: BookOpenCheck, text: say("Every slide explained in plain English or Arabic", "شرح كل شريحة بالعربية أو بإنجليزية بسيطة") },
    { icon: ListChecks, text: say("MCQs and clinical cases with full reasoning", "أسئلة اختيار من متعدد وحالات سريرية مع التعليل") },
    { icon: Brain, text: say("Flashcards that come back just before you forget", "بطاقات تعود قبل أن تنسى مباشرة") },
    { icon: Gamepad2, text: say("25 learning games and animated diagrams", "25 لعبة تعليمية ورسومات متحركة") },
    { icon: Stethoscope, text: say("OSCE stations and SMLE preparation", "محطات OSCE واستعداد لاختبار SMLE") },
    { icon: Languages, text: say("A patient who speaks everyday Saudi Arabic", "مريض يتحدث باللهجة السعودية اليومية") },
  ];
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-[1080px] items-center gap-2.5 px-4 py-4">
        <BrandMark size={34} /><span className="flex-1 font-display text-lg font-bold">Med Nexus</span><LanguageSwitch />
      </header>
      <main id="main" className="mx-auto max-w-[1080px] space-y-12 px-4 pb-14 pt-6 sm:pt-12">
        <section className="max-w-3xl">
          <p className="card-tab"><Sparkles size={13} className="text-teal" /> {say("FREE · NO ACCOUNT · FOR MEDICAL STUDENTS", "مجاني · بلا حساب · لطلاب الطب")}</p>
          <h1 className="mt-3 text-4xl font-extrabold leading-tight sm:text-6xl sm:leading-[1.05]">{say("Upload a lecture. Get everything you need to master it.", "ارفع محاضرة، واحصل على كل ما تحتاجه لإتقانها.")}</h1>
          <p className="mt-4 max-w-2xl text-lg text-muted">{say("Med Nexus turns your slides into explanations, questions, flashcards, games and clinical cases, always linked back to the slide they came from.", "يحوّل Med Nexus شرائحك إلى شروحات وأسئلة وبطاقات وألعاب وحالات سريرية، مع رابط دائم إلى الشريحة الأصلية.")}</p>
          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <Link href="/key" className="btn btn-primary !min-h-[52px] !px-6 !text-[17px]" data-testid="start">{say("Start free", "ابدأ مجانًا")}</Link>
            <Link href="/sample" className="btn btn-ghost !min-h-[52px]" data-testid="try-sample"><PlayCircle size={18} /> {say("Try a sample lecture", "جرّب محاضرة نموذجية")}</Link>
            <OpenGuide compact />
          </div>
        </section>
        <section className="grid gap-4 sm:grid-cols-2" aria-label={say("Why it is free", "لماذا هو مجاني")}>
          {why.map(({ icon: Icon, title, text }) => (
            <div key={title} className="card flex gap-4 p-5"><Icon size={24} className="mt-0.5 shrink-0 text-teal" /><div><h2 className="font-display text-lg font-bold">{title}</h2><p className="mt-1 text-muted">{text}</p></div></div>
          ))}
        </section>
        <section>
          <h2 className="font-display text-2xl font-bold">{say("In every guide", "في كل دليل")}</h2>
          <ul className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">{what.map(({ icon: Icon, text }) => <li key={text} className="flex items-center gap-3"><Icon size={19} className="shrink-0 text-coral" /> {text}</li>)}</ul>
        </section>
      </main>
      <footer className="border-t border-line px-4 py-5 text-center text-xs text-muted">
        {say("Educational study aid, not a clinical decision-making tool. AI-generated content can contain errors: always check it against your lecture and teachers. Not affiliated with any university, SCFHS or Google.", "أداة تعليمية وليست أداة لاتخاذ قرارات سريرية. قد يحتوي المحتوى المُنشأ بالذكاء الاصطناعي على أخطاء، فراجعه دائمًا مع محاضرتك وأساتذتك. لا تتبع أي جامعة أو هيئة التخصصات الصحية أو Google.")}{" "}
        <Link href="/privacy" className="underline">{say("Privacy", "الخصوصية")}</Link>
      </footer>
    </div>
  );
}
