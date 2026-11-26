import { gate, err, json } from "@/lib/api";
import { getFlashcards, getMeta } from "@/lib/content/store";

/** PREMIUM: Advanced/Lifetime only. Enforced server-side regardless of client state. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await gate("flashcards.review");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const meta = getMeta(id, g.v);
  if (!meta) return err(404, "Lecture not found");
  const cards = getFlashcards(id, g.v);
  if (new URL(req.url).searchParams.get("format") === "anki") {
    const g2 = await gate("flashcards.export");
    if ("res" in g2) return g2.res;
    const q = (s: string) => `"${s.replace(/"/g, '""').replace(/\n/g, "<br>")}"`;
    const rows = cards.map((c) => [q(c.front), q(`${c.back}<br><br>${c.explanation}<br><i>Source: ${meta.title}, slide ${c.pages.join(", ")}</i>`), q(`${meta.id} ${c.topic.replace(/\s+/g, "_")}`)].join(","));
    return new Response(["#separator:Comma", "#html:true", "#tags column:3", ...rows].join("\n"), {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${meta.id}-flashcards-anki.csv"`, "cache-control": "no-store" },
    });
  }
  return json({ lectureId: id, title: meta.title, flashcards: cards });
}
