/**
 * Lecture-aware tutor. Retrieval over the selected lecture's structured study content.
 * Offline mode composes answers ONLY from lecture-grounded records (with page citations);
 * live mode sends the retrieved snippets to the configured AI provider.
 */
import "server-only";
import type { StudyContent } from "./schema/lecture";

export type TutorAction = "ask" | "beginner" | "why" | "memorize" | "compare" | "source" | "diagram" | "clinical" | "harder" | "wrong" | "brief";
export type TutorAnswer = { answer: string; pages: number[]; diagramId?: string; supported: boolean; mode: "offline" | "live"; label: string };

type Doc = { text: string; pages: number[]; kind: string; extra?: Record<string, unknown> };

const STOP = new Set("the a an of and or to in on for with is are was were be by as at from that this what which why how does do explain me my it its into vs versus between about".split(" "));
const ARABIC_RETRIEVAL: Record<string, string> = {
  "البيليروبين": "bilirubin", "بيليروبين": "bilirubin", "الألبومين": "albumin", "ألبومين": "albumin",
  "الكبد": "liver", "الكبدية": "hepatocyte", "خلية": "hepatocyte", "خلايا": "hepatocyte",
  "اليرقان": "jaundice", "يرقان": "jaundice", "الهيم": "heme", "الهيموغلوبين": "hemoglobin",
  "الانتشار": "diffusion", "الميسر": "facilitated", "الانتشارالميسر": "facilitated diffusion",
  "غيرالمقترن": "unconjugated", "المقترن": "conjugated", "الارتباط": "binding", "التساهمي": "covalent",
  "الليغاندين": "ligandin", "ليغاندين": "ligandin", "الناقلة": "transferase", "الإنزيم": "enzyme",
  "الصفراوي": "bile", "الصفراء": "bile", "الدم": "blood", "البلازما": "plasma",
};
const tokens = (s: string) => {
  const expanded = s.toLowerCase().replace(/[ًٌٍَُِّْـ]/g, "").replace(/[؟،؛]/g, " ");
  const mapped = expanded.replace(/[\u0600-\u06FF]+/g, (word) => ARABIC_RETRIEVAL[word] ?? ARABIC_RETRIEVAL[word.replace(/^(?:و|ف|ب|ل|ك)/, "")] ?? word);
  return mapped.replace(/[^\p{L}\p{N} ]+/gu, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
};

export function contextualTutorQuestion(action: TutorAction, question: string, lastUserQuestion: string) {
  const asked = question.trim();
  // A bare "why?", "explain more", "harder" in the ask box carries no topic: search with the previous
  // question, so the reference lookup is about the subject and not about the word "why".
  const follows = action === "ask" && /^(why|how|more|harder|easier|explain|continue|and|what about|ok|yes)[\s?!.]*$/i.test(asked);
  return asked && !follows ? asked : (action === "diagram" || follows ? lastUserQuestion.trim() : "");
}

export function buildIndex(s: StudyContent): Doc[] {
  const d: Doc[] = [];
  for (const p of s.pages) {
    for (const x of p.sentences) d.push({ text: x.source, pages: [p.n], kind: "sentence", extra: { paraphrases: x.paraphrases, why: x.why, provenance: x.provenance } });
    if (p.mechanism) d.push({ text: p.mechanism, pages: [p.n], kind: "mechanism" });
    if (p.memoryTip) d.push({ text: p.memoryTip, pages: [p.n], kind: "memory" });
    if (p.examTrap) d.push({ text: p.examTrap, pages: [p.n], kind: "trap" });
    for (const t of p.terms) d.push({ text: `${t.term}: ${t.meaning}`, pages: [p.n], kind: "term" });
  }
  for (const k of s.keywords) d.push({ text: `${k.term} — ${k.definition} ${k.sentence}`, pages: k.pages, kind: "keyword", extra: { clue: k.clue, answer: k.answer, memory: k.memory, term: k.term } });
  for (const c of s.concepts) d.push({ text: `${c.concept}: ${c.simple}`, pages: c.pages, kind: "concept", extra: { analogy: c.analogy, paraphrase: c.paraphrase } });
  for (const l of s.interlinks) d.push({ text: `${l.from} ${l.relation} ${l.to}: ${l.explanation}`, pages: l.pages, kind: "link" });
  for (const m of s.summaries.mnemonics) d.push({ text: `${m.title}: ${m.mnemonic} — ${m.expansion.join("; ")}`, pages: m.pages, kind: "mnemonic" });
  for (const t of s.summaries.traps) d.push({ text: `Trap: ${t.trap} → ${t.truth}`, pages: t.pages, kind: "trap" });
  for (const t of s.summaries.comparisonTables) d.push({ text: `${t.title}: ${t.columns.join(" | ")} ${t.rows.map((r) => r.join(" | ")).join(" ; ")}`, pages: t.pages, kind: "table", extra: { table: t } });
  for (const f of s.summaries.fiveMinute) d.push({ text: f.text, pages: f.pages, kind: "brief" });
  for (const g of s.diagrams) d.push({ text: `${g.title} ${g.caption} ${g.nodes.map((n) => n.label).join(" ")}`, pages: g.pages, kind: "diagram", extra: { id: g.id } });
  return d;
}

export function search(idx: Doc[], q: string, kinds?: string[], k = 6) {
  const qt = tokens(q);
  if (!qt.length) return [];
  return idx
    .filter((d) => !kinds || kinds.includes(d.kind))
    .map((d) => {
      const dt = new Set(tokens(d.text));
      let score = 0;
      for (const w of qt) if (dt.has(w)) score += 1 + (w.length > 7 ? 0.5 : 0);
      return { d, score: score / Math.sqrt(dt.size + 4) };
    })
    .filter((x) => x.score > 0.12)
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((x) => x.d);
}

const uniq = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);

