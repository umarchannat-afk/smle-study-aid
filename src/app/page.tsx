import type { Metadata } from "next";
import { getViewer } from "@/lib/auth/session";
import { Landing } from "@/components/tour/Landing";
import { PublicHeader } from "@/components/public/PublicHeader";
import { PublicFooter } from "@/components/public/PublicFooter";
import { trialAvailability } from "@/lib/beta";

export const dynamic = "force-dynamic";
const title = "Med Nexus — Your medical lectures. Reimagined.";
const description = "Turn medical lectures into clear explanations, interactive visuals, active recall and exam-focused revision for SMLE and medical school. Try the live demo — no sign-up.";
export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/", languages: { en: "/", ar: "/ar", "x-default": "/" } },
  openGraph: { type: "website", siteName: "Med Nexus", title, description, url: "/", locale: "en_US", alternateLocale: ["ar_SA"] },
  twitter: { card: "summary_large_image", title, description },
};

export default async function HomePage() {
  const viewer = await getViewer();
  const signedIn = !!viewer;
  void trialAvailability();
  return <><PublicHeader signedIn={signedIn} /><Landing signedIn={signedIn} /><PublicFooter /></>;
}
