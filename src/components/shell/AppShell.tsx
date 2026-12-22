"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard, Library, Upload, Zap, Image as ImageIcon, Gamepad2, Puzzle, Layers, ListChecks, Stethoscope, Bot, Target,
  GraduationCap, Dna, LineChart, Settings, Tag, ShieldCheck, KeyRound, Menu, X, Moon, Sun, Maximize2, Minimize2, LogOut, Lock, Flame, Languages,
} from "lucide-react";
import { useViewer } from "./ViewerContext";
import { getPrefs, setPrefs } from "@/lib/prefs";
import { useProgress, levelOf, today } from "@/lib/progress/client";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { FocusAudio } from "@/components/audio/FocusAudio";
import { LanguageSwitch } from "@/components/i18n/LanguageSwitch";
import type { Feature } from "@/config/plans";
import { OPEN_EDITION } from "@/lib/edition";

type Item = { href: string; label: string; icon: React.ComponentType<{ size?: number }>; feature?: Feature; admin?: boolean; upload?: boolean; server?: boolean; open?: boolean };
const NAV: { group: string; items: Item[] }[] = [
  { group: "Study", items: [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/lectures", label: "My Lectures", icon: Library },
    { href: "/upload", label: "Upload Lecture", icon: Upload, upload: true },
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
    { href: "/patient-room", label: "Arabic Patient Room", icon: Languages },
    { href: "/tutor", label: "AI Tutor", icon: Bot, feature: "tutor" },
  ] },
  { group: "Improve", items: [
    { href: "/twin", label: "Exam Twin", icon: Dna, feature: "qbank.access" },
    { href: "/weaknesses", label: "My Weaknesses", icon: Target },
    { href: "/smle", label: "SMLE Preparation", icon: GraduationCap, feature: "smle.prep" },
    { href: "/progress", label: "Progress", icon: LineChart },
  ] },
  { group: "Account", items: [
    { href: "/settings", label: "Settings", icon: Settings },
    { href: "/key", label: "Your free AI key", icon: KeyRound, open: true },
    { href: "/pricing", label: "Pricing", icon: Tag, server: true },
    { href: "/admin", label: "Admin", icon: ShieldCheck, admin: true, server: true },
  ] },
];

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
  const xp = useProgress((p) => p.xp);
  const minutesToday = useProgress((p) => p.minutes[today()] ?? 0);
  const goal = useProgress((p) => p.dailyGoal);
  const lvl = levelOf(xp);

  useEffect(() => setTheme((document.documentElement.dataset.theme as "light" | "dark") || "light"), []);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    document.documentElement.dataset.focus = focus ? "on" : "off";
  }, [focus]);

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
  void getPrefs;

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    window.location.assign("/login"); // full reload: no background polling survives sign-out
  };

  const nav = (
    <nav aria-label="Main" className="flex flex-col gap-4 px-3 pb-6">
      {NAV.map((g) => (
          <div key={g.group}>
          <div className="px-3 pb-1 font-mono text-[10px] uppercase tracking-[.14em] text-rail-ink/50">{t(g.group)}</div>
          <ul className="space-y-0.5">
            {g.items
              .filter((i) => (!i.admin || user?.role === "admin") && (!i.upload || !!user?.canUpload) && !(OPEN_EDITION ? i.server : i.open))
              .map((i) => {
                const active = path === i.href || (i.href !== "/dashboard" && path.startsWith(i.href + "/")) || path === i.href;
                const locked = i.feature && !user?.features.includes(i.feature);
                const Icon = i.icon;
                return (
                  <li key={i.href}>
                    <Link
                      href={i.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-[42px] items-center gap-3 rounded-xl px-3 text-[14.5px] font-semibold transition-colors ${active ? "bg-white/10 text-white" : "text-rail-ink/80 hover:bg-white/5 hover:text-white"}`}
                    >
                      <Icon size={18} />
                      <span className="flex-1">{t(i.label)}</span>
                      {locked && <Lock size={13} className="text-saffron" aria-label="Advanced plan" />}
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
    <div className="flex min-h-dvh">
      {/* desktop rail */}
      <aside className="app-rail sticky top-0 hidden h-dvh w-[264px] shrink-0 flex-col overflow-y-auto bg-rail text-rail-ink lg:flex scrollbar-thin">
        <Link href="/dashboard" className="flex items-center gap-2.5 px-5 pb-5 pt-5">
          <span className="rounded-xl bg-paper p-1"><BrandMark size={30} /></span>
          <span className="leading-tight">
            <span className="block font-display text-[15px] font-bold text-white">Med Nexus</span>
            <span className="block font-display text-[13px] text-rail-ink/70">SMLE Aid</span>
          </span>
        </Link>
        {nav}
      </aside>

      {/* mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button className="absolute inset-0 bg-black/50" aria-label="Close menu" onClick={() => setOpen(false)} />
          <aside className="relative h-full w-[82vw] max-w-[300px] overflow-y-auto bg-rail pt-4 text-rail-ink">
            <div className="flex items-center justify-between px-5 pb-4">
              <span className="flex items-center gap-2"><span className="rounded-lg bg-paper p-0.5"><BrandMark size={26} /></span><span className="font-display font-bold text-white">Med Nexus</span></span>
              <button className="btn btn-sm !text-white" onClick={() => setOpen(false)} aria-label="Close menu"><X size={18} /></button>
            </div>
            {nav}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="app-topbar sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-paper/85 px-3 backdrop-blur sm:px-5">
          <button className="btn btn-ghost btn-sm lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu" data-testid="menu-button"><Menu size={18} /></button>
          <div className="app-topbar-extra flex min-w-0 flex-1 items-center gap-2">
            <span className="chip hidden sm:inline-flex" title={`${lvl.into}/${lvl.span} XP to next level`}>Lv {lvl.level} · {xp} XP</span>
            <span className="chip hidden md:inline-flex"><Flame size={12} className="text-coral" /> {minutesToday}/{goal} min today</span>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <span className="fa-shell"><FocusAudio /></span>
            <LanguageSwitch compact />
            {user && (
              <Link href={OPEN_EDITION ? "/key" : "/settings#plan"} className={`chip max-[479px]:hidden ${OPEN_EDITION ? (user.profile?.cloudProviders?.length ? "chip-teal" : "chip-saffron") : user.plan === "advanced" || user.plan === "lifetime" ? "chip-teal" : user.plan === "basic" ? "chip-plum" : "chip-saffron"}`} data-testid="plan-chip">
                {t(user.planName)}
              </Link>
            )}
            <button className="btn btn-ghost btn-sm" onClick={() => setFocus((f) => !f)} aria-pressed={focus} aria-label="Focus mode" title="Focus mode" data-testid="focus-toggle">
              {focus ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
            <button className="btn btn-ghost btn-sm" onClick={toggleTheme} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} data-testid="theme-toggle">
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            {!OPEN_EDITION && <button className="btn btn-ghost btn-sm" onClick={logout} aria-label="Sign out" data-testid="logout"><LogOut size={16} /></button>}
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-5 sm:px-6 sm:py-7">{children}</main>
        <footer className="no-print border-t border-line px-6 py-4 text-xs text-muted">
          {t("Educational study aid — not a clinical decision-making tool. AI-generated content can contain errors; always verify against your lecture and teachers. Not affiliated with Batterjee Medical College or SCFHS.")}
        </footer>
      </div>
    </div>
  );
}
