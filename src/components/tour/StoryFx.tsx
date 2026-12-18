"use client";
/**
 * Scroll-driven landing scenes in a minimal, monochrome "architecture" style:
 * - LecturePatient: a lecture slide travels behind LECTURE → PATIENT and pixel-dissolves into an ER monitor.
 * - ErSimStory: rotating rings of vital signs close into a white circle (the ER simulator),
 *   then a decision log whose heart-rate counter settles as each correct step is taken.
 * - PoweredFan: one slide fans out into its 5 explanation angles.
 * Motion is a function of scroll position (CSS var --p), paused off-screen, and static for reduced motion.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useBi } from "./FeatureTour";
import type { Bi } from "./content";

const b = (en: string, ar: string): Bi => ({ en, ar });
const slide = (n: number) => `/lecture-assets/micro-gastritis-viral-ge/p-${String(n).padStart(2, "0")}.jpg`;
/** deterministic 0..1 noise (same on server and client) */
const rnd = (i: number) => (Math.imul(i ^ 0x9e3779b9, 2654435761) >>> 0) / 4294967296;
const v = (o: Record<string, string | number>) => o as React.CSSProperties;

/** Sets --p (0..1) on the element from its scroll position; adds is-in once seen and is-live while on screen. */
export function useScrollFx(ref: React.RefObject<HTMLElement | null>, pin = false, onP?: (p: number) => void) {
  const cb = useRef(onP);
  cb.current = onP;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, live = true;
    const tick = () => {
      raf = 0;
      const r = el.getBoundingClientRect(), vh = innerHeight;
      const raw = pin ? -r.top / Math.max(1, r.height - vh) : (vh - r.top) / (vh + r.height);
      const p = reduce ? 1 : Math.min(1, Math.max(0, raw));
      el.style.setProperty("--p", p.toFixed(4));
      if (r.top < vh * 0.82) el.classList.add("is-in");
      cb.current?.(p);
    };
    const on = () => { if (live && !raf) raf = requestAnimationFrame(tick); };
    const io = new IntersectionObserver(([e]) => { live = e.isIntersecting; el.classList.toggle("is-live", live); if (live) on(); });
    io.observe(el);
    tick();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => { io.disconnect(); removeEventListener("scroll", on); removeEventListener("resize", on); cancelAnimationFrame(raf); };
  }, [ref, pin]);
}

const letters = (w: string) => [...w].map((c, i) => <i key={i} style={v({ "--i": i })}>{c}</i>);
const words = (s: string) => s.split(" ").map((w, i) => <span key={i}><span className="lp-word"><i style={v({ "--i": i })}>{w}</i></span>{" "}</span>);
const PIX = Array.from({ length: 48 }, (_, i) => <i key={i} style={v({ "--t": (0.28 + rnd(i + 7) * 0.34).toFixed(3) })} />);
const ECG = "M0 16 H26 L30 16 L33 5 L37 27 L40 16 H62 L66 16 L69 5 L73 27 L76 16 H98 L102 16 L105 5 L109 27 L112 16 H120";

