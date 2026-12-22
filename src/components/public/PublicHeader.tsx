import Link from "next/link";
import { FocusAudio } from "@/components/audio/FocusAudio";
import { BrandMark } from "@/components/shell/AppShell";
import { MobileNav } from "./MobileNav";
import { LanguageSwitch } from "@/components/i18n/LanguageSwitch";
import { LocalizedText } from "@/components/i18n/LocalizedText";

const link = "inline-flex min-h-[44px] items-center rounded-xl px-3 text-[15px] font-semibold text-ink/80 hover:bg-sunken hover:text-ink";

export function BrandLink({ compact }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex min-w-0 items-center gap-2.5 rounded-xl" aria-label="Med Nexus SMLE Aid — home">
      <span className="shrink-0 rounded-xl border border-line bg-surface p-0.5">
        <BrandMark size={compact ? 28 : 32} />
      </span>
      <span className={`min-w-0 leading-tight ${compact ? "" : "hidden sm:block"}`}>
        <span className="block truncate font-display text-[15px] font-bold">Med Nexus</span>
        <span className="block truncate font-display text-[12px] text-muted">SMLE Aid</span>
      </span>
    </Link>
  );
}

/** Header for public (signed-out friendly) pages. */
export function PublicHeader({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <div className="relative mx-auto flex h-16 max-w-[1200px] items-center gap-1 px-3 min-[380px]:gap-1.5 min-[380px]:px-4 sm:gap-2 sm:px-6">
        <BrandLink />
        <div className="ml-auto lg:ml-0"><LanguageSwitch compact /></div>
        <FocusAudio />
        <nav aria-label="Primary" className="ml-auto hidden items-center gap-1 lg:flex">
          <Link href="/#features" className={link}><LocalizedText source="Features" /></Link>
          <Link href="/pricing" className={link}><LocalizedText source="Pricing" /></Link>
          <Link href="/demo" className={link}><LocalizedText source="Demo" /></Link>
          <Link href="/patient-room" className={link}><LocalizedText source="Arabic Patient Room" /></Link>
          {signedIn ? (
            <Link href="/dashboard" className="btn btn-primary ml-2"><LocalizedText source="Open dashboard" /></Link>
          ) : (
            <>
              <Link href="/login" className={link}><LocalizedText source="Sign in" /></Link>
              <Link href="/signup" className="btn btn-primary ml-2"><LocalizedText source="Get started" /></Link>
            </>
          )}
        </nav>
        <div className="flex shrink-0 items-center gap-1 min-[380px]:gap-1.5 sm:gap-2 lg:hidden">
          <Link href={signedIn ? "/dashboard" : "/signup"} className="btn btn-primary !px-2 !text-[14px] min-[380px]:!px-3">
            {signedIn ? <LocalizedText source="Dashboard" /> : <LocalizedText source="Get started" />}
          </Link>
          <MobileNav signedIn={signedIn} />
        </div>
      </div>
    </header>
  );
}
