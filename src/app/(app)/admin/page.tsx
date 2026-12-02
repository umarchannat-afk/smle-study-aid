import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { isAdmin, requireViewer } from "@/lib/auth/session";
import { AdminDashboard } from "@/components/admin/AdminDashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminPage() {
  const v = await requireViewer("/admin");
  if (!isAdmin(v)) {
    return (
      <div className="mx-auto max-w-xl pt-6" data-testid="admin-forbidden">
        <div className="card p-6 sm:p-8">
          <span className="grid size-12 place-items-center rounded-2xl bg-coral-soft text-coral"><ShieldAlert size={24} aria-hidden /></span>
          <p className="card-tab mt-4">Error 403 · Forbidden</p>
          <h1 className="mt-1 text-3xl font-bold">Administrators only</h1>
          <p className="mt-2 text-[15.5px] text-muted">
            You&apos;re signed in as {v.user.email}, which doesn&apos;t have administrator access. No admin data was loaded.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/dashboard" className="btn btn-primary">Back to your dashboard</Link>
            <Link href="/settings" className="btn btn-ghost">Settings</Link>
          </div>
        </div>
      </div>
    );
  }
  return <AdminDashboard adminEmail={v.user.email} allowReset={process.env.NODE_ENV === "development"} />;
}
