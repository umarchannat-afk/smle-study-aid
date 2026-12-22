/** Pages that work without a key or a lecture. */
import { DemoIntro } from "@/app/demo/DemoIntro";
import { SampleLecture } from "@/app/demo/SampleLecture";
import { PatientRoom } from "@/components/patient-room/PatientRoom";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { useLocale } from "@/components/i18n/LocaleProvider";

export function SamplePage() {
  return <div className="space-y-6"><DemoIntro /><div id="sample-tools" className="scroll-mt-24 space-y-5"><SampleLecture /></div></div>;
}
export function PatientRoomPage() {
  const { t } = useLocale();
  return <div className="space-y-5"><SectionHeader kicker={t("Practice")} title={t("Arabic Patient Room")}>{t("Your patient speaks Arabic. Your note is in English. See what gets lost on the way.")}</SectionHeader><PatientRoom /></div>;
}
