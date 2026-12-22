/** Starts the open edition: one tab, the library, the app's own API, then the pages. */
import { Component, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { AlertTriangle, Loader2, Smartphone } from "lucide-react";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { AppShell } from "@/components/shell/AppShell";
import { ViewerProvider } from "@/components/shell/ViewerContext";
import { giveFile } from "@/components/lecture/ShareGuide";
import { listJobs, resumeInterrupted } from "@/lib/ai/jobs";
import { publicUser, type PublicUser } from "@/lib/auth/session";
import { listLectures } from "@/lib/content/store";
import { installApi } from "./api";
import { hasKey, loadKey } from "./key";
import { getPlace, go, isInside, subscribe } from "./location";
import { open, type Shown } from "./router";
import { useSay } from "./say";
import { ME, getViewer } from "./shims/session";
import { onStorageProblem, openStorage } from "./storage";
import { onlyTab, useThisTab } from "./tab";
import { Trouble } from "./pages/Trouble";

const isWriting = () => listJobs(ME).some((j) => j.status === "running" || j.status === "queued");
const isApplePhone = () => /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
/** The small browser inside X, WhatsApp, Instagram and others: it often loses files and saved data. */
const isInsideAnApp = () => !isInstalled() && (isApplePhone() ? !/Safari\//.test(navigator.userAgent) : /; wv\)/.test(navigator.userAgent));

/** Things the student must know now, above every page. */
function Notices() {
  const say = useSay();
  const [writing, setWriting] = useState(false);
  const [problem, setProblem] = useState<{ full: boolean; message: string } | null>(null);
  useEffect(() => onStorageProblem(setProblem), []);
  useEffect(() => {
    const look = () => setWriting(isWriting());
    look();
    const timer = setInterval(look, 3000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => { // the screen stays on while a guide is written: a sleeping phone stops the work
    if (!writing) return;
    let lock: WakeLockSentinel | undefined;
    let over = false;
    const keepOn = () => { if (!document.hidden) void navigator.wakeLock?.request("screen").then((l) => { if (over) void l.release(); else lock = l; }).catch(() => undefined); };
    keepOn();
    document.addEventListener("visibilitychange", keepOn);
    return () => { over = true; void lock?.release(); document.removeEventListener("visibilitychange", keepOn); };
  }, [writing]);
  return (
    <>
      {problem && (
        <p className="mb-4 flex items-start gap-2 rounded-xl border border-coral/40 bg-coral-soft px-4 py-3 text-sm" role="alert" data-testid="storage-problem">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-bad" />
          <span><strong>{say("Your newest work is not saved yet.", "لم يُحفظ عملك الأخير بعد.")}</strong> {problem.full ? say("This browser has no more room. Delete a lecture you no longer need, or free some space on this device.", "لا توجد مساحة كافية في هذا المتصفح. احذف محاضرة لم تعد تحتاجها أو أفرغ مساحة على جهازك.") : say("Keep this page open and make a backup under Settings.", "أبقِ هذه الصفحة مفتوحة واحفظ نسخة احتياطية من الإعدادات.")}</span>
        </p>
      )}
      {writing && (
        <p className="mb-4 flex items-center gap-2 rounded-xl border border-line bg-teal-soft px-4 py-2.5 text-sm" role="status" data-testid="writing">
          <Loader2 size={16} className="shrink-0 animate-spin text-teal" /> {say("Your guide is being written. Keep this tab open; you can use other tabs. If you close it, the guide goes on when you come back.", "يُكتب دليلك الآن. أبقِ هذه الصفحة مفتوحة، ويمكنك استخدام صفحات أخرى. إذا أغلقتها يكتمل الدليل عند عودتك.")}
        </p>
      )}
      {isInsideAnApp() ? (
        <p className="mb-4 flex items-start gap-2 rounded-xl border border-saffron/40 bg-saffron-soft px-4 py-2.5 text-sm" data-testid="in-app-tip">
          <Smartphone size={18} className="mt-0.5 shrink-0" /> {say("You opened Med Nexus inside another app. Use its menu to open this page in Safari or Chrome first. Here your lectures and guides may not be kept.", "فتحت Med Nexus داخل تطبيق آخر. افتح هذه الصفحة أولاً في Safari أو Chrome من قائمة التطبيق، فقد لا تُحفظ محاضراتك وأدلتك هنا.")}
        </p>
      ) : isApplePhone() && !isInstalled() && (
        <p className="mb-4 flex items-start gap-2 rounded-xl border border-saffron/40 bg-saffron-soft px-4 py-2.5 text-sm" data-testid="install-tip">
          <Smartphone size={18} className="mt-0.5 shrink-0" /> {say("On iPhone and iPad, first press Share → Add to Home Screen, then open Med Nexus from there. Safari can delete what a website saved when you do not use it for 7 days.", "على iPhone وiPad: اضغط زر المشاركة ثم \"إضافة إلى الشاشة الرئيسية\" وافتح Med Nexus من هناك. قد يحذف Safari ما يحفظه الموقع إذا لم تستخدمه سبعة أيام.")}
        </p>
      )}
    </>
  );
}

/** An error on one page must not take the whole app down. */
class Guard extends Component<{ visit: number; children: ReactNode }, { error: Error | null; visit: number }> {
  state = { error: null as Error | null, visit: this.props.visit };
  static getDerivedStateFromError(error: Error) { return { error }; }
  static getDerivedStateFromProps(p: { visit: number }, s: { visit: number }) { return p.visit === s.visit ? null : { error: null, visit: p.visit }; }
  render() { return this.state.error ? <Trouble error={this.state.error} /> : this.props.children; }
}

function App({ first }: { first: { page: Shown | null; user: PublicUser } }) {
  const place = useSyncExternalStore(subscribe, getPlace);
  const [{ page, user }, setShown] = useState(first);
  useEffect(() => {
    let current = true;
    void Promise.all([open(place), getViewer()]).then(([next, viewer]) => {
      if (!current || !next) return;
      setShown({ page: next, user: publicUser(viewer!) });
      document.title = `${next.title ? `${next.title} · ` : ""}Med Nexus`;
    });
    return () => { current = false; };
  }, [place]);
  useEffect(() => { if (place.part) document.getElementById(place.part)?.scrollIntoView(); }, [page, place]);
  if (!page) return null;
  const content = <Guard visit={place.visit}><div key={page.path}>{page.element}</div></Guard>;
  return <ViewerProvider user={user}>{page.bare ? content : <AppShell><Notices />{content}</AppShell>}</ViewerProvider>;
}

/** Plain links of the shared code: pages of this app, parts of a page, and downloads that a server would send. */
function onClick(e: MouseEvent) {
  const link = (e.target as Element | null)?.closest?.("a[href]");
  if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const to = link.getAttribute("href")!;
  if (to.startsWith("/api/")) {
    e.preventDefault();
    void fetch(to).then(async (r) => {
      if (!r.ok) return;
      const name = /filename="?([^";]+)/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "download";
      await giveFile(await r.blob(), name, name);
    });
  } else if (to.startsWith("#")) {
    e.preventDefault();
    document.getElementById(to.slice(1))?.scrollIntoView({ behavior: "smooth" });
  } else if (isInside(to) && link.getAttribute("target") !== "_blank" && !to.startsWith(`${location.pathname}#/`)) {
    e.preventDefault();
    go(to);
  }
}

const arabic = () => document.documentElement.lang === "ar";
/** Before the app can run: one sentence and at most one button, in the page's own splash. */
function message(en: string, ar: string, button?: { en: string; ar: string; act: () => void }) {
  const text = document.getElementById("splash-text")!;
  text.textContent = arabic() ? ar : en;
  if (!button) return;
  const b = document.createElement("button");
  b.textContent = arabic() ? button.ar : button.en;
  b.className = "splash-button";
  b.dataset.testid = "splash-button";
  b.onclick = button.act;
  text.after(b);
}

export async function start() {
  if (window.top !== window.self) // shown inside another website: its buttons could be hidden under something else
    return message("Med Nexus works in its own tab.", "يعمل Med Nexus في صفحته الخاصة.", { en: "Open Med Nexus", ar: "افتح Med Nexus", act: () => void window.open(location.href, "_blank", "noopener") });
  if (!("indexedDB" in globalThis && "CompressionStream" in globalThis && navigator.locks))
    return message("This browser is too old for Med Nexus. Update it, or open this page in a new Chrome, Safari, Edge or Firefox.", "هذا المتصفح قديم ولا يعمل عليه Med Nexus. حدّثه أو افتح الصفحة في إصدار حديث من Chrome أو Safari أو Edge أو Firefox.");
  if (!(await onlyTab()))
    return message("Med Nexus is already open in another tab.", "Med Nexus مفتوح في صفحة أخرى.", { en: "Use it here instead", ar: "استخدمه هنا", act: useThisTab });
  try {
    await openStorage();
  } catch {
    return message("This browser does not let Med Nexus save anything. Leave private browsing, or allow this site to store data, then reload.", "لا يسمح هذا المتصفح بحفظ البيانات. أغلق وضع التصفح الخاص أو اسمح للموقع بحفظ البيانات ثم أعد التحميل.");
  }
  loadKey();
  installApi();
  resumeInterrupted();
  const viewer = (await getViewer())!;
  const page = await open(getPlace());
  document.addEventListener("click", onClick);
  if (hasKey() || listLectures(viewer).length) void navigator.storage?.persist?.().catch(() => undefined);
  if (location.protocol === "https:" || location.hostname === "localhost") void navigator.serviceWorker?.register(new URL("sw.js", document.baseURI)).catch(() => undefined);
  createRoot(document.getElementById("app")!).render(<LocaleProvider><App first={{ page, user: publicUser(viewer) }} /></LocaleProvider>);
}
