"use client";
/** Class Pulse screens: the student's code, the teacher's view, and a made-up class of 40 for a demo. See src/lib/class-pulse.ts. */
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Check, ClipboardPaste, Copy, GraduationCap, Lock, MessageCircle, Send, ShieldCheck, Users } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useProgress } from "@/lib/progress/client";
import { classPulse, giveOrTake, guideTag, latestAnswers, MIN_ANSWERS, MIN_CLASS, pulseCode, readPulse, type Pulse, type PulseAnswer, type PulseQuestion, type PulseRow, type Sure } from "@/lib/class-pulse";
import { DEMO_QUESTIONS, DEMO_TRAPS, demoSlide, demoText, madeUpClass } from "./demo";

type View = (q: PulseQuestion) => PulseQuestion;
const same: View = (q) => q;

function useL() {
  const ar = useLocale().locale === "ar";
  return { ar, L: (en: string, arabic: string) => (ar ? arabic : en) };
}

/** Kept on this device only. It decides which answers in the code are replaced at random. */
let spare = "";
function deviceSecret() {
  try {
    const saved = localStorage.getItem("mn_pulse_me") || crypto.randomUUID();
    localStorage.setItem("mn_pulse_me", saved);
    return saved;
  } catch {
    return (spare ||= String(Math.random()));
  }
}

function CopyButton({ text, label, primary, testid }: { text: string; label: string; primary?: boolean; testid?: string }) {
  const { L } = useL();
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); } catch {
      const box = document.createElement("textarea");
      box.value = text;
      document.body.append(box);
      box.select();
      document.execCommand("copy");
      box.remove();
    }
    setDone(true);
    setTimeout(() => setDone(false), 1800);
  };
  return <button type="button" className={`btn ${primary ? "btn-primary" : "btn-ghost"}`} onClick={() => void copy()} data-testid={testid}>{done ? <Check size={16} /> : <Copy size={16} />} {done ? L("Copied", "تم النسخ") : label}</button>;
}

export function StudentPulse({ questions, lectureId, title, onQuestions }: { questions: PulseQuestion[]; lectureId: string; title: string; onQuestions?: () => void }) {
  const { L } = useL();
  const mcq = useProgress((p) => p.mcq);
  const [secret, setSecret] = useState("");
  const [canShare, setCanShare] = useState(false);
  useEffect(() => { setSecret(deviceSecret()); setCanShare(typeof navigator.share === "function"); }, []);
  const answers = useMemo(() => latestAnswers(questions, lectureId, mcq), [questions, lectureId, mcq]);
  const said = Object.values(answers);
  const code = said.length >= MIN_ANSWERS && secret ? pulseCode(questions, answers, secret) : null;
  const message = `${L("My Class Pulse for", "نبضي في محاضرة")} "${title}":\n${code}`;
  return (
    <div className="cp-card" data-testid="pulse-student">
      <h3>{L("Your pulse", "نبضك")}</h3>
      <p className="text-muted">{L(`${said.length} of ${questions.length} quick questions answered, ${said.filter((a) => a.sure).length} of them with how sure you were.`, `أجبت عن ${said.length} من ${questions.length} سؤالًا سريعًا، وذكرت مدى تأكدك في ${said.filter((a) => a.sure).length} منها.`)}</p>
      {code ? (
        <>
          <p className="cp-code" dir="ltr" data-testid="pulse-code">{code}</p>
          <div className="flex flex-wrap gap-2">
            <CopyButton primary text={message} label={L("Copy my pulse", "انسخ نبضي")} testid="pulse-copy" />
            {canShare && <button type="button" className="btn btn-ghost" onClick={() => void navigator.share({ text: message }).catch(() => undefined)}><Send size={16} /> {L("Send it", "أرسله")}</button>}
          </div>
        </>
      ) : (
        <>
          <p>{L(`Answer at least ${MIN_ANSWERS} quick questions first. Before each answer, tap how sure you are.`, `أجب أولًا عن ${MIN_ANSWERS} أسئلة سريعة على الأقل، واختر قبل كل إجابة مدى تأكدك.`)}</p>
          {onQuestions && <button type="button" className="btn btn-primary" onClick={onQuestions} data-testid="pulse-questions">{L("Go to the questions", "إلى الأسئلة")} <ArrowRight size={16} className="rtl:rotate-180" /></button>}
        </>
      )}
      <p className="cp-safe"><ShieldCheck size={18} aria-hidden /><span>{L("Your name is not in the code. One answer in five is replaced at random, so nobody can prove any single answer. In a group chat people still see who sent a message, so send it straight to your teacher if you prefer.", "اسمك ليس في الرمز. تُستبدل إجابة واحدة من كل خمس عشوائيًا، فلا يستطيع أحد إثبات أي إجابة بعينها. لكن في المجموعة يرى الجميع من أرسل الرسالة، فأرسل الرمز إلى أستاذك مباشرة إن أردت.")}</span></p>
    </div>
  );
}

