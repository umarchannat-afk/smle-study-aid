"use client";
/** Landing section "Why not just ChatGPT?": one live round of the Bluff Test with a real question and slide from the demo lecture. */
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BadgeCheck, Bot, ShieldAlert, ThumbsUp } from "lucide-react";
import { useBi } from "./FeatureTour";
import type { Bi } from "./content";

const b = (en: string, ar: string): Bi => ({ en, ar });
const ROWS: [Bi, Bi][] = [
  [b("Answers only what you ask", "يجيب عما تسأله فقط"), b("Finds what you did not know to ask", "يكشف ما لم يخطر لك أن تسأل عنه")],
  [b("Can sound sure when it is wrong", "قد يبدو واثقًا وهو مخطئ"), b("Opens the slide behind every answer", "يفتح الشريحة وراء كل إجابة")],
  [b("You read, then you forget", "تقرأ ثم تنسى"), b("Brings it back before you forget", "يعيده لك قبل أن تنساه")],
];

export function BluffStory() {
  const { L } = useBi();
  const [pick, setPick] = useState<"trust" | "call" | null>(null);
  return (
    <section className="tws bts" aria-labelledby="bts-title" data-testid="bluff-story">
      <div className="tws-in">
        <div>
          <p className="tws-kick">{L(b("New · Bluff Test", "جديد · اختبار الخداع"))}</p>
          <h2 id="bts-title">{L(b("Why not just ChatGPT?", "لماذا لا تكتفي بـ ChatGPT؟"))}</h2>
          <p className="tws-sub">{L(b("Because a chatbot can sound sure and still be wrong, and in the exam you pay for it. Med Nexus trains you to catch it, and shows you the slide.", "لأن روبوت المحادثة قد يبدو واثقًا وهو مخطئ، وأنت من يدفع الثمن في الاختبار. يدربك Med Nexus على كشفه ويريك الشريحة."))}</p>
          <div className="bts-rows">
            <p><span>{L(b("A chatbot", "روبوت محادثة"))}</span><b>Med Nexus</b></p>
            {ROWS.map(([x, y], i) => <p key={i}><span>{L(x)}</span><b>{L(y)}</b></p>)}
          </div>
        </div>
        <div className="tws-card">
          <p className="tws-eg">{L(b("Try it: is this answer true?", "جرّب: هل هذه الإجابة صحيحة؟"))}</p>
          <h3 className="bt-q">{L(b("Which test does the lecture call the gold standard for H. pylori?", "أي اختبار تسميه المحاضرة المعيار الذهبي للجرثومة الملوية؟"))}</h3>
          <div className="bt-bot" data-s={pick ? "bad" : undefined}><span className="bt-face" aria-hidden><Bot size={24} /></span><div><em>{L(b("sounds sure", "يبدو واثقًا"))}</em><p>{L(b("I am 100% sure:", "أنا متأكد ١٠٠٪:"))} <b>{L(b("the urea breath test.", "اختبار نفس اليوريا."))}</b></p></div></div>
          {!pick ? (
            <div className="bt-acts">
              <button className="bt-act" onClick={() => setPick("trust")} data-testid="story-trust"><ThumbsUp size={20} aria-hidden /> {L(b("I trust it", "أثق به"))}</button>
              <button className="bt-act bt-no" onClick={() => setPick("call")} data-testid="story-call"><ShieldAlert size={20} aria-hidden /> {L(b("It's bluffing", "إنه يخدعني"))}</button>
            </div>
          ) : (
            <div className="bt-proof anim-rise" role="status" data-testid="story-proof">
              <p className="bt-head" data-v={pick === "call" ? "caught" : "fooled"}>{pick === "call" ? L(b("You caught the bluff.", "كشفت الخداع.")) : L(b("It fooled you. One mark lost.", "لقد خدعك. خسرت درجة."))}</p>
              <p className="bt-ans"><BadgeCheck size={20} aria-hidden /><b>{L(b("Histology of a gastric biopsy", "الفحص النسيجي لخزعة المعدة"))}</b></p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <figure><img src="/lecture-assets/micro-gastritis-viral-ge/p-12.jpg" alt={L(b("The lecture slide that names histology as the gold standard", "شريحة المحاضرة التي تذكر الفحص النسيجي كمعيار ذهبي"))} loading="lazy" decoding="async" /><figcaption>{L(b("The proof: slide 12 of the lecture", "الدليل: الشريحة ١٢ من المحاضرة"))}</figcaption></figure>
            </div>
          )}
          <Link href="/demo/?tab=bluff" className="tws-go">{L(b("Take the Bluff Test", "ابدأ اختبار الخداع"))}<ArrowUpRight size={20} className="rtl:-scale-x-100" /></Link>
          <p className="bts-note">{L(b("Example answer written by us. Not a quote from ChatGPT.", "إجابة كمثال كتبناها نحن، وليست اقتباسًا من ChatGPT."))}</p>
        </div>
      </div>
    </section>
  );
}