export function offlineAnswer(s: StudyContent, action: TutorAction, q: string, ctx?: { question?: { stem: string; options: string[]; answer: number; whyWrong: string[]; explanation: string }; choice?: number }): TutorAnswer {
  const idx = buildIndex(s);
  const none = (label: string): TutorAnswer => ({ answer: "I couldn't find this in the selected lecture. Try different words, or ask about a topic from the lecture. (The offline tutor only answers from your lecture — it never guesses.)", pages: [], supported: false, mode: "offline", label });
  if (action === "wrong" && ctx?.question) {
    const qq = ctx.question;
    const c = ctx.choice ?? -1;
    const lines = [c >= 0 && c !== qq.answer ? `**Why "${qq.options[c]}" is wrong:** ${qq.whyWrong[c]}` : "", `**Correct answer — ${qq.options[qq.answer]}:** ${qq.explanation}`];
    return { answer: lines.filter(Boolean).join("\n\n"), pages: [], supported: true, mode: "offline", label: "Explain my mistake" };
  }
  if (action === "brief" && !q.trim()) return { answer: s.summaries.sixtySecond.map((l) => `• ${l}`).join("\n"), pages: [], supported: true, mode: "offline", label: "30-second summary" };
  const hits = search(idx, q);
  if (!hits.length) return none(action);
  const top = hits[0];
  const pages = uniq(hits.slice(0, 3).flatMap((h) => h.pages));
  switch (action) {
    case "beginner": {
      const sent = hits.find((h) => h.kind === "sentence");
      const con = hits.find((h) => h.kind === "concept");
      const parts = [sent ? `**In simple words:** ${(sent.extra!.paraphrases as string[])[0]}` : "", sent ? `**Another way to see it:** ${(sent.extra!.paraphrases as string[])[1]}` : "", con ? `**Analogy:** ${con.extra!.analogy ?? con.extra!.paraphrase}` : "", !sent && !con ? top.text : ""];
      return { answer: parts.filter(Boolean).join("\n\n"), pages, supported: true, mode: "offline", label: "Beginner explanation" };
    }
    case "why": {
      const m = search(idx, q, ["mechanism", "link", "sentence"], 4);
      const why = m.map((h) => (h.kind === "sentence" && h.extra?.why ? h.extra.why : h.kind !== "sentence" ? h.text : null)).filter(Boolean).slice(0, 3);
      return why.length ? { answer: why.map((w) => `• ${w}`).join("\n"), pages: uniq(m.flatMap((h) => h.pages)), supported: true, mode: "offline", label: "Why it happens" } : none(action);
    }
    case "memorize": {
      const m = search(idx, q, ["mnemonic", "memory", "keyword"], 3);
      const t = m.map((h) => (h.kind === "keyword" ? (h.extra!.memory as string | undefined) : h.text)).filter(Boolean);
      return t.length ? { answer: t.map((x) => `• ${x}`).join("\n") + "\n\n_(Memory hooks are study aids written to simplify lecture content.)_", pages: uniq(m.flatMap((h) => h.pages)), supported: true, mode: "offline", label: "Memory hook" } : none(action);
    }
    case "compare": {
      const t = search(idx, q, ["table"], 1)[0];
      if (!t) return none(action);
      const tb = t.extra!.table as { title: string; columns: string[]; rows: string[][] };
      return { answer: `**${tb.title}**\n` + [tb.columns.join(" | "), ...tb.rows.map((r) => r.join(" | "))].join("\n"), pages: t.pages, supported: true, mode: "offline", label: "Comparison" };
    }
    case "diagram": {
      const g = search(idx, q, ["diagram"], 1)[0];
      return g ? { answer: `Here is the lecture diagram that best matches: **${g.text.split(" ").slice(0, 8).join(" ")}…**`, pages: g.pages, diagramId: g.extra!.id as string, supported: true, mode: "offline", label: "Diagram" } : none(action);
    }
    case "clinical": {
      const k = search(idx, q, ["keyword"], 2);
      return k.length ? { answer: k.map((h) => `**Exam clue:** ${h.extra!.clue}\n**Think:** ${h.extra!.answer}`).join("\n\n"), pages: uniq(k.flatMap((h) => h.pages)), supported: true, mode: "offline", label: "Clinical clue" } : none(action);
    }
    case "source":
      return { answer: `This is covered on slide${pages.length > 1 ? "s" : ""} ${pages.join(", ")}: “${top.text.slice(0, 220)}”`, pages, supported: true, mode: "offline", label: "Source slide" };
    case "brief":
      return { answer: hits.slice(0, 3).map((h) => `• ${h.text}`).join("\n"), pages, supported: true, mode: "offline", label: "30-second summary" };
    default:
      return { answer: hits.slice(0, 3).map((h) => `• ${h.text}`).join("\n"), pages, supported: true, mode: "offline", label: "From your lecture" };
  }
}

export function contextFor(s: StudyContent, q: string) {
  const idx = buildIndex(s);
  return search(idx, q, undefined, 24).map((d) => `[p.${d.pages.join(",")}] (${d.kind}) ${d.text}`).join("\n");
}