export function TeacherPulse({ questions, title, view = same, onSlide }: { questions: PulseQuestion[]; title: string; view?: View; onSlide?: (n: number) => void }) {
  const { L } = useL();
  const [chat, setChat] = useState("");
  const [canPaste, setCanPaste] = useState(false);
  useEffect(() => setCanPaste(typeof navigator.clipboard?.readText === "function"), []);
  const read = useMemo(() => readPulse(chat, questions), [chat, questions]);
  const ask = L(
    `Before the next class: open "${title}" in Med Nexus and answer the quick questions. Tap how sure you are before each answer. Then open Class Pulse and send me your code. There is no name in it.`,
    `قبل المحاضرة القادمة: افتحوا "${title}" في Med Nexus وأجيبوا عن الأسئلة السريعة، واختاروا قبل كل إجابة مدى تأكدكم. ثم افتحوا «نبض الصف» وأرسلوا لي الرمز. لا يوجد فيه اسم.`,
  );
  return (
    <div className="space-y-5" data-testid="pulse-teacher">
      <div className="cp-card">
        <h3>{L("Paste the whole chat", "الصق المحادثة كاملة")}</h3>
        <p className="text-muted">{L("Ask the class for their codes. Then copy the messages from the group and paste them here, all together. Names and other messages are ignored, and nothing leaves this device.", "اطلب من الطلاب رموزهم، ثم انسخ رسائل المجموعة والصقها هنا دفعة واحدة. تُتجاهل الأسماء والرسائل الأخرى، ولا يغادر أي شيء هذا الجهاز.")}</p>
        <textarea className="input cp-paste" value={chat} onChange={(e) => setChat(e.target.value)} dir="auto" rows={4} spellCheck={false} aria-label={L("The chat with the codes", "المحادثة التي فيها الرموز")} placeholder="MNP1-…" data-testid="pulse-paste" />
        <div className="flex flex-wrap items-center gap-2">
          {canPaste && <button type="button" className="btn btn-primary" onClick={() => void navigator.clipboard.readText().then((x) => setChat((c) => (c ? `${c}\n${x}` : x)), () => undefined)}><ClipboardPaste size={16} /> {L("Paste", "لصق")}</button>}
          <CopyButton text={ask} label={L("Copy a message for the class", "انسخ رسالة للصف")} />
          {chat && <span role="status" className="text-sm font-semibold" data-testid="pulse-found">{found(read, L)}</span>}
        </div>
      </div>
      {chat && (read.codes.length < MIN_CLASS
        ? <p className="cp-lock" data-testid="pulse-locked"><Lock size={20} aria-hidden /> {L(`The result opens when ${MIN_CLASS} students have sent a code, so nobody stands out. Now: ${read.codes.length}.`, `تُفتح النتيجة عندما يرسل ${MIN_CLASS} طلاب رموزهم، حتى لا يظهر أحد وحده. الآن: ${read.codes.length}.`)}</p>
        : <PulseBoard questions={questions} codes={read.codes} title={title} view={view} onSlide={onSlide} />)}
    </div>
  );
}

