/**
 * Addresses inside the page: https://…/med-nexus/#/lectures/abc?tab=mcq. A static host only knows one page, and the
 * part after # never leaves the browser. Study pages also set "?tab=" in front of the #, so both are read.
 */
export type Place = { path: string; query: string; part: string; /** counts every navigation and refresh */ n: number; /** counts page changes only */ visit: number };
const listeners = new Set<() => void>();

function read(n: number, visit: number): Place {
  const raw = location.hash.startsWith("#/") ? location.hash.slice(1) : "/";
  const [beforePart, part = ""] = raw.split("#");
  const [path, query = ""] = beforePart.split("?");
  const q = new URLSearchParams(query);
  new URLSearchParams(location.search).forEach((v, k) => q.set(k, v));
  return { path: decodeURI(path).replace(/(.)\/+$/, "$1") || "/", query: q.toString(), part, n, visit };
}
let place: Place = typeof location === "undefined" ? { path: "/", query: "", part: "", n: 0, visit: 0 } : read(0, 0);
const emit = () => listeners.forEach((f) => f());
export const getPlace = () => place;
export const subscribe = (f: () => void) => { listeners.add(f); return () => void listeners.delete(f); };

export const hrefFor = (to: string) => `${location.pathname}#${to}`;
/** An address of this app ("/lectures"), not a link to another site or to a part of the page. */
export const isInside = (to: string) => to.startsWith("/") && !to.startsWith("//") && !to.startsWith("/api/");
export function go(to: string, o: { replace?: boolean; scroll?: boolean } = {}) {
  if (!isInside(to)) { location.assign(to); return; }
  history[o.replace ? "replaceState" : "pushState"](null, "", hrefFor(to));
  place = read(place.n + 1, place.visit + 1);
  emit();
  if (o.scroll !== false && !place.part) window.scrollTo(0, 0);
}
/** Runs the current page again with the latest data; what the student typed or opened stays. */
export function refresh() {
  place = { ...place, n: place.n + 1 };
  emit();
}
if (typeof window !== "undefined") {
  const moved = () => { place = read(place.n + 1, place.visit + 1); emit(); };
  window.addEventListener("popstate", moved);
}
