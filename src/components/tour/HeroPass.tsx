"use client";
/**
 * Landing hero visuals: a ticket-style "patient case pass" (a real demo case) and a giant
 * "LECTURE [slide] PATIENT" word strip. Pure CSS art, no extra downloads beyond one demo slide.
 */
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useBi } from "./FeatureTour";
import type { Bi } from "./content";

const b = (en: string, ar: string): Bi => ({ en, ar });
const SLIDE = "/lecture-assets/micro-gastritis-viral-ge/p-05.jpg";
const STEPS: [Bi, string][] = [
  [b("History", "التاريخ"), "p.4"], [b("Tests", "التحاليل"), "p.7–8"], [b("Diagnosis", "التشخيص"), "p.6"], [b("Treatment", "العلاج"), "p.6–9"],
];

/** Pill button with a separate round arrow, as one link. */
export function PillCta({ href, children, className = "" }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link href={href} className={`mn-pillcta group ${className}`}>
      <span className="mn-pillcta-label">{children}</span>
      <span className="mn-pillcta-arrow" aria-hidden><ArrowUpRight size={20} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 rtl:-scale-x-100" /></span>
    </Link>
  );
}

export function CasePass() {
  const { L } = useBi();
  return (
    <div className="mn-rise relative mx-auto w-full max-w-[400px] lg:mt-6" data-testid="hero-pass">
      <div className="mn-pass-stack mn-pass-stack-2" aria-hidden />
      <div className="mn-pass-stack mn-pass-stack-1" aria-hidden />
      <article className="mn-pass">
        <div className="mn-pass-art">
          <p className="font-mono text-[12px] font-bold uppercase tracking-[0.2em] text-white/80">{L(b("Case 01 · Primary care · Jeddah", "حالة ٠١ · رعاية أولية · جدة"))}</p>
          <p className="mt-2 font-display text-[3.2rem] font-extrabold leading-[0.95] tracking-tight text-white sm:text-[3.6rem]">H.&nbsp;pylori</p>
          <p className="mt-2 font-mono text-[12px] uppercase tracking-[0.18em] text-white/75">{L(b("Microbiology / Medicine", "الأحياء الدقيقة / الباطنة"))}</p>
        </div>
        <div className="mn-pass-body">
          <p className="font-display text-[1.6rem] font-bold leading-tight text-[#10202a]">{L(b("Burning pain after meals", "ألم حارق بعد الوجبات"))}</p>
          <p className="mt-1 font-mono text-[12.5px] uppercase tracking-[0.12em] text-[#4b5b66]">{L(b("34 y · male · 3 months", "٣٤ سنة · ذكر · ٣ أشهر"))}</p>
          <dl className="mt-4 grid grid-cols-3 gap-2 text-[#10202a]">
            {[[b("Steps", "الخطوات"), "5"], [b("Slides", "الشرائح"), "6"], [b("Area", "المجال"), "MED"]].map(([k, v], i) => (
              <div key={i} className={i === 2 ? "text-end" : i === 1 ? "text-center" : ""}>
                <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#6b7a84]">{L(k as Bi)}</dt>
                <dd className="font-display text-2xl font-semibold">{v as string}</dd>
              </div>
            ))}
          </dl>
          <div className="mn-pass-tear" aria-hidden />
          <ol className="grid grid-cols-4 gap-1.5">
            {STEPS.map(([s, p], i) => (
              <li key={i} className="rounded-lg bg-[#eef3f1] px-1.5 py-2 text-center">
                <span className="block text-[12px] font-bold text-[#10202a]">{L(s)}</span>
                <span className="font-mono text-[11px] text-[#0f8f7f]">{p}</span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-center font-mono text-[11px] tracking-[0.14em] text-[#6b7a84]">{L(b("EVERY ANSWER → YOUR OWN SLIDE", "كل إجابة ← شريحتك أنت"))}</p>
        </div>
      </article>
      <Link href="/demo/?tab=cases" className="mn-pass-go">
        <span>{L(b("Solve this patient", "حلّ هذه الحالة"))}</span>
        <ArrowUpRight size={20} className="rtl:-scale-x-100" aria-hidden />
      </Link>
    </div>
  );
}

export function WordStrip() {
  const { L } = useBi();
  return (
    <section className="relative overflow-hidden border-y border-line bg-[#0b1118] py-14 sm:py-20" aria-label={L(b("From lecture to patient", "من المحاضرة إلى المريض"))}>
      <div className="mx-auto grid max-w-[1200px] grid-cols-2 gap-4 px-5 text-[13px] leading-snug text-muted sm:px-8 sm:text-sm">
        <p>{L(b("your slides, (01)", "شرائحك، (٠١)"))}<br />{L(b("explained 5 ways.", "مشروحة بخمس طرق."))}</p>
        <p className="text-end">{L(b("(02) real patients.", "(٠٢) مرضى حقيقيون."))}<br />{L(b("SMLE-style reasoning.", "تفكير بأسلوب الهيئة."))}</p>
      </div>
      <div className="mx-auto mt-6 flex max-w-[1200px] items-center justify-center gap-3 px-3 sm:gap-8" dir="ltr">
        <span className="mn-giant">LECTURE</span>
        <span className="mn-strip-img"><img src={SLIDE} alt="" loading="lazy" decoding="async" /></span>
        <span className="mn-giant">PATIENT</span>
      </div>
      <p className="mt-7 text-center text-[13px] font-semibold uppercase tracking-[0.22em] text-ink/75 sm:text-sm">{L(b("Explain. Practise. Diagnose.", "اشرح. تدرّب. شخّص."))}</p>
    </section>
  );
}
