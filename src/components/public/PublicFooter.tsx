import Link from "next/link";
import { BrandLink } from "./PublicHeader";

const col = "flex min-h-[40px] items-center text-[15px] text-muted hover:text-ink";

export function PublicFooter() {
  return (
    <footer className="mt-20 border-t border-line bg-surface/60">
      <div className="mx-auto grid max-w-[1200px] gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="max-w-sm">
          <BrandLink compact />
          <p className="mt-3 font-mono text-[12px] uppercase tracking-[.12em] text-muted">Upload. Understand. Practice. Master.</p>
          <p className="mt-3 text-sm text-muted">
            An independent study aid for medical students. Not affiliated with, or endorsed by, Batterjee Medical College or the Saudi Commission for Health Specialties (SCFHS).
          </p>
        </div>
        <nav aria-label="Product">
          <div className="card-tab mb-2">Product</div>
          <ul>
            <li><Link className={col} href="/#features">Features</Link></li>
            <li><Link className={col} href="/pricing">Pricing</Link></li>
            <li><Link className={col} href="/demo">Demo lecture</Link></li>
            <li><Link className={col} href="/login">Sign in</Link></li>
            <li><Link className={col} href="/signup">Create an account</Link></li>
          </ul>
        </nav>
        <nav aria-label="Legal">
          <div className="card-tab mb-2">Policies (drafts)</div>
          <ul>
            <li><Link className={col} href="/terms">Terms of use</Link></li>
            <li><Link className={col} href="/privacy">Privacy</Link></li>
            <li><Link className={col} href="/refunds">Refunds</Link></li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-[1200px] px-4 py-4 text-xs text-muted sm:px-6">
          Educational aid only — not for clinical decisions. AI-generated content can contain errors; check it against your lecture and your teachers. Payments are not live: billing on this site is a demonstration and charges nothing.
        </p>
      </div>
    </footer>
  );
}
