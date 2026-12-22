import type { Metadata } from "next";
import { AuthShell } from "@/components/account/AuthShell";
import { ResetPasswordForm } from "@/components/account/AccountEmailForms";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const token = ((await searchParams).token ?? "").slice(0, 100);
  return <AuthShell kicker="Account · Password" title="Choose a new password" lead={<>The link works once and expires after 1 hour. Changing the password signs you out on every device.</>} form={<ResetPasswordForm token={token} />} aside={null} />;
}