function found(r: ReturnType<typeof readPulse>, L: (en: string, ar: string) => string) {
  return [
    L(`${r.codes.length} students found`, `عدد الطلاب: ${r.codes.length}`),
    r.other > 0 && L(`${r.other} codes belong to another lecture or another copy of the guide`, `${r.other} رموز لمحاضرة أو نسخة أخرى`),
    r.broken > 0 && L(`${r.broken} codes were cut off: copy them again`, `${r.broken} رموز ناقصة: انسخها من جديد`),
  ].filter(Boolean).join(" · ");
}

type Kept = { at: number; students: number; rows: Record<string, [sureWrong: number, n: number]> };
const pct = (x: number) => Math.round(x * 100);

export function PulseBoard({ questions, codes, title, view = same, onSlide, demo }: { questions: PulseQuestion[]; codes: string[]; title: string; view?: View; onSlide?: (n: number) => void; demo?: boolean }) {
  const { L, ar } = useL();
  const pulse = useMemo(() => classPulse(questions, codes), [questions, codes]);
  const key = `mn_pulse_last:${guideTag(questions)}`;
  const [before, setBefore] = useState<Kept | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { try { setBefore(demo ? null : (JSON.parse(localStorage.getItem(key) ?? "null") as Kept | null)); } catch { /* nothing kept */ } }, [key, demo]);
  useEffect(() => setSaved(false), [codes]);
  const keep = () => {
    const now: Kept = { at: Date.now(), students: pulse.students, rows: Object.fromEntries(pulse.rows.filter((r) => r.n).map((r) => [r.q.id, [Math.round(r.sureWrong), r.n]])) };
    try { localStorage.setItem(key, JSON.stringify(now)); setSaved(true); } catch { /* storage is full or blocked */ }
  };
  const top = pulse.first[0];
  const sure = !!top && Math.round(top.sureWrong) >= 2;
  const again = L(
    `Please answer again in Med Nexus, "${title}": question ${pulse.first.map((r) => questions.indexOf(r.q) + 1).join(", ")}. Then send a new pulse.`,
    `أجيبوا مرة أخرى في Med Nexus، "${title}": السؤال ${pulse.first.map((r) => questions.indexOf(r.q) + 1).join("، ")}. ثم أرسلوا نبضًا جديدًا.`,
  );
  return (
    <div className="space-y-4" data-testid="pulse-board">
      <div className="cp-hero">
        {top ? (
          <>
            <p className="cp-kick">{L("Before you say anything new tomorrow", "غدًا، قبل أن تبدأ بشيء جديد")}</p>
            <h3 data-testid="pulse-headline">{L("Start with slide", "ابدأ بالشريحة")} <span dir="ltr">{top.q.pages[0]}</span></h3>
            <p className="cp-big">{sure
              ? <>{L("About", "نحو")} <b dir="ltr">{Math.round(top.sureWrong)}</b> {L(`of ${top.n} students were certain, and wrong.`, `من ${top.n} طالبًا كانوا متأكدين، وكانت إجابتهم خاطئة.`)}</>
              : <>{L("About", "نحو")} <b dir="ltr">{Math.round(top.wrong)}</b> {L(`of ${top.n} students got this wrong.`, `من ${top.n} طالبًا أخطؤوا هنا.`)}</>}</p>
          </>
        ) : <><p className="cp-kick">{L("Nothing to repeat", "لا شيء يحتاج إلى إعادة")}</p><h3 data-testid="pulse-headline">{L("The class is ready to go on", "الصف جاهز للمتابعة")}</h3></>}
      </div>

      {before && !demo && <Since before={before} pulse={pulse} />}
      {pulse.first.length > 0 && (
        <ol className="cp-first" aria-label={L("The first five minutes", "أول خمس دقائق")}>
          {pulse.first.map((r, i) => <Redo key={r.q.id} r={r} q={view(r.q)} i={i} minutes={[2, 2, 1][i]} onSlide={onSlide} />)}
        </ol>
      )}

      <div className="cp-card">
        <h3>{L("Slide by slide", "شريحة بشريحة")}</h3>
        <Strip pulse={pulse} onSlide={onSlide} />
        <ul className="cp-key">
          <li><i className="s" /> {L("certain, but wrong", "متأكد لكنه مخطئ")} <b dir="ltr">{pct(pulse.sureWrong)}%</b></li>
          <li><i className="w" /> {L("wrong, and not certain", "مخطئ وغير متأكد")} <b dir="ltr">{pct(pulse.wrong - pulse.sureWrong)}%</b></li>
          <li><i className="r" /> {L("right", "صحيح")} <b dir="ltr">{100 - pct(pulse.wrong)}%</b></li>
        </ul>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <CopyButton primary text={note(pulse, title, view, ar)} label={L("Copy the teaching note", "انسخ ملاحظة التدريس")} testid="pulse-note" />
        {!demo && pulse.first.length > 0 && <CopyButton text={again} label={L("Ask the class again", "اسأل الصف مرة أخرى")} />}
        {!demo && <button type="button" className="btn btn-ghost" onClick={keep} disabled={saved} data-testid="pulse-keep">{saved ? <Check size={16} /> : <BookOpen size={16} />} {saved ? L("Kept on this device", "حُفظت على هذا الجهاز") : L("Keep, to compare after teaching", "احفظ للمقارنة بعد الشرح")}</button>}
      </div>
      <p className="text-[14px] leading-relaxed text-muted">{L(
        `${pulse.students} students. The counts are estimates${top ? `, right to about ${giveOrTake(top)} students,` : ""} because one answer in five is replaced at random to protect everyone.`,
        `عدد الطلاب ${pulse.students}. الأرقام تقديرية${top ? `، بفارق نحو ${giveOrTake(top)} طلاب،` : ""} لأن إجابة واحدة من كل خمس تُستبدل عشوائيًا لحماية الجميع.`,
      )}</p>
    </div>
  );
}

