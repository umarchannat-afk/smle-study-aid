import { getViewer } from "@/lib/auth/session";
import { readDB } from "@/lib/db/store";
import { err, json } from "@/lib/api";

export async function GET() {
  const v = await getViewer();
  if (!v) return err(401, "Sign in required");
  return json({ invoices: readDB().invoices.filter((i) => i.userId === v.user.id).reverse() });
}
