"use client";
import type { ReactNode } from "react";
import { useLocale } from "./LocaleProvider";

export function LocalizedText({ source, children, as: Tag = "span" }: { source?: string; children?: ReactNode; as?: "span" | "p" | "strong" | "h2" | "h3" }) {
  const { t } = useLocale();
  const value = source ?? (typeof children === "string" ? children : "");
  return <Tag lang={/[\u0600-\u06FF]/.test(t(value)) ? "ar" : undefined} dir="auto">{t(value) || children}</Tag>;
}
