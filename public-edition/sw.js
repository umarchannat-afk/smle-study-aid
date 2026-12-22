/**
 * Keeps the app working offline. Files under assets/ have their content's fingerprint in their name, so they never
 * change; the page itself is always asked from the network first. build.mjs fills in the version and the file list.
 */
const CACHE = "med-nexus-%VERSION%";
const FILES = %FILES%;
const HERE = new URL("./", self.location).href;

self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["./", ...FILES].map((f) => new Request(f, { cache: "reload" }))))));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  // other apps on the same address keep their caches
  for (const name of await caches.keys()) if (name.startsWith("med-nexus-") && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

const keep = async (key, response) => { if (response.ok) await caches.open(CACHE).then((c) => c.put(key, response.clone())).catch(() => undefined); return response; };
self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || !request.url.startsWith(HERE)) return;
  const file = request.url.slice(HERE.length).split(/[?#]/)[0];
  if (request.mode === "navigate" || file === "")
    return e.respondWith(fetch(request).then((r) => keep("./", r)).catch(async () => (await caches.match("./")) ?? Response.error()));
  e.respondWith(caches.match(request, { ignoreSearch: true }).then((hit) => hit ?? fetch(request).then((r) => (FILES.includes(file) ? keep(file, r) : r))));
});
