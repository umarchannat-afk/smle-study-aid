"use client";
/**
 * Scroll-scrubbed "how it works" card: a glowing lecture globe, a glass AI prompt that types the
 * upload, counts the slides, then fans out the four study tools as a linked mood board.
 * Progress follows the reader's scroll, so it builds slowly as they move down the page.
 */
import { useEffect, useRef, useState } from "react";
import { useBi } from "./FeatureTour";
import type { Bi } from "./content";

const b = (en: string, ar: string): Bi => ({ en, ar });
const slide = (n: number) => `/lecture-assets/micro-gastritis-viral-ge/p-${String(n).padStart(2, "0")}.jpg`;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const STEPS = [b("Upload", "ارفع"), b("Read", "قراءة"), b("Study", "ادرس")];
const FILE = "Gastritis.pdf";

export function UploadStage({ title }: { title: string }) {
  const { L } = useBi();
  const ref = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState(0); // progress in 1/60 steps, for the text only

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.style.setProperty("--p", "1"); setQ(60); return; }
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect(), vh = innerHeight;
      const p = clamp01((vh - r.top) / (vh * 0.85));
      el.style.setProperty("--p", p.toFixed(3));
      setQ(Math.round(p * 60));
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => { removeEventListener("scroll", on); removeEventListener("resize", on); cancelAnimationFrame(raf); };
  }, []);

  const p = q / 60;
  const phase = p < 0.34 ? 0 : p < 0.62 ? 1 : 2;
  const prompt =
    phase === 0 ? `${L(b("Upload", "ارفع"))} ${FILE.slice(0, Math.round(FILE.length * clamp01(p / 0.3)))}`
    : phase === 1 ? `${L(b("Reading slide", "قراءة الشريحة"))} ${1 + Math.round(29 * clamp01((p - 0.34) / 0.26))} / 30`
    : L(b("Study guide ready", "الدليل جاهز"));

  return (
    <div ref={ref} className="us-card" aria-label={title}>
      <p className="us-title">{title}</p>
      <ol className="us-steps" aria-label={L(b("How it works", "كيف يعمل"))}>
        {STEPS.map((s, i) => <li key={i} className={i <= phase ? "on" : undefined}><b>0{i + 1}</b>{L(s)}</li>)}
      </ol>
      <div className="us-stage" aria-hidden>
        <div className="us-globe"><i /></div>
        <svg className="us-lines" viewBox="0 0 100 100" preserveAspectRatio="none">
          {[[22, 17], [78, 17], [22, 83], [78, 83]].map(([x, y], i) => (
            <line key={i} x1="50" y1="50" x2={x} y2={y} pathLength={1} vectorEffect="non-scaling-stroke" style={{ ["--t" as string]: 0.62 + i * 0.07 }} />
          ))}
        </svg>
        <figure className="us-fr tl" style={{ ["--t" as string]: 0.62 }}><div className="us-fr-in"><img src={slide(7)} alt="" loading="lazy" decoding="async" /></div><figcaption>{L(b("Explanations", "الشرح"))}</figcaption></figure>
        <figure className="us-fr tr" style={{ ["--t" as string]: 0.69 }}><div className="us-fr-in us-fc"><b>Q</b>{L(b("Confirm H. pylori cure?", "تأكيد الشفاء؟"))}</div><figcaption>{L(b("Flashcards", "بطاقات"))}</figcaption></figure>
        <figure className="us-fr bl" style={{ ["--t" as string]: 0.76 }}><div className="us-fr-in us-mcq"><span>A</span><span>B</span><span className="ok">C ✓</span></div><figcaption>{L(b("MCQs", "أسئلة"))}</figcaption></figure>
        <figure className="us-fr br" style={{ ["--t" as string]: 0.83 }}><div className="us-fr-in us-case"><small>{L(b("Case 01", "حالة ٠١"))}</small>{L(b("Epigastric pain", "ألم شرسوفي"))}</div><figcaption>{L(b("Patient cases", "حالات مرضى"))}</figcaption></figure>
        <div className="us-pill">
          <svg className="us-spark" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></svg>
          <span className="us-pdf">PDF</span>
          <span className="us-text">{prompt}<i className="us-caret" /></span>
          <span className={`us-go${phase === 2 ? " done" : ""}`}>{phase === 2 ? "✓" : "↑"}</span>
        </div>
      </div>
    </div>
  );
}

/** Gentle inertial wheel scrolling on desktop (mouse/trackpad); touch and reduced-motion keep native scroll. */
export function useSmoothWheel() {
  useEffect(() => {
    if (!matchMedia("(pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let target = scrollY, cur = scrollY, raf = 0, ours = false;
    const max = () => document.documentElement.scrollHeight - innerHeight;
    const nestedScroll = (el: Element | null) => {
      for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
        const s = getComputedStyle(el);
        if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1) return true;
      }
      return false;
    };
    const tick = () => {
      cur += (target - cur) * 0.09;
      if (Math.abs(target - cur) < 0.5) cur = target;
      ours = true;
      window.scrollTo({ top: cur, behavior: "instant" as ScrollBehavior });
      raf = cur === target ? 0 : requestAnimationFrame(tick);
    };
    const onWheel = (e: WheelEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || nestedScroll(e.target as Element)) return;
      e.preventDefault();
      if (!raf) target = cur = scrollY;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1;
      target = Math.max(0, Math.min(max(), target + e.deltaY * unit));
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const onScroll = () => { if (ours) { ours = false; return; } if (!raf) target = cur = scrollY; };
    addEventListener("wheel", onWheel, { passive: false });
    addEventListener("scroll", onScroll, { passive: true });
    return () => { removeEventListener("wheel", onWheel); removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, []);
}

/**
 * Landing page "drift": when the visitor is not touching anything, the page keeps moving slowly down
 * (about 18 px a second), so the animations play on their own. Any wheel, touch, key or click pauses it
 * for a few seconds; moving the mouse pauses it briefly; it stops at the end of the page, while typing,
 * when the tab is hidden, and never runs for reduced motion.
 */
export function useAutoDrift(speed = 18) {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const now = () => performance.now();
    let raf = 0, last = now(), y = -1, idleUntil = now() + 2500;
    const pause = (ms: number) => () => { idleUntil = Math.max(idleUntil, now() + ms); };
    const long = pause(5000), short = pause(1500);
    const typing = () => { const a = document.activeElement; return !!a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || (a as HTMLElement).isContentEditable); };
    // Keeps its own fractional position and scrolls in whole pixels: iPad Safari drops sub-pixel scrollBy calls.
    const tick = (t: number) => {
      const dt = Math.min(250, t - last); // still keeps pace when a device slows its frame rate
      last = t;
      if (t > idleUntil && !document.hidden && !typing()) {
        const max = document.documentElement.scrollHeight - innerHeight;
        if (y < 0 || Math.abs(scrollY - y) > 3) y = scrollY; // the visitor scrolled: continue from there
        if (y < max - 2) {
          y = Math.min(max, y + (speed * dt) / 1000);
          if (Math.round(y) !== Math.round(scrollY)) window.scrollTo(0, Math.round(y));
        }
      } else y = -1;
      raf = requestAnimationFrame(tick);
    };
    const hard = ["wheel", "touchstart", "touchmove", "keydown", "pointerdown"] as const;
    hard.forEach((e) => addEventListener(e, long, { passive: true }));
    addEventListener("pointermove", short, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); hard.forEach((e) => removeEventListener(e, long)); removeEventListener("pointermove", short); };
  }, [speed]);
}
