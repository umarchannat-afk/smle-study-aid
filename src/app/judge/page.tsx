import type { Metadata } from "next";
import { getViewer } from "@/lib/auth/session";
import { PublicHeader } from "@/components/public/PublicHeader";
import { PublicFooter } from "@/components/public/PublicFooter";
import { LocalizedText } from "@/components/i18n/LocalizedText";
import { JudgePath } from "@/components/patient-room/JudgePath";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "3-minute tour", robots: { index: false } };

export default async function JudgePage() {
  const viewer = await getViewer();
  return <><PublicHeader signedIn={!!viewer} /><main id="main" className="mx-auto max-w-[1100px] space-y-5 px-4 py-8 sm:py-10">
    <h1 className="font-display text-3xl font-extrabold sm:text-4xl"><LocalizedText source="Med Nexus in 3 minutes" /></h1>
    <JudgePath />
  </main><PublicFooter /></>;
}
