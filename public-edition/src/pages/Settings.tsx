/** Settings of the open edition: there is no account, so everything here belongs to this browser. */
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, FolderOpen, HardDrive, Loader2, Trash2 } from "lucide-react";
import { LanguagePreferences } from "@/components/account/LanguagePreferences";
import { Appearance, Section } from "@/components/account/SettingsParts";
import { LanguageSwitch } from "@/components/i18n/LanguageSwitch";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { giveFile } from "@/components/lecture/ShareGuide";
import { VoiceDiagnostics } from "@/components/speech/VoiceDiagnostics";
import { listJobs } from "@/lib/ai/jobs";
import { aiStatus } from "@/lib/ai/provider";
import { mutate, type User } from "@/lib/db/store";
import { eraseSettings, makeBackup, restoreBackup } from "../backup";
import { CloudSetup } from "../KeyStatus";
import { useSay } from "../say";
import { ME } from "../shims/session";
import { eraseAll, usedBytes } from "../storage";

function You({ user }: { user: User }) {
  const say = useSay();
  const router = useRouter();
  const [name, setName] = useState(user.name);
  const [university, setUniversity] = useState(user.profile?.university ?? "");
  const [year, setYear] = useState(user.profile?.year);
  const [saved, setSaved] = useState(false);
  const save = () => {
    mutate((db) => {
      const me = db.users.find((u) => u.id === ME);
      if (!me) return;
      me.name = name.trim().slice(0, 60) || "Doctor";
      me.profile = { ...me.profile, university: university.trim().slice(0, 120) || undefined, year };
    });
    setSaved(true);
    router.refresh();
  };
  return (
    <Section id="you" kicker={say("02 · You", "02 · أنت")} title={say("Your name and studies", "اسمك ودراستك")}>
      <form className="grid gap-3 sm:grid-cols-[1fr_1fr_110px_auto] sm:items-end" onChange={() => setSaved(false)} onSubmit={(e) => { e.preventDefault(); save(); }}>
        <label className="grid gap-1.5 text-sm font-semibold">{say("Name", "الاسم")}<input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} data-testid="you-name" /></label>
        <label className="grid gap-1.5 text-sm font-semibold">{say("University", "الجامعة")}<input className="input" value={university} onChange={(e) => setUniversity(e.target.value)} maxLength={120} /></label>
        <label className="grid gap-1.5 text-sm font-semibold">{say("Year", "السنة")}<select className="input" value={year ?? ""} onChange={(e) => setYear(e.target.value ? Number(e.target.value) : undefined)}><option value="">—</option>{[1, 2, 3, 4, 5, 6, 7].map((y) => <option key={y}>{y}</option>)}</select></label>
        <button className="btn btn-primary" data-testid="you-save">{saved ? say("Saved", "تم الحفظ") : say("Save", "حفظ")}</button>
      </form>
      <p className="mt-2 text-xs text-muted">{say("Only this browser knows this. It is never sent anywhere.", "لا يعرف هذا إلا متصفحك، ولا يُرسل إلى أي جهة.")}</p>
    </Section>
  );
}

function YourData() {
  const say = useSay();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const writing = listJobs(ME).some((j) => j.status === "running");
  const run = async (work: () => Promise<{ ok: boolean; text: string } | null>) => {
    setBusy(true);
    setMsg(null);
    try { setMsg(await work()); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setBusy(false);
  };
  const backUp = () => run(async () => {
    const b = await makeBackup();
    return (await giveFile(b.blob, b.name, "Med Nexus")) === "closed" ? null : { ok: true, text: say(`Saved as "${b.name}". Keep it in a safe place, such as Google Drive or iCloud.`, `حُفظ باسم "${b.name}". احتفظ به في مكان آمن مثل Google Drive أو iCloud.`) };
  });
  const restore = (file: File) => run(async () => {
    if (!confirm(say("Put this backup into this browser? Lectures with the same name are replaced by the backup's copy.", "هل تريد وضع هذه النسخة في هذا المتصفح؟ تُستبدل المحاضرات المتطابقة بما في النسخة."))) return null;
    const r = await restoreBackup(file);
    if (!r.ok) return { ok: false, text: say("This is not a Med Nexus backup, or the file is damaged. Nothing was changed.", "هذا ليس ملف نسخة احتياطية من Med Nexus أو أنه تالف. لم يتغير شيء.") };
    location.reload();
    return { ok: true, text: say(`${r.lectures} lectures restored.`, `استُعيدت ${r.lectures} محاضرة.`) };
  });
  const erase = () => run(async () => {
    if (!confirm(say("Delete every lecture, guide, answer and your key from this browser? This cannot be undone.", "هل تريد حذف كل المحاضرات والأدلة والإجابات ومفتاحك من هذا المتصفح؟ لا يمكن التراجع."))) return null;
    await eraseAll();
    eraseSettings();
    location.replace(location.pathname);
    return null;
  });
  return (
    <Section id="data" kicker={say("05 · Your data", "05 · بياناتك")} title={say("Backup and delete", "النسخ الاحتياطي والحذف")}>
      <p className="flex items-start gap-2"><HardDrive size={18} className="mt-0.5 shrink-0 text-teal" /><span>{say(`Your library uses ${(usedBytes() / 1e6).toFixed(1)} MB in this browser. It exists only here: clearing the browser's data deletes it, and another phone or computer does not have it. Make a backup now and then.`, `تستخدم مكتبتك ${(usedBytes() / 1e6).toFixed(1)} ميغابايت في هذا المتصفح، وهي موجودة هنا فقط: مسح بيانات المتصفح يحذفها، ولا توجد على جهاز آخر. احفظ نسخة احتياطية من وقت إلى آخر.`)}</span></p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn btn-primary" onClick={() => void backUp()} disabled={busy} data-testid="backup">{busy ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} {say("Back up everything", "احفظ نسخة من كل شيء")}</button>
        <button className="btn btn-ghost" onClick={() => input.current?.click()} disabled={busy || writing}><FolderOpen size={16} /> {say("Restore a backup", "استعد نسخة")}</button>
        <button className="btn btn-ghost text-bad" onClick={() => void erase()} disabled={busy} data-testid="erase"><Trash2 size={16} /> {say("Delete everything", "احذف كل شيء")}</button>
        <input ref={input} type="file" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void restore(f); }} data-testid="restore-input" />
      </div>
      {msg && <p className={`mt-3 text-sm ${msg.ok ? "text-ok" : "text-bad"}`} role="status" data-testid="data-msg">{msg.text}</p>}
      <p className="mt-3 text-xs text-muted">{say("A backup holds your guides, answers and settings. It never holds your key or the original PDF files.", "تضم النسخة أدلتك وإجاباتك وإعداداتك، ولا تضم مفتاحك ولا ملفات PDF الأصلية.")} <Link href="/privacy" className="underline">{say("Privacy", "الخصوصية")}</Link></p>
    </Section>
  );
}

export default function SettingsPage({ user }: { user: User }) {
  const { t } = useLocale();
  const say = useSay();
  return (
    <div className="mx-auto max-w-3xl space-y-6" data-testid="settings">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-bold sm:text-4xl">{t("Settings")}</h1><LanguageSwitch /></div>
      <Section id="ai" kicker={say("01 · Free AI", "01 · الذكاء الاصطناعي المجاني")} title={say("Your key and today's allowance", "مفتاحك ورصيد اليوم")}><CloudSetup ai={aiStatus()} /></Section>
      <You user={user} />
      <Appearance kicker={say("03 · Appearance", "03 · المظهر")} />
      <LanguagePreferences />
      <VoiceDiagnostics />
      <YourData />
    </div>
  );
}
