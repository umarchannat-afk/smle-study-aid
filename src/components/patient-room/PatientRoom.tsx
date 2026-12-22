"use client";
/**
 * Arabic Patient Room: the patient answers in everyday Saudi Arabic, the student writes the case note in English,
 * and the review shows which facts were never asked and which were lost in translation. No AI, no account, no server.
 */
import { useMemo, useState } from "react";
import { ArrowRight, Check, CircleHelp, FileText, Languages, MessageCircle, RotateCcw, Siren, X } from "lucide-react";
import { QUESTION_LIMIT, ROOM_CASES, type Line, type RoomCase } from "@/lib/patient-room/cases";
import { review, type FactResult } from "@/lib/patient-room/check";
import { NarrationPlayer } from "@/components/speech/NarrationPlayer";
import { useLocale } from "@/components/i18n/LocaleProvider";

type Stage = "ask" | "write" | "review";

const RESULT: Record<FactResult, { en: string; ar: string; cls: string; icon: typeof Check }> = {
  noted: { en: "Reached the note", ar: "وصلت إلى الملاحظة", cls: "border-ok bg-teal-soft", icon: Check },
  wrong: { en: "Changed in translation", ar: "تغيّرت في الترجمة", cls: "border-bad bg-coral-soft", icon: X },
  lost: { en: "Lost in translation", ar: "ضاعت في الترجمة", cls: "border-saffron bg-saffron-soft", icon: Languages },
  "not-asked": { en: "Never asked", ar: "لم تُسأل", cls: "border-line bg-sunken", icon: CircleHelp },
};
const ORDER: FactResult[] = ["wrong", "lost", "not-asked", "noted"];

export function PatientRoom() {
  const { locale } = useLocale();
  const L = (l: Line) => (locale === "ar" ? l.ar : l.en);
  const [id, setId] = useState(ROOM_CASES[0].id);
  const [run, setRun] = useState(0);
  return (
    <section data-testid="patient-room">
      <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto" role="group" aria-label={L({ en: "Choose a patient", ar: "اختر مريضًا" })}>
        {ROOM_CASES.map((c) => (
          <button key={c.id} type="button" aria-pressed={c.id === id} className={`btn shrink-0 ${c.id === id ? "btn-primary" : "btn-ghost"}`} onClick={() => { setId(c.id); setRun((r) => r + 1); }}>
            {L(c.title)}
          </button>
        ))}
      </div>
      <Room key={`${id}-${run}`} c={ROOM_CASES.find((c) => c.id === id)!} L={L} restart={() => setRun((r) => r + 1)} />
    </section>
  );
}

