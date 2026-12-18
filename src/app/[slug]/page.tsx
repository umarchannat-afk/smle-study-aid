import type { Metadata } from "next";
import { PublicHeader } from "@/components/public/PublicHeader";
import { PublicFooter } from "@/components/public/PublicFooter";
import { LiveOnly } from "./LiveOnly";

// App screens that need an account and live AI. The public hackathon edition explains this honestly.
const SLUGS = ["dashboard", "lectures", "revision", "atlas", "games", "flashcards", "qbank", "clinical", "tutor", "settings", "progress", "keywords", "weaknesses", "smle", "connect", "login", "signup", "onboarding", "admin"];
export const dynamicParams = false;
export function generateStaticParams() { return SLUGS.map((slug) => ({ slug })); }
export const metadata: Metadata = { title: "Live edition only" };

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <><PublicHeader /><LiveOnly slug={slug} /><PublicFooter /></>;
}
