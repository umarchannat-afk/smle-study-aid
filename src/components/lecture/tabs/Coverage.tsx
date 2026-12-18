"use client";
import { CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import type { ValidationReport } from "@/lib/content/validate";
import type { CoverageRow } from "@/lib/content/coverage";
import type { AuditData } from "../LectureView";
import { Refs, SectionTitle } from "../bits";

const ST: Record<CoverageRow["status"], [string, string]> = {
  covered: ["chip-teal", "Covered"],
  partial: ["chip-saffron", "Explained only"],
  review: ["chip-coral", "Needs review"],
  missing: ["chip-coral", "Missing"],
};

export function Coverage({ rows, audit, report }: { rows: CoverageRow[]; audit: AuditData; report: ValidationReport | null }) {
  const covered = rows.filter((r) => r.status === "covered").length;
  return (
    <div className="space-y-6">
      <SectionTitle kicker="Section 13" title="Lecture coverage & source references">
        {covered}/{rows.length} slides have an explanation plus practice items. This report is computed from the generated content — it is a check, not a guarantee of 100% accuracy.
      </SectionTitle>
      {report && (
        <section className="card p-5" data-testid="completion-report">
          <h3 className="mb-2 text-lg font-bold">Completion criteria {report.complete ? <span className="chip chip-teal ml-1">All passed</span> : <span className="chip chip-coral ml-1">Incomplete</span>}</h3>
          <ul className="grid gap-1.5 md:grid-cols-2">
            {report.checks.map((c) => (
              <li key={c.id} className="flex items-start gap-2 text-sm">
                {c.ok ? <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-ok" /> : <XCircle size={17} className="mt-0.5 shrink-0 text-bad" />}
                <span>{c.label}{c.detail && <span className="text-muted"> — {c.detail}</span>}</span>
              </li>
            ))}
          </ul>
          {report.warnings.length > 0 && <ul className="mt-3 space-y-1 text-xs text-saffron">{report.warnings.map((w) => <li key={w} className="flex gap-1"><AlertTriangle size={13} /> {w}</li>)}</ul>}
        </section>
      )}
      <section className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm" data-testid="coverage-table">
            <thead className="bg-sunken text-left text-xs uppercase tracking-wide text-muted">
              <tr><th className="px-3 py-2">Slide</th><th className="px-3 py-2">Title</th><th className="px-2 py-2">Sentences</th><th className="px-2 py-2">Summary pts</th><th className="px-2 py-2">Keywords</th><th className="px-2 py-2">Visuals</th><th className="px-2 py-2">Activities</th><th className="px-2 py-2">Flashcards</th><th className="px-2 py-2">MCQs</th><th className="px-3 py-2">Status</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.n} className="border-t border-line">
                  <td className="px-3 py-1.5"><Refs pages={[r.n]} /></td>
                  <td className="max-w-[240px] truncate px-3 py-1.5" title={r.title}>{r.title}</td>
                  {[r.sentences, r.summary, r.keywords, r.visuals, r.activities, r.flashcards, r.questions].map((v, i) => <td key={i} className={`px-2 py-1.5 font-mono ${v === 0 ? "text-muted" : ""}`}>{v}</td>)}
                  <td className="px-3 py-1.5"><span className={`chip ${ST[r.status][0]}`}>{ST[r.status][1]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {audit && <p className="text-sm text-muted">Emphasised-term audit: {audit.matched}/{audit.total} bold/underlined/coloured/highlighted phrases are represented in the keyword database (details in the Keyword Match tab).</p>}
    </div>
  );
}
