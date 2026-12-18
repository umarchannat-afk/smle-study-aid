import type { Metadata } from "next";
import { PublicHeader } from "@/components/public/PublicHeader";
import { PublicFooter } from "@/components/public/PublicFooter";
import { DemoHero } from "./DemoHero";
import { DemoLecture } from "./DemoLecture";

const description = "Explore a real 30-slide Microbiology lecture as a complete MedNexus study guide: slide-by-slide explanations, 10 revision formats, 35 MCQs, 8 clinical cases, 40 flashcards, animations and games. No account needed.";
export const metadata: Metadata = {
  title: "Live demo · Gastritis & Viral Gastroenteritis",
  description,
  openGraph: { title: "MedNexus live demo: one lecture, a complete study guide", description, type: "website" },
};

/** Public product demo: one pre-generated lecture, served as static files. No account, no AI calls, read-only. */
export default function DemoPage() {
  return <><PublicHeader /><main id="main" className="mn-big mn-dock-push mx-auto max-w-[1200px] space-y-8 px-4 py-6 sm:px-6 sm:py-10">
    <DemoHero />
    <div id="lecture" className="scroll-mt-20"><span id="sample-tools" aria-hidden />
      <DemoLecture />
    </div>
  </main><PublicFooter /></>;
}
