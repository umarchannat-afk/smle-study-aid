/** Three steps to the student's own free AI key. */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ExternalLink, Eye, EyeOff, KeyRound, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { FreePool } from "@/components/lecture/FreePool";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { aiStatus } from "@/lib/ai/provider";
import { checkKey, forgetKey, hasKey, keyEnd, KEY_PAGE, saveKey, type KeyProblem } from "../key";
import { useSay } from "../say";

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-teal font-display font-bold text-white" aria-hidden>{n}</span>
      <div className="min-w-0 flex-1 pb-6"><h2 className="font-display text-lg font-bold leading-9">{title}</h2>{children}</div>
    </li>
  );
}

export default function KeyPage() {
  const say = useSay();
  const router = useRouter();
  const [key, setKey] = useState("");
  const [show, setShow] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<{ problem: KeyProblem; detail?: string } | null>(null);
  const [change, setChange] = useState(false);
  const on = hasKey();

  const save = async () => {
    const clean = key.replace(/\s+/g, "");
    if (!clean || !agree) return;
    setBusy(true);
    setBad(null);
    const r = await checkKey(clean);
    if (r.ok) {
      await saveKey(clean);
      setKey("");
      setChange(false);
      router.refresh();
    } else setBad({ problem: r.problem ?? "wrong", detail: r.detail });
    setBusy(false);
  };
  const remove = async () => {
    if (!confirm(say("Remove your key from this browser? Your guides stay. You can paste the key again at any time.", "هل تريد إزالة مفتاحك من هذا المتصفح؟ تبقى أدلتك محفوظة، ويمكنك لصق المفتاح مجددًا في أي وقت."))) return;
    await forgetKey();
    router.refresh();
  };
  const problem: Record<KeyProblem, string> = {
    wrong: say("Google does not know this key. Copy it again with the copy button, and check that nothing is missing.", "لا تتعرف Google على هذا المفتاح. انسخه مجددًا بزر النسخ وتأكد أنه كامل."),
    offline: say("Google did not answer. Check your internet connection. A school network or an ad blocker can also block it.", "لم تستجب Google. تحقق من الاتصال بالإنترنت، فقد تحجبها شبكة الكلية أو مانع الإعلانات."),
    region: say("Google does not offer the free plan where you are now. A VPN can also cause this: turn it off and try again.", "لا توفر Google الخطة المجانية في موقعك الحالي. قد يكون السبب شبكة VPN: أوقفها وحاول مجددًا."),
    refused: say("Google refused this key. Create a new one and paste it here.", "رفضت Google هذا المفتاح. أنشئ مفتاحًا جديدًا والصقه هنا."),
  };

  if (on && !change) {
    const google = aiStatus().providers.find((p) => p.id === "gemini");
    return (
      <div className="mx-auto max-w-2xl space-y-5" data-testid="key-on">
        <SectionHeader kicker={say("Your free AI key", "مفتاحك المجاني")} title={say("Free AI is on", "الذكاء الاصطناعي المجاني يعمل")} />
        <div className="card space-y-4 p-5">
          <p className="flex items-start gap-2"><CheckCircle2 size={20} className="mt-0.5 shrink-0 text-ok" /><span>{say(`Your key (it ends in …${keyEnd()}) is saved in this browser only.`, `مفتاحك (ينتهي بـ ${keyEnd()}…) محفوظ في هذا المتصفح فقط.`)}</span></p>
          <FreePool pool={google?.pool} />
          <div className="flex flex-wrap gap-2">
            <Link href="/upload" className="btn btn-primary" data-testid="key-upload">{say("Upload a lecture", "ارفع محاضرة")}</Link>
            <button className="btn btn-ghost" onClick={() => setChange(true)}><KeyRound size={16} /> {say("Use another key", "استخدم مفتاحًا آخر")}</button>
            <button className="btn btn-ghost text-bad" onClick={() => void remove()} data-testid="key-remove"><Trash2 size={16} /> {say("Remove key", "أزل المفتاح")}</button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <SectionHeader kicker={say("Set-up · about 2 minutes", "الإعداد · نحو دقيقتين")} title={say("Get your own free AI key", "احصل على مفتاحك المجاني")}>
        {say("Every student uses their own free allowance from Google. That is why Med Nexus is free, and why nobody else can use up yours.", "يستخدم كل طالب رصيده المجاني من Google. لهذا يبقى Med Nexus مجانيًا، ولا يستطيع أحد استهلاك رصيدك.")}
      </SectionHeader>
      <ol className="card list-none p-5 pb-0">
        <Step n={1} title={say("Open Google AI Studio", "افتح Google AI Studio")}>
          <p className="text-muted">{say("Sign in with any Google account and accept Google's terms.", "سجّل الدخول بأي حساب Google واقبل شروط Google.")}</p>
          <a className="btn btn-teal mt-2" href={KEY_PAGE} target="_blank" rel="noopener noreferrer">{say("Open Google AI Studio", "افتح Google AI Studio")} <ExternalLink size={15} /></a>
        </Step>
        <Step n={2} title={say("Create a key and copy it", "أنشئ مفتاحًا وانسخه")}>
          <p className="text-muted">{say("Press \"Create API key\", choose the suggested project, then press the copy button. Do not add a card or turn on billing: without billing Google can never charge you.", "اضغط \"Create API key\" واختر المشروع المقترح ثم اضغط زر النسخ. لا تضف بطاقة ولا تفعّل الفوترة: من دونها لا يمكن أن تخصم Google منك شيئًا.")}</p>
        </Step>
        <Step n={3} title={say("Paste it here", "الصقه هنا")}>
          <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="space-y-3">
            <div className="flex gap-2">
              <input className="input flex-1 font-mono" dir="ltr" type={show ? "text" : "password"} value={key} onChange={(e) => { setKey(e.target.value); setBad(null); }} placeholder={say("Paste your key", "الصق مفتاحك")} aria-label={say("Your Google AI key", "مفتاح Google")} autoComplete="off" spellCheck={false} data-testid="key-input" />
              <button type="button" className="btn btn-ghost" onClick={() => setShow((s) => !s)} aria-label={show ? say("Hide key", "إخفاء المفتاح") : say("Show key", "إظهار المفتاح")}>{show ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={agree} onChange={(e) => setAgree(e.target.checked)} data-testid="key-agree" />
              <span>{say("I am 18 or older, and I do not live in the EU, the EEA, the UK or Switzerland (Google's free plan is not for these). I will never upload information that identifies a patient. I know that on the free plan Google may use the text to improve its products.", "عمري 18 عامًا أو أكثر، ولا أقيم في الاتحاد الأوروبي أو المنطقة الاقتصادية الأوروبية أو المملكة المتحدة أو سويسرا (الخطة المجانية لا تشملها). لن أرفع أي معلومة تدل على مريض. وأعلم أن Google قد تستخدم النص في الخطة المجانية لتحسين منتجاتها.")}</span>
            </label>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primary" disabled={busy || !agree || !key.trim()} data-testid="key-save">{busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} {say("Check and save", "افحص واحفظ")}</button>
              {change && <button type="button" className="btn btn-ghost" onClick={() => setChange(false)}>{say("Keep my old key", "أبقِ مفتاحي القديم")}</button>}
            </div>
            {bad && <p className="rounded-xl bg-coral-soft px-3 py-2 text-sm text-bad" role="alert" data-testid="key-problem">{problem[bad.problem]}{bad.detail && <span className="mt-1 block text-xs" dir="ltr">{bad.detail.slice(0, 240)}</span>}</p>}
          </form>
        </Step>
      </ol>
      <p className="flex items-start gap-2 text-sm text-muted"><ShieldCheck size={16} className="mt-0.5 shrink-0" /> {say("Your key is saved in this browser and sent only to Google. Never share it with a classmate: share the finished guide instead.", "يُحفظ مفتاحك في هذا المتصفح ولا يُرسل إلا إلى Google. لا تشاركه مع زملائك: شاركهم الدليل الجاهز بدلًا منه.")}</p>
    </div>
  );
}
