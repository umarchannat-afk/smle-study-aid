import "server-only";
import type { Viewer } from "../auth/session";
import { getActivities, getStudy, listLectures } from "./store";

export type HubLecture = { id: string; title: string; subject: string; module: string; ready: boolean; pageCount: number; year?: number };

/** Lectures for hub pages + the selected lecture's (non-premium) study content. */
export function hubData(v: Viewer | null, selected?: string, opts: { activities?: boolean } = {}) {
  const metas = listLectures(v);
  const lectures: HubLecture[] = metas.map((m) => ({ id: m.id, title: m.title, subject: m.subject, module: m.module, ready: !!getStudy(m.id, v), pageCount: m.pageCount, year: m.year }));
  const ready = lectures.filter((l) => l.ready);
  const sel = ready.find((l) => l.id === selected) ?? ready[0];
  return {
    lectures,
    selected: sel ?? null,
    study: sel ? getStudy(sel.id, v) : null,
    activities: sel && opts.activities ? getActivities(sel.id, v) : [],
  };
}
