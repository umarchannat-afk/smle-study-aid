import { requireViewer, publicUser } from "@/lib/auth/session";
import { ViewerProvider } from "@/components/shell/ViewerContext";
import { AppShell } from "@/components/shell/AppShell";
import { FeedbackButton } from "@/components/shell/FeedbackButton";
import { readDB } from "@/lib/db/store";

export const dynamic = "force-dynamic";
// private application pages are never indexed
export const metadata = { robots: { index: false, follow: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const v = await requireViewer();
  const notice = readDB().announcements.filter((a) => a.active).slice(-1)[0];
  return (
    <ViewerProvider user={publicUser(v)}>
      <AppShell>
        {notice && <div className="mb-4 rounded-xl border border-line bg-saffron-soft px-4 py-2 text-sm" role="status">📣 {notice.text}</div>}
        {children}
        <FeedbackButton />
      </AppShell>
    </ViewerProvider>
  );
}
