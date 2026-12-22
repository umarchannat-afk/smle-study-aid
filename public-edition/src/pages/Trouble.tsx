import Link from "next/link";
import { useSay } from "../say";

export function NotFoundPage() {
  const say = useSay();
  return (
    <div className="card mx-auto max-w-xl space-y-3 p-6 text-center" data-testid="not-found">
      <h1 className="font-display text-2xl font-bold">{say("This page is not in your library", "هذه الصفحة ليست في مكتبتك")}</h1>
      <p className="text-muted">{say("Lectures are saved only in the browser where they were made. To study one here, ask for the guide file and open it under My Lectures.", "تُحفظ المحاضرات في المتصفح الذي أُنشئت فيه فقط. لدراستها هنا، اطلب ملف الدليل وافتحه من صفحة محاضراتي.")}</p>
      <Link href="/lectures" className="btn btn-primary">{say("My Lectures", "محاضراتي")}</Link>
    </div>
  );
}
export function Trouble({ error }: { error: Error }) {
  const say = useSay();
  const updated = /dynamically imported module|importing a module|Failed to fetch/i.test(error.message);
  return (
    <div className="card mx-auto max-w-xl space-y-3 p-6 text-center" role="alert" data-testid="trouble">
      <h1 className="font-display text-2xl font-bold">{updated ? say("This page could not be loaded", "تعذّر تحميل هذه الصفحة") : say("Something went wrong on this page", "حدث خطأ في هذه الصفحة")}</h1>
      <p className="text-muted">{updated ? say("You may be offline, or there is a new version. Reload to continue.", "قد تكون غير متصل بالإنترنت، أو صدر إصدار جديد. أعد التحميل للمتابعة.") : say("Your library is safe. Reload the page to continue.", "مكتبتك بأمان. أعد تحميل الصفحة للمتابعة.")}</p>
      <div className="flex justify-center gap-2"><button className="btn btn-primary" onClick={() => location.reload()}>{say("Reload", "أعد التحميل")}</button><Link href="/lectures" className="btn btn-ghost">{say("My Lectures", "محاضراتي")}</Link></div>
      <p className="text-xs text-muted" dir="ltr">{error.message.slice(0, 200)}</p>
    </div>
  );
}
