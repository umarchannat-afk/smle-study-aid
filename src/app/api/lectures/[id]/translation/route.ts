import { clientIp, limited } from "@/lib/ratelimit";
import crypto from "node:crypto";
import path from "node:path";
import { z } from "zod";
import { gate, err, json } from "@/lib/api";
import { can, type Viewer } from "@/lib/auth/session";
import { getMeta, getStudy, getStudyPartial, getActivities, getFlashcards, getQuestions, readJson, writeJson } from "@/lib/content/store";
import { DATA_DIR } from "@/lib/paths";
import { allowedProviders } from "@/lib/ai/config";
import { costUsd, getProvider } from "@/lib/ai/provider";
import { extractJson } from "@/lib/ai/pipeline";
import { mutate, newId, readDB } from "@/lib/db/store";
import { assemble, fillTM, loadTM } from "@/lib/translate/engine";

const Body = z.object({
  section: z.string().min(1).max(100),
  itemId: z.string().max(100).optional(),
});
const SECTION = /^(overview|pages|concepts|conceptsAndInterlinks|atlas|interlinks|diagrams|loops|keywords|finalRevision|summary:(master|fiveMinute|sixtySecond|slideKeywords|comparisonTables|flowcharts|mindMap|mnemonics|traps|triggers)|activity|flashcard|mcq|clinical)$/;

function translationSchema(value: unknown, key = "", arrayItem = false): Record<string, unknown> {
  if (typeof value === "string") return { type: "string" };
  if (Array.isArray(value)) {
    if (!value.length) return { type: "array", items: {} };
    return { type: "array", items: translationSchema(value[0], key, true) };
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    return { type: "object", properties: Object.fromEntries(entries.map(([childKey, child]) => [childKey, translationSchema(child, childKey, arrayItem)])), required: entries.map(([childKey]) => childKey), additionalProperties: false };
  }
  if (value === null) return { type: "null" };
  if (typeof value === "number") return { type: "number" };
  if (typeof value === "boolean") return { type: "boolean" };
  return {};
}

function pathParts(path: string) {
  return [...path.matchAll(/\.([^.[\]]+)|\[(\d+)\]/g)].map((m) => m[1] ?? Number(m[2]));
}
function atPath(value: unknown, path: string): unknown {
  return pathParts(path).reduce<unknown>((node, part) => node && typeof node === "object" ? (node as Record<string | number, unknown>)[part] : undefined, value);
}
function setAtPath(value: unknown, path: string, next: unknown) {
  const parts = pathParts(path);
  let node = value as Record<string | number, unknown>;
  for (const part of parts.slice(0, -1)) node = node[part] as Record<string | number, unknown>;
  if (parts.length) node[parts[parts.length - 1]] = next;
}

function pickSection(section: string, itemId: string | undefined, study: ReturnType<typeof getStudyPartial>, activities: ReturnType<typeof getActivities>, lectureId: string, viewer: Viewer) {
  if (!study) return null;
  if (section === "overview") return study.overview;
  if (section === "pages") return study.pages.find((page) => String(page.n) === itemId) ?? null;
  if (section === "concepts") return study.concepts;
  if (section === "conceptsAndInterlinks") return { concepts: study.concepts, interlinks: study.interlinks };
  if (section === "atlas") return { diagrams: study.diagrams, loops: study.loops };
  if (section === "interlinks") return study.interlinks;
  if (section === "diagrams") return study.diagrams;
  if (section === "loops") return study.loops;
  if (section === "keywords") return study.keywords;
  if (section === "finalRevision") return study.finalRevision;
  if (section.startsWith("summary:")) return study.summaries[section.slice(8) as keyof typeof study.summaries];
  if (section === "activity") return activities.find((a) => a.id === itemId) ?? null;
  if (section === "flashcard") return can(viewer, "flashcards.review") ? getFlashcards(lectureId, viewer).find((card) => card.id === itemId) ?? null : null;
  if (section === "mcq") return can(viewer, "qbank.access") ? getQuestions(lectureId, viewer).mcqs.find((question) => question.id === itemId) ?? null : null;
  if (section === "clinical") return can(viewer, "qbank.access") ? getQuestions(lectureId, viewer).clinical.find((question) => question.id === itemId) ?? null : null;
  return null;
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const access = await gate();
  if ("res" in access) return access.res;
  const rl = limited("translate", `u:${access.v.user.id}`, `ip:${clientIp(req)}`);
  if (rl) return rl;
  const { id } = await ctx.params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !SECTION.test(parsed.data.section)) return err(400, "Invalid translation section");
  const meta = getMeta(id, access.v);
  if (!meta) return err(404, "Lecture not found");
  const study = getStudy(id, access.v) ?? getStudyPartial(id, access.v);
  if (!study) return err(404, "Study material is not available yet");
  const activities = getActivities(id, access.v);
  const source = pickSection(parsed.data.section, parsed.data.itemId, study, activities, id, access.v);
  if (source == null) return err(404, "This study section is not available to your account");
  // translation memory: only strings never translated before are sent; ids, pages and answer keys are never sent
  try {
    const before = assemble(source, loadTM(access.v.user.id, id));
    const r = before.translated === before.total ? null : await fillTM(access.v, id, [source]);
    const a = assemble(source, loadTM(access.v.user.id, id));
    const complete = a.total > 0 && a.translated === a.total;
    return json({
      translated: a.value, locale: "ar", status: r ? "generated" : "cached", complete,
      coverage: { total: a.total, translated: a.translated },
      failures: (r?.failures ?? []).slice(0, 5),
      ...(complete ? {} : { reason: `${a.total - a.translated} of ${a.total} text items could not be translated yet (they stay in English and are marked). Try again to translate only those.` }),
    });
  } catch (error) {
    return json({ status: "unavailable", reason: (error as Error).message.slice(0, 200) }, 503);
  }
}
