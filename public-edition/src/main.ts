// The settings must exist before any other module is read, so the app itself is loaded afterwards.
import "./shims/process";

// the one modern function used here that iPads on iPadOS 16 do not have
if (!("json" in Response)) Object.assign(Response, { json: (data: unknown, init: ResponseInit = {}) => {
  const headers = new Headers(init.headers);
  if (!headers.has("content-type")) headers.set("content-type", "application/json");
  return new Response(JSON.stringify(data), { ...init, headers });
} });

const splash = (text: string) => { const p = document.getElementById("splash-text"); if (p) p.textContent = text; };
import("./app").then((app) => app.start()).catch((e: Error) => {
  console.error(e);
  splash(`${document.documentElement.lang === "ar" ? "تعذّر فتح Med Nexus. أعد تحميل الصفحة، أو حدّث متصفحك." : "Med Nexus could not start. Reload the page, or update your browser."} (${e.message})`);
});
