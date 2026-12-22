import type { Metadata } from "next";
import { getViewer } from "@/lib/auth/session";
import { PublicHeader } from "@/components/public/PublicHeader";
import { PublicFooter } from "@/components/public/PublicFooter";
import { LocalizedText } from "@/components/i18n/LocalizedText";
import { PatientRoom } from "@/components/patient-room/PatientRoom";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Arabic Patient Room", description: "Practise with a patient who speaks everyday Saudi Arabic, write the note in English, and see what was lost in translation." };

export default async function PatientRoomPage() {
  const viewer = await getViewer();
  return <><PublicHeader signedIn={!!viewer} /><main id="main" className="mx-auto max-w-[1100px] space-y-5 px-4 py-8 sm:py-10">
    <div>
      <h1 className="font-display text-3xl font-extrabold sm:text-4xl"><LocalizedText source="Arabic Patient Room" /></h1>
      <p className="mt-2 max-w-2xl text-[16px] text-muted"><LocalizedText source="Your patient speaks Arabic. Your note is in English. See what gets lost on the way." /></p>
    </div>
    <PatientRoom />
  </main><PublicFooter /></>;
}
