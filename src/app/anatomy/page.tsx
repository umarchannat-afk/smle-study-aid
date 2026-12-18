import type { Metadata } from "next";
import { PublicHeader } from "@/components/public/PublicHeader";
import { PublicFooter } from "@/components/public/PublicFooter";
import { Demo3DShowcase } from "../demo/Demo3DShowcase";

const description = "Explore six body systems in interactive 3D: rotate, zoom, tap any structure for its name and a key fact, and quiz yourself. English and Arabic labels. No account needed.";
export const metadata: Metadata = {
  title: "3D Anatomy",
  description,
  openGraph: { title: "MedNexus 3D Anatomy", description, type: "website" },
};

/** Public 3D anatomy page (header link "3D Anatomy"): the body-system models; each viewer loads only when opened. */
export default function AnatomyPage() {
  return <><PublicHeader /><main id="main" className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-10">
    <Demo3DShowcase />
  </main><PublicFooter /></>;
}