export function LecturePatient() {
  const { L } = useBi();
  const ref = useRef<HTMLElement>(null);
  useScrollFx(ref);
  return (
    <section ref={ref} className="lp" aria-label={L(b("From lecture to patient", "من المحاضرة إلى المريض"))} data-testid="lecture-patient">
      <div className="lp-inner">
        <div className="lp-notes">
          <p>{L(b("(01) your slides,", "(٠١) شرائحك،"))}<br />{L(b("explained 5 ways.", "مشروحة بخمس طرق."))}</p>
          <p>{L(b("(02) real patients.", "(٠٢) مرضى حقيقيون."))}<br />{L(b("SMLE-style reasoning.", "تفكير بأسلوب الهيئة."))}</p>
        </div>
        <div className="lp-stage" dir="ltr">
          <span className="lp-card lp-ghost" style={v({ "--lag": 0.16 })} aria-hidden><span className="lp-bob"><img src={slide(4)} alt="" loading="lazy" decoding="async" /></span></span>
          <span className="lp-card lp-ghost" style={v({ "--lag": 0.08 })} aria-hidden><span className="lp-bob"><img src={slide(7)} alt="" loading="lazy" decoding="async" /></span></span>
          <span className="lp-card" aria-hidden>
            <span className="lp-bob">
              <img src={slide(5)} alt="" loading="lazy" decoding="async" />
              <span className="lp-pix">{PIX}</span>
              <span className="lp-mon">
                <em>ER · bay 3</em>
                <svg viewBox="0 0 120 32" className="lp-ecg"><path d={ECG} /></svg>
                <b>HR 124</b>
                <small>BP 88/56 · SpO₂ 97</small>
              </span>
            </span>
          </span>
          <h2 className="lp-words" aria-label={L(b("Lecture to patient", "من المحاضرة إلى المريض"))}>
            <span className="lp-word" aria-hidden>{letters("LECTURE")}</span>
            <svg className="lp-arrow" viewBox="0 0 100 20" aria-hidden><path d="M2 10 H96 M84 2 L96 10 L84 18" /></svg>
            <span className="lp-word" aria-hidden>{letters("PATIENT")}</span>
          </h2>
        </div>
        <p className="lp-tri">
          {[b("Explain.", "اشرح."), b("Practise.", "تدرّب."), b("Diagnose.", "شخّص.")].map((w, k) => <span key={k} style={v({ "--t": 0.12 + k * 0.3 })}>{L(w)}</span>)}
        </p>
      </div>
    </section>
  );
}

const RINGS = [455, 392, 336, 284, 238, 196, 158, 124];
const PHRASE = "HR 124 · BP 88/56 · SPO₂ 97 · RR 22 · BLACK STOOLS · PALE · DIZZY · WHAT DO YOU DO NOW? · ";
const HIST = "ONSET · SITE · CHARACTER · RED FLAGS · DRUG HISTORY · ALLERGIES · IDEAS · CONCERNS · TAKE THE HISTORY · ";
const HORIZON = Array.from({ length: 96 }, (_, c) => {
  const h = 3 + Math.round(rnd(c + 101) * 6 + (rnd(Math.floor(c / 6) + 300) * 5));
  const fly = rnd(c + 211) > 0.62 ? 16 - h - 2 - Math.round(rnd(c + 401) * 3) : null;
  return <g key={c}><rect x={c} y={16 - h} width={1.02} height={h} />{fly !== null && fly > 0 && <rect x={c} y={fly} width={1.02} height={1} />}</g>;
});
const LOG: { stage: Bi; act: Bi }[] = [
  { stage: b("First 5 minutes", "أول ٥ دقائق"), act: b("2 large-bore IVs, crossmatch, fluid bolus", "خطّان وريديان واسعان، مطابقة دم، دفعة سوائل") },
  { stage: b("Results are back", "النتائج وصلت"), act: b("High-dose IV PPI, stop the ibuprofen", "مثبط مضخة وريدي بجرعة عالية، وإيقاف الإيبوبروفين") },
  { stage: b("Find the bleeding point", "حدّد مكان النزف"), act: b("Endoscopy within 24 hours", "تنظير علوي خلال ٢٤ ساعة") },
  { stage: b("Why did he bleed?", "لماذا نزف؟"), act: b("Rapid urease test + biopsy", "اختبار اليورياز السريع + خزعة") },
  { stage: b("Follow-up clinic", "عيادة المتابعة"), act: b("Urea breath test: eradicated", "اختبار التنفس باليوريا: تم القضاء") },
];
const HR = [124, 108, 98, 92, 90, 88];
const BP = ["88/56", "100/62", "108/68", "114/72", "116/74", "118/76"];

