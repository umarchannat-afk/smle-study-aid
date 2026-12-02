import { NextResponse } from "next/server";
import { gate, err } from "@/lib/api";
import { readDB } from "@/lib/db/store";
import { isOwnerUser } from "@/lib/auth/session";
import { listAllJobs } from "@/lib/ai/jobs";
import { getBeta, trialSpendUsd } from "@/lib/beta";
import { EXPORT_KINDS, exportCsv, type ExportKind } from "@/lib/admin/export";

/** Owner-only CSV export of non-sensitive business metrics (see src/lib/admin/export.ts for what is excluded). */
export async function GET(req: Request) {
  const g = await gate(undefined, { admin: true });
  if ("res" in g) return g.res;
  if (!isOwnerUser(g.v.user)) return err(403, "Only the owner can export business metrics.");
  const kind = new URL(req.url).searchParams.get("kind") ?? "summary";
  if (!(EXPORT_KINDS as readonly string[]).includes(kind)) return err(400, "Unknown export");
  const db = readDB();
  const csv = exportCsv(kind as ExportKind, db, listAllJobs(), {
    monthlyBudgetUsd: Number(process.env.AI_MONTHLY_BUDGET_USD ?? "25"),
    jobBudgetUsd: Number(process.env.AI_JOB_BUDGET_USD ?? "5"),
    betaRemainingUsd: Math.max(0, getBeta(db).betaBudgetUsd - trialSpendUsd(db)),
  });
  return new NextResponse(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="med-nexus-${kind}-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store", "x-content-type-options": "nosniff" } });
}
