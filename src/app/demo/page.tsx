import type { Metadata } from "next";


import { getViewer } from "@/lib/auth/session";
import { SampleLecture } from "./SampleLecture";
import { DemoIntro } from "./DemoIntro";
import { PublicHeader } from "@/components/public/PublicHeader";
import { PublicFooter } from "@/components/public/PublicFooter";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Demo lecture" };

export default async function DemoPage() {
  const viewer = await getViewer();
  return <><PublicHeader signedIn={!!viewer} /><main id="main" className="mx-auto max-w-[1100px] space-y-6 px-4 py-8 sm:py-12">
    <DemoIntro />
    <div id="sample-tools" className="space-y-5 scroll-mt-24"><SampleLecture /></div>
  </main><PublicFooter /></>;
}
