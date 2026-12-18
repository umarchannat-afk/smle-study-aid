import type { Metadata } from "next";
import { PublicHeader } from "@/components/public/PublicHeader";
import { PublicFooter } from "@/components/public/PublicFooter";
import { Landing } from "@/components/tour/Landing";

export const metadata: Metadata = {
  title: { absolute: "Med Nexus SMLE Aid — every lecture, a complete study guide" },
  description: "Public hackathon edition: explore every Med Nexus study tool with a prepared synthetic lecture, in English or Arabic.",
};

export default function LandingPage() {
  return <><PublicHeader /><Landing signedIn={false} /><PublicFooter /></>;
}
