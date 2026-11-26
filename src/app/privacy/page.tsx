import type { Metadata } from "next";
import Link from "next/link";
import { Lock, Send, ShieldOff, Trash2 } from "lucide-react";
import { LegalPage, Placeholder, type LegalSection } from "@/components/public/LegalPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Privacy notice (draft)",
  description:
    "How Umar Channa's SMLE Study Aid handles your account, lectures and progress: lectures are private by default, live AI generation uses Anthropic when enabled, and you can delete your data.",
};

const KEY = [
  { icon: Lock, title: "Lectures are private by default", text: "Your uploads and the study sets made from them are visible only to your account." },
  { icon: Send, title: "Live AI uses a third party", text: "When live AI generation is switched on, extracted lecture text is sent to Anthropic to produce your material." },
  { icon: ShieldOff, title: "No patient data", text: "Never upload anything that could identify a real patient. Remove it from slides first." },
  { icon: Trash2, title: "You can delete", text: "Delete any lecture from My Lectures, and delete your account from Settings." },
];

const sections: LegalSection[] = [
  {
    id: "collect",
    title: "What we collect",
    body: (
      <ul>
        <li><strong>Account details:</strong> your name, email address and password. Passwords are stored only as a salted scrypt hash, never in plain text.</li>
        <li><strong>Study profile:</strong> the answers you give during onboarding (country, university, programme, year, semester, subjects, exam goals and language preference).</li>
        <li><strong>Lectures:</strong> the files you upload, the text extracted from them, and the study material generated from them.</li>
        <li><strong>Progress:</strong> activity scores, answers to questions, flashcard review history and schedule, XP and minutes studied.</li>
        <li><strong>Usage records:</strong> for each AI generation or live tutor message, the number of tokens used, the estimated cost, the model and whether it succeeded.</li>
        <li><strong>Things you send us:</strong> correction reports about study material, and waitlist sign-ups (your email and an optional note).</li>
        <li><strong>Demonstration billing records:</strong> which plan you chose and a demonstration invoice. No card or bank details are requested or stored.</li>
      </ul>
    ),
  },
  {
    id: "device",
    title: "Cookies and your device",
    body: (
      <>
        <ul>
          <li>One essential, httpOnly session cookie keeps you signed in. It is signed so it can&apos;t be tampered with.</li>
          <li>Your browser&apos;s local storage keeps your display preferences (theme, reduced motion, sound) and an offline copy of your progress, which is synced to your account.</li>
        </ul>
        <p>This prototype does not use advertising cookies or third-party analytics trackers.</p>
      </>
    ),
  },
  {
    id: "private",
    title: "Your lectures are private by default",
    body: (
      <>
        <p>
          Lectures you upload are linked to your account and shown only to you. They are not shared with other students, used in public demos, or published.
        </p>
        <p>
          Administrators of the service see aggregated records such as usage counts, AI costs and the correction reports you choose to send. The admin dashboard does not list
          other students&apos; uploads. People who operate the server could technically access stored files; we will only do so to fix a problem you report, or where the law requires it.
        </p>
      </>
    ),
  },
  {
    id: "ai",
    title: "Third-party AI processing (Anthropic)",
    body: (
      <>
        <p>
          Some lectures come with study material that was prepared in advance. For your own uploads, the service can run <strong>live AI generation</strong>. Live generation is only
          active when the operator has switched it on.
        </p>
        <p>When live AI generation is enabled:</p>
        <ul>
          <li>
            the <strong>extracted text of your lecture</strong> (with page numbers and the terms that were bold, underlined or coloured) is sent to <strong>Anthropic</strong>, the AI provider,
            to generate your study set;
          </li>
          <li>for scanned pages that have no selectable text, an image of that page may be sent so it can be transcribed;</li>
          <li>live tutor messages are sent to Anthropic together with the relevant excerpts of the lecture you are studying.</li>
        </ul>
        <p>
          Anthropic processes this data under its own commercial terms and privacy policy. We do not send your name or email address with lecture content.
          <Placeholder>Data-processing terms and retention period with the AI provider to be confirmed</Placeholder>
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
            <strong>Delete a lecture:</strong> in <Link href="/lectures">My Lectures</Link>, delete any lecture you uploaded. This removes the file and all material generated from it.
          </li>
          <li>
            <strong>Delete your account:</strong> in <Link href="/settings">Settings → Data</Link>. This removes your account, study profile, subscription record, saved progress and usage records.
          </li>
          <li>
            <strong>Export your progress:</strong> in Settings → Data, download your saved progress as a JSON file.
          </li>
        </ul>
        <p>
          Known gap in this prototype: deleting your account does <strong>not yet</strong> remove uploaded lecture files, demonstration invoices, correction reports or waitlist entries automatically.
          Delete your lectures first, and contact us to remove the rest. <Placeholder>Contact address to be added before launch</Placeholder>
        </p>
      </>
    ),
  },
  {
    id: "security",
    title: "Security",
    body: (
      <p>
        Passwords are hashed, sessions are signed, and every plan feature is checked on the server. This prototype stores data in a file on the server rather than production-grade
        infrastructure, so please don&apos;t upload anything you would not want stored on a test system.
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
      updated="26 Nov 2026"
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
