"use client";
/** Class Pulse for one lecture: the student's half and the teacher's half use the same guide on two devices. */
import { useEffect, useState } from "react";
import { GraduationCap, Presentation, Sparkles } from "lucide-react";
import type { MCQ } from "@/lib/schema/lecture";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { PulseDemo, StudentPulse, TeacherPulse } from "../../pulse/ClassPulse";
import { UpgradePanel } from "../../ui/Upgrade";
import { useLecture } from "../context";
import { SectionTitle } from "../bits";

export function ClassPulse({ onQuestions }: { onQuestions: () => void }) {
  const { lectureId, title, openPage, arabic, contentLang } = useLecture();
  const { t, locale } = useLocale();
  const L = (en: string, ar: string) => (locale === "ar" ? ar : en);
  const [who, setWho] = useState<"student" | "teacher" | "example">("student");
  const [questions, setQuestions] = useState<MCQ[] | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "locked" | "error">("loading");
  useEffect(() => {
    let on = true;
    fetch(`/api/lectures/${encodeURIComponent(lectureId)}/questions`, { cache: "no-store" }).then(async (r) => {
      if (!on) return;
      if (r.status === 403) return setState("locked");
      if (!r.ok) return setState("error");
      setQuestions(((await r.json()) as { mcqs?: MCQ[] }).mcqs ?? []);
      setState("ok");
    }, () => on && setState("error"));
    return () => { on = false; };
  }, [lectureId]);
  const inArabic = contentLang === "ar" ? arabic?.mcqs : undefined;
  const view = <Q extends { id: string; options: string[]; answer: number; pages: number[] }>(q: Q): Q => {
    const x = inArabic?.find((m) => m.id === q.id);
    return x && x.options?.length === q.options.length ? { ...q, ...x, answer: q.answer, pages: q.pages } : q;
  };
  const tabs = [["student", GraduationCap, L("I am a student", "أنا طالب")], ["teacher", Presentation, L("I am the teacher", "أنا الأستاذ")], ["example", Sparkles, L("See an example", "شاهد مثالًا")]] as const;
  return (
    <section data-testid="class-pulse">
      <SectionTitle kicker={L("For the whole class", "للصف كله")} title={t("Class Pulse")}>{L("What is the whole class sure about, but wrong? Every student sends one short code. The teacher pastes the chat and sees which slide to start with tomorrow. No accounts and no names.", "ما الذي يتأكد منه الصف كله وهو مخطئ؟ يرسل كل طالب رمزًا قصيرًا، فيلصق الأستاذ المحادثة ويرى بأي شريحة يبدأ غدًا. دون حسابات ودون أسماء.")}</SectionTitle>
      <div role="tablist" className="cp-tabs">{tabs.map(([id, Icon, name]) => <button key={id} type="button" role="tab" aria-selected={who === id} onClick={() => setWho(id)} data-testid={`pulse-tab-${id}`}><Icon size={17} aria-hidden /> {name}</button>)}</div>
      {who === "example" ? <PulseDemo />
        : state === "locked" ? <UpgradePanel feature="Class Pulse" />
        : state === "loading" ? <p className="text-muted" role="status">{t("Loading questions…")}</p>
        : state === "error" ? <p role="alert" className="text-bad">{t("Could not load the questions.")}</p>
        : !questions?.length ? <p role="status" className="text-muted">{t("No questions are ready for this yet.")}</p>
        : who === "student" ? <StudentPulse questions={questions} lectureId={lectureId} title={title} onQuestions={onQuestions} />
        : <TeacherPulse questions={questions} title={title} view={view} onSlide={openPage} />}
    </section>
  );
}
