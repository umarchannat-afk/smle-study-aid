import type { Metadata } from "next";
import Link from "next/link";
import { CircleDollarSign } from "lucide-react";
import { LegalPage, Placeholder, type LegalSection } from "@/components/public/LegalPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Refunds (draft)",
  description: "Refunds for Umar Channa's SMLE Study Aid. Billing is a demonstration today, so nothing is charged. A proposed future policy is shown and clearly marked as a proposal.",
};

function Proposal({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-plum/50 bg-plum-soft/50 p-4 sm:p-5">
      <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-plum-soft px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase tracking-[.1em] text-plum">
        Proposal · not in effect
      </p>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

const sections: LegalSection[] = [
  {
    id: "now",
    title: "Today: nothing is charged",
    body: (
      <>
        <p>
          Billing on this site is a <strong>demonstration</strong>. When you choose a plan, no money is charged and no card or bank details are requested. The invoices you see in{" "}
          <Link href="/settings#plan">Settings → Plan &amp; billing</Link> are labelled &ldquo;demonstration invoice — no money charged&rdquo;.
        </p>
        <p>Because no payment is taken, there is nothing to refund at the moment.</p>
      </>
    ),
  },
  {
    id: "monthly",
    title: "Proposed: monthly plans (Basic and Advanced)",
    body: (
      <Proposal>
        <ul>
          <li>Cancel at any time from Settings. Cancellation takes effect at the end of the current billing period and you keep access until then.</li>
          <li>Partial months are normally not refunded once a period has started, except where the law requires it.</li>
          <li>
            If you ask within <Placeholder>N</Placeholder> days of your <strong>first</strong> payment and have used no more than <Placeholder>N</Placeholder> lecture generations, we would refund that
            payment in full.
          </li>
          <li>Downgrading never deletes your flashcard or QBank progress.</li>
        </ul>
      </Proposal>
    ),
  },
  {
    id: "lifetime",
    title: "Proposed: Student Lifetime",
    body: (
      <Proposal>
        <ul>
          <li>
            Refund requests within <Placeholder>N</Placeholder> days of purchase would be accepted if no more than <Placeholder>N</Placeholder> lecture generations have been used.
          </li>
          <li>Lifetime access includes fair-use monthly AI allowances. Reaching an allowance is not a reason for a refund.</li>
          <li>
            If the service closes permanently, how remaining lifetime value is handled is still to be decided. <Placeholder>Policy to be decided before launch</Placeholder>
          </li>
        </ul>
      </Proposal>
    ),
  },
  {
    id: "errors",
    title: "Proposed: billing mistakes",
    body: (
      <Proposal>
        <p>Duplicate charges, or charges after a cancellation took effect, would be refunded in full once confirmed.</p>
      </Proposal>
    ),
  },
  {
    id: "how",
    title: "How to ask for a refund (once payments are live)",
    body: (
      <>
        <p>
          Email <Placeholder>billing contact to be added</Placeholder> from your account email address, and include the invoice ID shown in Settings. We would aim to reply within{" "}
          <Placeholder>N</Placeholder> working days. Refunds would go back to the original payment method through the payment provider.
        </p>
        <p>Nothing in this policy limits any rights you have under consumer-protection law.</p>
      </>
    ),
  },
];

export default function RefundsPage() {
  return (
    <LegalPage
      kicker="Policies · Refunds"
      title="Refunds"
      current="/refunds"
      updated="26 Nov 2026"
      intro={<p>Payments are not live yet. This page explains what that means today and shows the refund policy we are proposing for later.</p>}
      summary={
        <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-teal-soft text-teal"><CircleDollarSign size={24} aria-hidden /></span>
          <div>
            <p className="card-tab">Status right now</p>
            <p className="mt-0.5 text-lg font-bold">Demonstration billing: $0 charged, no card details requested.</p>
            <p className="mt-1 text-[14.5px] text-muted">
              Anything marked <span className="font-semibold text-plum">Proposal · not in effect</span> below is a proposal for when real payments launch. It doesn&apos;t apply yet.
            </p>
          </div>
        </div>
      }
      sections={sections}
    />
  );
}
