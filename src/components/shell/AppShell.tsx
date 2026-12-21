"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  LayoutDashboard, Upload, Zap, Image as ImageIcon, Gamepad2, Puzzle, Layers, ListChecks, Stethoscope, Bot, Target,
  GraduationCap, LineChart, Settings, Tag, ShieldCheck, Menu, X, Moon, Sun, Maximize2, Minimize2, LogOut, Lock, Flame, Activity, Search, UserRound,
  PanelLeftClose, PanelLeftOpen,
} from "lucide-react";
import { useViewer } from "./ViewerContext";
import { getPrefs, setPrefs } from "@/lib/prefs";
import { useProgress, levelOf, today } from "@/lib/progress/client";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { LanguageSwitch } from "@/components/i18n/LanguageSwitch";
import type { Feature } from "@/config/plans";

type Item = { href: string; label: string; icon: React.ComponentType<{ size?: number }>; feature?: Feature; admin?: boolean };
const NAV: { group: string; items: Item[] }[] = [
  { group: "Study", items: [
    { href: "/lectures", label: "My Lectures", icon: Layers },
    { href: "/upload", label: "Upload Lecture", icon: Upload },
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  ] },
  { group: "Learn", items: [
    { href: "/revision", label: "Quick Revision", icon: Zap },
    { href: "/atlas", label: "Animated Atlas", icon: ImageIcon },
    { href: "/games", label: "Game Laboratory", icon: Gamepad2 },
    { href: "/keywords", label: "Keyword Match", icon: Puzzle },
  ] },
  { group: "Practice", items: [
    { href: "/flashcards", label: "Flashcards", icon: Layers, feature: "flashcards.review" },
    { href: "/qbank", label: "QBank · MCQs", icon: ListChecks, feature: "qbank.access" },
    { href: "/clinical", label: "Clinical Scenarios", icon: Stethoscope, feature: "qbank.access" },
    { href: "/tutor", label: "AI Tutor", icon: Bot, feature: "tutor" },
  ] },
  { group: "Improve", items: [
    { href: "/weaknesses", label: "My Weaknesses", icon: Target },
    { href: "/smle", label: "SMLE Preparation", icon: GraduationCap, feature: "smle.prep" },
    { href: "/progress", label: "Progress", icon: LineChart },
  ] },
  { group: "Account", items: [
    { href: "/settings", label: "Settings", icon: Settings },
    { href: "/pricing", label: "Pricing", icon: Tag },
    { href: "/admin", label: "Admin", icon: ShieldCheck, admin: true },
  ] },
];

