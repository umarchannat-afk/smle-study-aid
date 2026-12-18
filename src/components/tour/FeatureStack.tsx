"use client";
/**
 * Hero paragraph as a stacked ghost list with a tumbling 3D box in front of it.
 * One line lights up at a time and the box turns to a face that demos that feature.
 */
import { useEffect, useRef, useState } from "react";
import { useBi } from "./FeatureTour";
import type { Bi } from "./content";

const b = (en: string, ar: string): Bi => ({ en, ar });
const slide = (n: number) => `/lecture-assets/micro-gastritis-viral-ge/p-${String(n).padStart(2, "0")}.jpg`;
const mod = (a: number, n: number) => ((a % n) + n) % n;

export function FeatureStack({ lines }: { lines: Bi[] }) {
  const { L } = useBi();
  const [step, setStep] = useState(0);
  const n = lines.length;
  const active = mod(step, n);
  const wrap = useRef<HTMLDivElement>(null);
  const [y, setY] = useState<number | null>(null);

  // Beside the lines (tablet/desktop): the box glides level with the lit line and never covers text.
  // Phones: it sits above the lines in its own space.
  const scene = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const place = () => {
      const w = wrap.current, sc = scene.current, li = w?.querySelectorAll<HTMLElement>(".mn-rollstack li")[active];
      if (!w || !sc || !li) return;
      if (getComputedStyle(w).gridTemplateColumns.split(" ").length < 2) { setY(null); return; }
      const ul = li.parentElement as HTMLElement, h = sc.offsetHeight;
      const mid = li.offsetTop - ul.offsetTop + li.offsetHeight / 2;
      setY(Math.max(0, Math.min(ul.offsetHeight - h, mid - h / 2)));
    };
    place();
    document.fonts?.ready.then(place);
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [active]);

  useEffect(() => {
    const id = window.setInterval(() => { if (!document.hidden) setStep((s) => s + 1); }, 3000);
    return () => window.clearInterval(id);
  }, [step]);

  // Four side faces; each shows whichever feature (step-1 … step+2) lands on it.
  const faces = [0, 1, 2, 3].map((k) => {
    for (let j = step - 1; j <= step + 2; j++) if (mod(j, 4) === k) return mod(j, n);
    return 0;
  });
  const odd = step % 2 === 1;

  return (
    <div className="mn-fx" ref={wrap}>
      <ul className="mn-rollstack" aria-hidden>
        {lines.map((t, i) => (
          <li key={i} className={i === active ? "on" : undefined} style={{ ["--i" as string]: i }} onClick={() => setStep(step + mod(i - active, n))}>{L(t)}</li>
        ))}
      </ul>
      <div ref={scene} className="mn-fx-scene" aria-hidden style={y == null ? undefined : { transform: `translateY(${y}px)` }}>
        <div className="mn-fx-box" style={{ ["--r" as string]: step, ["--tx" as string]: odd ? "-24deg" : "-14deg", ["--tz" as string]: odd ? "5deg" : "-4deg" }}>
          {faces.map((f, k) => (
            <div key={k} className={`mn-fx-face f${k}${f === active ? " on" : ""}`}><FaceDemo i={f} L={L} /></div>
          ))}
          <div className="mn-fx-top"><span>MED NEXUS</span></div>
          <div className="mn-fx-bottom" />
        </div>
      </div>
    </div>
  );
}

function FaceDemo({ i, L }: { i: number; L: (x: Bi) => string }) {
  switch (i) {
    case 0:
      return (
        <div className="fx-up">
          <div className="fx-drop">
            <span className="fx-pdf"><b>PDF</b> Gastritis.pdf</span>
            <small>{L(b("30 slides · reading…", "٣٠ شريحة · جارٍ القراءة…"))}</small>
            <div className="fx-bar"><i /></div>
          </div>
        </div>
      );
    case 1:
      return (
        <div className="fx-ex">
          <img src={slide(7)} alt="" loading="lazy" decoding="async" />
          <p><b>{L(b("Slide 7", "شريحة ٧"))}</b> {L(b("Urea breath test: H. pylori urease splits labelled urea → labelled CO₂ in the breath.", "اختبار التنفس باليوريا: يحلل إنزيم اليورياز اليوريا الموسومة إلى CO₂ في النفس."))}</p>
        </div>
      );
    case 2:
      return (
        <div className="fx-fc">
          <div className="fx-card">
            <div className="fx-card-f"><small>{L(b("Flashcard", "بطاقة"))}</small>{L(b("Which test confirms H. pylori eradication?", "ما الاختبار الذي يؤكد القضاء على الجرثومة الملوية؟"))}</div>
            <div className="fx-card-b"><small>{L(b("Answer", "الإجابة"))}</small>{L(b("Urea breath test or stool antigen", "اختبار التنفس أو مستضد البراز"))}</div>
          </div>
        </div>
      );
    case 3:
      return (
        <div className="fx-mcq">
          <p>{L(b("Which test can NOT confirm cure?", "أي اختبار لا يؤكد الشفاء؟"))}</p>
          <ol>
            <li>A · {L(b("Urea breath test", "اختبار التنفس"))}</li>
            <li>B · {L(b("Stool antigen", "مستضد البراز"))}</li>
            <li className="ok">C · {L(b("Serum IgG", "IgG في المصل"))} ✓</li>
          </ol>
        </div>
      );
    case 4:
      return (
        <div className="fx-case">
          <small>{L(b("Case 01 · Primary care", "حالة ٠١ · رعاية أولية"))}</small>
          <p>{L(b("Burning epigastric pain and dyspepsia for 3 months.", "ألم حارق في أعلى البطن وعسر هضم منذ ٣ أشهر."))}</p>
          <div className="fx-steps">
            <span className="done">{L(b("History", "التاريخ"))}</span><span className="done">{L(b("Tests", "التحاليل"))}</span><span className="now">{L(b("Diagnosis", "التشخيص"))}</span>
          </div>
        </div>
      );
    default:
      return (
        <div className="fx-link">
          <p>{L(b("Serology stays positive after eradication — not for confirming cure.", "تبقى الأجسام المضادة بعد العلاج — لا تؤكد الشفاء."))}</p>
          <div className="fx-link-row">
            <span className="fx-chip">{L(b("Slide 9", "شريحة ٩"))} ↗</span>
            <img src={slide(9)} alt="" loading="lazy" decoding="async" />
          </div>
        </div>
      );
  }
}