function Room({ c, L, restart }: { c: RoomCase; L: (l: Line) => string; restart: () => void }) {
  const [stage, setStage] = useState<Stage>("ask");
  const [asked, setAsked] = useState<string[]>([]);
  const [meaning, setMeaning] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState<string[]>([]);
  const left = QUESTION_LIMIT - asked.length;
  const show = (k: string) => setMeaning((m) => (m.includes(k) ? m : [...m, k]));
  const last = c.facts.find((f) => f.id === asked[asked.length - 1]);
  const result = useMemo(() => review(c, asked, note, confirmed), [c, asked, note, confirmed]);

  const talk = (
    <div className="space-y-3">
      <Bubble k="opening" line={c.opening} open={meaning.includes("opening")} show={show} L={L} />
      {asked.map((k) => {
        const f = c.facts.find((x) => x.id === k)!;
        return (
          <div key={k} className="space-y-2" data-testid={`room-answer-${k}`}>
            <p dir="rtl" lang="ar" className="ms-auto w-fit max-w-[88%] rounded-2xl bg-sunken px-3 py-2 text-[15px] text-muted">{f.ask.ar}</p>
            <Bubble k={k} line={f.reply} open={meaning.includes(k)} show={show} L={L} />
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-4">
      <header className="card p-4 sm:p-5">
        <p className="card-tab">{L(stage === "ask" ? { en: "1 of 3 · Ask", ar: "1 من 3 · اسأل" } : stage === "write" ? { en: "2 of 3 · Write the note", ar: "2 من 3 · اكتب الملاحظة" } : { en: "3 of 3 · Review", ar: "3 من 3 · المراجعة" })}</p>
        <p className="mt-1 text-lg font-bold">{L(c.who)}</p>
        <p className="mt-1 text-[15px] text-muted">
          {L(stage === "ask" ? { en: `The patient answers in Arabic. You have time for ${QUESTION_LIMIT} questions, so choose the ones that change what you do next.`, ar: `يجيب المريض بالعربية. لديك وقت لـ ${QUESTION_LIMIT} أسئلة، فاختر ما يغيّر خطوتك التالية.` }
            : stage === "write" ? { en: "Write the case note in English, as you would for your consultant. Short phrases are fine.", ar: "اكتب ملاحظة الحالة بالإنجليزية كما تكتبها للاستشاري. العبارات القصيرة كافية." }
            : { en: "What the patient said, and what reached the English note.", ar: "ما قاله المريض، وما وصل منه إلى الملاحظة الإنجليزية." })}
        </p>
      </header>

      {stage === "ask" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card hidden p-4 sm:p-5 lg:block">{talk}</div>
          {/* phones: only the newest answer, so the questions stay within reach; all answers return beside the note */}
          <div className="sticky top-16 z-10 rounded-2xl bg-paper pb-2 lg:hidden" aria-live="polite">{last
            ? <Bubble k={last.id} line={last.reply} open={meaning.includes(last.id)} show={show} L={L} />
            : <Bubble k="opening" line={c.opening} open={meaning.includes("opening")} show={show} L={L} />}</div>
          <div className="card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold">{L({ en: "Your questions", ar: "أسئلتك" })}</h3>
              <span className="chip" data-testid="room-left">{L({ en: `${left} left`, ar: `بقي ${left}` })}</span>
            </div>
            <div className="mt-3 grid gap-2">
              {c.facts.map((f) => (
                <button key={f.id} type="button" disabled={asked.includes(f.id) || left === 0} onClick={() => setAsked((a) => [...a, f.id])} data-testid={`room-ask-${f.id}`}
                  className="flex min-h-[48px] items-center gap-2 rounded-lg border border-line px-3 py-2 text-start text-[15px] hover:bg-sunken disabled:opacity-45">
                  {asked.includes(f.id) ? <Check size={16} className="shrink-0 text-ok" /> : <MessageCircle size={16} className="shrink-0 text-teal" />}{L(f.ask)}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-primary mt-4 w-full" disabled={!asked.length} onClick={() => setStage("write")} data-testid="room-write">
              <FileText size={16} />{L({ en: "Write the note", ar: "اكتب الملاحظة" })}<ArrowRight size={16} className="rtl:rotate-180" />
            </button>
          </div>
        </div>
      )}

      {stage === "write" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card p-4 sm:p-5">{talk}</div>
          <div className="card h-fit p-4 sm:p-5">
            <label htmlFor="room-note" className="font-bold">{L({ en: "English case note", ar: "ملاحظة الحالة بالإنجليزية" })}</label>
            <textarea id="room-note" dir="ltr" lang="en" rows={10} maxLength={3000} className="input mt-2 w-full text-[16px] leading-relaxed" value={note} onChange={(e) => setNote(e.target.value)} placeholder={"PC: …\nHPC: …\nPMH / drugs / allergies: …\nPatient's concern: …"} data-testid="room-note" />
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" disabled={!note.trim()} onClick={() => setStage("review")} data-testid="room-check">{L({ en: "Check my note", ar: "راجع ملاحظتي" })}<ArrowRight size={16} className="rtl:rotate-180" /></button>
              {left > 0 && <button type="button" className="btn btn-ghost" onClick={() => setStage("ask")}>{L({ en: "Ask another question", ar: "اسأل سؤالًا آخر" })}</button>}
            </div>
          </div>
        </div>
      )}

      {stage === "review" && (
        <div className="space-y-4" data-testid="room-review">
          <div className={`flex items-center gap-3 rounded-2xl p-4 ${result.redNoted === result.redTotal ? "bg-teal-soft" : "bg-coral-soft"}`}>
            <Siren size={24} className="shrink-0" />
            <p className="text-lg font-extrabold" data-testid="room-score">{L({ en: `${result.redNoted} of ${result.redTotal} red flags reached the note`, ar: `وصلت ${result.redNoted} من ${result.redTotal} علامات خطر إلى الملاحظة` })}</p>
          </div>
          {ORDER.map((k) => {
            const rows = result.rows.filter((r) => r.result === k);
            if (!rows.length) return null;
            const R = RESULT[k];
            return (
              <div key={k} data-testid={`room-${k}`}>
                <h3 className="mb-2 flex items-center gap-2 font-bold"><R.icon size={18} />{L(R)} <span className="chip">{rows.length}</span></h3>
                <ul className="grid gap-2 lg:grid-cols-2">
                  {rows.map(({ fact: f, why }) => (
                    <li key={f.id} className={`rounded-xl border p-3 ${R.cls}`}>
                      {f.red && <p className="mb-1 flex items-center gap-1 text-sm font-bold text-bad"><Siren size={14} />{L({ en: "Red flag", ar: "علامة خطر" })}</p>}
                      <p dir="rtl" lang="ar" className="text-[17px] font-semibold">{k === "not-asked" ? f.ask.ar : f.reply.ar}</p>
                      <p dir="ltr" className="mt-1 text-[15px]">{k === "not-asked" ? <>{f.ask.en} <span className="text-muted">Answer: {f.reply.en}</span></> : f.reply.en}</p>
                      {k !== "noted" && <p dir="ltr" className="mt-1 text-[15px]"><b>Should read:</b> {f.note}</p>}
                      {why && <p dir="ltr" className="mt-1 text-[15px] font-semibold">{why}</p>}
                      {k !== "noted" && f.red && <p dir="ltr" className="mt-1 text-[15px]">{f.red}</p>}
                      {(k === "lost" || k === "wrong") && <button type="button" className="mt-2 min-h-[40px] text-sm font-semibold underline" onClick={() => setConfirmed((x) => [...x, f.id])}>{L({ en: "I did write this correctly", ar: "كتبتها بشكل صحيح" })}</button>}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          <div className="card p-4 sm:p-5" dir="ltr">
            <p className="text-[16px]"><b>Most likely:</b> {c.likely}</p>
            <p className="mt-1 text-[16px]"><b>First step:</b> {c.first}</p>
          </div>
          <p className="text-sm text-muted">{L({ en: "The check looks for words, not meaning, so it can be wrong: correct it with the button. Invented patients for practice only. The Arabic is an AI draft and needs a native clinician’s check.", ar: "تبحث المراجعة عن الكلمات لا المعنى، وقد تخطئ: صحّحها بالزر. المرضى غير حقيقيين وللتدريب فقط. النص العربي مسودة بالذكاء الاصطناعي ويحتاج إلى مراجعة طبيب متحدث بالعربية." })}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={() => setStage("write")}>{L({ en: "Fix my note", ar: "أصلح ملاحظتي" })}</button>
            <button type="button" className="btn btn-ghost" onClick={restart}><RotateCcw size={16} />{L({ en: "Start this patient again", ar: "ابدأ مع هذا المريض من جديد" })}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Bubble({ k, line, open, show, L }: { k: string; line: Line; open: boolean; show: (k: string) => void; L: (l: Line) => string }) {
  const texts = useMemo(() => [line.ar], [line.ar]);
  return (
    <div className="w-fit max-w-[92%] rounded-2xl border border-teal/40 bg-teal-soft/50 px-4 py-3">
      <p dir="rtl" lang="ar" className="text-xl font-semibold leading-relaxed">{line.ar}</p>
      {open && <p dir="ltr" className="mt-1 text-[15px] text-muted">{line.en}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <NarrationPlayer compact texts={texts} lang="ar" label="Listen" />
        {!open && <button type="button" className="btn btn-ghost btn-sm" onClick={() => show(k)}><Languages size={14} />{L({ en: "Show meaning", ar: "أظهر المعنى" })}</button>}
      </div>
    </div>
  );
}
