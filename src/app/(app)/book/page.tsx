import { redirect } from "next/navigation";
import { BookPage } from "@/components/books/BookPage";
import { getViewer, isAdmin } from "@/lib/auth/session";

export const metadata = { title: "Book page" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; s?: string; t?: string }> }) {
  if (!isAdmin(await getViewer())) redirect("/dashboard");
  const sp = await searchParams;
  return <BookPage q={String(sp.q ?? "").slice(0, 200)} s={String(sp.s ?? "").slice(0, 600)} t={String(sp.t ?? "").slice(0, 80)} />;
}
