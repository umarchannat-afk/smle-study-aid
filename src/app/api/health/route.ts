import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { DATA_DIR } from "@/lib/paths";
import { readDB } from "@/lib/db/store";

export const dynamic = "force-dynamic";
/** Railway health check: the data volume is writable and the database is readable. Reveals no data. */
export async function GET() {
  const checks: Record<string, boolean> = {};
  try { fs.mkdirSync(DATA_DIR, { recursive: true }); const f = path.join(DATA_DIR, ".health"); fs.writeFileSync(f, String(Date.now())); checks.storage = true; } catch { checks.storage = false; }
  try { checks.database = Array.isArray(readDB().users); } catch { checks.database = false; }
  const ok = Object.values(checks).every(Boolean);
  return NextResponse.json({ ok, checks, uptimeS: Math.round(process.uptime()) }, { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
