"use client";
/** Free guest trial: the lecture is read in this browser; only its text is sent to the secured server for AI generation. */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { UploadCloud, Loader2, ShieldCheck, PlayCircle, AlertTriangle } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { extractFile, MAX_MB, recognizeImagePages } from "@/lib/extract/browser";
type Status = { live: boolean; lectureId: string | null; limits: { pages: number; hours: number; tutor: number }; siteKey: string | null };
declare global { interface Window { turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id?: string) => void } } }

export function TryUpload() {
  const ar = useLocale().locale === "ar";
  const L = (en: string, a: string) => (ar ? a : en);
  const [st, setSt] = useState<Status | null>(null);
  const [down, setDown] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [checkFailed, setCheckFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);

  // One retryable status call. It has a timeout, so an iPad on a slow or captive network
  // shows "checking" instead of hanging forever on a blank panel.
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    fetch("/api/guest/status", { cache: "no-store", signal: controller.signal })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!alive) return;
        if (!r.ok || !j.live) setDown(j.error ?? "Live AI generation is not available right now.");
        else setDown("");
        setSt(j.limits ? j : null);
      })
      .catch(() => { if (alive) setDown("Live AI generation is not available right now."); })
      .finally(() => clearTimeout(timer));
    return () => { alive = false; clearTimeout(timer); controller.abort(); };
  }, [attempt]);
  useEffect(() => {
    if (!st?.siteKey) return;
    let cancelled = false;
    const render = () => {
      if (cancelled || !window.turnstile || !box.current || widget.current) return;
      widget.current = window.turnstile.render(box.current, { sitekey: st.siteKey, callback: (t: string) => { setToken(t); setCheckFailed(false); }, "expired-callback": () => setToken(""), "error-callback": () => setCheckFailed(true), language: ar ? "ar" : "en" });
      setCheckFailed(false);
    };
    if (window.turnstile) { render(); return () => { cancelled = true; }; }
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = render;
    // Content blockers and some school/campus networks drop this host. Say so instead of
    // leaving the primary button disabled with no explanation.
    s.onerror = () => { if (!cancelled) setCheckFailed(true); };
    document.head.appendChild(s);
    const watchdog = setTimeout(() => { if (!cancelled && !widget.current) setCheckFailed(true); }, 8000);
    return () => { cancelled = true; clearTimeout(watchdog); };
  }, [st, ar]);

  async function go() {
    if (!file) return;
    setErr("");
    if (st?.lectureId && !confirm(L("Replace your current study guide with this lecture? The current guide will be deleted.", "استبدال دليلك الدراسي الحالي بهذه المحاضرة؟ سيُحذف الدليل الحالي."))) return;
    if (file.size > MAX_MB * 1e6) return setErr(L(`The free trial accepts files up to ${MAX_MB} MB.`, `تقبل التجربة المجانية ملفات حتى ${MAX_MB} ميغابايت.`));
    try {
      setBusy(L("Reading your lecture in this browser…", "جارٍ قراءة محاضرتك في هذا المتصفح…"));
      const raw = await extractFile(file, (d, t) => setBusy(L(`Reading page ${d} of ${t}…`, `جارٍ قراءة الصفحة ${d} من ${t}…`)));
      const x = await recognizeImagePages(raw, (d, t) => setBusy(L(`Recognizing text on scanned page ${Math.min(d + 1, t)} of ${t}…`, `جارٍ التعرّف على نص الصفحة الممسوحة ${Math.min(d + 1, t)} من ${t}…`)));
      const limit = st?.limits.pages ?? 30;
      if (x.pages.length > limit) throw new Error(L(`The free trial accepts up to ${limit} pages or slides. This lecture has ${x.pages.length}.`, `تقبل التجربة المجانية حتى ${limit} صفحة أو شريحة، وهذه المحاضرة تحتوي على ${x.pages.length}.`));
      setBusy(L("Starting your study guide…", "جارٍ بدء دليلك الدراسي…"));
      const unreadable = x.pages.filter((p) => p.needsReview).map((p) => p.n);
      if (unreadable.length) setErr(L(`OCR could not reliably read page${unreadable.length > 1 ? "s" : ""} ${unreadable.join(", ")}. Those pages will be marked for review; check the generated guide against your source.`, `تعذّر على OCR قراءة الصفحات ${unreadable.join("، ")} بدقة. ستُعلّم هذه الصفحات للمراجعة؛ تحقّق من الدليل مع المصدر الأصلي.`));
      const r = await fetch("/api/guest/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ replace: !!st?.lectureId, title: file.name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " "), consent, turnstile: token, pages: x.pages.map((p) => ({ n: p.n, text: p.text, emphasis: p.emphasis.map((e) => e.text), needsReview: p.needsReview, reviewReason: p.reviewReason })) }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.lectureId) { location.href = `/study/?id=${encodeURIComponent(j.lectureId)}`; return; }
      if (j.lectureId && !j.replaceable) { location.href = `/study/?id=${encodeURIComponent(j.lectureId)}`; return; }
      throw new Error(j.error ?? L("The upload could not be started.", "تعذّر بدء الرفع."));
    } catch (e) {
      setErr((e as Error).message);
      setToken(""); try { window.turnstile?.reset(widget.current ?? undefined); } catch { /* ignore */ }
    } finally { setBusy(""); }
  }

  return <main id="main" className="mx-auto max-w-xl px-4 pb-32 pt-10 sm:pt-14 lg:pb-14" dir="auto">
    <p className="card-tab">{L("FREE TRIAL · NO ACCOUNT NEEDED", "تجربة مجانية · دون حساب")}</p>
    <h1 className="mt-3 font-display text-3xl font-extrabold sm:text-4xl">{L("Upload your first lecture — free", "ارفع أول محاضرة — مجانًا")}</h1>
    <p className="mt-2 text-muted">{L("No account needed. Experience your own personalised medical study guide.", "لا حاجة إلى حساب. جرّب دليلك الدراسي الطبي المخصص لمحاضرتك.")}</p>

    {st?.lectureId && <div className="mt-5 space-y-2" data-testid="existing-guide"><Link href={`/study/?id=${st.lectureId}`} className="btn btn-primary w-full">{L("Continue your study guide", "تابع دليلك الدراسي")}</Link><p className="text-center text-sm text-muted">{L("Or upload a new lecture below. It replaces your current guide (one free guide at a time).", "أو ارفع محاضرة جديدة أدناه، وستحل محل دليلك الحالي (دليل مجاني واحد في كل مرة).")}</p></div>}
    {down && <div className="mt-5 rounded-2xl border border-saffron/40 bg-saffron-soft p-4 text-sm"><p className="flex items-center gap-2 font-bold"><AlertTriangle size={16} />{L("Live generation is unavailable right now", "التوليد المباشر غير متاح الآن")}</p><p className="mt-1">{down}</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" className="btn btn-ghost btn-sm" onClick={() => { setDown(""); setAttempt((n) => n + 1); }}>{L("Try again", "أعد المحاولة")}</button><Link href="/demo/" className="btn btn-ghost btn-sm"><PlayCircle size={15} />{L("Explore the prepared demo", "استكشف العرض التجريبي المُعدّ")}</Link></div></div>}

    {!down && <section className="mt-6 space-y-4 rounded-3xl border border-line bg-surface p-5">
      <label className="grid cursor-pointer place-items-center gap-2 rounded-2xl border-2 border-dashed border-line px-4 py-8 text-center hover:border-teal">
        <UploadCloud size={34} className="text-teal" />
        <span className="font-bold">{file ? file.name : L("Choose your lecture", "اختر محاضرتك")}</span>
        <span className="text-sm text-muted">PDF · PPTX · DOCX · {L("images", "صور")} · {L(`up to ${st?.limits.pages ?? 30} pages, ${MAX_MB} MB`, `حتى ${st?.limits.pages ?? 30} صفحة و${MAX_MB} ميغابايت`)}</span>
        <input type="file" className="sr-only" accept=".pdf,.pptx,.docx,.png,.jpg,.jpeg,.webp" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setErr(""); }} data-testid="guest-file" />
      </label>
      <div className="rounded-xl bg-sunken p-3 text-sm">
        <p className="flex items-center gap-2 font-bold"><ShieldCheck size={16} className="text-teal" />{L("How your lecture is processed", "كيف تُعالج محاضرتك")}</p>
        <ul className="mt-1 list-disc space-y-0.5 ps-5 text-muted">
          <li>{L("The file is read in your browser and is not uploaded or stored. Scanned English PDF pages and image uploads use on-device OCR; only extracted text is sent to our server.", "يُقرأ الملف في متصفحك ولا يُرفع أو يُخزَّن. تُقرأ صفحات PDF الإنجليزية الممسوحة والصور بتقنية OCR على جهازك، ويُرسل النص المستخرج فقط إلى خادمنا.")}</li>
          <li>{L("The text is processed by free AI services (Google Gemini; Groq as backup). Google may use free-tier content to improve its products.", "يعالج النص بخدمات ذكاء اصطناعي مجانية (Google Gemini، وGroq احتياطيًا). قد تستخدم Google محتوى الفئة المجانية لتحسين منتجاتها.")}</li>
          <li>{L(`Your study guide is kept for ${st?.limits.hours ?? 48} hours, then deleted automatically. You can delete it any time.`, `يُحفظ دليلك لمدة ${st?.limits.hours ?? 48} ساعة ثم يُحذف تلقائيًا، ويمكنك حذفه في أي وقت.`)}</li>
          <li>{L("OCR works best with clear English print. PowerPoint/Word pages that rely heavily on images, and unreadable pages, are flagged for review. Arabic OCR is not supported yet.", "تعمل تقنية OCR بشكل أفضل مع النص الإنجليزي الواضح. تُعلّم صفحات PowerPoint وWord التي تعتمد على الصور، والصفحات غير المقروءة، للمراجعة. لا يدعم OCR اللغة العربية بعد.")}</li>
        </ul>
      </div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} data-testid="guest-consent" /><span>{L("I agree. This is university teaching material with no patient-identifiable or confidential clinical information.", "أوافق. هذه مادة تعليمية جامعية ولا تحتوي على معلومات تعرّف بالمرضى أو معلومات سريرية سرية.")}</span></label>
      <div ref={box} className="min-h-[65px]" />
      {checkFailed && !token && <div role="alert" className="rounded-xl border border-saffron/40 bg-saffron-soft p-3 text-sm"><p className="font-bold">{L("The security check did not load", "لم يتم تحميل التحقق الأمني")}</p><p className="mt-1">{L("A content blocker or this network is stopping it. Allow challenges.cloudflare.com for this site, then reload.", "حاجب المحتوى أو هذه الشبكة يمنعه. اسمح بـ challenges.cloudflare.com لهذا الموقع ثم أعد التحميل.")}</p><button type="button" className="mt-2 font-semibold underline" onClick={() => location.reload()}>{L("Reload the page", "أعد تحميل الصفحة")}</button></div>}
      <button type="button" className="btn btn-primary w-full" disabled={!file || !consent || !token || !!busy} onClick={() => void go()} data-testid="guest-start">{busy ? <><Loader2 size={17} className="animate-spin" />{busy}</> : L("Create my study guide", "أنشئ دليلي الدراسي")}</button>
      {err && <p role="alert" className="text-sm text-bad">{err}</p>}
      <p className="text-xs text-muted">{L("A failed or rejected upload does not use your free lecture.", "الرفع الفاشل أو المرفوض لا يستهلك محاضرتك المجانية.")}</p>
    </section>}
    <p className="mt-6 text-center text-sm"><Link href="/demo/" className="font-semibold text-teal underline-offset-4 hover:underline">{L("No lecture ready? Try the prepared demo", "لا توجد محاضرة جاهزة؟ جرّب العرض التجريبي")}</Link></p>
  </main>;
}
