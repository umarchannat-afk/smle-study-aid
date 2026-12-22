import Link from "next/link";
import { Uploader } from "@/components/upload/Uploader";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { requireViewer, canUpload } from "@/lib/auth/session";

export const metadata = { title: "Upload Lecture" };
export const dynamic = "force-dynamic";

export default async function UploadPage() {
  const v = await requireViewer();
  if (!canUpload(v.user)) return (
    <div className="mx-auto max-w-xl space-y-4 py-10 text-center">
      <h1 className="font-display text-2xl font-bold">Lecture uploads are paused</h1>
      <p className="text-muted">The free AI allowance is shared, so new uploads are switched off for now. Every lecture already in the app is fully available: slides, summaries, MCQs, flashcards, cases and the tutor.</p>
      <Link href="/lectures" className="btn btn-primary">Open the lectures</Link>
    </div>
  );
  return (
    <div className="space-y-5">
      <SectionHeader kicker="Upload lecture" title="Turn a lecture into a complete study guide">
        Every page is read — text, bullet points, tables and diagram labels, plus bold, underlined, coloured and highlighted terms with their slide numbers. Review the extraction before generating.
      </SectionHeader>
      <Uploader />
    </div>
  );
}
