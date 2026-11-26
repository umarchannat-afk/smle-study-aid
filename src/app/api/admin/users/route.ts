import { gate, json } from "@/lib/api";
import { readDB } from "@/lib/db/store";
export async function GET() {
  const g = await gate(undefined, { admin: true });
  if ("res" in g) return g.res;
  const db = readDB();
  return json({ users: db.users.map(({ passwordHash: _p, ...u }) => ({ ...u, sub: db.subscriptions.find((s) => s.userId === u.id) ?? null })) });
}
