import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/account/AuthShell";

export const metadata: Metadata = { title: "Email verification", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const ok = (await searchParams).status === "ok";
  return (
    <AuthShell
      kicker="Account · Email"
      title={ok ? "Email confirmed" : "This link did not work"}
      lead={ok ? <span data-testid="verify-ok">Thank you. Your email address is verified.</span> : <span data-testid="verify-invalid">The link is invalid, already used or expired (links last 24 hours). Sign in and use “Send the link again” on your dashboard.</span>}
      form={<Link href="/dashboard" className="btn btn-primary w-full">Go to your dashboard</Link>}
      aside={null}
    />
  );
}