export function ErSimStory() {
  const { L } = useBi();
  const pin = useRef<HTMLElement>(null);
  const log = useRef<HTMLElement>(null);
  const num = useRef<HTMLSpanElement>(null);
  const bp = useRef<HTMLSpanElement>(null);
  const [step, setStep] = useState(-1);
  useScrollFx(pin);
  // Play the circle once the scene is mostly on screen: no extra scrolling needed.
  useEffect(() => {
    const el = pin.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-play"); io.unobserve(e.target); } }), { threshold: 0.2 });
    io.observe(el);
    el.querySelectorAll(".er-stage").forEach((st) => io.observe(st)); // each circle plays when it is on screen
    return () => io.disconnect();
  }, []);
  const onLog = useCallback((p: number) => {
    const f = Math.min(1, Math.max(0, (p - 0.24) / 0.4)) * (HR.length - 1);
    const i = Math.min(HR.length - 2, Math.floor(f));
    const hr = Math.round(HR[i] + (HR[i + 1] - HR[i]) * (f - i));
    if (num.current) { num.current.textContent = String(hr); num.current.parentElement!.dataset.alarm = hr > 120 ? "1" : "0"; }
    if (bp.current) bp.current.textContent = BP[Math.round(f)];
    const s = f < 0.05 ? -1 : Math.min(LOG.length, Math.floor(f + 0.02));
    setStep((x) => (x === s ? x : s));
  }, []);
  useScrollFx(log, false, onLog);
  return (
    <>
      <section ref={pin} className="er-pin" aria-label={L(b("New: ER patient simulator", "جديد: محاكي مريض الطوارئ"))} data-testid="er-story">
        <div className="er-frame">
          <div className="er-intro">
            <p className="er-kick"><i aria-hidden />{L(b("New · ER simulator · OSCE history · Saudi Lens", "جديد · محاكي الطوارئ · تاريخ مرضي أوسكي · العدسة السعودية"))}</p>
            <h2>{L(b("Your lecture just became a patient.", "محاضرتك أصبحت مريضًا الآن."))}</h2>
            <p>{L(b("He is pale with black stools. HR 124, BP 88/56. Every choice you make moves his monitor.", "شاحب وبرازه أسود. النبض ١٢٤ والضغط ٥٦/٨٨. كل قرار تتخذه يغيّر شاشة المراقبة."))}</p>
          </div>
          <div className="er-pair">
            <svg className="er-rings" viewBox="-500 -500 1000 1000" aria-hidden>
              <defs>{RINGS.map((r, i) => <path key={i} id={`er-r${i}`} d={`M ${-r} 0 a ${r} ${r} 0 1 1 ${2 * r} 0 a ${r} ${r} 0 1 1 ${-2 * r} 0`} />)}</defs>
              {[0, 1].map((dir) => (
                <g key={dir} className="er-ring" style={v({ "--d": dir ? "40s" : "28s", "--dir": dir ? "reverse" : "normal" })}>
                  {RINGS.map((r, i) => i % 2 === dir && (
                    <text key={i} fontSize={(r * 0.074).toFixed(1)} opacity={dir ? 0.5 : 0.92}><textPath href={`#er-r${i}`} xlinkHref={`#er-r${i}`} startOffset={`${(i * 7) % 20}%`}>{(i % 2 ? HIST : PHRASE).repeat(2)}</textPath></text>
                  ))}
                </g>
              ))}
              <circle r="5" className="er-dot" />
            </svg>
            <div className="er-stage"><div className="er-hole">
              <div className="er-hole-in">
                <p className="er-mono">{L(b("Patient 1 · from your slides", "المريض ١ · من شرائحك"))}</p>
                <h3>{L(b("What do you do now?", "ماذا تفعل الآن؟"))}</h3>
                <p className="er-hole-sub">{L(b("Stabilise, investigate, treat — then get an examiner-style debrief.", "ثبّت الحالة، افحص، عالج — ثم احصل على تقييم بأسلوب الممتحن."))}</p>
                <Link href="/demo/?tab=sim" className="er-go">{L(b("Try the ER simulator", "جرّب محاكي الطوارئ"))}<ArrowUpRight size={16} className="rtl:-scale-x-100" /></Link>
              </div>
            </div></div>
            <div className="er-stage er-stage-2"><div className="er-hole">
              <div className="er-hole-in">
                <p className="er-mono">{L(b("Patient 2 · OSCE station", "المريض ٢ · محطة أوسكي"))}</p>
                <h3>{L(b("Take patient's history", "خذ التاريخ المرضي للمريض"))}</h3>
                <p className="er-hole-sub">{L(b("Ask the right questions, explain in plain English, and know exactly what to say in your OSCE.", "اطرح الأسئلة الصحيحة، واشرح بلغة بسيطة، واعرف بالضبط ما تقوله في الأوسكي."))}</p>
                <Link href="/demo/?tab=osce" className="er-go">{L(b("Take the history", "خذ التاريخ المرضي"))}<ArrowUpRight size={16} className="rtl:-scale-x-100" /></Link>
              </div>
            </div></div>
          </div>
        </div>
        <svg className="er-horizon" viewBox="0 0 96 16" preserveAspectRatio="none" aria-hidden>{HORIZON}</svg>
      </section>

      <section ref={log} className="er-log" aria-label={L(b("Decision log", "سجل القرارات"))}>
        <div className="er-log-in">
          <div>
            <p className="er-mono">{L(b("(03) Decision log", "(٠٣) سجل القرارات"))}</p>
            <h2>{L(b("Every decision changes the patient.", "كل قرار يغيّر حالة المريض."))}</h2>
            <p className="er-sub">{L(b("Choose well and the vitals settle. A harmful step is flagged as a critical error — with the slide that explains why.", "اختر جيدًا فتستقر العلامات الحيوية. أي خطوة ضارة تُعلَّم كخطأ حرج — مع الشريحة التي تشرح السبب."))}</p>
            <div className="er-count" data-alarm="1" dir="ltr"><span ref={num}>124</span><small>HR · bpm</small></div>
            <p className="er-mono mt-2" dir="ltr">BP <span ref={bp}>88/56</span> mmHg</p>
          </div>
          <ol className="er-receipt">
            <li className="er-head"><span>#</span><span>{L(b("Patient 1 · black stools", "المريض ١ · براز أسود"))}</span><span>{L(b("Score", "النقاط"))}</span></li>
            {LOG.map((r, k) => (
              <li key={k} className={k < step ? "done" : k === step ? "on" : undefined}>
                <span>{String(k + 1).padStart(2, "0")}</span>
                <span><small>{L(r.stage)}</small>{L(r.act)}</span>
                <span>{k < step ? "+2" : k === step ? "…" : ""}</span>
              </li>
            ))}
            <li className={`er-total${step >= LOG.length ? " show" : ""}`}><span>✓</span><span>{L(b("Safe management", "إدارة آمنة"))}</span><span>10/10</span></li>
          </ol>
        </div>
      </section>
    </>
  );
}

