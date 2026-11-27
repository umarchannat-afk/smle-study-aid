import Link from "next/link";
import { FileWarning } from "lucide-react";
import { getViewer } from "@/lib/auth/session";
import { PublicHeader } from "./PublicHeader";
import { PublicFooter } from "./PublicFooter";
import { LegalTranslationNotice } from "@/components/i18n/LegalTranslationNotice";

export type LegalSection = { id: string; title: string; body: React.ReactNode };

const OTHERS = [
  { href: "/terms", label: "Terms of use" },
  { href: "/privacy", label: "Privacy notice" },
  { href: "/refunds", label: "Refunds" },
];

/** Shared layout for the draft policy pages: draft banner, contents rail, numbered sections. */
export async function LegalPage({
  kicker,
  title,
  intro,
  updated,
  current,
  summary,
  sections,
}: {
  kicker: string;
  title: string;
  intro: React.ReactNode;
  updated: string;
  current: "/terms" | "/privacy" | "/refunds";
  summary?: React.ReactNode;
  sections: LegalSection[];
}) {
  const viewer = await getViewer();
  return (
    <>
      <PublicHeader signedIn={!!viewer} />
      <main id="main" className="mx-auto max-w-[1100px] px-4 pb-6 pt-8 sm:px-6 sm:pt-12">
        <div
          role="note"
          className="flex items-start gap-3 rounded-2xl border border-saffron/40 bg-saffron-soft px-4 py-3 text-[15px]"
          data-testid="legal-draft-banner"
        >
          <FileWarning size={20} className="mt-0.5 shrink-0 text-saffron" aria-hidden />
          <p>
            <strong>Draft — to be reviewed by a legal professional before launch.</strong>{" "}
            This is a plain-English working draft for a prototype. It is not legal advice and may change before the service launches.
          </p>
        </div>
        <LegalTranslationNotice />

        <header className="mt-8 max-w-3xl">
          <p className="card-tab">{kicker}</p>
          <h1 className="mt-2 text-4xl font-extrabold sm:text-5xl">{title}</h1>
          <div className="mt-4 text-[17px] leading-relaxed text-ink/85">{intro}</div>
          <p className="mt-3 font-mono text-[12px] uppercase tracking-[.1em] text-muted">Draft version · last edited {updated}</p>
        </header>

        {summary && <div className="mt-8">{summary}</div>}

        <div className="mt-10 grid gap-10 lg:grid-cols-[230px_1fr]">
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <nav aria-label="On this page" className="card p-4">
              <p className="card-tab mb-2">On this page</p>
              <ol className="space-y-0.5 text-[14.5px]">
                {sections.map((s, i) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`} className="flex min-h-[36px] items-baseline gap-2 rounded-lg px-2 py-1.5 text-muted hover:bg-sunken hover:text-ink">
                      <span className="font-mono text-[11px] text-muted">{String(i + 1).padStart(2, "0")}</span>
                      <span>{s.title}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
            <nav aria-label="Other policies" className="mt-4 px-1">
              <p className="card-tab mb-1">Other policies</p>
              <ul>
                {OTHERS.filter((o) => o.href !== current).map((o) => (
                  <li key={o.href}>
                    <Link href={o.href} className="flex min-h-[40px] items-center text-[15px] font-semibold text-teal hover:underline">
                      {o.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>

          <article className="min-w-0 space-y-10">
            {sections.map((s, i) => (
              <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="scroll-mt-24">
                <div className="flex items-baseline gap-3 border-b border-line pb-2">
                  <span className="font-mono text-[12px] font-bold text-coral">§{i + 1}</span>
                  <h2 id={`${s.id}-h`} className="text-2xl font-bold">{s.title}</h2>
                </div>
                <div className="legal-body mt-4 space-y-3 text-[16px] leading-relaxed text-ink/90 [&_a]:font-semibold [&_a]:text-teal [&_a:hover]:underline [&_li]:pl-1 [&_strong]:text-ink [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
                  {s.body}
                </div>
              </section>
            ))}
          </article>
        </div>
      </main>
      <PublicFooter />
    </>
  );
}

/** A clearly-marked gap the legal reviewer must fill. */
export function Placeholder({ children }: { children: React.ReactNode }) {
  return <span className="rounded-md border border-dashed border-coral/60 bg-coral-soft px-1.5 py-0.5 font-mono text-[13px] text-coral">[{children}]</span>;
}
