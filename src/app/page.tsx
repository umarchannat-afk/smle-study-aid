import type { Metadata } from "next";
import { getViewer } from "@/lib/auth/session";
import { PublicHeader } from "@/components/public/PublicHeader";
import { PublicFooter } from "@/components/public/PublicFooter";
import { Landing } from "@/components/tour/Landing";

// Previous landing pages are kept in backups/landing-page.*.tsx.bak
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: "Med Nexus SMLE Aid — every lecture, a complete study guide" },
  description: "Upload a lecture and get slide explanations, revision sheets, animated diagrams, games, flashcards, MCQs, clinical cases and an AI tutor — free, private, in English or Arabic.",
};

export default async function LandingPage() {
  const viewer = await getViewer();
  return <><PublicHeader signedIn={!!viewer} /><Landing signedIn={!!viewer} /><PublicFooter /></>;
}