/** Did the five minutes of teaching work? The worst questions of the kept result, then and now. */
function Since({ before, pulse }: { before: Kept; pulse: Pulse }) {
  const { L, ar } = useL();
  const old = pulse.rows.filter((r) => r.n > 0 && (before.rows[r.q.id]?.[0] ?? 0) >= 2).sort((a, b) => before.rows[b.q.id][0] - before.rows[a.q.id][0]).slice(0, 3);
  if (!old.length) return null;
  const date = new Date(before.at).toLocaleDateString(ar ? "ar-u-nu-latn-ca-gregory" : "en-GB");
  return (
    <div className="cp-card" data-testid="pulse-since">
      <h3>{L(`Certain but wrong: ${date} and now`, `متأكد لكنه مخطئ: ${date} والآن`)}</h3>
      <ul className="grid gap-2">{old.map((r) => {
        const was = before.rows[r.q.id][0], now = Math.round(r.sureWrong);
        return <li key={r.q.id} className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className={`chip ${now < was ? "chip-teal" : "chip-coral"}`} dir="ltr">{was} → {now}</span><b>{L("Slide", "الشريحة")} {r.q.pages[0]}</b><span className="min-w-0 flex-1 basis-56 text-muted" dir="auto">{r.q.stem}</span></li>;
      })}</ul>
    </div>
  );
}

function Redo({ r, q, i, minutes, onSlide }: { r: PulseRow; q: PulseQuestion; i: number; minutes: number; onSlide?: (n: number) => void }) {
  const { L } = useL();
  return (
    <li className="cp-redo" data-testid={`pulse-redo-${i + 1}`}>
      <div className="cp-redo-top"><b className="cp-n" dir="ltr">{i + 1}</b><span className="chip">{minutes} {L(minutes === 1 ? "minute" : "minutes", "دقيقة")}</span></div>
      <p className="cp-q" dir="auto">{q.stem}</p>
      {r.top && <p className="cp-no"><span>{L("Many chose", "اختار كثيرون")} (<span dir="ltr">≈{Math.round(r.top.n)}</span>)</span> <s dir="auto">{q.options[r.top.choice]}</s></p>}
      <p className="cp-yes"><span>{L("Right answer", "الإجابة الصحيحة")}</span> <b dir="auto">{q.options[q.answer]}</b></p>
      {r.top && q.whyWrong?.[r.top.choice] && <p className="text-[15px] leading-relaxed" dir="auto">{q.whyWrong[r.top.choice]}</p>}
      {(q.explanation || q.takeaway) && <p className="text-[15px] leading-relaxed" dir="auto">{q.takeaway || q.explanation}</p>}
      {onSlide && <div className="flex flex-wrap gap-2">{q.pages.slice(0, 3).map((n) => <button key={n} type="button" className="btn btn-ghost btn-sm" onClick={() => onSlide(n)} data-testid="pulse-slide"><BookOpen size={14} /> {L("Slide", "الشريحة")} {n}</button>)}</div>}
    </li>
  );
}

