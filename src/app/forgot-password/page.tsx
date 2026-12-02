import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/account/AuthShell";
import { ForgotPasswordForm } from "@/components/account/AccountEmailForms";

export const metadata: Metadata = { title: "Reset password", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      kicker="Account · Password"
      title="Forgot your password?"
      lead={<>Enter the email you signed up with and we will send a reset link. <Link href="/login" className="font-semibold text-teal hover:underline">Back to sign in</Link>.</>}
      form={<ForgotPasswordForm />}
      aside={null}
    />
  );
}
