"use client";
/**
 * Cinematic auto-playing product showcase: one shared timeline steps through every feature and its states
 * using the same live previews as the feature tour (prepared content, no AI calls, no audio autoplay).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Pause, Play, RotateCcw, SkipBack, SkipForward, UploadCloud, Sparkles } from "lucide-react";
import { ICONS, Preview, TONE, useBi, useMedia } from "./FeatureTour";
import { FEATURES, type Bi } from "./content";

const MS = 1150;
const b = (en: string, ar: string): Bi => ({ en, ar });
const SCENES = FEATURES.flatMap((f, fi) => f.states.map((_, s) => ({ f, fi, s })));
const TOTAL = SCENES.length + 1; // + closing scene

export function Showcase({ signedIn = false }: { signedIn?: boolean }) {
  const { L } = useBi();
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setPlaying(e.isIntersecting && !userPaused && !reduced), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, [userPaused, reduced]);
  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => (i + 1 < TOTAL ? setI(i + 1) : setPlaying(false)), i === TOTAL - 1 ? 6000 : MS);
    return () => clearTimeout(id);
  }, [playing, i]);
  const sc = SCENES[i];
  const seconds = Math.round((SCENES.length * MS) / 1000);
  const go = (n: number) => setI(Math.max(0, Math.min(TOTAL - 1, n)));
  const pause = () => { setPlaying(false); setUserPaused(true); };
  const featureStart = useMemo(() => FEATURES.map((_, fi) => SCENES.findIndex((x) => x.fi === fi)), []);
  const Icon = sc ? ICONS[sc.f.id] : Sparkles;

  return <section ref={ref} data-theme="dark" className="relative isolate overflow-hidden bg-paper py-14 text-ink sm:py-20" data-testid="showcase" aria-roledescription="carousel" aria-label={L(b("Automatic product demonstration", "عرض تلقائي للمنتج"))}>
    <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden>
      <div className="mn-blob absolute -top-32 start-1/4 size-[520px] rounded-full bg-teal/20 blur-3xl" />
      <div className="mn-blob absolute -bottom-40 end-0 size-[460px] rounded-full bg-[#10b981]/15 blur-3xl" style={{ animationDelay: "-8s" }} />
    </div>
    <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
      <div className="text-center">
        <p className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/60 px-3 py-1 text-xs font-semibold"><Sparkles size={13} className="text-teal" />{L(b("Interactive demo", "عرض تفاعلي"))}</p>
        <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight sm:text-5xl">{L(b(`See the full power of Med Nexus in ${seconds} seconds.`, `شاهد قوة Med Nexus كاملة في ${seconds} ثانية.`))}</h2>
        <p className="mx-auto mt-3 max-w-2xl text-muted">{L(b("Sit back and watch one lecture become a complete study session — every feature, automatically. Prepared sample content; no AI is called.", "استرخِ وشاهد محاضرة واحدة تتحول إلى جلسة دراسة متكاملة — كل الميزات تلقائيًا. محتوى نموذجي مُعدّ مسبقًا دون استدعاء الذكاء الاصطناعي."))}</p>
      </div>

      <div className="mt-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <div className="min-w-0 text-center lg:text-start" aria-live="polite">
          {sc ? <div key={sc.fi} className="mn-rise">
            <p className="text-xs font-bold tracking-[0.18em] text-teal" dir="ltr">{String(sc.fi + 1).padStart(2, "0")} / {FEATURES.length}</p>
            <div className="mt-3 flex items-center justify-center gap-3 lg:justify-start"><span className={`grid size-12 place-items-center rounded-2xl ${TONE[sc.f.tone]}`}><Icon size={22} /></span><h3 className="font-display text-2xl font-extrabold sm:text-3xl">{L(sc.f.title)}</h3></div>
            <p className="mt-3 text-muted sm:text-lg">{L(sc.f.blurb)}</p>
            <p className="mt-3 text-sm font-semibold text-teal">{L(sc.f.states[sc.s])}</p>
          </div> : <div key="end" className="mn-rise">
            <h3 className="font-display text-3xl font-extrabold">{L(b("Turn any lecture into a complete, interactive study experience.", "حوّل أي محاضرة إلى تجربة دراسة متكاملة وتفاعلية."))}</h3>
            <p className="mt-3 text-sm text-muted">{L(b("Free accounts and saved lectures across devices are coming soon online.", "الحسابات المجانية وحفظ المحاضرات عبر الأجهزة قادمة قريبًا عبر الإنترنت."))}</p>
          </div>}
          <div className="mt-6 flex items-center justify-center gap-2 lg:justify-start">
            <button type="button" className="grid size-11 place-items-center rounded-full border border-line hover:bg-surface" onClick={() => { pause(); go(i - 1); }} aria-label={L(b("Previous", "السابق"))}><SkipBack size={17} className="rtl:rotate-180" /></button>
            <button type="button" className="grid size-14 place-items-center rounded-full bg-teal text-[#04201c] shadow-[0_10px_40px_-10px] shadow-teal" onClick={() => { if (playing) pause(); else { setUserPaused(false); setPlaying(true); if (i >= TOTAL - 1) setI(0); } }} aria-label={playing ? L(b("Pause", "إيقاف مؤقت")) : L(b("Play", "تشغيل"))} data-testid="showcase-play">{playing ? <Pause size={22} /> : <Play size={22} className="ms-0.5" />}</button>
            <button type="button" className="grid size-11 place-items-center rounded-full border border-line hover:bg-surface" onClick={() => { pause(); go(i + 1); }} aria-label={L(b("Next", "التالي"))}><SkipForward size={17} className="rtl:rotate-180" /></button>
            <button type="button" className="grid size-11 place-items-center rounded-full border border-line hover:bg-surface" onClick={() => { setI(0); setUserPaused(false); setPlaying(true); }} aria-label={L(b("Replay", "إعادة"))}><RotateCcw size={16} /></button>
          </div>
        </div>

        <div className="relative min-w-0">
          <div className="mn-float rounded-[2rem] border border-line/80 bg-surface/70 p-2.5 shadow-[0_40px_120px_-40px_rgba(63,196,178,.45)] backdrop-blur">
            <div className="relative h-[420px] overflow-hidden rounded-[1.6rem] bg-paper p-4 sm:h-[460px]" onClickCapture={pause}>
              {sc ? <div key={i} className="mn-rise"><Preview f={sc.f} s={sc.s} go={() => {}} pick={null} setPick={() => {}} /></div>
                : <div key="end" className="mn-rise grid h-full place-items-center text-center">
                  <div><Sparkles size={40} className="mx-auto text-teal" /><Link href={signedIn ? "/dashboard" : "/try/"} className="btn btn-teal mt-5"><UploadCloud size={17} />{L(b("Upload your first lecture — free", "ارفع أول محاضرة — مجانًا"))}</Link></div>
                </div>}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-paper" />
            </div>
          </div>
        </div>
      </div>

      <div className="mt-8 flex gap-1" role="tablist" aria-label={L(b("Timeline", "المخطط الزمني"))}>
        {FEATURES.map((f, fi) => {
          const start = featureStart[fi], n = f.states.length;
          const fill = i >= start + n ? 1 : i < start ? 0 : (i - start + 1) / n;
          return <button key={f.id} type="button" role="tab" aria-selected={sc?.fi === fi} aria-label={L(f.title)} title={L(f.title)} onClick={() => { go(start); }} className="group h-6 flex-1 py-2">
            <span className="block h-1.5 overflow-hidden rounded-full bg-line group-hover:bg-muted/40"><span className="block h-full rounded-full bg-teal transition-[width] duration-500" style={{ width: `${fill * 100}%` }} /></span>
          </button>;
        })}
      </div>
    </div>
  </section>;
}
