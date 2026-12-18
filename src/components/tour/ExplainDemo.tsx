"use client";
/**
 * Self-playing product demo for the hero: three same-size windows side by side, each with its own cursor.
 * 1) one slide point explained five ways, 2) the simplified explanation as an arrow flowchart,
 * 3) a Game Lab drag-and-drop. Each window pauses when off-screen; static for reduced motion.
 */
import { useEffect, useRef, useState } from "react";
import { useBi } from "./FeatureTour";
import type { Bi } from "./content";

const b = (en: string, ar: string): Bi => ({ en, ar });
const slide = (n: number) => `/lecture-assets/micro-gastritis-viral-ge/p-${String(n).padStart(2, "0")}.jpg`;

const ANGLES: [Bi, Bi][] = [
  [b("Plain words", "بكلمات بسيطة"), b("You drink a tagged urea solution. If the bug is in your stomach, it breaks the urea down and the tag shows up in your breath.", "تشرب محلول يوريا موسومًا. إن وُجدت الجرثومة في معدتك فإنها تكسر اليوريا ويظهر الوسم في نفسك.")],
  [b("Analogy", "تشبيه"), b("Like a dye test for a leaking pipe: pour tagged water in — if there is a leak, the colour shows up outside.", "مثل اختبار الصبغة لأنبوب يسرّب: إن وُجد تسرّب يظهر اللون في الخارج.")],
  [b("Cause → effect", "سبب ← نتيجة"), b("H. pylori urease → splits labelled urea → labelled CO₂ → absorbed into blood → exhaled → positive test.", "يورياز الجرثومة ← تكسر اليوريا الموسومة ← CO₂ موسوم ← يُمتص ← يُزفر ← اختبار إيجابي.")],
  [b("Patient angle", "من جهة المريض"), b("A 34-year-old with dyspepsia just drinks a solution and breathes into a bag — no endoscopy needed.", "مريض عمره ٣٤ عامًا يعاني عسر هضم يشرب محلولًا وينفخ في كيس — دون منظار.")],
  [b("Exam lens", "عدسة الامتحان"), b("Best non-invasive test for active infection and to confirm eradication. Stop PPIs ~2 weeks before — false negatives.", "أفضل اختبار غير جراحي للعدوى النشطة ولتأكيد القضاء عليها. أوقف مثبطات المضخة قبل أسبوعين تقريبًا.")],
];
const FLOW = [b("Labelled urea drink", "شراب يوريا موسومة"), b("H. pylori urease splits it", "يورياز الجرثومة تكسرها"), b("Labelled CO₂ in the blood", "CO₂ موسوم في الدم"), b("Breathed out = positive", "يُزفر = إيجابي")];
const GAMES = [b("Memory pairs", "أزواج الذاكرة"), b("Sequence builder", "ترتيب الخطوات"), b("Clinical detective", "المحقق السريري"), b("Rapid-fire", "أسئلة سريعة")];

type Step = { at: string; click?: boolean; ms: number };
const ANGLE_STEPS: Step[] = [
  { at: "tab0", click: true, ms: 1050 }, { at: "tab1", click: true, ms: 1050 }, { at: "tab2", click: true, ms: 1050 },
  { at: "tab3", click: true, ms: 1050 }, { at: "tab4", click: true, ms: 1150 }, { at: "simple", ms: 700 },
];
const FLOW_STEPS: Step[] = [{ at: "go", click: true, ms: 650 }, { at: "flow", ms: 1500 }, { at: "last", ms: 2300 }];
const GAME_STEPS: Step[] = [{ at: "chip", ms: 800 }, { at: "blank", ms: 700 }, { at: "blank", ms: 1200 }, { at: "games", ms: 1300 }];

