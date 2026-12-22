"use client";
/**
 * A book page or a slide opened from a study section opens in its own tab, so the section behind it keeps every answer.
 * The address carries where the student came from; "Go back" closes the tab, or goes there if the browser will not close it.
 */
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { OPEN_EDITION } from "@/lib/edition";

/** Opens a page of this app in a new tab. False in the website edition, which has one tab: the caller then opens it as before. */
export function openBeside(path: string): boolean {
  if (OPEN_EDITION) return false;
  const from = location.pathname + location.search;
  return !!window.open(`${path}${path.includes("?") ? "&" : "?"}from=${encodeURIComponent(from)}`, "_blank");
}
/** For a link: open beside the current page, unless the browser refuses. */
export const besideLink = (path: string) => (e: React.MouseEvent) => { e.stopPropagation(); if (openBeside(path)) e.preventDefault(); };

/** The page the student came from: only an address inside this app counts. */
export function useCameFrom(): string | null {
  const [from, setFrom] = useState<string | null>(null);
  useEffect(() => {
    try {
      const to = new URL(new URLSearchParams(location.search).get("from") ?? "", location.origin + "/none");
      if (to.origin === location.origin && to.pathname !== "/none") setFrom(to.pathname + to.search);
    } catch { /* not an address */ }
  }, []);
  return from;
}

export function GoBack({ from, label }: { from: string; label: string }) {
  const { t } = useLocale();
  return <button type="button" className="btn btn-teal btn-sm" data-testid="go-back" onClick={() => { window.close(); setTimeout(() => location.assign(from), 300); }}><ArrowLeft size={15} className="rtl:rotate-180" aria-hidden /> {t(label)}</button>;
}
