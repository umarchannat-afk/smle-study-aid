"use client";

// Full-screen 3D viewer. Loaded only when a student taps "View in 3D": the viewer library (~1 MB)
// and the model file are never part of the study page's first load.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, RotateCcw, Target, X } from "lucide-react";
import type { AnatomyModel, Bi } from "@/lib/anatomy3d/models";

type MvMaterial = { name: string; pbrMetallicRoughness: { baseColorFactor: number[]; setBaseColorFactor(c: [number, number, number, number]): void } };
type ModelViewerEl = HTMLElement & {
  model?: { materials: MvMaterial[] };
  loaded?: boolean;
  materialFromPoint(x: number, y: number): MvMaterial | null;
  resetTurntableRotation?: () => void;
  cameraOrbit: string;
  fieldOfView: string;
  jumpCameraToGoal?: () => void;
};

declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "model-viewer": React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & Record<string, unknown>;
    }
  }
}

const BONE: [number, number, number, number] = [0.8, 0.74, 0.62, 1];
const PICK: [number, number, number, number] = [0.1, 0.62, 0.6, 1];
const RIGHT: [number, number, number, number] = [0.2, 0.7, 0.35, 1];
const WRONG: [number, number, number, number] = [0.85, 0.3, 0.25, 1];
const HOME = "0deg 80deg 105%";
type Rgba = [number, number, number, number];
// A part's resting colour is the one stored in the model file; plain bone gets the warmer viewer tone.
const restColor = (c: number[]): Rgba => (Math.abs(c[0] - 0.89) < 0.01 && Math.abs(c[1] - 0.85) < 0.01 ? BONE : [c[0], c[1], c[2], 1]);

