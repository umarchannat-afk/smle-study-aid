"use client";
import { useState } from "react";
import { useLecture } from "./context";
import { useLocale } from "../i18n/LocaleProvider";

/** On-demand translation of one existing study item; never changes its stored source. */
export function StudyTranslationButton({ section, itemId, lectureId, onTranslated }: { section: string; itemId: string; lectureId?: string; onTranslated: (value: unknown) => void }) {
  const { lectureId: contextLectureId, translateSection, translationOff } = useLecture();
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function translateItem() {
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      const result = lectureId && lectureId !== contextLectureId
        ? await (async () => {
          const response = await fetch(`/api/lectures/${encodeURIComponent(lectureId)}/translation`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ section, itemId }) });
          const body = await response.json().catch(() => ({}));
          if (!response.ok || !body.translated) throw new Error(body.reason ?? body.error ?? "Arabic translation is unavailable.");
          return { translated: body.translated, status: body.status as "cached" | "generated" };
        })()
        : await translateSection(section, itemId);
      onTranslated(result.translated);
      setMessage(result.status === "cached" ? t("Arabic translation loaded from cache.") : t("Arabic translation is ready."));
    } catch (error) { setMessage(`${t("Arabic translation unavailable.")} ${(error as Error).message}`); }
    finally { setBusy(false); }
  }
  if (translationOff) return null;
  return <div className="flex flex-wrap items-center gap-2"><button type="button" className="btn btn-ghost btn-sm" onClick={translateItem} disabled={busy}>{busy ? t("Translating…") : t("Translate to Arabic")}</button>{message && <span role="status" className="text-xs text-muted">{message}</span>}</div>;
}