/** Desktop side rail: full width with labels, or a 76px icon rail. Persisted per browser. */
type RailState = "expanded" | "collapsed";
const RAIL_KEY = "mn:rail";
/** Laptop / split-screen widths start with the icon rail so the study column keeps its room. */
const RAIL_COMPACT_QUERY = "(min-width: 1024px) and (max-width: 1279.98px)";

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <rect x="6" y="9" width="24" height="18" rx="4" fill="var(--teal)" opacity=".35" transform="rotate(-8 18 18)" />
      <rect x="9" y="11" width="25" height="19" rx="4" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2" />
      <path d="M12 22h5l2-5 3 9 2-4h7" fill="none" stroke="var(--coral)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="31" cy="31" r="5" fill="var(--saffron)" stroke="var(--ink)" strokeWidth="1.5" />
      <path d="M29 31l1.4 1.4L33 29.8" stroke="var(--ink)" strokeWidth="1.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const user = useViewer();
  const { t } = useLocale();
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [focus, setFocus] = useState(false);
  const [query, setQuery] = useState("");
  const [rail, setRail] = useState<RailState>("expanded");
  const railChosen = useRef(false);
  const searchBox = useRef<HTMLInputElement>(null);
  const xp = useProgress((p) => p.xp);
  const minutesToday = useProgress((p) => p.minutes[today()] ?? 0);
  const goal = useProgress((p) => p.dailyGoal);
  const lvl = levelOf(xp);

  useEffect(() => {
    const preferred = getPrefs().theme ?? "dark";
    document.documentElement.dataset.theme = preferred;
    setTheme(preferred);
  }, []);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      const input = searchBox.current;
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey) || !input?.getClientRects().length) return;
      event.preventDefault();
      input.focus();
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.focus = focus ? "on" : "off";
  }, [focus]);

  // side rail: read the saved choice after hydration (the server always renders "expanded")
  useEffect(() => {
    let saved: string | null = null;
    try { saved = window.localStorage.getItem(RAIL_KEY); } catch { /* storage blocked */ }
    if (saved === "expanded" || saved === "collapsed") setRail(saved);
    else if (window.matchMedia(RAIL_COMPACT_QUERY).matches) setRail("collapsed");
  }, []);
  // persist only choices the student made (an unset preference keeps following the screen width)
  useEffect(() => {
    if (!railChosen.current) return;
    try { window.localStorage.setItem(RAIL_KEY, rail); } catch { /* storage blocked */ }
  }, [rail]);
  const toggleRail = useCallback(() => {
    railChosen.current = true;
    setRail((current) => (current === "collapsed" ? "expanded" : "collapsed"));
  }, []);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.repeat) return;
      if (event.key !== "\\" && event.code !== "Backslash") return;
      if (isTypingTarget(event.target) || isTypingTarget(document.activeElement)) return;
      if (!document.getElementById("app-rail")?.getClientRects().length) return; // rail hidden (mobile, focus mode)
      event.preventDefault();
      toggleRail();
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [toggleRail]);

  // count active study time (visible tab, 1-minute ticks)
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") import("@/lib/progress/client").then((m) => m.addMinutes(1));
    }, 60_000);
    return () => clearInterval(t);
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    setPrefs({ theme: next });
  };
  function searchLectures(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = query.trim();
    router.push(term ? `/lectures?q=${encodeURIComponent(term)}` : "/lectures");
  }

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    window.location.assign("/login"); // full reload: no background polling survives sign-out
  };

  const nav = (
    <nav aria-label="Main" className="mn-rail-nav">
      {NAV.map((g) => (
          <div key={g.group}>
          {g.group !== "Study" && <div className="mn-rail-heading">{t(g.group)}</div>}
          <ul className="grid gap-1">
            {g.items
              .filter((i) => (!i.admin || user?.role === "admin") && (!i.upload || !!user?.canUpload))
              .map((i) => {
                const active = path === i.href || path.startsWith(i.href + "/");
                const locked = i.feature && !user?.features.includes(i.feature);
                const Icon = i.icon;
                return (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      aria-current={active ? "page" : undefined}
                      className="mn-rail-link"
                      title={rail === "collapsed" ? t(i.label) : undefined}
                    >
                      <Icon size={20} />
                      <span className="mn-rail-label flex-1">{t(i.label)}</span>
                      {locked && <Lock size={13} className="mn-rail-lock text-saffron" aria-label="Advanced plan" />}
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="mn-shell flex min-h-dvh" data-rail={rail}>
      {/* desktop rail */}
      <aside id="app-rail" className="app-rail mn-rail sticky top-0 hidden h-dvh shrink-0 flex-col overflow-y-auto text-rail-ink lg:flex scrollbar-thin">
        <div className="mn-rail-top">
          <Link href="/dashboard" className="mn-brand">
            <span className="mn-brand-mark"><Activity size={27} aria-hidden /></span>
            <span className="mn-brand-text leading-tight">
              <span className="mn-brand-name block font-display font-bold text-white">Med Nexus</span>
              <span className="mn-brand-sub block">SMLE Study Aid</span>
            </span>
          </Link>
          <button
            type="button"
            className="mn-rail-toggle"
            onClick={toggleRail}
            aria-expanded={rail === "expanded"}
            aria-controls="app-rail"
            aria-keyshortcuts={"Control+\\ Meta+\\"}
            aria-label={rail === "collapsed" ? t("Expand sidebar") : t("Collapse sidebar")}
            title={rail === "collapsed" ? t("Expand sidebar") : t("Collapse sidebar")}
          >
            {rail === "collapsed"
              ? <PanelLeftOpen size={19} aria-hidden className="rtl:rotate-180" />
              : <PanelLeftClose size={19} aria-hidden className="rtl:rotate-180" />}
          </button>
        </div>
        {nav}
      </aside>

      {/* mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button className="absolute inset-0 bg-black/50" aria-label="Close menu" onClick={() => setOpen(false)} />
          <aside className="relative h-full w-[82vw] max-w-[300px] overflow-y-auto bg-rail pt-4 text-rail-ink">
            <div className="flex items-center justify-between px-5 pb-4">
              <span className="flex items-center gap-2"><span className="mn-brand-mark"><Activity size={22} aria-hidden /></span><span className="font-display font-bold text-white">Med Nexus</span></span>
              <button className="btn btn-sm !text-white" onClick={() => setOpen(false)} aria-label="Close menu"><X size={18} /></button>
            </div>
            {nav}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="app-topbar mn-topbar sticky top-0 z-30 flex items-center gap-2 px-3 sm:gap-3 sm:px-7">
          <button className="btn btn-ghost btn-sm lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu" data-testid="menu-button"><Menu size={18} /></button>
          <form className="app-topbar-extra mn-search" role="search" onSubmit={searchLectures}>
            <button type="submit" aria-label={t("Search lectures")}><Search size={19} aria-hidden /></button>
            <input ref={searchBox} type="search" aria-label={t("Search lectures, topics, or keywords")} placeholder={t("Search lectures, topics, or keywords…")} value={query} onChange={(event) => setQuery(event.target.value)} maxLength={120} />
            <kbd aria-hidden>⌘K</kbd>
          </form>
          <div className="ms-auto flex items-center gap-1.5 sm:gap-2.5">
            <LanguageSwitch />
            <button className="btn btn-ghost btn-sm mn-top-icon" onClick={toggleTheme} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} data-testid="theme-toggle">
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            {user && (
              <Link href="/settings#plan" className={`mn-plan chip ${user.plan === "advanced" || user.plan === "lifetime" ? "chip-teal" : user.plan === "basic" ? "chip-plum" : "chip-saffron"}`} data-testid="plan-chip">
                {user.planName}
              </Link>
            )}
            <details key={path} className="mn-account">
              <summary className="btn btn-ghost btn-sm mn-top-icon" aria-label={t("Account")}><UserRound size={18} /></summary>
              <div className="mn-account-menu card">
                <p className="text-xs text-muted">Lv {lvl.level} · {xp} XP</p>
                <p className="mb-2 flex items-center gap-1 text-xs text-muted"><Flame size={12} className="text-coral" /> {minutesToday}/{goal} min today</p>
                <Link href="/settings" className="btn btn-ghost btn-sm"><Settings size={15} />{t("Settings")}</Link>
                <button className="btn btn-ghost btn-sm" onClick={() => setFocus((value) => !value)} aria-pressed={focus} data-testid="focus-toggle">
                  {focus ? <Minimize2 size={15} /> : <Maximize2 size={15} />}{t("Focus mode")}
                </button>
                <button className="btn btn-ghost btn-sm" onClick={logout} data-testid="logout"><LogOut size={15} />{t("Sign out")}</button>
              </div>
            </details>
          </div>
        </header>
        <main id="main" className="mn-main mn-dock-push mx-auto w-full max-w-[1440px] flex-1 px-4 py-4 sm:px-6">{children}</main>
        <footer className="mn-dock-push no-print border-t border-line px-6 py-4 text-xs text-muted">
          Educational study aid — not a clinical decision-making tool. AI-generated content can contain errors; always verify against your lecture and teachers. Not affiliated with Batterjee Medical College or SCFHS.
        </footer>
      </div>
    </div>
  );
}
