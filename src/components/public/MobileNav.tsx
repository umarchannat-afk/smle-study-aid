"use client";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { Menu, X } from "lucide-react";

/** Small-screen navigation drawer for public pages. */
export function MobileNav({ signedIn }: { signedIn: boolean }) {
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
            <Link href="/pricing" className={item} onClick={close}>Pricing</Link>
            <Link href="/demo" className={item} onClick={close}>Demo lecture</Link>
            <Link href="/patient-room" className={item} onClick={close}>Arabic Patient Room</Link>
            {signedIn ? (
              <Link href="/dashboard" className={item} onClick={close}>Dashboard</Link>
            ) : (
              <>
                <Link href="/login" className={item} onClick={close}>Sign in</Link>
                <Link href="/signup" className="btn btn-primary mt-2" onClick={close}>Get started</Link>
              </>
            )}
          </nav>
        </div>
      )}
    </>
  );
}
