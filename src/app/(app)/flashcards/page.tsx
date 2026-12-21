import { getViewer, can } from "@/lib/auth/session";
import { hubData } from "@/lib/content/hub";
import { getStudy } from "@/lib/content/store";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { UpgradePanel } from "@/components/ui/Upgrade";
import { FlashcardHub } from "@/components/qbank/FlashcardHub";

export const metadata = { title: "Flashcards" };
export const dynamic = "force-dynamic";

export default async function FlashcardsPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const v = await getViewer();
  const { mode } = await searchParams;
  // Server-side gate: no flashcard data is rendered or sent for plans without the feature.
  if (!can(v, "flashcards.review")) return <div className="space-y-5"><SectionHeader kicker="Flashcards" title="Interactive flashcards" /><UpgradePanel feature="Flashcards" /></div>;
  const h = hubData(v);
  const diagrams = Object.fromEntries(h.lectures.filter((l) => l.ready).map((l) => [l.id, getStudy(l.id, v)?.diagrams ?? []]));
  return (
    <div className="space-y-5">
      <SectionHeader kicker="Flashcards" title="Spaced-repetition flashcards">30–40 cards per lecture, each with two progressive hints that point you toward the reasoning without giving the answer. Scheduled with FSRS; swipe, tap to flip, rate Again/Hard/Good/Easy.</SectionHeader>
      <FlashcardHub lectures={h.lectures.filter((l) => l.ready)} diagrams={diagrams} initialMode={mode} />
    </div>
  );
}
