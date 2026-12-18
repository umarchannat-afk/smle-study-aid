"use client";
/**
 * Full-screen scroll story for the landing page: one idea per screen, giant type with real lecture
 * slides set into the words. Scenes fade in as they enter the viewport; nothing runs off-screen.
 */
import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { useBi } from "./FeatureTour";
import type { Bi } from "./content";
import { ErSimStory, LecturePatient, PoweredFan } from "./StoryFx";

const b = (en: string, ar: string): Bi => ({ en, ar });
const slide = (n: number) => `/lecture-assets/micro-gastritis-viral-ge/p-${String(n).padStart(2, "0")}.jpg`;
const GALLERY = [4, 5, 7, 11, 12, 17, 20, 22, 23, 25];

function Scene({ children, tone = "dark", label }: { children: React.ReactNode; tone?: "dark" | "warm" | "light"; label: string }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add("is-in"); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <section ref={ref} aria-label={label} className={`mn-scene mn-scene-${tone}`}>
      <div className="mn-scene-inner">{children}</div>
      <p className="mn-scroll-hint" aria-hidden><ChevronDown size={14} /> scroll to continue</p>
    </section>
  );
}

export function ScrollStory() {
  const { L } = useBi();
  return (
    <div className="mn-story" data-testid="scroll-story">
      <LecturePatient />
      <ErSimStory />
      <PoweredFan />

      <Scene label={L(b("Study anywhere", "ادرس في أي مكان"))}>
        <p className="mn-rv text-sm font-bold uppercase tracking-[0.2em] text-muted">{L(b("So portable,", "سهل الحمل،"))}</p>
        <h2 className="mn-rv mn-d1 font-display text-[clamp(2.2rem,6vw,4.6rem)] font-extrabold leading-none">{L(b("it fits in your iPad.", "يتسع في جهاز iPad."))}</h2>
        <div className="mn-gallery mn-rv mn-d2" aria-hidden>
          <div className="mn-gallery-track">
            {[...GALLERY, ...GALLERY].map((n, i) => <img key={i} src={slide(n)} alt="" loading="lazy" decoding="async" />)}
          </div>
        </div>
      </Scene>

      <Scene tone="light" label={L(b("English and Arabic", "العربية والإنجليزية"))}>
        <p className="mn-rv text-center text-sm font-bold uppercase tracking-[0.2em] text-[#5a4a3a]">{L(b("Bilingual by design", "ثنائي اللغة من الأساس"))}</p>
        <h2 className="mn-rv mn-d1 text-center font-display text-[clamp(3.4rem,14vw,11rem)] font-extrabold leading-[1.1] tracking-tight text-[#1b130d]" dir="ltr">English <span className="text-coral">&amp;</span> عربي</h2>
        <p className="mn-rv mn-d2 mx-auto mt-8 max-w-md text-center text-lg text-[#5a4a3a]">{L(b("Whole lectures, explanations and questions in Arabic — key medical terms kept in English.", "محاضرات كاملة وشروحات وأسئلة بالعربية — مع إبقاء المصطلحات الطبية بالإنجليزية."))}</p>
      </Scene>

      <Scene tone="warm" label="Med Nexus">
        <p className="mn-rv text-center text-sm font-bold uppercase tracking-[0.2em] text-muted">{L(b("Our study model", "نموذج الدراسة لدينا"))}</p>
        <h2 className="mn-rv mn-d1 mn-outline text-center font-display text-[clamp(3rem,13vw,10rem)] font-extrabold leading-none" dir="ltr">MED NEXUS</h2>
        <div className="mn-rv mn-d2 mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/try/" className="mn-pass-go !m-0 min-w-[240px] gap-6"><span>{L(b("Upload your lecture", "ارفع محاضرتك"))}</span><ArrowUpRight size={20} className="rtl:-scale-x-100" /></Link>
          <Link href="/demo/" className="mn-ghost-pill">{L(b("Try the demo", "جرّب العرض"))}</Link>
        </div>
      </Scene>
    </div>
  );
}
