import { gate, json } from "@/lib/api";
import { getQuestions, listLectures } from "@/lib/content/store";

/** PREMIUM: combined QBank across all lectures the viewer may access. */
export async function GET() {
  const g = await gate("qbank.access");
  if ("res" in g) return g.res;
  const items = listLectures(g.v).flatMap((m) => {
    const q = getQuestions(m.id, g.v);
    const base = { lectureId: m.id, lectureTitle: m.title, subject: m.subject, module: m.module, university: m.university, year: m.year ?? null };
    return [...q.mcqs.map((x) => ({ ...base, kind: "short" as const, q: x })), ...q.clinical.map((x) => ({ ...base, kind: "clinical" as const, q: x }))];
  });
  return json({ count: items.length, items });
}