export function Anatomy3DViewer({ model: initial, models, ar, onClose }: { model: AnatomyModel; models?: AnatomyModel[]; ar: boolean; onClose: () => void }) {
  // One viewer for every body system: switching swaps the model file inside the same <model-viewer>,
  // so there is only ever one 3D canvas, and the previous model is released by the viewer.
  const [model, setModel] = useState(initial);
  const rest = useRef(new Map<string, Rgba>());
  const L = useCallback((b: Bi) => (ar ? b.ar : b.en), [ar]);
  const T = (en: string, a: string) => (ar ? a : en);
  const mv = useRef<ModelViewerEl | null>(null);
  const dialog = useRef<HTMLDivElement | null>(null);
  const closeBtn = useRef<HTMLButtonElement | null>(null);
  // Active pointers by id; a gesture that ever used two fingers is a pinch/rotate, never a tap.
  const pointers = useRef<{ starts: Map<number, { x: number; y: number }>; multi: boolean }>({ starts: new Map(), multi: false });
  const [state, setState] = useState<"lib" | "model" | "ready" | "error">("lib");
  const [selected, setSelected] = useState<string | null>(null);
  // Quiz: one bone is highlighted and the student names it from four buttons (works by touch, keyboard and VoiceOver).
  const [quiz, setQuiz] = useState<{ target: string; options: string[]; result: "right" | "wrong" | null; picked: string | null; score: number; asked: number } | null>(null);
  const quizKeys = useMemo(() => Object.entries(model.parts).filter(([, p]) => p.quiz).map(([k]) => k), [model]);

  // Load the web component on demand.
  useEffect(() => {
    let alive = true;
    // No WebGL (disabled, or a very old device): say so instead of showing an empty canvas.
    const c = document.createElement("canvas");
    if (!(c.getContext("webgl2") || c.getContext("webgl"))) { setState("error"); return; }
    import("@google/model-viewer").then(() => alive && setState("model"), () => alive && setState("error"));
    return () => { alive = false; };
  }, []);

  // Modal behaviour: focus moves in and is kept inside, Escape closes, the page behind does not scroll,
  // and focus returns to the "View in 3D" button afterwards.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); return; }
      if (e.key !== "Tab" || !dialog.current) return;
      const f = [...dialog.current.querySelectorAll<HTMLElement>("button:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])")];
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !dialog.current.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !dialog.current.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); document.body.style.overflow = prev; opener?.focus?.(); };
  }, [onClose]);

  useEffect(() => {
    const el = mv.current;
    if (!el || state !== "model") return;
    const ok = () => {
      const mats = el.model?.materials ?? [];
      rest.current = new Map(mats.map((m) => [m.name, restColor(m.pbrMetallicRoughness.baseColorFactor)]));
      el.cameraOrbit = HOME; el.fieldOfView = "auto"; el.jumpCameraToGoal?.();
      setState("ready");
    };
    const bad = () => setState("error");
    el.addEventListener("load", ok);
    el.addEventListener("error", bad);
    // A cached model can finish before this listener is attached; after a switch, make sure it is the new one.
    if (el.loaded && el.model?.materials.some((m) => m.name in model.parts)) ok();
    return () => { el.removeEventListener("load", ok); el.removeEventListener("error", bad); };
  }, [state, model]);

  // Colour every bone from the current selection / quiz state.
  useEffect(() => {
    if (state !== "ready") return;
    for (const m of mv.current?.model?.materials ?? []) {
      let c = rest.current.get(m.name) ?? BONE;
      if (quiz) {
        if (m.name === quiz.target) c = quiz.result === "right" ? RIGHT : quiz.result === "wrong" ? WRONG : PICK;
      } else if (m.name === selected) c = PICK;
      m.pbrMetallicRoughness.setBaseColorFactor(c);
    }
  }, [state, selected, quiz]);

  const nextQuestion = useCallback((score = 0, asked = 0, last?: string) => {
    const pool = quizKeys.filter((k) => k !== last);
    const target = pool[Math.floor(Math.random() * pool.length)];
    // The other side of a paired bone is always a distractor: it teaches left/right orientation.
    const twin = /[RL]$/.test(target) ? target.slice(0, -1) + (target.endsWith("R") ? "L" : "R") : null;
    const others = quizKeys.filter((k) => k !== target && k !== twin && k.replace(/[RL]$/, "") !== target.replace(/[RL]$/, "")).sort(() => Math.random() - 0.5);
    const options = [target, ...(twin && model.parts[twin] ? [twin] : []), ...others].slice(0, 4).sort(() => Math.random() - 0.5);
    setQuiz({ target, options, result: null, picked: null, score, asked });
  }, [quizKeys, model]);

  const answer = (key: string) => {
    if (!quiz || quiz.result) return;
    const right = key === quiz.target;
    setQuiz({ ...quiz, picked: key, result: right ? "right" : "wrong", score: quiz.score + (right ? 1 : 0), asked: quiz.asked + 1 });
  };

  const pick = (key: string | null) => {
    if (!key || !model.parts[key] || quiz) return;
    setSelected((s) => (s === key ? null : key));
  };

  // A tap selects; a drag only rotates. Native listeners: React 19 passes onPointer* props on custom
  // elements through as case-sensitive event names, so they would never fire on <model-viewer>.
  const pickRef = useRef(pick);
  pickRef.current = pick;
  useEffect(() => {
    const el = mv.current;
    if (!el || state !== "ready") return;
    const g = pointers.current;
    const onDown = (e: PointerEvent) => {
      if (e.button > 0) return;
      g.starts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (g.starts.size > 1) g.multi = true;
    };
    const onUp = (e: PointerEvent) => {
      const d = g.starts.get(e.pointerId);
      g.starts.delete(e.pointerId);
      const multi = g.multi;
      if (g.starts.size === 0) g.multi = false;
      if (!d || multi || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) return;
      pickRef.current(el.materialFromPoint(e.clientX, e.clientY)?.name ?? null);
    };
    const onCancel = (e: PointerEvent) => { g.starts.delete(e.pointerId); if (g.starts.size === 0) g.multi = false; };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onCancel);
    return () => { el.removeEventListener("pointerdown", onDown); el.removeEventListener("pointerup", onUp); el.removeEventListener("pointercancel", onCancel); g.starts.clear(); g.multi = false; };
  }, [state]);

  const reset = () => {
    const el = mv.current;
    if (!el) return;
    el.cameraOrbit = HOME;
    el.fieldOfView = "auto";
    el.jumpCameraToGoal?.();
  };

  const switchTo = (m: AnatomyModel) => {
    if (m.id === model.id) return;
    setQuiz(null);
    setSelected(null);
    setModel(m);
    setState("model");
  };

  const part = selected ? model.parts[selected] : null;
  const target = quiz ? model.parts[quiz.target] : null;

  return (
    <div ref={dialog} role="dialog" aria-modal="true" aria-label={T(`${model.title.en} in 3D`, `${model.title.ar} ثلاثية الأبعاد`)} className="fixed inset-0 z-[80] flex flex-col bg-[#0f1416] text-white" data-testid="anatomy3d-viewer">
      <header className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
        <p className="font-bold">{T(`${model.title.en} in 3D`, `${model.title.ar} ثلاثية الأبعاد`)}</p>
        <div className="ms-auto flex items-center gap-1.5">
          <button type="button" className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm hover:bg-white/10" onClick={reset}><RotateCcw size={16} />{T("Reset view", "إعادة العرض")}</button>
          <button type="button" className={`inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm ${quiz ? "bg-teal text-white" : "hover:bg-white/10"}`} onClick={() => (quiz ? setQuiz(null) : (setSelected(null), nextQuestion()))} aria-pressed={!!quiz} disabled={state !== "ready"}><Target size={16} />{quiz ? T("End quiz", "إنهاء الاختبار") : T("Quiz me", "اختبرني")}</button>
          <button ref={closeBtn} type="button" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-white/10" onClick={onClose} aria-label={T("Close 3D viewer", "إغلاق العارض ثلاثي الأبعاد")}><X size={20} /></button>
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        {state !== "lib" && state !== "error" && (
          <model-viewer
            ref={mv}
            src={model.src}
            alt={T(`Interactive 3D ${model.title.en.toLowerCase()}. Tap a structure to name it.`, `${model.title.ar} تفاعلية ثلاثية الأبعاد. المس أي جزء لمعرفة اسمه.`)}
            camera-controls=""
            camera-orbit={HOME}
            min-camera-orbit="auto auto 40%"
            max-camera-orbit="auto auto 220%"
            interaction-prompt="none"
            shadow-intensity="0.6"
            exposure="0.85"
            environment-image="legacy"
            tone-mapping="aces"
            touch-action="none"
            style={{ width: "100%", height: "100%", background: "radial-gradient(circle at 50% 40%, #24343a, #0f1416 70%)", ["--poster-color" as string]: "transparent" }}
          />
        )}
        {(state === "lib" || state === "model") && <p className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-sm text-white/80" role="status"><Loader2 size={18} className="animate-spin" />{T("Loading 3D model…", "جارٍ تحميل النموذج ثلاثي الأبعاد…")}</p>}
        {state === "error" && <p className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm" role="alert">{T("This device could not open the 3D model. Try a recent version of Safari or Chrome.", "تعذر فتح النموذج ثلاثي الأبعاد على هذا الجهاز. جرّب إصدارًا حديثًا من Safari أو Chrome.")}</p>}

      </div>

      <section className="mx-2 mt-2 min-h-[4.5rem] rounded-2xl bg-white/5 p-3 text-sm sm:mx-auto sm:w-full sm:max-w-2xl" aria-live="polite">
        {quiz ? (
          <div className="space-y-1">
            <p className="flex items-center gap-2"><span className="font-bold">{T("Which structure is highlighted?", "ما اسم الجزء المظلَّل؟")}</span><span className="ms-auto text-white/70" dir="ltr">{quiz.score}/{quiz.asked}</span></p>
            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={T("Answers", "الإجابات")}>
              {quiz.options.map((k) => {
                const tone = quiz.result && k === quiz.target ? "bg-[#2f8f4e]" : quiz.result && k === quiz.picked ? "bg-[#b8473a]" : "bg-white/10 hover:bg-white/20";
                return <button key={k} type="button" className={`min-h-11 rounded-lg px-2 text-start text-xs ${tone}`} onClick={() => answer(k)} aria-disabled={!!quiz.result}>{L(model.parts[k].name)}</button>;
              })}
            </div>
            {quiz.result === "right" && <p className="text-[#7be39a]">{T("Correct.", "إجابة صحيحة.")} {target?.fact && L(target.fact)}</p>}
            {quiz.result === "wrong" && <p className="text-[#ff9a8a]">{T(`Not quite: it is the ${target ? L(target.name) : ""}.`, `ليست صحيحة: إنه ${target ? L(target.name) : ""}.`)} {target?.fact && L(target.fact)}</p>}
            {quiz.result && <button type="button" className="mt-1 min-h-11 rounded-lg bg-teal px-4 font-semibold" onClick={() => nextQuestion(quiz.score, quiz.asked, quiz.target)}>{T("Next", "التالي")}</button>}
          </div>
        ) : part ? (
          <div className="space-y-1">
            <p className="font-bold">{L(part.name)}</p>
            {part.fact && <p className="text-white/85">{L(part.fact)}</p>}
          </div>
        ) : (
          <p className="text-white/85">{T("Drag to rotate, pinch to zoom. Tap a structure, or pick one from the list, to see its name and a key fact.", "اسحب للتدوير وقرّب بإصبعين. المس أي جزء أو اختره من القائمة لمعرفة اسمه ومعلومة مهمة عنه.")}</p>
        )}
      </section>

      {models && models.length > 1 && (
        <nav aria-label={T("Body systems", "أجهزة الجسم")} className="mt-2 flex gap-1.5 overflow-x-auto border-t border-white/10 px-2 pt-2" data-testid="anatomy3d-systems">
          {models.map((m) => (
            <button key={m.id} type="button" aria-pressed={m.id === model.id} className={`min-h-11 shrink-0 rounded-xl px-3.5 text-sm font-semibold transition-colors ${m.id === model.id ? "bg-teal text-white" : "bg-white/10 hover:bg-white/20"}`} onClick={() => switchTo(m)}>{L(m.title)}</button>
          ))}
        </nav>
      )}
      {!quiz && (
        <nav aria-label={T("Structures", "الأجزاء")} className="flex gap-1.5 overflow-x-auto border-t border-white/10 px-2 py-2">
          {Object.entries(model.parts).map(([k, p]) => (
            <button key={k} type="button" aria-pressed={selected === k} className={`min-h-11 shrink-0 rounded-full px-3 text-xs ${selected === k ? "bg-teal text-white" : "bg-white/10 hover:bg-white/20"}`} onClick={() => pick(k)}>{L(p.name)}</button>
          ))}
        </nav>
      )}
      <p className="px-3 pb-2 text-[12px] text-white/55" dir="ltr"><a className="underline" href={model.credit.href} target="_blank" rel="noreferrer noopener">{model.credit.text}</a></p>
    </div>
  );
}
