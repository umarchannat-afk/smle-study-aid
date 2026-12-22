"use client";
/**
 * "Read this in textbooks": one-click searches for the slide's topic inside legitimate sources.
 * Nothing is copied or hosted here, and no AI is used. Subscription libraries open through the
 * student's own university login. Pirated PDF copies are deliberately never linked.
 */
import { useState } from "react";
import { BookMarked, BookOpen, ExternalLink, ChevronDown } from "lucide-react";
import { OPEN_EDITION } from "@/lib/edition";
import { besideLink } from "@/components/shell/GoBack";
import { useViewer } from "@/components/shell/ViewerContext";

type Source = { name: string; books: string; url: (q: string) => string };
const e = encodeURIComponent;
/** The server finds the best matching article first. Without a server the site's own search opens. */
const SEARCH = {
  statpearls: (q: string) => `https://www.ncbi.nlm.nih.gov/books/?term=${e(`${q} AND statpearls[book]`)}`,
  bookshelf: (q: string) => `https://www.ncbi.nlm.nih.gov/books/?term=${e(q)}`,
  radiopaedia: (q: string) => `https://radiopaedia.org/search?q=${e(q)}&scope=articles`,
  wikipedia: (q: string) => `https://en.wikipedia.org/w/index.php?search=${e(q)}`,
};
const go = (site: keyof typeof SEARCH) => (OPEN_EDITION ? SEARCH[site] : (q: string) => `/api/textbook/go?site=${site}&q=${e(q)}`);

// Only sites with their own search, opened directly at the results for this topic (no Google pages).
const GROUPS: { title: string; note: string; sources: Source[] }[] = [
  {
    title: "Free — opens the article directly",
    note: "Opens the matching chapter or article straight away (falls back to the site's search if none matches).",
    sources: [
      { name: "StatPearls (NIH)", books: "Opens the StatPearls chapter on this topic, with figures", url: go("statpearls") },
      { name: "NCBI Bookshelf", books: "Opens the matching textbook chapter (Baron Microbiology, Clinical Methods, pathology…)", url: go("bookshelf") },
      { name: "Radiopaedia", books: "Opens the radiology article on this topic", url: go("radiopaedia") },
      { name: "Wikipedia (medical overview)", books: "Opens the article — quick overview with images", url: go("wikipedia") },
      { name: "LibreTexts Medicine", books: "Open anatomy, physiology, microbiology and pathology textbooks", url: (q) => `https://med.libretexts.org/Special:Search?query=${e(q)}` },
      { name: "MSD Manual (Professional)", books: "Clinical reference used worldwide", url: (q) => `https://www.msdmanuals.com/professional/searchresults?query=${e(q)}` },
      { name: "Medscape Reference", books: "Disease articles (free account)", url: (q) => `https://search.medscape.com/search/?q=${e(q)}` },
    ],
  },
  {
    title: "Your college library (sign in with your university account)",
    note: "Searches inside the subscribed textbooks; results open at the matching chapter sections.",
    sources: [
      { name: "ClinicalKey (Elsevier)", books: "Robbins & Cotran, Robbins Basic, Guyton & Hall, Gray's, Netter, Murray Microbiology, Rang & Dale, Davidson's, Kumar & Clark, Wheater's", url: (q) => `https://www.clinicalkey.com/#!/search/${e(q)}` },
      { name: "AccessMedicine (McGraw-Hill)", books: "Harrison's, Junqueira's Histology, Jawetz Microbiology, Katzung, Ganong, Harper's Biochemistry", url: (q) => `https://accessmedicine.mhmedical.com/searchresults.aspx?q=${e(q)}` },
      { name: "Lippincott Health Library", books: "Lippincott Illustrated Reviews, Rubin's Pathology, Moore's Anatomy", url: (q) => `https://meded.lwwhealthlibrary.com/searchresults.aspx?q=${e(q)}` },
      { name: "Saudi Digital Library", books: "Free access to the above for Saudi university students (opens the sign-in)", url: () => "https://sdl.edu.sa/" },
    ],
  },
];

export function TextbookLinks({ query, sentence = "", subject = "" }: { query: string; sentence?: string; subject?: string }) {
  const viewer = useViewer();
  const [open, setOpen] = useState(false);
  const q = query.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!q) return null;
  const bookUrl = `/book?q=${e(q)}&s=${e(sentence.slice(0, 400))}&t=${e(subject.slice(0, 80))}`;
  return (
    <div className="mt-2" data-testid="textbook-links">
      {!OPEN_EDITION && (viewer?.role === "owner" || viewer?.role === "admin") && <a href={bookUrl} target="_blank" rel="noopener" onClick={besideLink(bookUrl)} className="btn btn-primary btn-sm me-2" data-testid="open-book-page"><BookOpen size={14} /> Open the page in my book</a>}
      <button type="button" className="btn btn-teal btn-sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <BookMarked size={14} /> Read this in textbooks <ChevronDown size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="anim-rise mt-2 space-y-4 rounded-2xl border border-line bg-surface p-4">
        <p className="text-sm">Searching for: <strong dir="auto">{q}</strong></p>
        {GROUPS.map((g) => <section key={g.title}>
          <h5 className="font-display text-[15px] font-bold">{g.title}</h5>
          <p className="mb-2 text-xs text-muted">{g.note}</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {g.sources.map((s) => <li key={s.name}>
              <a href={s.url(q)} target="_blank" rel="noopener noreferrer" className="group flex h-full items-start gap-2 rounded-xl border border-line bg-paper px-3 py-2.5 transition-colors hover:border-teal">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold group-hover:text-teal">{s.name}</span>
                  <span className="block text-xs text-muted">{s.books}</span>
                </span>
                <ExternalLink size={14} className="mt-0.5 shrink-0 text-muted group-hover:text-teal" />
              </a>
            </li>)}
          </ul>
        </section>)}
        <p className="text-xs text-muted">Links open the publisher's or library's own site. Subscription books need your college login. Pirated PDF copies are not linked.</p>
      </div>}
    </div>
  );
}
