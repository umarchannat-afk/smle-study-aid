"use client";
/** A guest's own AI-generated study guide, shown with the app's full lecture view while sections keep generating. */
import { Component, useCallback, useEffect, useMemo, useState, type ErrorInfo, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2, CheckCircle2, Circle, XCircle, Sparkles, Trash2, UserPlus, Clock } from "lucide-react";
import { LectureView } from "@/components/lecture/LectureView";
import { Anatomy3DLauncher } from "@/components/anatomy3d/Anatomy3DLauncher";
import { PublicHeader } from "@/components/public/PublicHeader";
import { useLocale } from "@/components/i18n/LocaleProvider";
import type { LectureMeta, StudyContent } from "@/lib/schema/lecture";

type G = { id: string; title: string; pageCount: number; expires: number; model: string; complete: boolean; pageText: { n: number; text: string; needsReview: boolean }[]; sections: Record<string, string>; failures: string[]; study: StudyContent; activities: import("@/lib/schema/lecture").Activity[]; flashcards: import("@/lib/schema/lecture").Flashcard[]; mcqs: import("@/lib/schema/lecture").MCQ[]; clinical: import("@/lib/schema/lecture").ClinicalMCQ[] };
const NAMES: Record<string, [string, string]> = { overview: ["Overview", "النظرة العامة"], keywords: ["High-yield keywords", "الكلمات عالية المردود"], quick: ["Revision formats", "صيغ المراجعة"], concepts: ["Concepts & interlinks", "المفاهيم والروابط"], clinical: ["Clinical scenarios", "الحالات السريرية"], mcqs: ["MCQs", "أسئلة الاختيار"], flashcards: ["Flashcards", "البطاقات"], visuals: ["Diagrams & animations", "المخططات والرسوم"], final: ["Final revision", "المراجعة النهائية"] };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const LOAD_TIMEOUT_MS = 30_000;
const STEP_TIMEOUT_MS = 150_000; // one AI section; the server gives up on the provider well before this
const WORKERS = 3; // sections generated at the same time (kept low for the free AI tier's per-minute limit)
/** fetch + JSON with a hard timeout, so a stalled connection can never leave the page spinning forever */
async function getJson(url: string, init: RequestInit, ms: number) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(ms) });
  const j = await r.json().catch(() => ({}));
  return { r, j };
}
const whenVisible = () => typeof document === "undefined" || !document.hidden ? Promise.resolve() : new Promise<void>((res) => {
  const on = () => { if (!document.hidden) { document.removeEventListener("visibilitychange", on); res(); } };
  document.addEventListener("visibilitychange", on);
});

class StudyErrorBoundary extends Component<{ children: ReactNode; retryLabel: string; title: string; body: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(_error: Error, _info: ErrorInfo) { /* stack traces stay in browser diagnostics; learner data is preserved server-side */ }
  render() {
    if (this.state.failed) return <section role="alert" className="card mx-auto my-6 max-w-xl space-y-3 p-5"><h2 className="text-xl font-bold">{this.props.title}</h2><p className="text-muted">{this.props.body}</p><button className="btn btn-primary" onClick={() => location.reload()}>{this.props.retryLabel}</button></section>;
    return this.props.children;
  }
}

