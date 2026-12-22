"use client";
/** One student makes a guide, the whole class studies it: "Share" saves it as one file, "Open" adds such a file. No AI in either. */
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FolderOpen, Loader2, Share2 } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";

/** Saves a file. On a phone the share sheet opens instead (WhatsApp, Telegram, AirDrop), where it takes such files. */
export async function giveFile(blob: Blob, name: string, title: string): Promise<"shared" | "saved" | "closed"> {
  const file = new File([blob], name, { type: "application/octet-stream" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "closed";
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  return "saved";
}

export function ShareGuide({ lectureId, title }: { lectureId: string; title: string }) {
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const share = async () => {
    setBusy(true);
    setMsg(null);
    const r = await fetch(`/api/lectures/${encodeURIComponent(lectureId)}/share`, { cache: "no-store" }).catch(() => null);
    if (!r?.ok) setMsg({ ok: false, text: t(((await r?.json().catch(() => null)) as { error?: string } | null)?.error ?? "The app did not answer. Try again.") });
    else {
      const name = decodeURIComponent(/filename\*=UTF-8''([^;]+)/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "guide.mednexus");
      const how = await giveFile(await r.blob(), name, title);
      if (how === "saved") setMsg({ ok: true, text: `${t("Saved as")} "${name}". ${t("Send it to your classmates. They open it in Med Nexus under My Lectures, and it uses no AI.")}` });
    }
    setBusy(false);
  };
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <button className="btn btn-ghost btn-sm" onClick={() => void share()} disabled={busy} title={t("One file with the whole guide. Your slides file and your progress are not in it.")} data-testid="share-guide">
        {busy ? <Loader2 size={14} className="animate-spin" /> : <Share2 size={14} />} {t("Share with classmates")}
      </button>
      {msg && <span className={`text-sm ${msg.ok ? "text-muted" : "text-bad"}`} role="status" data-testid="share-msg">{msg.text}</span>}
    </div>
  );
}

export function OpenGuide({ compact }: { compact?: boolean }) {
  const { t } = useLocale();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const open = async (files: File[]) => {
    setBusy(true);
    setMsg(null);
    const got: { id: string; title: string; already: boolean }[] = [];
    let bad = "";
    for (const f of files) {
      const r = await fetch("/api/lectures/open-guide", { method: "POST", headers: { "content-type": "application/octet-stream" }, body: f }).catch(() => null);
      const j = (await r?.json().catch(() => null)) as { id?: string; title?: string; already?: boolean; error?: string } | null;
      if (r?.ok && j?.id) got.push({ id: j.id, title: j.title ?? "", already: !!j.already });
      else bad = `${f.name}: ${t(j?.error ?? "The app did not answer. Try again.")}`;
    }
    setBusy(false);
    if (got.length === 1 && !bad) return router.push(`/lectures/${got[0].id}`);
    if (got.length) router.refresh();
    setMsg(bad ? { ok: false, text: bad } : { ok: true, text: `${got.length} ${t("guides added")}` });
  };
  const button = (
    <button className={compact ? "btn btn-ghost" : "btn btn-teal btn-sm"} onClick={() => input.current?.click()} disabled={busy} data-testid="open-guide">
      {busy ? <Loader2 size={15} className="animate-spin" /> : <FolderOpen size={15} />} {t("Open a shared guide")}
    </button>
  );
  const picker = <input ref={input} type="file" multiple hidden onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) void open(f); }} data-testid="open-guide-input" />;
  const note = msg && <p className={`w-full text-sm ${msg.ok ? "text-ok" : "text-bad"}`} role="status" data-testid="open-guide-msg">{msg.text}</p>;
  if (compact) return <>{button}{picker}{note}</>;
  return (
    <section className="card flex flex-wrap items-center gap-3 p-4" data-testid="open-guide-card">
      <Share2 size={20} className="text-teal" />
      <div className="min-w-[220px] flex-1">
        <p className="font-bold">{t("Did a classmate send you a guide?")}</p>
        <p className="text-sm text-muted">{t("Open the .mednexus file and study at once. It uses no AI, so it never runs out.")}</p>
      </div>
      {button}{picker}{note}
    </section>
  );
}
