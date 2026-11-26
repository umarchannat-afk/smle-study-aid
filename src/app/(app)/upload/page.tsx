import { Uploader } from "@/components/upload/Uploader";
import { SectionHeader } from "@/components/ui/SectionHeader";

export const metadata = { title: "Upload Lecture" };

export default function UploadPage() {
  return (
    <div className="space-y-5">
      <SectionHeader kicker="Upload lecture" title="Turn a lecture into a complete study guide">
        Every page is read — text, bullet points, tables and diagram labels, plus bold, underlined, coloured and highlighted terms with their slide numbers. Review the extraction before generating.
      </SectionHeader>
      <Uploader />
    </div>
  );
}
