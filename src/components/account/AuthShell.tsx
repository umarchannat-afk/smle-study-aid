import Link from "next/link";
import { PublicHeader } from "@/components/public/PublicHeader";
import { PublicFooter } from "@/components/public/PublicFooter";

/** Two-column page frame for sign-in / sign-up: form card on the left, context on the right. */
export function AuthShell({
  kicker,
  title,
  lead,
  form,
  aside,
  signedInAs,
}: {
  kicker: string;
  title: string;
  lead: React.ReactNode;
  form: React.ReactNode;
  aside: React.ReactNode;
  signedInAs?: string | null;
}) {
  return (
    <>
      <PublicHeader signedIn={!!signedInAs} />
      <main id="main" className="mx-auto grid max-w-[1100px] gap-8 px-4 pb-6 pt-8 sm:px-6 sm:pt-12 lg:grid-cols-[1fr_0.95fr] lg:gap-12">
        <section aria-labelledby="auth-h" className="min-w-0">
          <div className="card relative overflow-hidden p-5 sm:p-8">
            <div className="absolute inset-y-0 left-0 w-1.5 bg-teal" aria-hidden />
            <p className="card-tab">{kicker}</p>
            <h1 id="auth-h" className="mt-2 text-3xl font-extrabold sm:text-4xl">{title}</h1>
            <div className="mt-2 text-[15.5px] text-muted">{lead}</div>
            {signedInAs && (
              <div className="mt-5 rounded-xl bg-teal-soft px-4 py-3 text-[14.5px]" role="status">
                You&apos;re already signed in as <strong>{signedInAs}</strong>.{" "}
                <Link href="/dashboard" className="font-semibold text-teal underline">Go to your dashboard</Link>
              </div>
            )}
            <div className="mt-6">{form}</div>
          </div>
        </section>
        <aside className="min-w-0">{aside}</aside>
      </main>
      <PublicFooter />
    </>
  );
}
