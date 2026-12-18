import type { Metadata } from "next";
import { Lock, Send, ShieldOff, Trash2 } from "lucide-react";
import { LegalPage, Placeholder, type LegalSection } from "@/components/public/LegalPage";


export const metadata: Metadata = {
  title: "Privacy notice (draft)",
  description:
    "How the Med Nexus free guest trial reads lecture text, uses third-party AI after consent, and keeps or deletes guest study guides.",
};

const KEY = [
  { icon: Lock, title: "Private guest guide", text: "Your guide is tied to a signed browser cookie and is not listed publicly." },
  { icon: Send, title: "AI uses third parties", text: "After your consent, extracted text may be sent to Google Gemini and, if needed, Groq." },
  { icon: ShieldOff, title: "No patient data", text: "Never send material that identifies a patient or contains confidential clinical information." },
  { icon: Trash2, title: "Delete or expire", text: "Delete the guide yourself, or it is automatically removed after about 48 hours." },
];

const sections: LegalSection[] = [
  {
    id: "collect",
    title: "What we collect",
    body: (
      <ul>
        <li><strong>Lecture text:</strong> text extracted in your browser, page numbers, emphasis and study material generated from that text. The original file is not uploaded or stored by the guest trial.</li>
        <li><strong>Guest session:</strong> a random guest identifier in a signed, httpOnly cookie, plus the lecture and expiry times needed to return to your guide.</li>
        <li><strong>Abuse prevention:</strong> your network IP is used for the daily free-trial limit. The stored IP counter key is HMAC-hashed.</li>
        <li><strong>Service counters:</strong> aggregate daily counts for trial starts, AI calls and tutor requests. Provider/model details are kept in server-side generation records and are not shown as public product badges.</li>
      </ul>
    ),
  },
  {
    id: "device",
    title: "Cookies and your device",
    body: (
      <>
        <ul>
          <li>A signed, httpOnly guest cookie lets this browser return to its own study guide. It is not an account login.</li>
          <li>The upload and OCR run in your browser. The source file and OCR images are not sent to our server; extracted text is sent only after you accept the notice and start generation.</li>
          <li>On-device OCR may download its software and English language data from a content delivery service. That download does not contain your lecture image, though the delivery service can receive ordinary connection data such as your IP address.</li>
        </ul>
        <p>The guest trial does not use advertising cookies or third-party analytics trackers. Cloudflare Turnstile is used for bot protection when a guide is started.</p>
      </>
    ),
  },
  {
    id: "private",
    title: "Your lectures are private by default",
    body: (
      <>
        <p>
          A guest guide can be retrieved only with its signed browser cookie and guide ID. It is not listed publicly, shared with other students, or used in the prepared demo.
        </p>
        <p>
          Service operators can technically access text stored in the guest database while it is retained. We do not include your name or email with lecture text because the guest trial does not ask for either.
        </p>
      </>
    ),
  },
  {
    id: "ai",
    title: "Third-party AI processing (Google Gemini and Groq)",
    body: (
      <>
        <p>
          The free guest trial uses live AI to generate study material from your extracted lecture text. Before upload, you must actively agree to the processing notice shown on the trial page. If you do not agree, the text is not sent for generation.
        </p>
        <p>When live AI generation is enabled:</p>
        <ul>
          <li>
            the <strong>extracted text of your lecture</strong> (with page numbers and emphasized terms) is sent to <strong>Google Gemini</strong>; if that route is unavailable or rate-limited, the service may send text to <strong>Groq</strong> as a backup;
          </li>
          <li>scanned English pages are recognized by OCR on your device. OCR images are not uploaded; extracted text may then be sent to the AI provider after your consent;</li>
          <li>live tutor questions are sent with lecture text to the same available AI service. The tutor has a per-lecture free-use limit.</li>
        </ul>
        <p>
          Google and Groq process requests under their own terms and privacy policies. Free-tier providers may use submitted content under their applicable terms. We do not send your name or email address with lecture content. The site operator controls the API accounts and must keep them on free, non-billed plans for this trial.
        </p>
      </>
    ),
  },
  {
    id: "patients",
    title: "No patient data",
    body: (
      <>
        <p>
          The study aid is not designed to hold health information about real people. <strong>Do not upload</strong> slides that include patient names, faces or identifying photos,
          medical record numbers, dates of birth, or any other detail that could identify a patient. Remove or blur them before uploading.
        </p>
        <p>If you notice that something identifying was uploaded by mistake, delete that lecture straight away from My Lectures.</p>
      </>
    ),
  },
  {
    id: "use",
    title: "How we use your data",
    body: (
      <ul>
        <li>to run your account and give you the features of your plan;</li>
        <li>to generate, store and show your study material and progress;</li>
        <li>to enforce plan allowances and keep AI costs within a budget;</li>
        <li>to review and fix errors you report in the study material.</li>
      </ul>
    ),
  },
  {
    id: "delete",
    title: "Deleting and exporting your data",
    body: (
      <>
        <ul>
          <li>
            <strong>Delete a guide:</strong> use Delete on the guide page. This removes that guide and its generated sections from the database.
          </li>
          <li>
            <strong>Cookie:</strong> deleting a guide does not automatically remove the signed guest cookie or daily anti-abuse counters from the service.
          </li>
          <li>
            <strong>Expiry:</strong> guest guides and their generated sections are automatically deleted after about 48 hours.
          </li>
        </ul>
        <p>
          The trial does not currently offer account signup, an account-based export, or cross-device recovery. Clearing your browser cookie removes your return path, but the server-side guide remains until you delete it or it expires.
        </p>
      </>
    ),
  },
  {
    id: "security",
    title: "Security",
    body: (
      <p>
        Guest sessions are signed, lecture access is checked against the guest cookie, Turnstile helps limit automated abuse, and trial quotas are applied on the server. The service stores extracted text and generated material in Cloudflare D1 for the stated short retention period.
      </p>
    ),
  },
  {
    id: "rights",
    title: "Your rights and changes to this notice",
    body: (
      <>
        <p>
          You can ask to access, correct, export or delete your personal data. We intend to follow applicable data-protection law, including Saudi Arabia&apos;s Personal Data Protection Law
          (PDPL). <Placeholder>Applicable laws, legal basis and data-controller details to be confirmed by legal review</Placeholder>
        </p>
        <p>If this notice changes in a meaningful way, we will show a notice in the app before the change applies.</p>
      </>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      kicker="Policies · Privacy"
      title="Privacy notice"
      current="/privacy"
      updated="28 Nov 2026"
      intro={<p>What we collect, why, who else sees it, and how to delete it, written in plain English.</p>}
      summary={
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {KEY.map((k) => {
            const Icon = k.icon;
            return (
              <li key={k.title} className="card p-4">
                <span className="grid size-9 place-items-center rounded-xl bg-teal-soft text-teal"><Icon size={18} aria-hidden /></span>
                <h2 className="mt-3 text-[16.5px] font-bold">{k.title}</h2>
                <p className="mt-1 text-[14.5px] text-muted">{k.text}</p>
              </li>
            );
          })}
        </ul>
      }
      sections={sections}
    />
  );
}
