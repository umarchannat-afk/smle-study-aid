"use client";
/** "How many?" slider: adds only the missing items to the ones already made. */
import { useState } from "react";
import { Plus } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";

export function MoreSlider({ label, have, max, batch, busy, onAdd, requests: cost }: { label: string; have: number; max: number; batch: number; busy: boolean; requests?: (extra: number) => number; onAdd: (count: number) => void }) {
  const { t } = useLocale();
  const [picked, setPicked] = useState(have);
  const count = Math.min(max, Math.max(have, picked));
  const requests = cost ? cost(count - have) : Math.ceil((count - have) / batch);
  if (have >= max) return null;
  return (
    <div className="card flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3" data-testid="more-slider">
      <label className="flex min-w-[230px] flex-1 items-center gap-3 text-[15px] font-semibold">
        <span className="shrink-0">{t(label)}: <b className="tabular-nums" data-testid="more-count">{count}</b></span>
        <input type="range" className="min-w-0 flex-1 accent-teal" min={have} max={max} step={1} value={count} disabled={busy} onChange={(e) => setPicked(Number(e.target.value))} data-testid="more-range" />
        <span className="shrink-0 text-sm text-muted tabular-nums">{max}</span>
      </label>
      <button className="btn btn-primary btn-sm" disabled={busy || count === have} onClick={() => onAdd(count)} data-testid="more-add"><Plus size={14} /> {busy ? t("Adding…") : count > have ? `${t("Add")} ${count - have}` : t("Add more")}</button>
      <p className="w-full text-[13px] text-muted">{count > have ? `${t("Keeps the ones you have.")} ${t("AI requests used:")} ${requests}` : t("Move the slider to add more. The ones you have are kept.")}</p>
    </div>
  );
}
