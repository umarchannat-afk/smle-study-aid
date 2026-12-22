/** node:path for the browser (forward slashes only). */
export const sep = "/";
function tidy(p: string) {
  const out: string[] = [];
  for (const part of p.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") out.pop();
    else out.push(part);
  }
  return (p.startsWith("/") ? "/" : "") + out.join("/");
}
export const join = (...parts: string[]) => tidy(parts.filter(Boolean).join("/")) || ".";
export const resolve = (...parts: string[]) => tidy(parts.reduce((base, p) => (p.startsWith("/") ? p : `${base}/${p}`), "/"));
export const dirname = (p: string) => p.slice(0, Math.max(p.lastIndexOf("/"), p.startsWith("/") ? 1 : 0)) || ".";
export const basename = (p: string, ext = "") => { const b = p.slice(p.lastIndexOf("/") + 1); return ext && b.endsWith(ext) ? b.slice(0, -ext.length) : b; };
export const extname = (p: string) => { const b = basename(p); const i = b.lastIndexOf("."); return i > 0 ? b.slice(i) : ""; };
export default { sep, join, resolve, dirname, basename, extname };
