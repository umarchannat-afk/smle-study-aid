"use client";
/** Header button + glass panel for the focus audio. The sound itself is made in lib/audio/focus.ts. */
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen, Brain, Headphones, HeartPulse, Volume1, Volume2, VolumeX, Zap } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { FOCUS_MODES, pickFocus, setFocusVolume, toggleFocus, useFocusAudio, type FocusMode } from "@/lib/audio/focus";

const MODES: Record<FocusMode, { icon: typeof Brain; name: [string, string]; play: [string, string]; sub: [string, string] }> = {
  chill: { icon: BookOpen, name: ["Chill / Reading", "هدوء / قراءة"], play: ["Play chill study music", "شغّل موسيقى هادئة"], sub: ["Warm pad, gentle pink noise · 10 Hz", "نغمة دافئة وضوضاء وردية خفيفة · ١٠ هرتز"] },
  study: { icon: Brain, name: ["Deep Study", "مذاكرة عميقة"], play: ["Play Deep Study music", "شغّل موسيقى المذاكرة"], sub: ["Soft brown noise, low drone · 14 Hz", "ضوضاء بنية ناعمة ونغمة منخفضة · ١٤ هرتز"] },
  hyper: { icon: Zap, name: ["Hyper Focus", "تركيز فائق"], play: ["Play Hyper Focus music", "شغّل موسيقى التركيز الفائق"], sub: ["Crisp beat, subtle pulse · 18–40 Hz", "نبضة واضحة وإيقاع خفيف · ١٨–٤٠ هرتز"] },
  er: { icon: HeartPulse, name: ["ER Mode", "وضع الطوارئ"], play: ["Play ER Mode sound", "شغّل صوت الطوارئ"], sub: ["Faint heartbeat and monitor", "نبض قلب خافت وصوت مراقبة"] },
};

export function FocusAudio() {
  const s = useFocusAudio();
  const ar = useLocale().locale === "ar";
  const L = (x: [string, string]) => x[ar ? 1 : 0];
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState<React.CSSProperties>({});

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const w = Math.min(344, innerWidth - 24), top = Math.max(8, r.bottom + 10);
    setBox({ top, width: w, left: Math.min(Math.max(12, r.right - w), innerWidth - w - 12), maxHeight: `calc(100dvh - ${top + 12}px)` });
  }, []);
  const close = useCallback((refocus: boolean) => { setOpen(false); if (refocus) btn.current?.focus(); }, []);

  useEffect(() => {
    if (!open) return;
    place();
    panel.current?.focus();
    const down = (e: PointerEvent) => { const t = e.target as Node; if (!panel.current?.contains(t) && !btn.current?.contains(t)) close(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(true); };
    addEventListener("resize", place); addEventListener("pointerdown", down); addEventListener("keydown", key);
    return () => { removeEventListener("resize", place); removeEventListener("pointerdown", down); removeEventListener("keydown", key); };
  }, [open, place, close]);

  const Vol = s.volume === 0 ? VolumeX : s.volume < 0.5 ? Volume1 : Volume2;
  const label = L(["Focus music", "موسيقى التركيز"]);
  const full = s.on ? `${L(["Playing", "يعمل الآن"])}: ${L(MODES[s.mode].name)}` : L(MODES[s.mode].play);
  const status = s.on ? L(["on", "يعمل"]) : s.hint ? `${L(["suggested", "مقترح"])}: ${L(MODES[s.hint].name)}` : L(["off", "متوقف"]);
  return (
    <>
      <button ref={btn} type="button" className="fa-btn" data-on={s.on || undefined} data-hint={(!s.on && s.hint) || undefined} aria-haspopup="dialog" aria-expanded={open} aria-label={`${full} (${status})`} title={full} onClick={() => { if (s.on) setOpen((o) => !o); else { toggleFocus(); setOpen(true); } }} data-testid="focus-audio">
        <span className="fa-dot" aria-hidden>{s.on ? <span className="fa-bars"><i /><i /><i /></span> : <Headphones size={19} strokeWidth={2.4} />}</span>
        <span className="fa-full">{full}</span><span className="fa-short">{L(["Music", "موسيقى"])}</span>
      </button>
      {open && createPortal(
        <div ref={panel} className="fa-panel" style={box} role="dialog" aria-label={label} tabIndex={-1} dir={ar ? "rtl" : "ltr"} data-testid="focus-panel">
          <div className="fa-top">
            <div><p className="fa-title">{label}</p><p className="fa-state" aria-live="polite">{s.on ? L(MODES[s.mode].name) : L(["Off", "متوقف"])}</p></div>
            <button type="button" role="switch" aria-checked={s.on} aria-label={label} className="fa-switch" onClick={toggleFocus} data-testid="focus-switch"><i /></button>
          </div>
          <div className="fa-modes">
            {FOCUS_MODES.map((m) => {
              const { icon: Icon, name, sub } = MODES[m];
              return (
                <button key={m} type="button" className="fa-mode" aria-pressed={s.mode === m} data-live={(s.on && s.mode === m) || undefined} data-hint={s.hint === m || undefined} onClick={() => pickFocus(m)} data-testid={`focus-${m}`}>
                  <span className="fa-icon"><Icon size={17} aria-hidden /></span>
                  <span className="fa-text"><b>{L(name)}{s.hint === m && <em>{L(["Suggested", "مقترح"])}</em>}</b><small>{L(sub)}</small></span>
                </button>
              );
            })}
          </div>
          <label className="fa-vol">
            <Vol size={18} aria-hidden />
            <input type="range" min={0} max={100} step={1} value={Math.round(s.volume * 100)} style={{ ["--v" as string]: `${s.volume * 100}%` }} onChange={(e) => setFocusVolume(Number(e.target.value) / 100)} aria-label={L(["Volume", "مستوى الصوت"])} data-testid="focus-volume" dir="ltr" />
            <span dir="ltr">{Math.round(s.volume * 100)}</span>
          </label>
          {s.blocked
            ? <p className="fa-note" role="alert">{L(["This browser cannot make sound here.", "لا يستطيع هذا المتصفح إصدار الصوت هنا."])}</p>
            : <p className="fa-note">{L(["Headphones work best: the beat needs a different tone in each ear. Pick whichever helps you focus.", "سماعات الرأس أفضل: تحتاج النبضة إلى نغمة مختلفة في كل أذن. اختر ما يساعدك على التركيز."])}</p>}
        </div>, document.body)}
    </>
  );
}
