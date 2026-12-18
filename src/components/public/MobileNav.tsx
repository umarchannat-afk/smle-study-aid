"use client";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { Menu, X } from "lucide-react";
import { useLocale } from "@/components/i18n/LocaleProvider";

/** Small-screen navigation drawer for public pages. */
export function MobileNav({ signedIn }: { signedIn: boolean }) {
  const ar = useLocale().locale === "ar";
  const [open, setOpen] = useState(false);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const close = () => setOpen(false);
  const item = "flex min-h-[48px] items-center rounded-xl px-3 font-semibold hover:bg-sunken";
  return (
    <>
      <button
        type="button"
        className="btn btn-ghost !px-3"
        aria-expanded={open}
        aria-controls={id}
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <X size={18} /> : <Menu size={18} />}
      </button>
      {open && (
        <div id={id} className="absolute inset-x-0 top-full border-b border-line bg-paper px-4 pb-4 pt-2 shadow-lg anim-rise">
          <nav aria-label="Mobile" className="flex flex-col">
            <Link href="/#features" className={item} onClick={close}>Features</Link>
            <Link href="/demo/" className={item} onClick={close}>{ar ? "محاضرة تجريبية" : "Sample Lecture"}</Link>
            <Link href="/anatomy/" className={item} onClick={close}>{ar ? "التشريح ثلاثي الأبعاد" : "3D Anatomy"}</Link>
            {signedIn ? <Link href="/dashboard" className={item} onClick={close}>Dashboard</Link> : <Link href="/try/" className="btn btn-primary mt-2" onClick={close}>Get started</Link>}
          </nav>
        </div>
      )}
    </>
  );
}