function Strip({ pulse, onSlide }: { pulse: Pulse; onSlide?: (n: number) => void }) {
  const { L } = useL();
  return (
    <ol className="cp-strip" dir="ltr">
      {pulse.slides.map((s) => {
        const text = L(`Slide ${s.page}: ${pct(s.sureWrong)}% certain but wrong, ${pct(s.wrong - s.sureWrong)}% wrong and not certain`, `الشريحة ${s.page}: ${pct(s.sureWrong)}% متأكد لكنه مخطئ، ${pct(s.wrong - s.sureWrong)}% مخطئ وغير متأكد`);
        return (
          <li key={s.page}>
            <button type="button" onClick={() => onSlide?.(s.page)} title={text} aria-label={text} disabled={!onSlide}>
              <span className="cp-bar"><i className="w" style={{ height: `${pct(s.wrong)}%` }} /><i className="s" style={{ height: `${pct(s.sureWrong)}%` }} /></span>
              <span>{s.page}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** Plain text for the lesson plan or the improvement part of a course report. */
function note(p: Pulse, title: string, view: View, ar: boolean) {
  const L = (en: string, arabic: string) => (ar ? arabic : en);
  return [
    `${L("Class Pulse", "نبض الصف")}: ${title}`,
    L(`${p.students} students, no names. Right ${100 - pct(p.wrong)}%, wrong ${pct(p.wrong)}%, certain but wrong ${pct(p.sureWrong)}%.`, `${p.students} طالبًا دون أسماء. صحيح ${100 - pct(p.wrong)}%، خطأ ${pct(p.wrong)}%، متأكد لكنه مخطئ ${pct(p.sureWrong)}%.`),
    ...p.first.map((r, i) => {
      const q = view(r.q);
      return `${i + 1}. ${L("Slide", "الشريحة")} ${q.pages.join(", ")}: ${q.stem}\n   ${L(`About ${Math.round(r.sureWrong)} of ${r.n} were certain and wrong.`, `نحو ${Math.round(r.sureWrong)} من ${r.n} كانوا متأكدين ومخطئين.`)}${r.top ? ` ${L("Most chosen wrong answer", "أكثر إجابة خاطئة")}: ${q.options[r.top.choice]}.` : ""} ${L("Right answer", "الإجابة الصحيحة")}: ${q.options[q.answer]}.`;
    }),
    L("Estimates: one answer in five is replaced at random to protect students.", "الأرقام تقديرية: تُستبدل إجابة واحدة من كل خمس عشوائيًا لحماية الطلاب."),
  ].join("\n");
}

/* ------------------------------- the made-up class ------------------------------- */
const CLASS = 40;
const ASKED = 1; // the question the visitor answers

export function PulseDemo() {
  const { L, ar } = useL();
  const friends = useMemo(() => madeUpClass(DEMO_QUESTIONS, CLASS - 1, DEMO_TRAPS).map((x) => x.code), []);
  const [sure, setSure] = useState<Sure>(0);
  const [mine, setMine] = useState<PulseAnswer | null>(null);
  const [teacher, setTeacher] = useState(false);
  const [slide, setSlide] = useState<number | null>(null);
  const end = useRef<HTMLLIElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const asked = demoText(DEMO_QUESTIONS[ASKED], ar);
  const code = useMemo(() => (mine ? pulseCode(DEMO_QUESTIONS, { [DEMO_QUESTIONS[ASKED].id]: mine }, "visitor") : null), [mine]);
  const text = [...friends, ...(code ? [code] : [])].join("\n");
  const codes = useMemo(() => readPulse(text, DEMO_QUESTIONS).codes, [text]);
  const title = L("Jaundice in adults", "اليرقان لدى البالغين");
  useEffect(() => { end.current?.parentElement?.scrollTo({ top: 1e6 }); }, [code]);
  const go = (on: boolean) => { setTeacher(on); setSlide(null); requestAnimationFrame(() => top.current?.scrollIntoView({ block: "nearest" })); };
  const shown = slide ? demoSlide(slide, ar) : null;

  return (
    <div ref={top} className="space-y-4" data-testid="pulse-demo">
      <p className="chip chip-plum">{L("Made-up class. Nobody here is real.", "صف خيالي، لا أحد هنا حقيقي.")}</p>
      {!teacher ? (
        <div className="cp-two">
          <div className="cp-card">
            <p className="card-tab"><GraduationCap size={15} aria-hidden /> {L(`You are student ${CLASS} of ${CLASS}`, `أنت الطالب ${CLASS} من ${CLASS}`)}</p>
            <h3 dir="auto">{asked.stem}</h3>
            <div role="group" aria-label={L("How sure are you?", "ما مدى تأكدك؟")} className="cp-sure">
              {([[1, L("Guessing", "أخمّن")], [2, L("Fairly sure", "شبه متأكد")], [3, L("Certain", "متأكد")]] as const).map(([v, name]) => <button key={v} type="button" aria-pressed={(mine?.sure ?? sure) === v} disabled={!!mine} onClick={() => setSure(v)} data-testid={`pulse-sure-${v}`}>{name}</button>)}
            </div>
            <div className="bt-opts">{asked.options.map((o, i) => <button key={o} type="button" disabled={!!mine} data-picked={mine?.choice === i || undefined} onClick={() => setMine({ choice: i, sure })} data-testid={`pulse-opt-${i}`}>{o}</button>)}</div>
            {code
              ? <><p className="text-muted">{L("You do not see the answer yet. Your code is in the class group:", "لن ترى الإجابة الآن. رمزك أصبح في مجموعة الصف:")}</p><p className="cp-code" dir="ltr" data-testid="pulse-code">{code}</p></>
              : <p className="text-muted">{L("Tap how sure you are, then tap an answer.", "اختر مدى تأكدك، ثم اختر الإجابة.")}</p>}
          </div>
          <div className="cp-chat">
            <p><MessageCircle size={17} aria-hidden /> {L("Class group", "مجموعة الصف")} <span dir="ltr">{friends.length + (code ? 1 : 0)}</span></p>
            <ul tabIndex={0} aria-label={L("Messages in the class group", "رسائل مجموعة الصف")}>
              {friends.map((c, i) => <li key={c}><small>{L("Student", "طالب")} {i + 1}</small><span dir="ltr">{c}</span></li>)}
              {code && <li key="me" ref={end} data-me><small>{L("You", "أنت")}</small><span dir="ltr">{code}</span></li>}
            </ul>
            <button type="button" className="btn btn-primary" onClick={() => go(true)} data-testid="pulse-be-teacher"><Users size={16} /> {L("Now be the teacher: paste the chat", "كن الأستاذ الآن: الصق المحادثة")}</button>
          </div>
        </div>
      ) : (
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(false)}><ArrowLeft size={14} className="rtl:rotate-180" /> {L("Back to the student", "عودة إلى الطالب")}</button>
          <PulseBoard questions={DEMO_QUESTIONS} codes={codes} title={title} view={(q) => demoText(q, ar)} onSlide={setSlide} demo />
          {shown && <div className="cp-card" role="status" data-testid="pulse-demo-slide"><p className="card-tab">{L("Slide", "الشريحة")} {slide}</p><h3>{shown[0]}</h3><p className="leading-relaxed">{shown[1]}</p></div>}
        </>
      )}
    </div>
  );
}
