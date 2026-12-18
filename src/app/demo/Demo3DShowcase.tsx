"use client";
import { useCallback, useState } from "react";
import { Box, Hand, Languages, Target } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { Anatomy3DModal } from "@/components/anatomy3d/Anatomy3DLauncher";
import { ATLAS } from "@/lib/anatomy3d/atlas";

const MODELS = ATLAS.map((s) => s.model);

/**
 * The 3D anatomy explorer, shown as a separate capability (not part of the sample lecture).
 * Only small poster images load with the page; the viewer code and a system's model file
 * (1–2 MB each) download when that system is opened.
 */
export function Demo3DShowcase() {
  const { locale } = useLocale();
  const ar = locale === "ar";
  const L = (en: string, a: string) => (ar ? a : en);
  const [open, setOpen] = useState<number | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const features: [typeof Box, string, string][] = [
    [Hand, "Drag to rotate, pinch to zoom", "اسحب للتدوير وقرّب بإصبعين"],
    [Box, "Tap a structure for its name and a key fact", "المس أي جزء لمعرفة اسمه ومعلومة مهمة"],
    [Target, "Quiz mode: name the highlighted structure", "وضع الاختبار: سمِّ الجزء المظلَّل"],
    [Languages, "English and Arabic labels", "أسماء بالإنجليزية والعربية"],
  ];
  return <section id="anatomy" className="scroll-mt-20 rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-8" aria-labelledby="demo-3d-title" data-testid="demo-3d-showcase">
    <div className="flex flex-wrap items-end justify-between gap-5" dir={ar ? "rtl" : "ltr"}>
      <div className="max-w-2xl">
        <p className="card-tab"><Box size={13} className="text-teal" />{L("INTERACTIVE 3D ANATOMY · SEPARATE FROM THE SAMPLE LECTURE", "تشريح تفاعلي ثلاثي الأبعاد · منفصل عن المحاضرة التجريبية")}</p>
        <h2 id="demo-3d-title" className="mt-3 text-2xl font-extrabold leading-tight sm:text-3xl">{L("Explore the human body in 3D", "استكشف جسم الإنسان بثلاثة أبعاد")}</h2>
        <p className="mt-2 leading-relaxed text-muted">{L(
          "Six body systems built from real anatomical scan data. Choose one to rotate it, zoom in and learn each structure.",
          "ستة أجهزة من الجسم مبنية من بيانات تشريحية حقيقية. اختر واحدًا لتدويره وتكبيره والتعرف على كل جزء فيه.",
        )}</p>
        <ul className="mt-3 hidden gap-x-5 gap-y-1.5 text-sm sm:grid sm:grid-cols-2">
          {features.map(([Icon, en, a]) => <li key={en} className="flex items-start gap-2"><Icon size={16} className="mt-0.5 shrink-0 text-teal" aria-hidden />{L(en, a)}</li>)}
        </ul>
      </div>
      <button type="button" className="btn btn-primary" onClick={() => setOpen(0)} data-testid="demo-3d-open"><Box size={17} />{L("Explore in 3D", "استكشف ثلاثي الأبعاد")}</button>
    </div>
    <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6" aria-label={L("Body systems", "أجهزة الجسم")}>
      {ATLAS.map((s, i) => <li key={s.model.id}>
        <button type="button" onClick={() => setOpen(i)} className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-line bg-[#0f1416] text-start text-white transition hover:-translate-y-0.5 hover:border-teal/60 focus-visible:border-teal" data-testid={`demo-3d-${s.model.id}`}>
          <span className="flex h-28 w-full sm:h-36 items-center justify-center bg-[radial-gradient(circle_at_50%_40%,#24343a,#0f1416_72%)] p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.poster} alt="" loading="lazy" decoding="async" className="max-h-full max-w-full object-contain drop-shadow-xl transition-transform duration-300 group-hover:scale-105" />
          </span>
          <span className="flex w-full flex-1 flex-col gap-1 p-3" dir={ar ? "rtl" : "ltr"}>
            <span className="font-bold">{L(s.model.title.en, s.model.title.ar)}</span>
            <span className="text-xs leading-snug text-white/65">{L(s.note.en, s.note.ar)}</span>
            <span className="mt-auto pt-1 text-[12.5px] text-white/45">{Object.keys(s.model.parts).length} {L("structures", "جزءًا")} · {s.mb} MB</span>
          </span>
        </button>
      </li>)}
    </ul>
    <p className="mt-4 text-[12.5px] leading-snug text-muted" dir="ltr">
      <a className="underline" href={ATLAS[0].model.credit.href} target="_blank" rel="noreferrer noopener">{ATLAS[0].model.credit.text}</a>
    </p>
    {open !== null && <Anatomy3DModal model={MODELS[open]} models={MODELS} ar={ar} onClose={close} />}
  </section>;
}