export function GuestStudy() {
  const id = useSearchParams().get("id") ?? "";
  const ar = useLocale().locale === "ar";
  const L = (en: string, a: string) => (ar ? a : en);
  const [g, setG] = useState<G | null>(null);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [offline, setOffline] = useState(false);
  const [retryCycle, setRetryCycle] = useState(0);

  // Returns the lecture, null when it no longer exists (shows "not found"), or throws on network/server trouble (retried).
  // lite=1 skips the extracted page text after the first load: it never changes, and it can be over a megabyte.
  const load = useCallback(async (lite: boolean) => {
    const { r, j } = await getJson(`/api/guest/lecture?id=${encodeURIComponent(id)}${lite ? "&lite=1" : ""}`, { cache: "no-store" }, LOAD_TIMEOUT_MS);
    if (r.status === 404 || r.status === 403 || r.status === 400) { setErr(j.error ?? "Not found"); return null; }
    if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
    const next = j as G;
    setG((prev) => ({ ...next, pageText: next.pageText ?? prev?.pageText ?? [] }));
    return next;
  }, [id]);

  // the server's background generator works without this page; while it is open, the page also claims
// sections (the server caps AI calls site-wide) and refreshes as each section is saved
  useEffect(() => {
    let alive = true; // per run, so a retry never leaves two loops driving the same lecture
    setOffline(false); setErr(""); // a new id (or a retry) starts clean
    (async () => {
      let cur: G | null = null;
      for (let attempt = 1; alive && !cur; attempt++) {
        try { cur = await load(false); if (!cur) return; }
        catch { if (attempt >= 3) { if (alive) setOffline(true); return; } await sleep(1500 * attempt); }
      }
      // Several workers, each generating one section at a time (the server hands each a different
      // section), so a lecture finishes in a fraction of the time of the old one-by-one loop.
      if (!cur || !alive) return;
      let latest: G = cur;
      let inFlight = 0;
      const pendingLeft = () => Object.values(latest.sections).some((s) => s === "pending" || s === "running");
      const worker = async (n: number) => {
        await sleep(n * 700); // stagger the start
        let failures = 0;
        while (alive && pendingLeft()) {
          await whenVisible(); // iOS suspends background tabs and kills their requests: wait instead of failing
          if (!alive) break;
          inFlight++;
          try {
            const { r, j } = await getJson("/api/guest/step", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) }, STEP_TIMEOUT_MS);
            if (j.quota || j.paused) { setNote(j.message); alive = false; break; }
            if (j.busy || (j.idle && (j.running > 0 || inFlight > 1))) {
              // the AI slots are in use (this page, another tab or the server's background generator):
              // nothing to do here but show sections as they finish
              await sleep(j.busy ? 4000 : 5000);
              const fresh = await load(true); if (!fresh) { alive = false; return; } latest = fresh;
              continue;
            }
            if (j.idle) {
              const wait = j.retryAt ? Math.max(3000, j.retryAt - Date.now()) : 5000;
              setNote(L("The free AI provider is busy. Retrying shortly…", "مزوّد الذكاء الاصطناعي المجاني مشغول. ستُعاد المحاولة قريبًا…"));
              await sleep(Math.min(wait, 20000));
              const fresh = await load(true); if (!fresh) { alive = false; return; } latest = fresh;
              continue;
            }
            if (j.error && !j.done) setNote(j.error); else setNote("");
            const fresh = await load(true);
            if (!fresh) { alive = false; return; }
            latest = fresh;
            failures = 0;
            if (!r.ok) await sleep(5000);
          } catch {
            failures++;
            if (!alive) break;
            setNote(L("Connection interrupted. Retrying automatically…", "انقطع الاتصال. ستُعاد المحاولة تلقائيًا…"));
            await sleep(Math.min(30000, 2000 * 2 ** Math.min(failures, 4)));
          } finally { inFlight--; }
        }
      };
      await Promise.all(Array.from({ length: WORKERS }, (_, n) => worker(n)));
    })();
    return () => { alive = false; };
  }, [id, load, retryCycle]); // eslint-disable-line react-hooks/exhaustive-deps

  const anatomyKeywords = useMemo(() => (g?.study?.keywords ?? []).map((k) => k.term), [g?.study?.keywords]);
  const anatomyPages = useMemo(() => (g?.pageText ?? []).map((p) => p.text), [g?.pageText]);
  // stable props for LectureView: rebuilding these every render re-rendered every tab after each poll
  const meta = useMemo<LectureMeta | null>(() => g && ({ id: g.id, title: g.title, subject: "", module: "", university: "", pageCount: g.pageCount, sourceFile: "", fileHash: "", public: false, synthetic: false, generator: { mode: "live", model: g.model, configVersion: "guest-v1", generatedAt: new Date().toISOString() }, reviewStatus: "ai-generated" }), [g?.id, g?.title, g?.pageCount, g?.model]); // eslint-disable-line react-hooks/exhaustive-deps
  const slides = useMemo(() => Array.from({ length: g?.pageCount ?? 0 }, () => null), [g?.pageCount]);

  if (err) return <><PublicHeader /><main className="mn-dock-push mx-auto max-w-xl px-4 py-16 text-center"><h1 className="text-2xl font-bold">{L("Study guide not found", "لم يُعثر على الدليل")}</h1><p className="mt-2 text-muted">{L("It may have expired after 48 hours or been deleted on another device.", "ربما انتهت صلاحيته بعد 48 ساعة أو حُذف.")}</p><Link href="/try/" className="btn btn-primary mt-5">{L("Back to the free trial", "العودة إلى التجربة المجانية")}</Link></main></>;
  if (!g && offline) return <><PublicHeader /><main className="mn-dock-push mx-auto max-w-xl px-4 py-16 text-center" role="alert"><h1 className="text-2xl font-bold">{L("Could not reach Med Nexus", "تعذر الاتصال بـ Med Nexus")}</h1><p className="mt-2 text-muted">{L("Check your connection and try again. Your study guide is saved on the server.", "تحقق من اتصالك وحاول مرة أخرى. دليلك الدراسي محفوظ على الخادم.")}</p><button className="btn btn-primary mt-5" onClick={() => setRetryCycle((n) => n + 1)}>{L("Try again", "حاول مرة أخرى")}</button></main></>;
  if (!g || !meta) return <><PublicHeader /><main className="mn-dock-push grid min-h-[50vh] place-items-center" aria-busy="true"><p className="flex items-center gap-2 text-muted"><Loader2 className="animate-spin text-teal" />{L("Loading your study guide…", "جارٍ تحميل دليلك الدراسي…")}</p></main></>;

  const entries = Object.entries(g.sections);
  const done = entries.filter(([, s]) => s === "done").length;
  const pending = entries.some(([, s]) => s === "pending" || s === "running");
  const complete = g.complete && !pending && entries.every(([, s]) => s === "done");
  const failed = entries.some(([, s]) => s === "failed");
  const label = (k: string) => k.startsWith("pages:") ? `${L("Slides", "الشرائح")} ${k.slice(6)}` : k.startsWith("activities:") ? `${L("Learning games", "الألعاب التعليمية")} ${k.slice(11)}` : L(...(NAMES[k] ?? [k, k]));
  const unreadablePages = g.pageText.filter((p) => p.needsReview).map((p) => p.n);
  const hours = Math.max(0, Math.round((g.expires - Date.now()) / 3600_000));

  return <>
    <PublicHeader />
    <div className="mx-auto max-w-[1200px] space-y-3 px-4 pt-4 sm:px-6" dir="auto">
      <section className="rounded-2xl border border-teal/30 bg-teal-soft/40 p-4" data-testid="guest-progress">
        <div className="flex flex-wrap items-center gap-2">
          <Sparkles size={18} className="text-teal" />
          <p className="font-bold">{pending ? L("Generating your study guide from your lecture", "جارٍ توليد دليلك الدراسي من محاضرتك") : complete ? L("Your personalised study guide is ready", "دليلك الدراسي المخصص جاهز") : L("Your study guide is partly generated", "تم إنشاء جزء من دليلك الدراسي")}</p>
          <span className="chip">{L("AI-generated · Med Nexus", "مولَّد بالذكاء الاصطناعي · Med Nexus")}</span>
          <span className="ms-auto text-sm font-semibold" dir="ltr">{done}/{entries.length}</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken"><div className="h-full rounded-full bg-teal transition-[width] duration-700" style={{ width: `${(done / Math.max(1, entries.length)) * 100}%` }} /></div>
        <ul className="mt-3 flex flex-wrap gap-1.5 text-xs">{entries.map(([k, s]) => <li key={k} className="flex items-center gap-1 rounded-full bg-surface px-2.5 py-1">{s === "done" ? <CheckCircle2 size={13} className="text-ok" /> : s === "failed" ? <XCircle size={13} className="text-bad" /> : <Circle size={13} className="text-muted" />}{label(k)}</li>)}</ul>
        {pending && <p className="mt-2 flex items-center gap-1.5 text-xs text-muted"><Loader2 size={13} className="animate-spin" />{L("Finished sections appear below as they are ready. You can open finished sections now, or leave this page: generation continues on our server and your progress is kept.", "تظهر الأقسام الجاهزة أدناه فور اكتمالها. يمكنك فتح الأقسام الجاهزة الآن أو مغادرة هذه الصفحة: يستمر التوليد على خادمنا ويُحفظ تقدّمك.")}</p>}
        {note && <p className="mt-2 text-xs text-saffron">{note}</p>}
        {failed && !pending && <div className="mt-3 rounded-xl border border-coral/30 bg-coral-soft/30 p-3"><p className="text-sm font-semibold">{L(`${entries.filter(([, s]) => s === "failed").length} section(s) need a retry. Finished sections are saved.`, `تحتاج ${entries.filter(([, s]) => s === "failed").length} أقسام إلى إعادة المحاولة. حُفظت الأقسام المكتملة.`)}</p><button className="btn btn-ghost btn-sm mt-2" onClick={async () => { setNote(L("Retrying only unfinished sections…", "جارٍ إعادة الأقسام غير المكتملة فقط…")); const r = await fetch("/api/guest/retry", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: g.id }) }); const j = await r.json().catch(() => ({})); if (!r.ok) { setNote(j.error ?? L("Could not retry the missing sections.", "تعذرت إعادة الأقسام الناقصة.")); return; } setNote(""); await load(true).catch(() => null); setRetryCycle((n) => n + 1); }}>{L("Retry missing sections", "إعادة الأقسام الناقصة")}</button></div>}
        <p className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted"><span className="flex items-center gap-1"><Clock size={13} />{L(`Kept for about ${hours} more hours`, `يُحفظ لنحو ${hours} ساعة أخرى`)}</span>
          <button type="button" className="inline-flex items-center gap-1 text-bad hover:underline" onClick={async () => { if (!confirm(L("Delete this study guide now? This cannot be undone.", "حذف هذا الدليل الآن؟ لا يمكن التراجع."))) return; await fetch(`/api/guest/lecture?id=${encodeURIComponent(g.id)}`, { method: "DELETE" }); location.href = "/"; }}><Trash2 size={13} />{L("Delete", "حذف")}</button></p>
      </section>
      {!pending && complete && <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-4">
        <UserPlus size={20} className="text-plum" />
        <p className="min-w-0 flex-1 font-semibold">{L("Your personalised study guide is ready. Create a free account to keep it.", "دليلك الدراسي المخصص جاهز. أنشئ حسابًا مجانيًا للاحتفاظ به.")}<span className="block text-xs font-normal text-muted">{L("Free accounts are coming soon. Until then this guide stays on this device's link for 48 hours.", "الحسابات المجانية قادمة قريبًا. حتى ذلك الحين يبقى هذا الدليل متاحًا لمدة 48 ساعة.")}</span></p>
      </section>}
      <Anatomy3DLauncher title={g.title} keywords={anatomyKeywords} pages={anatomyPages} ar={ar} />
      <p className="text-xs text-muted">{L("Designed to complement your university lectures. For the best learning experience, use your original lecture PDFs alongside generated study materials and verify important information with your course references and educators. AI-generated content may contain inaccuracies. For educational use, not clinical decision-making.", "صُمّم ليكمل محاضراتك الجامعية. للحصول على أفضل تجربة تعلم استخدم ملفات محاضراتك الأصلية مع المواد المولّدة، وتحقق من المعلومات المهمة مع مراجع مقررك ومدرّسيك. قد يحتوي المحتوى المولَّد بالذكاء الاصطناعي على أخطاء. للاستخدام التعليمي فقط، وليس لاتخاذ قرارات سريرية.")}</p>
      {unreadablePages.length > 0 && <p role="status" className="rounded-xl border border-saffron/40 bg-saffron-soft/30 p-3 text-sm">{L(`OCR could not confidently read source page${unreadablePages.length > 1 ? "s" : ""} ${unreadablePages.join(", ")}. Explanations for these pages are marked for review; compare them directly with your original slides.`, `لم يتمكن OCR من قراءة صفحات المصدر ${unreadablePages.join("، ")} بثقة. عُلّمت شروحات هذه الصفحات للمراجعة؛ قارنها بشرائحك الأصلية.`)}</p>}
    </div>
    <main id="main" className="mn-dock-push mx-auto max-w-[1200px] px-4 py-4 sm:px-6">
      <StudyErrorBoundary title={L("This section ran into a problem", "حدثت مشكلة في هذا القسم")} body={L("Your generated content is saved. Reload this page to restore your study session.", "تم حفظ المحتوى الذي أُنشئ. أعد تحميل الصفحة لاستعادة جلسة الدراسة.")} retryLabel={L("Reload study guide", "إعادة تحميل الدليل الدراسي")}><LectureView meta={meta} study={g.study} activities={g.activities} slides={slides} pageText={g.pageText} coverage={[]} audit={null} report={null} premium={{ flashcards: true, qbank: true, tutor: true }} userLecture={false} /></StudyErrorBoundary>
    </main>
  </>;
}