const FAN: [Bi, string][] = [
  [b("Plain words", "بكلمات بسيطة"), "#7fd6c8"],
  [b("Analogy", "تشبيه"), "#f39a7b"],
  [b("Cause → effect", "سبب ← نتيجة"), "#b9a4f0"],
  [b("Patient angle", "من جهة المريض"), "#f2c46b"],
  [b("Exam lens", "عدسة الامتحان"), "#8fc1f2"],
];

export function PoweredFan() {
  const { L } = useBi();
  const ref = useRef<HTMLElement>(null);
  useScrollFx(ref);
  return (
    <section ref={ref} className="pf" aria-label={L(b("Powered by your lecture", "مدعوم بمحاضرتك"))}>
      <div className="pf-inner">
        <h2 className="pf-title">{words(L(b("Powered by", "مدعوم")))}<span className="text-coral">{words(L(b("your lecture", "بمحاضرتك")))}</span></h2>
        <p className="pf-sub">{L(b("Not the whole internet. Every explanation, question and case is built from the slides you upload — and points back to them.", "ليس من الإنترنت كله. كل شرح وسؤال وحالة مبني من الشرائح التي ترفعها — ويشير إليها."))}</p>
        <div className="pf-fan" dir="ltr">
          {FAN.map(([name, c], k) => (
            <span key={k} className="pf-card" style={v({ "--c": k - 2, "--a": Math.abs(k - 2), "--hue": c })} aria-hidden>
              <b>{L(name)}</b><span className="pf-n">0{k + 1}</span>
            </span>
          ))}
          <span className="pf-slide">
            <span className="lp-bob"><img src={slide(7)} alt={L(b("A real lecture slide", "شريحة محاضرة حقيقية"))} loading="lazy" decoding="async" /></span>
            <span className="mn-float-tag">{L(b("Slide 7 → 5 explanations", "شريحة ٧ ← ٥ شروحات"))}</span>
          </span>
        </div>
      </div>
    </section>
  );
}
