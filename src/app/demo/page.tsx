import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, ShieldAlert } from "lucide-react";
import { getViewer } from "@/lib/auth/session";
import { listLectures } from "@/lib/content/store";
import { PublicHeader } from "@/components/public/PublicHeader";
import { PublicFooter } from "@/components/public/PublicFooter";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Demo lecture" };

export default async function DemoPage() {
  const viewer = await getViewer();
  const demos = listLectures(null).filter((x) => x.public);
  return <><PublicHeader signedIn={!!viewer} /><main id="main" className="mx-auto min-h-[60vh] max-w-[900px] px-4 py-14 sm:px-6">
    <p className="card-tab">Interactive lecture demo</p><h1 className="mt-2 text-4xl font-bold">Explore a prepared study guide</h1>
    {demos.length ? <div className="mt-6 grid gap-3">{demos.map((d) => <Link key={d.id} className="card flex items-center justify-between gap-4 p-5 hover:border-teal" href={`/lectures/${d.id}`}><span><span className="block text-xl font-bold">{d.title}</span><span className="text-sm text-muted">{d.subject} · {d.pageCount} pages</span></span><ArrowRight /></Link>)}</div> : <section className="card mt-6 p-6" role="status"><span className="grid size-11 place-items-center rounded-xl bg-saffron-soft text-saffron"><ShieldAlert size={22} /></span><h2 className="mt-4 text-xl font-bold">No public sample lecture is configured</h2><p className="mt-2 text-muted">The prepared lectures currently in this workspace contain private course material, so they are not shown on this public demo page. Sign in to study lectures in your account, or create an account to upload your own.</p><div className="mt-4 flex flex-wrap gap-2">{viewer ? <Link className="btn btn-primary" href="/lectures">Open my lectures <ArrowRight size={15} /></Link> : <><Link className="btn btn-primary" href="/login">Sign in</Link><Link className="btn btn-ghost" href="/signup"><BookOpen size={15} /> Create an account</Link></>}</div></section>}
  </main><PublicFooter /></>;
}