/** Runs one window's cursor script: which step it is on, whether the cursor has arrived (clicked), where it is. */
function useCursor(view: React.RefObject<HTMLDivElement | null>, steps: Step[]) {
  const [i, setI] = useState(0);
  const [live, setLive] = useState(false);
  const [arrived, setArrived] = useState(false);
  const [pos, setPos] = useState({ x: 260, y: 240 });
  useEffect(() => {
    const el = view.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(([e]) => setLive(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, [view]);
  useEffect(() => {
    setArrived(false);
    const id = window.setTimeout(() => setArrived(true), 380);
    return () => window.clearTimeout(id);
  }, [i]);
  useEffect(() => {
    if (!live) return;
    const id = window.setTimeout(() => setI((n) => (n + 1) % steps.length), steps[i].ms);
    return () => window.clearTimeout(id);
  }, [i, live, steps]);
  useEffect(() => {
    const v = view.current, t = v?.querySelector<HTMLElement>(`[data-at="${steps[i].at}"]`);
    if (!v || !t) return;
    const vr = v.getBoundingClientRect(), tr = t.getBoundingClientRect();
    setPos({ x: tr.left - vr.left + tr.width * 0.55, y: tr.top - vr.top + tr.height * 0.6 });
  }, [i, steps, view]);
  return { i, arrived, pos, click: !!steps[i].click };
}

function Win({ title, label, view, cur, children }: { title: string; label: string; view: React.RefObject<HTMLDivElement | null>; cur: ReturnType<typeof useCursor>; children: React.ReactNode }) {
  return (
    <div className="ed-wrap" aria-label={label}>
      <div className="ed-win">
        <div className="ed-bar" aria-hidden><i /><i /><i /><span>med nexus · {title}</span></div>
        <div className="ed-view" ref={view} aria-hidden>
          <div className="ed-sec">{children}</div>
          <div className="ed-cursor" style={{ transform: `translate(${cur.pos.x}px, ${cur.pos.y}px)` }}>
            {cur.click && cur.arrived && <i key={cur.i} className="ed-ripple" />}
            <svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 2l15 9-6.5 1.6L16 20l-3 1.4-3.4-7.3L4 18z" fill="#fff" stroke="#0b1118" strokeWidth="1.6" strokeLinejoin="round" /></svg>
          </div>
        </div>
      </div>
    </div>
  );
}

function AnglesWin() {
  const { L } = useBi();
  const view = useRef<HTMLDivElement>(null);
  const cur = useCursor(view, ANGLE_STEPS);
  const tab = Math.min(4, cur.arrived ? cur.i : Math.max(0, cur.i - 1));
  return (
    <Win title={L(b("slide-by-slide", "شريحة بشريحة"))} label={L(b("Demo: one slide point explained five ways", "عرض: نقطة واحدة من الشريحة تُشرح بخمس طرق"))} view={view} cur={cur}>
      <div className="ed-point">
        <img src={slide(7)} alt="" loading="lazy" decoding="async" />
        <div><small>{L(b("Slide 7 · Diagnosis", "شريحة ٧ · التشخيص"))}</small><p>{L(b("Radiolabelled urea is ingested; if H. pylori is present, urease cleaves it and labelled CO₂ is detected in the breath.", "تُبلع يوريا موسومة؛ إن وُجدت الجرثومة يكسرها اليورياز ويُكشف CO₂ موسوم في النفس."))}</p></div>
      </div>
      <p className="ed-kick ed-kick-teal">{L(b("1 point · 5 ways to understand it", "نقطة واحدة · ٥ طرق لفهمها"))}</p>
      <div className="ed-tabs">
        {ANGLES.map(([name], k) => <span key={k} data-at={`tab${k}`} className={k === tab ? "on" : undefined}>{L(name)}</span>)}
      </div>
      {/* the box stays put; only its text changes, with a soft fade (no flashing) */}
      <div className="ed-angle"><span key={tab} className="ed-angle-txt"><b>{L(ANGLES[tab][0])}</b>{L(ANGLES[tab][1])}</span></div>
      <div className="ed-btns"><span data-at="simple">✦ {L(b("Simplified explanation", "شرح مبسّط"))} →</span></div>
    </Win>
  );
}

function FlowWin() {
  const { L } = useBi();
  const view = useRef<HTMLDivElement>(null);
  const cur = useCursor(view, FLOW_STEPS);
  const play = cur.i > 0 || cur.arrived;
  return (
    <Win title={L(b("simplified explanation", "شرح مبسّط"))} label={L(b("Demo: the simplified explanation as a flowchart", "عرض: الشرح المبسّط كمخطط"))} view={view} cur={cur}>
      <div className="ed-btns ed-btns-top"><span data-at="go" className={play ? "on" : undefined}>✦ {L(b("Simplified explanation", "شرح مبسّط"))}</span></div>
      <div className={`ed-simple${play ? " play" : ""}`}>
        <ol data-at="flow">
          {FLOW.map((f, k) => <li key={k} data-at={k === FLOW.length - 1 ? "last" : undefined} style={{ ["--k" as string]: k }}>{L(f)}</li>)}
        </ol>
      </div>
    </Win>
  );
}

function GameWin() {
  const { L } = useBi();
  const view = useRef<HTMLDivElement>(null);
  const cur = useCursor(view, GAME_STEPS);
  const dragging = cur.i === 1, dropped = cur.i >= 2;
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  useEffect(() => {
    if (cur.i !== 1) return;
    const v = view.current;
    const chip = v?.querySelector<HTMLElement>('[data-at="chip"]'), blank = v?.querySelector<HTMLElement>('[data-at="blank"]');
    if (!chip || !blank) return;
    const a = chip.getBoundingClientRect(), z = blank.getBoundingClientRect();
    setDrag({ x: z.left + z.width / 2 - (a.left + a.width / 2), y: z.top + z.height / 2 - (a.top + a.height / 2) });
  }, [cur.i]);
  return (
    <Win title={L(b("game lab", "مختبر الألعاب"))} label={L(b("Demo: a Game Lab activity", "عرض: نشاط من مختبر الألعاب"))} view={view} cur={cur}>
      <p className="ed-kick">{L(b("Game Lab · 20 activities", "مختبر الألعاب · ٢٠ نشاطًا"))}</p>
      <div className="ed-game">
        <small>{L(b("Keyword match", "مطابقة الكلمات"))}</small>
        <p>{L(b("H. pylori splits urea using", "تكسر الجرثومة اليوريا باستخدام"))} <span data-at="blank" className={`ed-blank${dropped ? " ok" : ""}`}>{dropped ? L(b("urease", "اليورياز")) : "\u00a0"}</span></p>
        <div className="ed-chips">
          <span data-at="chip" className={`ed-chip${dragging ? " drag" : ""}${dropped ? " gone" : ""}`} style={{ ["--dx" as string]: `${drag.x}px`, ["--dy" as string]: `${drag.y}px` }}>{L(b("urease", "اليورياز"))}</span>
          <span className="ed-chip">{L(b("catalase", "الكاتالاز"))}</span>
          <span className="ed-chip">{L(b("oxidase", "الأوكسيداز"))}</span>
        </div>
        {dropped && <span className="ed-score">✓ +10</span>}
      </div>
      <div className="ed-games" data-at="games">{GAMES.map((g, k) => <span key={k}>{L(g)}</span>)}</div>
    </Win>
  );
}

/** The three demo windows: a row on wide screens, a swipeable strip on phones. */
export function ExplainDemo() {
  return <div className="ed-trio" data-testid="explain-demo"><AnglesWin /><FlowWin /><GameWin /></div>;
}
