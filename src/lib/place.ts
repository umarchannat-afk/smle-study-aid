/** Where the student is in a set of questions or cards, kept for this browser tab: a reload or a way back continues from there. */
const KEY = "sa:place:";
export function recall<T>(name: string): Partial<T> | null {
  try { const v = JSON.parse(sessionStorage.getItem(KEY + name) ?? "null"); return v && typeof v === "object" ? v : null; } catch { return null; }
}
export function keep(name: string, value: unknown) {
  try { sessionStorage.setItem(KEY + name, JSON.stringify(value)); } catch { /* full or private browsing: only the way back after a reload is lost */ }
}
/** The slide being studied is part of the page's address, so every way back to the page finds it. */
export function noteSlide(n: number, all: boolean) {
  const url = new URL(location.href);
  if (url.searchParams.get("slide") === String(n) && url.searchParams.has("all") === all) return;
  url.searchParams.set("slide", String(n));
  if (all) url.searchParams.set("all", "1"); else url.searchParams.delete("all");
  history.replaceState(null, "", url);
}
